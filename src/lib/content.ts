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

export async function syncContent(run: Runner) {
  const c = loadContent();
  const h = hash(JSON.stringify(c));
  const [s] = await run("SELECT content_hash FROM settings WHERE id = 1");
  if (s?.content_hash === h) return;

  let ord = 0;
  for (const it of c.items) {
    await run(
      `INSERT INTO items (key, ord, day, type, text, pos, ipa, meaning_vi, meaning_en, example, example_vi, cloze, answer, distractors, topic)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
       ON CONFLICT (key) DO UPDATE SET ord=$2, day=$3, type=$4, text=$5, pos=$6, ipa=$7, meaning_vi=$8, meaning_en=$9,
         example=$10, example_vi=$11, cloze=$12, answer=$13, distractors=$14, topic=$15`,
      [it.key, ord++, it.day, it.type, it.text, it.pos ?? null, it.ipa ?? null, it.meaning_vi, it.meaning_en ?? null,
       it.example, it.example_vi ?? null, it.cloze, it.answer ?? it.text, JSON.stringify(it.distractors), it.topic ?? null],
    );
  }
  for (const f of c.facts) {
    await run(
      `INSERT INTO facts (key, topic, body, body_vi) VALUES ($1,$2,$3,$4)
       ON CONFLICT (key) DO UPDATE SET topic=$2, body=$3, body_vi=$4`,
      [f.key, f.topic, f.body, f.body_vi],
    );
  }
  let pord = 0;
  for (const p of c.passages) {
    await run(
      `INSERT INTO passages (key, ord, day, title, topic, body, glossary) VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (key) DO UPDATE SET ord=$2, day=$3, title=$4, topic=$5, body=$6, glossary=$7`,
      [p.key, pord++, p.day, p.title, p.topic, p.body, JSON.stringify(p.glossary)],
    );
  }
  await run("UPDATE settings SET content_hash = $1 WHERE id = 1", [h]);
}
