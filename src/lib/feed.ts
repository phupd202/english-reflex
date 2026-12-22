import "server-only";
import { content } from "./content";
import { q, q1 } from "./db";
import { learningDay, startOfLearningDay } from "./srs";
import type { Card, FeedResponse, ItemView, Stats } from "./types";

/**
 * Feed generator: sinh từng lô thẻ khi người dùng lướt.
 * Thứ tự ưu tiên: ôn đến hạn (SRS) → từ mới của ngày (+ quiz ngay sau) → thẻ nhẹ (fun fact, mẩu đọc).
 * Đạt mục tiêu ngày → thẻ cột mốc → chế độ thưởng (chỉ ôn, có giới hạn) → thẻ kết thúc.
 *
 * Hiệu năng: đúng 2 lượt gọi DB / request
 *   Lượt 1 — mọi câu đọc chạy song song (Promise.all)
 *   Lượt 2 — mọi câu ghi chạy song song
 * Index tương ứng: xem SCHEMA trong db.ts và docs/DB-INDEXES.md
 */

const BATCH = 8;
const BONUS_LIMIT = 30;
const DAY_MS = 86_400_000;

interface ItemRow {
  key: string;
  type: ItemView["type"];
  text: string;
  pos: string | null;
  ipa: string | null;
  meaning_vi: string;
  example: string;
  example_vi: string | null;
  topic: string | null;
  cloze: string;
  answer: string;
  distractors: string[];
  box: number | null;
}

function view(r: ItemRow): ItemView {
  return {
    key: r.key, type: r.type, text: r.text, pos: r.pos, ipa: r.ipa,
    meaning_vi: r.meaning_vi, example: r.example, example_vi: r.example_vi, topic: r.topic,
  };
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];
let seq = 0;
const cid = (kind: string, ref: string) => `${kind}:${ref}:${Date.now().toString(36)}${(seq++).toString(36)}`;
const refOf = (id: string) => id.split(":")[1];
const kindOf = (id: string) => id.split(":")[0];

const ITEM_COLS = `i.key, i.type, i.text, i.pos, i.ipa, i.meaning_vi, i.example, i.example_vi, i.topic,
  i.cloze, i.answer, i.distractors`;

// ---------- Thống kê: 1 câu SQL duy nhất ----------

/**
 * Mọi chỉ số của thanh trên cùng trong 1 lượt gọi.
 * $1 = cuối ngày học, $2 = đầu ngày học, $3 = ngày học (date)
 *  - due:     partial index item_state_learned_due_idx (box >= 1) → range due_at, last_review_at
 *  - intro:   item_state_intro_idx → range introduced_at
 *  - learned: partial index item_state_learned_due_idx (index-only count)
 *  - daily:   PK day (equal)
 *  - streak:  partial index daily_goal_day_idx (goal_met) → ORDER BY day DESC
 */
const STATS_SQL = `
SELECT s.new_per_day, s.max_reviews,
  (SELECT count(*) FROM item_state WHERE box >= 1 AND due_at <= $1
     AND (last_review_at IS NULL OR last_review_at < $2)) AS due,
  (SELECT count(*) FROM item_state WHERE introduced_at >= $2) AS intro,
  (SELECT count(*) FROM item_state WHERE box >= 1) AS learned,
  d.cards, d.goal_met,
  (SELECT coalesce(array_agg(x.day::text ORDER BY x.day DESC), '{}')
     FROM (SELECT day FROM daily WHERE goal_met ORDER BY day DESC LIMIT 400) x) AS goal_days
FROM settings s
LEFT JOIN daily d ON d.day = $3::date
WHERE s.id = 1`;

interface StatsRow {
  new_per_day: number;
  max_reviews: number;
  due: string;
  intro: string;
  learned: string;
  cards: number | null;
  goal_met: boolean | null;
  goal_days: string[];
}

export async function getStats(now = new Date()): Promise<Stats> {
  const dayStart = startOfLearningDay(now);
  const day = learningDay(now);
  const r = await q1<StatsRow>(STATS_SQL, [new Date(dayStart.getTime() + DAY_MS), dayStart, day]);
  return {
    day,
    dueLeft: Math.min(Number(r?.due ?? 0), r?.max_reviews ?? 20),
    newToday: Number(r?.intro ?? 0),
    newPerDay: r?.new_per_day ?? 5,
    cardsToday: r?.cards ?? 0,
    goalMet: r?.goal_met ?? false,
    streak: streakFrom(r?.goal_days ?? [], day),
    learned: Number(r?.learned ?? 0),
  };
}

/** Số ngày liên tiếp đạt mục tiêu; hôm nay chưa xong thì vẫn tính tới hôm qua. */
export function streakFrom(goalDays: string[], today: string): number {
  const days = new Set(goalDays.map((d) => String(d).slice(0, 10)));
  let streak = 0;
  const d = new Date(today + "T00:00:00Z");
  if (!days.has(today)) d.setUTCDate(d.getUTCDate() - 1);
  while (days.has(d.toISOString().slice(0, 10))) {
    streak++;
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return streak;
}

// ---------- Các câu đọc của feed ----------

/**
 * Thẻ đến hạn. item_state_due_idx (due_at): range + ORDER BY trên cùng 1 cột → đọc index theo thứ tự, dừng ở LIMIT.
 * JOIN items qua PK key.
 */
const DUE_SQL = `
SELECT ${ITEM_COLS}, s.box
FROM item_state s
JOIN items i ON i.key = s.item_key
WHERE s.due_at <= $1
  AND s.item_key <> ALL($2::text[])
  AND (s.box = 0 OR s.last_review_at IS NULL OR s.last_review_at < $3 OR s.due_at <= $4)
ORDER BY s.due_at
LIMIT 8`;

/** Từ mới: items_ord_idx (ORDER BY ord) + anti-join NOT EXISTS qua PK item_state.item_key. */
const FRESH_SQL = `
SELECT ${ITEM_COLS}, NULL::int AS box
FROM items i
WHERE NOT EXISTS (SELECT 1 FROM item_state s WHERE s.item_key = i.key)
  AND i.key <> ALL($1::text[])
ORDER BY i.ord
LIMIT 2`;

/**
 * Mục đã học, chọn ngẫu nhiên (cho thẻ ghép cặp + chế độ thưởng).
 * box >= 1 dùng partial index; ORDER BY random() không thể dùng index — chấp nhận vì bảng nhỏ (≤ vài trăm dòng).
 */
const LEARNED_SQL = `
SELECT ${ITEM_COLS}, s.box
FROM item_state s
JOIN items i ON i.key = s.item_key
WHERE s.box >= 1
  AND s.item_key <> ALL($1::text[])
ORDER BY random()
LIMIT 9`;

/** Bài đọc chưa đọc: partial index passages_unread_idx (read_at IS NULL) → ORDER BY shown, ord. */
const PASSAGE_SQL = `
SELECT key, title, topic, body, glossary
FROM passages
WHERE read_at IS NULL
  AND day <= GREATEST(1, CEIL(
        (SELECT count(*) FROM item_state WHERE box >= 1)::numeric
        / (SELECT new_per_day FROM settings WHERE id = 1)))
ORDER BY shown, ord
LIMIT 1`;

/** Fun fact ít hiện nhất: facts_shown_idx (shown), random() chỉ để phá hoà. */
const FACT_SQL = `
SELECT key, topic, body, body_vi
FROM facts
WHERE key <> ALL($1::text[])
ORDER BY shown, random()
LIMIT 1`;

/** Toàn bộ mục đã lưu (bảng rất nhỏ, PK kind+ref) → tra trong bộ nhớ. */
const SAVED_SQL = `SELECT kind, ref FROM saved`;

type PassageRow = { key: string; title: string; topic: string; body: string; glossary: Record<string, string> };
type FactRow = { key: string; topic: string; body: string; body_vi: string };

export async function buildFeed(seenIds: string[]): Promise<FeedResponse> {
  const now = new Date();
  const dayStart = startOfLearningDay(now);
  const dayEnd = new Date(dayStart.getTime() + DAY_MS);

  const lightKinds = ["fact", "snippet", "milestone", "end"];
  const seenItems = [...new Set(seenIds.filter((id) => !lightKinds.includes(kindOf(id))).map(refOf))];
  const seenFacts = seenIds.filter((id) => kindOf(id) === "fact").map(refOf);
  const seenSnip = seenIds.some((id) => kindOf(id) === "snippet");
  const seenKinds = seenIds.map(kindOf);

  // ===== Lượt 1: mọi câu đọc chạy song song =====
  const [stats, due, fresh, learned, savedRows, passage, fact] = await Promise.all([
    getStats(now),
    q<ItemRow>(DUE_SQL, [dayEnd, seenItems, dayStart, now]),
    q<ItemRow>(FRESH_SQL, [seenItems]),
    q<ItemRow>(LEARNED_SQL, [seenItems]),
    q<{ kind: string; ref: string }>(SAVED_SQL),
    seenSnip ? Promise.resolve(undefined) : q1<PassageRow>(PASSAGE_SQL),
    q1<FactRow>(FACT_SQL, [seenFacts]),
  ]);
  const saved = new Set(savedRows.map((r) => `${r.kind}:${r.ref}`));
  const writes: Promise<unknown>[] = [];
  let usedPassage = false;
  let usedFact = false;

  // Chọn 1 thẻ nhẹ: ưu tiên mẩu đọc (tối đa 1 / buổi), sau đó là fun fact
  const takeLight = (): Card | null => {
    if (passage && !usedPassage) {
      usedPassage = true;
      writes.push(q("UPDATE passages SET shown = shown + 1 WHERE key = $1", [passage.key]));
      return {
        id: cid("snippet", passage.key), kind: "snippet", key: passage.key, title: passage.title, topic: passage.topic,
        excerpt: passage.body.split(/\n\s*\n/)[0], glossary: passage.glossary, saved: saved.has(`passage:${passage.key}`),
      };
    }
    if (fact && !usedFact) {
      usedFact = true;
      writes.push(q("UPDATE facts SET shown = shown + 1, last_shown = now() WHERE key = $1", [fact.key]));
      return { id: cid("fact", fact.key), kind: "fact", ...fact, saved: saved.has(`fact:${fact.key}`) };
    }
    return null;
  };

  // Giới hạn từ mới theo ngày (trừ những thẻ "mới" đã lướt qua mà chưa bấm)
  const newSeenNotIntro = seenIds.filter((id) => kindOf(id) === "new").length;
  const remainingNew = Math.max(0, stats.newPerDay - Math.max(stats.newToday, newSeenNotIntro));
  const freshUse = fresh.slice(0, Math.min(2, remainingNew));
  const dueUse = due.slice(0, 5);

  const cards: Card[] = [];
  const reviewCards = dueUse.map((r) => reviewCard(r));
  const newCards: Card[] = freshUse.map((r) => ({
    id: cid("new", r.key), kind: "new", item: view(r), saved: saved.has(`item:${r.key}`),
  }));
  const followUps = freshUse.map((r) => choiceCard(r));

  // Trộn nhịp: mới → ôn → ôn → quiz của từ mới → ...
  const maxLen = Math.max(newCards.length, Math.ceil(reviewCards.length / 2));
  for (let i = 0; i < maxLen; i++) {
    if (newCards[i]) cards.push(newCards[i]);
    if (reviewCards[i * 2]) cards.push(reviewCards[i * 2]);
    if (reviewCards[i * 2 + 1]) cards.push(reviewCards[i * 2 + 1]);
    if (followUps[i]) cards.push(followUps[i]);
  }

  const learningDone = dueUse.length === 0 && freshUse.length === 0;

  if (!learningDone) {
    const light = takeLight();
    if (light) cards.splice(Math.min(cards.length, 3), 0, light);
    if (Math.random() < 0.35) {
      const m = matchCard(learned.slice(0, 4));
      if (m) cards.push(m);
    }
    await Promise.all(writes); // ===== Lượt 2: ghi song song =====
    return { cards: cards.slice(0, BATCH + 2), stats, done: false };
  }

  // Đã xong mục tiêu ngày → thẻ cột mốc (1 lần / buổi)
  if (!seenKinds.includes("milestone")) {
    const firstTime = !stats.goalMet;
    const milestone = q1<{ cards: number; correct: number }>(
      `INSERT INTO daily (day, goal_met) VALUES ($1, true)
       ON CONFLICT (day) DO UPDATE SET goal_met = true
       RETURNING cards, correct`,
      [stats.day],
    );
    writes.push(milestone);
    const d = await milestone;
    const streak = firstTime ? stats.streak + 1 : stats.streak;
    if (firstTime || seenIds.length > 0) {
      cards.push({ id: cid("milestone", stats.day), kind: "milestone", streak, cards: d?.cards ?? 0, correct: d?.correct ?? 0 });
    }
    stats.goalMet = true;
    stats.streak = streak;
  }

  // Chế độ thưởng: ôn ngẫu nhiên mục đã học, giới hạn mềm
  const mIdx = seenKinds.lastIndexOf("milestone");
  const bonusSeen = mIdx >= 0 ? seenIds.length - mIdx - 1 : seenIds.length;
  if (bonusSeen >= BONUS_LIMIT || learned.length === 0) {
    if (learned.length === 0) {
      const light = takeLight();
      if (light) cards.push(light);
    }
    cards.push({ id: cid("end", "x"), kind: "end" });
    await Promise.all(writes);
    return { cards, stats, done: true };
  }
  for (const r of learned.slice(0, 5)) cards.push(reviewCard(r, true));
  const light = takeLight();
  if (light) cards.splice(2, 0, light);
  await Promise.all(writes);
  return { cards, stats, done: false };
}

// ---------- Các loại thẻ (đáp án nhiễu lấy từ nội dung trong bộ nhớ, không hỏi DB) ----------

function others(field: "text" | "meaning_vi", type: string, exclude: string, n: number) {
  const items = content().items;
  const same = shuffle(items.filter((x) => x.type === type && x[field] !== exclude).map((x) => x[field]));
  const rest = shuffle(items.filter((x) => x.type !== type && x[field] !== exclude).map((x) => x[field]));
  return [...new Set([...same, ...rest])].slice(0, n);
}

function choiceCard(r: ItemRow): Card {
  const options = shuffle([r.meaning_vi, ...others("meaning_vi", r.type, r.meaning_vi, 3)]);
  return { id: cid("choice", r.key), kind: "choice", item: view(r), options, answer: r.meaning_vi };
}

function reviewCard(r: ItemRow, bonus = false): Card {
  const box = r.box ?? 0;
  const v = view(r);
  const kinds: Card["kind"][] = [];
  if (box <= 1) kinds.push("choice", "flip", "listen");
  if (box >= 1) kinds.push("cloze", "cloze");
  if (box >= 2) {
    kinds.push("listen");
    if (/^[a-zA-Z]{3,11}$/.test(r.text)) kinds.push("scramble", "scramble");
    const words = r.example.split(/\s+/);
    if (words.length >= 4 && words.length <= 12) kinds.push("sentence");
  }
  if (bonus) kinds.push("flip");

  switch (pick(kinds)) {
    case "flip":
      return { id: cid("flip", r.key), kind: "flip", item: v };
    case "listen": {
      const options = shuffle([r.text, ...others("text", r.type, r.text, 3)]);
      return { id: cid("listen", r.key), kind: "listen", item: v, options, answer: r.text };
    }
    case "cloze": {
      const opts = shuffle([r.answer, ...shuffle(r.distractors).slice(0, 3)]);
      return { id: cid("cloze", r.key), kind: "cloze", item: v, sentence: r.cloze, options: opts, answer: r.answer };
    }
    case "scramble":
      return { id: cid("scramble", r.key), kind: "scramble", item: v, answer: r.text.toLowerCase() };
    case "sentence": {
      const answer = r.example.trim();
      return { id: cid("sentence", r.key), kind: "sentence", item: v, answer, pieces: shuffle(answer.split(/\s+/)) };
    }
    default:
      return choiceCard(r);
  }
}

function matchCard(rows: ItemRow[]): Card | null {
  if (rows.length < 4) return null;
  return {
    id: cid("match", rows.map((r) => r.key).join("+")),
    kind: "match",
    pairs: rows.map((r) => ({ key: r.key, text: r.text, meaning: r.meaning_vi })),
  };
}
