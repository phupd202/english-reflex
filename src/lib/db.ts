import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { syncContent } from "./content";

/**
 * Tầng DB tối giản: 1 hàm `q(sql, params)` chạy được trên
 *  - Neon Postgres (production, khi có DATABASE_URL)
 *  - PGlite (Postgres nhúng bằng WASM, khi chạy local không có DATABASE_URL)
 */
type Row = Record<string, any>;
type Runner = (text: string, params?: unknown[]) => Promise<Row[]>;

/** Tăng số này mỗi khi sửa SCHEMA (thêm bảng/cột/index) → lần khởi động sau tự áp dụng. */
const SCHEMA_VERSION = 2;

/*
 * Nguyên tắc index (xem docs/DB-INDEXES.md):
 *  1. Cột so sánh "=" luôn đứng đầu (thứ tự điều kiện trong WHERE không quan trọng, thứ tự cột trong index mới quan trọng)
 *  2. Sort (S) vs Range (R): R kém selective + LIMIT nhỏ → E, S, R (ESR, đọc theo thứ tự rồi dừng sớm);
 *     R rất selective hoặc không LIMIT → E, R, S. Cột sort trùng cột range → index 1 cột là đủ
 *  3. Index trên cột JOIN và ORDER BY
 *  4. Điều kiện cố định, ít giá trị (box >= 1, read_at IS NULL, goal_met) → partial index (WHERE ...)
 */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS items (
  key TEXT PRIMARY KEY,
  ord INT NOT NULL,
  day INT NOT NULL,
  type TEXT NOT NULL,
  text TEXT NOT NULL,
  pos TEXT,
  ipa TEXT,
  meaning_vi TEXT NOT NULL,
  meaning_en TEXT,
  example TEXT NOT NULL,
  example_vi TEXT,
  cloze TEXT NOT NULL,
  answer TEXT NOT NULL,
  distractors JSONB NOT NULL,
  topic TEXT
);
-- Từ mới: ORDER BY ord LIMIT n (anti-join với item_state qua PK item_key)
CREATE INDEX IF NOT EXISTS items_ord_idx ON items (ord);

CREATE TABLE IF NOT EXISTS item_state (
  item_key TEXT PRIMARY KEY REFERENCES items(key) ON DELETE CASCADE,
  box INT NOT NULL DEFAULT 0,
  due_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reps INT NOT NULL DEFAULT 0,
  lapses INT NOT NULL DEFAULT 0,
  introduced_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_review_at TIMESTAMPTZ
);
-- Thẻ đến hạn: WHERE due_at <= $ (range) ORDER BY due_at (sort) → 1 cột vừa lọc vừa sắp xếp
CREATE INDEX IF NOT EXISTS item_state_due_idx ON item_state (due_at);
-- Đếm thẻ ôn đến hạn / đã thuộc: box >= 1 cố định → partial; range due_at; last_review_at kèm theo để index-only scan
CREATE INDEX IF NOT EXISTS item_state_learned_due_idx ON item_state (due_at, last_review_at) WHERE box >= 1;
-- Từ mới đã giới thiệu hôm nay: range ngày giờ
CREATE INDEX IF NOT EXISTS item_state_intro_idx ON item_state (introduced_at);

CREATE TABLE IF NOT EXISTS review_logs (
  id SERIAL PRIMARY KEY,
  item_key TEXT NOT NULL,
  kind TEXT NOT NULL,
  grade INT NOT NULL,
  correct BOOLEAN NOT NULL,
  ms INT,
  at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Độ chính xác 7 ngày: range at
CREATE INDEX IF NOT EXISTS review_logs_at_idx ON review_logs (at);
-- Tốc độ phản xạ: correct = true (equal) → at (range)
CREATE INDEX IF NOT EXISTS review_logs_correct_at_idx ON review_logs (correct, at);
-- Lịch sử theo từng mục: item_key (equal) → at (sort)
CREATE INDEX IF NOT EXISTS review_logs_item_at_idx ON review_logs (item_key, at);

CREATE TABLE IF NOT EXISTS facts (
  key TEXT PRIMARY KEY,
  topic TEXT,
  body TEXT NOT NULL,
  body_vi TEXT,
  shown INT NOT NULL DEFAULT 0,
  last_shown TIMESTAMPTZ
);
-- Fun fact ít hiện nhất: ORDER BY shown
CREATE INDEX IF NOT EXISTS facts_shown_idx ON facts (shown);

CREATE TABLE IF NOT EXISTS passages (
  key TEXT PRIMARY KEY,
  ord INT NOT NULL,
  day INT NOT NULL,
  title TEXT NOT NULL,
  topic TEXT,
  body TEXT NOT NULL,
  glossary JSONB NOT NULL,
  shown INT NOT NULL DEFAULT 0,
  read_at TIMESTAMPTZ
);
-- Bài chưa đọc: read_at IS NULL cố định → partial; ESR: sort (shown, ord) trong index, range day <= $ kém selective + LIMIT 1 → lọc khi đọc, dừng sớm
CREATE INDEX IF NOT EXISTS passages_unread_idx ON passages (shown, ord) WHERE read_at IS NULL;

CREATE TABLE IF NOT EXISTS saved (
  kind TEXT NOT NULL,
  ref TEXT NOT NULL,
  saved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, ref)
);
-- Trang Đã lưu: kind = $ (equal) → ORDER BY saved_at DESC (sort cuối)
CREATE INDEX IF NOT EXISTS saved_kind_time_idx ON saved (kind, saved_at DESC);

CREATE TABLE IF NOT EXISTS daily (
  day DATE PRIMARY KEY,
  cards INT NOT NULL DEFAULT 0,
  reviews INT NOT NULL DEFAULT 0,
  correct INT NOT NULL DEFAULT 0,
  new_count INT NOT NULL DEFAULT 0,
  goal_met BOOLEAN NOT NULL DEFAULT false
);
-- Streak: goal_met = true cố định → partial; ORDER BY day DESC (sort)
CREATE INDEX IF NOT EXISTS daily_goal_day_idx ON daily (day DESC) WHERE goal_met;

CREATE TABLE IF NOT EXISTS settings (
  id INT PRIMARY KEY DEFAULT 1,
  new_per_day INT NOT NULL DEFAULT 5,
  max_reviews INT NOT NULL DEFAULT 20,
  reminder_hour INT NOT NULL DEFAULT 20,
  content_hash TEXT
);
ALTER TABLE settings ADD COLUMN IF NOT EXISTS schema_version INT NOT NULL DEFAULT 0;
INSERT INTO settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS push_subs (
  endpoint TEXT PRIMARY KEY,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
`;

const g = globalThis as unknown as { __erDb?: Promise<Runner> };

async function createRunner(): Promise<Runner> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { neon } = await import("@neondatabase/serverless");
    const sql = neon(url);
    return async (text, params = []) => (await sql.query(text, params as any[])) as Row[];
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { mkdirSync } = await import("node:fs");
  mkdirSync("./.data", { recursive: true });
  const pg = new PGlite("./.data/pglite");
  await pg.waitReady;
  return async (text, params = []) => (await pg.query<Row>(text, params as any[])).rows;
}

/**
 * Khởi động: bình thường chỉ 1 lượt gọi DB (đọc settings).
 * Chỉ chạy lại SCHEMA khi DB mới hoặc SCHEMA_VERSION tăng; chỉ đồng bộ nội dung khi hash đổi.
 */
async function init(): Promise<Runner> {
  const run = await createRunner();
  let s: Row | undefined;
  try {
    [s] = await run("SELECT content_hash, schema_version FROM settings WHERE id = 1");
  } catch {
    s = undefined; // DB trống hoặc thiếu cột → tạo schema
  }
  if (!s || Number(s.schema_version) < SCHEMA_VERSION) {
    // Neon HTTP chỉ chạy 1 câu lệnh mỗi lần → tách theo dấu ;
    const stmts = SCHEMA.replace(/^\s*--.*$/gm, "").split(";").map((x) => x.trim()).filter(Boolean);
    for (const stmt of stmts) await run(stmt);
    await run("UPDATE settings SET schema_version = $1 WHERE id = 1", [SCHEMA_VERSION]);
    [s] = await run("SELECT content_hash, schema_version FROM settings WHERE id = 1");
  }
  await syncContent(run, s?.content_hash ?? null);
  return run;
}

// ---------- Đo thời gian truy vấn (Server-Timing) ----------
interface TimingStore {
  t0: number;
  queries: { sql: string; ms: number; start: number }[];
}
const timingStore = new AsyncLocalStorage<TimingStore>();

/** Chạy `fn` và trả kèm header Server-Timing: số câu SQL, tổng thời gian SQL, tổng thời gian xử lý. */
export async function withTiming(fn: () => Promise<Response>): Promise<Response> {
  const store: TimingStore = { t0: performance.now(), queries: [] };
  const res = await timingStore.run(store, fn);
  const total = performance.now() - store.t0;
  const dbSum = store.queries.reduce((a, b) => a + b.ms, 0);
  // Thời gian thực sự chờ DB (các câu song song tính 1 lần)
  const wall = mergeIntervals(store.queries.map((x) => [x.start, x.start + x.ms] as [number, number]));
  res.headers.set(
    "Server-Timing",
    [
      `db;desc="${store.queries.length} queries (wall)";dur=${wall.toFixed(1)}`,
      `dbsum;desc="sum of query time";dur=${dbSum.toFixed(1)}`,
      `app;desc="handler total";dur=${total.toFixed(1)}`,
    ].join(", "),
  );
  return res;
}

function mergeIntervals(iv: [number, number][]) {
  iv.sort((a, b) => a[0] - b[0]);
  let sum = 0;
  let cur: [number, number] | null = null;
  for (const [s, e] of iv) {
    if (!cur || s > cur[1]) {
      if (cur) sum += cur[1] - cur[0];
      cur = [s, e];
    } else cur[1] = Math.max(cur[1], e);
  }
  if (cur) sum += cur[1] - cur[0];
  return sum;
}

export async function q<T extends Row = Row>(text: string, params?: unknown[]): Promise<T[]> {
  if (!g.__erDb) {
    g.__erDb = init().catch((e) => {
      g.__erDb = undefined;
      throw e;
    });
  }
  const run = await g.__erDb;
  const store = timingStore.getStore();
  const t0 = performance.now();
  const rows = (await run(text, params)) as T[];
  if (store) store.queries.push({ sql: text.slice(0, 60), ms: performance.now() - t0, start: t0 - store.t0 });
  return rows;
}

export async function q1<T extends Row = Row>(text: string, params?: unknown[]): Promise<T | undefined> {
  return (await q<T>(text, params))[0];
}

export type { Runner };
