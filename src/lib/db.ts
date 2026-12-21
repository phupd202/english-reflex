import "server-only";
import { syncContent } from "./content";

/**
 * Tầng DB tối giản: 1 hàm `q(sql, params)` chạy được trên
 *  - Neon Postgres (production, khi có DATABASE_URL)
 *  - PGlite (Postgres nhúng bằng WASM, khi chạy local không có DATABASE_URL)
 */
type Row = Record<string, any>;
type Runner = (text: string, params?: unknown[]) => Promise<Row[]>;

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
CREATE TABLE IF NOT EXISTS item_state (
  item_key TEXT PRIMARY KEY REFERENCES items(key) ON DELETE CASCADE,
  box INT NOT NULL DEFAULT 0,
  due_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reps INT NOT NULL DEFAULT 0,
  lapses INT NOT NULL DEFAULT 0,
  introduced_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_review_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS review_logs (
  id SERIAL PRIMARY KEY,
  item_key TEXT NOT NULL,
  kind TEXT NOT NULL,
  grade INT NOT NULL,
  correct BOOLEAN NOT NULL,
  ms INT,
  at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS facts (
  key TEXT PRIMARY KEY,
  topic TEXT,
  body TEXT NOT NULL,
  body_vi TEXT,
  shown INT NOT NULL DEFAULT 0,
  last_shown TIMESTAMPTZ
);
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
CREATE TABLE IF NOT EXISTS saved (
  kind TEXT NOT NULL,
  ref TEXT NOT NULL,
  saved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, ref)
);
CREATE TABLE IF NOT EXISTS daily (
  day DATE PRIMARY KEY,
  cards INT NOT NULL DEFAULT 0,
  reviews INT NOT NULL DEFAULT 0,
  correct INT NOT NULL DEFAULT 0,
  new_count INT NOT NULL DEFAULT 0,
  goal_met BOOLEAN NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS settings (
  id INT PRIMARY KEY DEFAULT 1,
  new_per_day INT NOT NULL DEFAULT 5,
  max_reviews INT NOT NULL DEFAULT 20,
  reminder_hour INT NOT NULL DEFAULT 20,
  content_hash TEXT
);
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

async function init(): Promise<Runner> {
  const run = await createRunner();
  // Neon HTTP chỉ chạy 1 câu lệnh mỗi lần → tách theo dấu ;
  for (const stmt of SCHEMA.split(";").map((s) => s.trim()).filter(Boolean)) {
    await run(stmt);
  }
  await syncContent(run);
  return run;
}

export async function q<T extends Row = Row>(text: string, params?: unknown[]): Promise<T[]> {
  if (!g.__erDb) {
    g.__erDb = init().catch((e) => {
      g.__erDb = undefined;
      throw e;
    });
  }
  const run = await g.__erDb;
  return (await run(text, params)) as T[];
}

export async function q1<T extends Row = Row>(text: string, params?: unknown[]): Promise<T | undefined> {
  return (await q<T>(text, params))[0];
}

export type { Runner };
