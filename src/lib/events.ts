import "server-only";
import { q, q1 } from "./db";
import { autoGrade, learningDay, schedule, type Grade } from "./srs";
import type { FeedEvent } from "./types";

/**
 * Ghi sự kiện từ feed. Mỗi sự kiện ghi bằng ĐÚNG 1 câu lệnh SQL (writable CTE)
 * → 1 lượt gọi DB và atomic (không thể ghi dở dang giữa item_state / review_logs / daily).
 */

/** Cộng dồn thống kê ngày: PK day (equal) → ON CONFLICT cập nhật tại chỗ. */
const BUMP_DAILY_SQL = `
INSERT INTO daily (day, cards, reviews, correct, new_count) VALUES ($1, $2, $3, $4, $5)
ON CONFLICT (day) DO UPDATE SET
  cards = daily.cards + EXCLUDED.cards,
  reviews = daily.reviews + EXCLUDED.reviews,
  correct = daily.correct + EXCLUDED.correct,
  new_count = daily.new_count + EXCLUDED.new_count`;

/** Giới thiệu từ mới: chỉ tính new_count khi thực sự tạo dòng item_state mới. */
const INTRO_SQL = `
WITH ins AS (
  INSERT INTO item_state (item_key, box, due_at) VALUES ($1, 0, now())
  ON CONFLICT (item_key) DO NOTHING
  RETURNING 1
)
INSERT INTO daily (day, cards, new_count) VALUES ($2, 1, (SELECT count(*) FROM ins))
ON CONFLICT (day) DO UPDATE SET
  cards = daily.cards + 1,
  new_count = daily.new_count + EXCLUDED.new_count`;

/**
 * Kết quả ôn tập: cập nhật SRS + ghi log + cộng thống kê ngày trong 1 câu.
 * Các CTE ghi dữ liệu luôn được thực thi đúng 1 lần, kể cả khi câu chính không đọc kết quả của chúng.
 */
const REVIEW_SQL = `
WITH st AS (
  INSERT INTO item_state (item_key, box, due_at, reps, lapses, last_review_at)
  VALUES ($1, $2, $3, $4, $5, now())
  ON CONFLICT (item_key) DO UPDATE SET
    box = EXCLUDED.box, due_at = EXCLUDED.due_at, reps = EXCLUDED.reps,
    lapses = EXCLUDED.lapses, last_review_at = now()
  RETURNING 1
), lg AS (
  INSERT INTO review_logs (item_key, kind, grade, correct, ms) VALUES ($1, $6, $7, $8, $9)
  RETURNING 1
)
INSERT INTO daily (day, cards, reviews, correct, new_count) VALUES ($10, 1, 1, $11, $12)
ON CONFLICT (day) DO UPDATE SET
  cards = daily.cards + 1,
  reviews = daily.reviews + 1,
  correct = daily.correct + EXCLUDED.correct,
  new_count = daily.new_count + EXCLUDED.new_count`;

function bumpDaily(f: { cards?: number; reviews?: number; correct?: number; new_count?: number }) {
  return q(BUMP_DAILY_SQL, [learningDay(), f.cards ?? 0, f.reviews ?? 0, f.correct ?? 0, f.new_count ?? 0]);
}

export async function handleEvent(ev: FeedEvent) {
  switch (ev.type) {
    case "intro":
      await q(INTRO_SQL, [ev.itemKey, learningDay()]);
      return;

    case "review": {
      // Lượt 1: đọc trạng thái hiện tại (PK item_key) để tính lịch ôn trong JS
      const prev = await q1<{ box: number; reps: number; lapses: number }>(
        "SELECT box, reps, lapses FROM item_state WHERE item_key = $1",
        [ev.itemKey],
      );
      const grade: Grade = ev.grade ?? autoGrade(ev.correct, ev.ms);
      const next = schedule(prev ?? { box: 0, reps: 0, lapses: 0 }, grade);
      // Lượt 2: ghi tất cả trong 1 câu
      await q(REVIEW_SQL, [
        ev.itemKey, next.box, next.dueAt, next.reps, next.lapses,
        ev.kind, grade, ev.correct, Math.round(ev.ms),
        learningDay(), ev.correct ? 1 : 0, prev ? 0 : 1,
      ]);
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
