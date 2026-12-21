import "server-only";
import { q, q1 } from "./db";
import { learningDay, startOfLearningDay } from "./srs";
import type { Card, FeedResponse, ItemView, Stats } from "./types";

/**
 * Feed generator: sinh từng lô thẻ khi người dùng lướt.
 * Thứ tự ưu tiên: ôn đến hạn (SRS) → từ mới của ngày (+ quiz ngay sau) → thẻ nhẹ (fun fact, mẩu đọc).
 * Đạt mục tiêu ngày → thẻ cột mốc → chế độ thưởng (chỉ ôn, có giới hạn) → thẻ kết thúc.
 */

const BATCH = 8;
const BONUS_LIMIT = 30;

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
  i.cloze, i.answer, i.distractors, s.box`;

export async function getStats(): Promise<Stats> {
  const now = new Date();
  const dayStart = startOfLearningDay(now);
  const day = learningDay(now);
  const [settings, due, intro, daily, learned, streak] = await Promise.all([
    q1<{ new_per_day: number; max_reviews: number }>("SELECT new_per_day, max_reviews FROM settings WHERE id = 1"),
    q1<{ n: string }>(
      `SELECT count(*) AS n FROM item_state WHERE box >= 1 AND due_at <= $1
       AND (last_review_at IS NULL OR last_review_at < $2)`,
      [new Date(dayStart.getTime() + 86_400_000), dayStart],
    ),
    q1<{ n: string }>("SELECT count(*) AS n FROM item_state WHERE introduced_at >= $1", [dayStart]),
    q1<{ cards: number; goal_met: boolean }>("SELECT cards, goal_met FROM daily WHERE day = $1", [day]),
    q1<{ n: string }>("SELECT count(*) AS n FROM item_state WHERE box >= 1"),
    computeStreak(day),
  ]);
  return {
    day,
    dueLeft: Math.min(Number(due?.n ?? 0), settings?.max_reviews ?? 20),
    newToday: Number(intro?.n ?? 0),
    newPerDay: settings?.new_per_day ?? 5,
    cardsToday: daily?.cards ?? 0,
    goalMet: daily?.goal_met ?? false,
    streak,
    learned: Number(learned?.n ?? 0),
  };
}

export async function computeStreak(today: string): Promise<number> {
  const rows = await q<{ day: string | Date }>(
    "SELECT day FROM daily WHERE goal_met = true ORDER BY day DESC LIMIT 400",
  );
  const days = new Set(rows.map((r) => (r.day instanceof Date ? r.day.toISOString() : String(r.day)).slice(0, 10)));
  let streak = 0;
  const d = new Date(today + "T00:00:00Z");
  // Hôm nay chưa xong thì vẫn tính streak tới hôm qua
  if (!days.has(today)) d.setUTCDate(d.getUTCDate() - 1);
  while (days.has(d.toISOString().slice(0, 10))) {
    streak++;
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return streak;
}

export async function buildFeed(seenIds: string[]): Promise<FeedResponse> {
  const now = new Date();
  const dayStart = startOfLearningDay(now);
  const dayEnd = new Date(dayStart.getTime() + 86_400_000);
  const stats = await getStats();

  const seenRefs = new Set(seenIds.filter((id) => !["fact", "snippet", "milestone", "end"].includes(kindOf(id))).map(refOf));
  const seenKinds = seenIds.map(kindOf);
  const seenItems = [...seenRefs];

  const cards: Card[] = [];

  // 1) Ôn đến hạn (chưa xuất hiện trong buổi lướt này)
  const due = await q<ItemRow>(
    `SELECT ${ITEM_COLS} FROM items i JOIN item_state s ON s.item_key = i.key
     WHERE s.due_at <= $1 AND NOT (i.key = ANY($2::text[]))
       AND (s.box = 0 OR s.last_review_at IS NULL OR s.last_review_at < $3 OR s.due_at <= $4)
     ORDER BY s.due_at ASC LIMIT $5`,
    [dayEnd, seenItems, dayStart, now, Math.max(0, Math.min(5, stats.dueLeft + 3))],
  );

  // 2) Từ mới (giới hạn theo ngày, trừ những thẻ "mới" đã lướt qua mà chưa bấm)
  const newSeenNotIntro = seenIds.filter((id) => kindOf(id) === "new").length;
  const remainingNew = Math.max(0, stats.newPerDay - Math.max(stats.newToday, newSeenNotIntro));
  const fresh = remainingNew
    ? await q<ItemRow>(
        `SELECT ${ITEM_COLS} FROM items i LEFT JOIN item_state s ON s.item_key = i.key
         WHERE s.item_key IS NULL AND NOT (i.key = ANY($1::text[]))
         ORDER BY i.ord ASC LIMIT $2`,
        [seenItems, Math.min(remainingNew, 2)],
      )
    : [];

  const pool = await distractorPool();
  const reviewCards = due.map((r) => reviewCard(r, pool));
  const newCards: Card[] = [];
  for (const r of fresh) {
    const saved = !!(await q1("SELECT 1 FROM saved WHERE kind='item' AND ref=$1", [r.key]));
    newCards.push({ id: cid("new", r.key), kind: "new", item: view(r), saved });
  }

  // Trộn nhịp: mới → ôn → ôn → quiz của từ mới → ...
  const followUps = fresh.map((r) => choiceCard(r, pool));
  const queue: Card[] = [];
  const maxLen = Math.max(newCards.length, reviewCards.length);
  for (let i = 0; i < maxLen; i++) {
    if (newCards[i]) queue.push(newCards[i]);
    if (reviewCards[i * 2]) queue.push(reviewCards[i * 2]);
    if (reviewCards[i * 2 + 1]) queue.push(reviewCards[i * 2 + 1]);
    if (followUps[i]) queue.push(followUps[i]);
  }
  for (let i = maxLen * 2; i < reviewCards.length; i++) queue.push(reviewCards[i]);
  cards.push(...queue);

  const learningDone = due.length === 0 && fresh.length === 0;

  if (!learningDone) {
    // Thẻ nhẹ chen giữa
    const light = await lightCard(seenIds, stats);
    if (light) cards.splice(Math.min(cards.length, 3), 0, light);
    if (Math.random() < 0.35) {
      const m = await matchCard(seenItems);
      if (m) cards.push(m);
    }
    return { cards: cards.slice(0, BATCH + 2), stats, done: false };
  }

  // 3) Đã xong mục tiêu ngày
  if (!seenKinds.includes("milestone")) {
    const day = stats.day;
    await q(
      `INSERT INTO daily (day, goal_met) VALUES ($1, true)
       ON CONFLICT (day) DO UPDATE SET goal_met = true`,
      [day],
    );
    const d = await q1<{ cards: number; reviews: number; correct: number }>(
      "SELECT cards, reviews, correct FROM daily WHERE day = $1", [day]);
    const streak = await computeStreak(day);
    const firstTime = !stats.goalMet;
    if (firstTime || seenIds.length > 0) {
      cards.push({ id: cid("milestone", day), kind: "milestone", streak, cards: d?.cards ?? 0, correct: d?.correct ?? 0 });
    }
    stats.goalMet = true;
    stats.streak = streak;
  }

  // 4) Chế độ thưởng: ôn ngẫu nhiên mục đã học, giới hạn mềm
  const mIdx = seenKinds.lastIndexOf("milestone");
  const bonusSeen = mIdx >= 0 ? seenIds.length - mIdx - 1 : seenIds.length;
  if (bonusSeen >= BONUS_LIMIT) {
    cards.push({ id: cid("end", "x"), kind: "end" });
    return { cards, stats, done: true };
  }
  const learned = await q<ItemRow>(
    `SELECT ${ITEM_COLS} FROM items i JOIN item_state s ON s.item_key = i.key
     WHERE s.box >= 1 AND NOT (i.key = ANY($1::text[])) ORDER BY random() LIMIT 5`,
    [seenItems],
  );
  if (learned.length === 0) {
    const light = await lightCard(seenIds, stats);
    if (light) cards.push(light);
    cards.push({ id: cid("end", "x"), kind: "end" });
    return { cards, stats, done: true };
  }
  for (const r of learned) cards.push(reviewCard(r, pool, true));
  const light = await lightCard(seenIds, stats);
  if (light) cards.splice(2, 0, light);
  return { cards, stats, done: false };
}

// ---------- Các loại thẻ ----------

interface Pool {
  meanings: { type: string; v: string }[];
  texts: { type: string; v: string }[];
}

async function distractorPool(): Promise<Pool> {
  const rows = await q<{ type: string; text: string; meaning_vi: string }>(
    "SELECT type, text, meaning_vi FROM items",
  );
  return {
    meanings: rows.map((r) => ({ type: r.type, v: r.meaning_vi })),
    texts: rows.map((r) => ({ type: r.type, v: r.text })),
  };
}

function others(list: { type: string; v: string }[], type: string, exclude: string, n: number) {
  const same = shuffle(list.filter((x) => x.type === type && x.v !== exclude).map((x) => x.v));
  const rest = shuffle(list.filter((x) => x.type !== type && x.v !== exclude).map((x) => x.v));
  return [...new Set([...same, ...rest])].slice(0, n);
}

function choiceCard(r: ItemRow, pool: Pool): Card {
  const options = shuffle([r.meaning_vi, ...others(pool.meanings, r.type, r.meaning_vi, 3)]);
  return { id: cid("choice", r.key), kind: "choice", item: view(r), options, answer: r.meaning_vi };
}

function reviewCard(r: ItemRow, pool: Pool, bonus = false): Card {
  const box = r.box ?? 0;
  const v = view(r);
  const kinds: Card["kind"][] = [];
  if (box <= 1) kinds.push("choice", "flip", "listen");
  if (box >= 1) kinds.push("cloze", "cloze");
  if (box >= 2) {
    kinds.push("listen");
    const single = /^[a-zA-Z]{3,11}$/.test(r.text);
    if (single) kinds.push("scramble", "scramble");
    const words = r.example.split(/\s+/);
    if (words.length >= 4 && words.length <= 12) kinds.push("sentence");
  }
  if (bonus) kinds.push("flip");
  const kind = pick(kinds);

  switch (kind) {
    case "flip":
      return { id: cid("flip", r.key), kind: "flip", item: v };
    case "listen": {
      const options = shuffle([r.text, ...others(pool.texts, r.type, r.text, 3)]);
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
      return choiceCard(r, pool);
  }
}

async function matchCard(seenItems: string[]): Promise<Card | null> {
  const rows = await q<{ key: string; text: string; meaning_vi: string }>(
    `SELECT i.key, i.text, i.meaning_vi FROM items i JOIN item_state s ON s.item_key = i.key
     WHERE s.box >= 1 AND NOT (i.key = ANY($1::text[])) ORDER BY random() LIMIT 4`,
    [seenItems],
  );
  if (rows.length < 4) return null;
  return {
    id: cid("match", rows.map((r) => r.key).join("+")),
    kind: "match",
    pairs: rows.map((r) => ({ key: r.key, text: r.text, meaning: r.meaning_vi })),
  };
}

async function lightCard(seenIds: string[], stats: Stats): Promise<Card | null> {
  const seenFacts = seenIds.filter((id) => kindOf(id) === "fact").map(refOf);
  const seenSnips = seenIds.filter((id) => kindOf(id) === "snippet").map(refOf);
  // Mỗi buổi tối đa 1 mẩu đọc mới, còn lại là fun fact
  if (seenSnips.length === 0) {
    const dayIdx = Math.max(1, stats.learned > 0 ? Math.ceil(stats.learned / stats.newPerDay) : 1);
    const p = await q1<{ key: string; title: string; topic: string; body: string; glossary: Record<string, string> }>(
      `SELECT key, title, topic, body, glossary FROM passages
       WHERE day <= $1 AND read_at IS NULL ORDER BY shown ASC, ord ASC LIMIT 1`,
      [dayIdx],
    );
    if (p) {
      await q("UPDATE passages SET shown = shown + 1 WHERE key = $1", [p.key]);
      const saved = !!(await q1("SELECT 1 FROM saved WHERE kind='passage' AND ref=$1", [p.key]));
      const firstPara = p.body.split(/\n\s*\n/)[0];
      return {
        id: cid("snippet", p.key), kind: "snippet", key: p.key, title: p.title, topic: p.topic,
        excerpt: firstPara, glossary: p.glossary, saved,
      };
    }
  }
  const f = await q1<{ key: string; topic: string; body: string; body_vi: string }>(
    `SELECT key, topic, body, body_vi FROM facts WHERE NOT (key = ANY($1::text[]))
     ORDER BY shown ASC, random() LIMIT 1`,
    [seenFacts],
  );
  if (!f) return null;
  await q("UPDATE facts SET shown = shown + 1, last_shown = now() WHERE key = $1", [f.key]);
  const saved = !!(await q1("SELECT 1 FROM saved WHERE kind='fact' AND ref=$1", [f.key]));
  return { id: cid("fact", f.key), kind: "fact", ...f, saved };
}
