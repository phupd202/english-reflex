import "server-only";
import { q, q1 } from "./db";
import { autoGrade, learningDay, schedule, type Grade } from "./srs";
import type { FeedEvent } from "./types";

async function bumpDaily(fields: { cards?: number; reviews?: number; correct?: number; new_count?: number }) {
  const day = learningDay();
  await q(
    `INSERT INTO daily (day, cards, reviews, correct, new_count) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (day) DO UPDATE SET cards = daily.cards + $2, reviews = daily.reviews + $3,
       correct = daily.correct + $4, new_count = daily.new_count + $5`,
    [day, fields.cards ?? 0, fields.reviews ?? 0, fields.correct ?? 0, fields.new_count ?? 0],
  );
}

export async function handleEvent(ev: FeedEvent) {
  switch (ev.type) {
    case "intro": {
      const r = await q(
        `INSERT INTO item_state (item_key, box, due_at) VALUES ($1, 0, now())
         ON CONFLICT (item_key) DO NOTHING RETURNING item_key`,
        [ev.itemKey],
      );
      await bumpDaily({ cards: 1, new_count: r.length });
      return;
    }
    case "review": {
      const prev = await q1<{ box: number; reps: number; lapses: number }>(
        "SELECT box, reps, lapses FROM item_state WHERE item_key = $1",
        [ev.itemKey],
      );
      const grade: Grade = ev.grade ?? autoGrade(ev.correct, ev.ms);
      const next = schedule(prev ?? { box: 0, reps: 0, lapses: 0 }, grade);
      await q(
        `INSERT INTO item_state (item_key, box, due_at, reps, lapses, last_review_at)
         VALUES ($1, $2, $3, $4, $5, now())
         ON CONFLICT (item_key) DO UPDATE SET box = $2, due_at = $3, reps = $4, lapses = $5, last_review_at = now()`,
        [ev.itemKey, next.box, next.dueAt, next.reps, next.lapses],
      );
      await q(
        "INSERT INTO review_logs (item_key, kind, grade, correct, ms) VALUES ($1, $2, $3, $4, $5)",
        [ev.itemKey, ev.kind, grade, ev.correct, Math.round(ev.ms)],
      );
      await bumpDaily({ cards: 1, reviews: 1, correct: ev.correct ? 1 : 0, new_count: prev ? 0 : 1 });
      return;
    }
    case "light":
      await bumpDaily({ cards: 1, correct: ev.correct ? 1 : 0 });
      return;
    case "save":
      if (ev.on) {
        await q("INSERT INTO saved (kind, ref) VALUES ($1, $2) ON CONFLICT DO NOTHING", [ev.kind, ev.ref]);
      } else {
        await q("DELETE FROM saved WHERE kind = $1 AND ref = $2", [ev.kind, ev.ref]);
      }
      return;
    case "seen-fact":
      await bumpDaily({ cards: 1 });
      return;
  }
}
