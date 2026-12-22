import { z } from "zod";
import items1 from "@content/items/week1.json";
import items2 from "@content/items/week2.json";
import facts from "@content/facts.json";
import passages from "@content/passages.json";

/**
 * Nội dung học do Claude Code soạn, nằm trong thư mục /content (commit vào git).
 * Mỗi lần deploy, nếu nội dung thay đổi (hash khác) → tự upsert vào DB.
 * Thêm tuần mới: tạo content/items/weekN.json rồi thêm import vào ALL_ITEMS.
 */

export const ItemSchema = z.object({
  key: z.string().min(1),
  day: z.number().int().min(1),
  type: z.enum(["word", "phrasal", "collocation", "pattern"]),
  text: z.string().min(1),
  pos: z.string().optional(),
  ipa: z.string().optional(),
  meaning_vi: z.string().min(1),
  meaning_en: z.string().optional(),
  example: z.string().min(1),
  example_vi: z.string().optional(),
  cloze: z.string().includes("___"),
  answer: z.string().optional(),
  distractors: z.array(z.string()).min(3),
  topic: z.string().optional(),
});

export const FactSchema = z.object({
  key: z.string(),
  topic: z.string(),
  body: z.string(),
  body_vi: z.string(),
});

export const PassageSchema = z.object({
  key: z.string(),
  day: z.number().int(),
  title: z.string(),
  topic: z.string(),
  body: z.string(),
  glossary: z.record(z.string(), z.string()),
});

const ALL_ITEMS = [...items1, ...items2];

export function loadContent() {
  const items = z.array(ItemSchema).parse(ALL_ITEMS);
  const keys = new Set<string>();
  for (const it of items) {
    if (keys.has(it.key)) throw new Error(`Trùng key item: ${it.key}`);
    keys.add(it.key);
  }
  return {
    items,
    facts: z.array(FactSchema).parse(facts),
    passages: z.array(PassageSchema).parse(passages),
  };
}

function hash(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36) + ":" + s.length;
}

type Runner = (text: string, params?: unknown[]) => Promise<Record<string, any>[]>;

/** Cache trong bộ nhớ: nội dung tĩnh, đọc từ JSON đã bundle → không cần hỏi DB. */
let cached: ReturnType<typeof loadContent> | null = null;
export function content() {
  return (cached ??= loadContent());
}

/** Upsert cả lô bằng jsonb_to_recordset: 3 lượt gọi DB thay vì ~100 lượt. Chỉ chạy khi hash nội dung đổi. */
export async function syncContent(run: Runner, currentHash: string | null) {
  const c = content();
  const h = hash(JSON.stringify(c));
  if (currentHash === h) return;

  const items = c.items.map((it, ord) => ({
    ...it, ord, pos: it.pos ?? null, ipa: it.ipa ?? null, meaning_en: it.meaning_en ?? null,
    example_vi: it.example_vi ?? null, answer: it.answer ?? it.text, topic: it.topic ?? null,
  }));
  await run(
    `INSERT INTO items (key, ord, day, type, text, pos, ipa, meaning_vi, meaning_en, example, example_vi, cloze, answer, distractors, topic)
     SELECT key, ord, day, type, text, pos, ipa, meaning_vi, meaning_en, example, example_vi, cloze, answer, distractors, topic
     FROM jsonb_to_recordset($1::jsonb) AS x(key text, ord int, day int, type text, text text, pos text, ipa text,
       meaning_vi text, meaning_en text, example text, example_vi text, cloze text, answer text, distractors jsonb, topic text)
     ON CONFLICT (key) DO UPDATE SET ord = EXCLUDED.ord, day = EXCLUDED.day, type = EXCLUDED.type, text = EXCLUDED.text,
       pos = EXCLUDED.pos, ipa = EXCLUDED.ipa, meaning_vi = EXCLUDED.meaning_vi, meaning_en = EXCLUDED.meaning_en,
       example = EXCLUDED.example, example_vi = EXCLUDED.example_vi, cloze = EXCLUDED.cloze, answer = EXCLUDED.answer,
       distractors = EXCLUDED.distractors, topic = EXCLUDED.topic`,
    [JSON.stringify(items)],
  );
  await run(
    `INSERT INTO facts (key, topic, body, body_vi)
     SELECT key, topic, body, body_vi FROM jsonb_to_recordset($1::jsonb) AS x(key text, topic text, body text, body_vi text)
     ON CONFLICT (key) DO UPDATE SET topic = EXCLUDED.topic, body = EXCLUDED.body, body_vi = EXCLUDED.body_vi`,
    [JSON.stringify(c.facts)],
  );
  await run(
    `INSERT INTO passages (key, ord, day, title, topic, body, glossary)
     SELECT key, ord, day, title, topic, body, glossary
     FROM jsonb_to_recordset($1::jsonb) AS x(key text, ord int, day int, title text, topic text, body text, glossary jsonb)
     ON CONFLICT (key) DO UPDATE SET ord = EXCLUDED.ord, day = EXCLUDED.day, title = EXCLUDED.title,
       topic = EXCLUDED.topic, body = EXCLUDED.body, glossary = EXCLUDED.glossary`,
    [JSON.stringify(c.passages.map((p, ord) => ({ ...p, ord })))],
  );
  await run("UPDATE settings SET content_hash = $1 WHERE id = 1", [h]);
}
