import Link from "next/link";
import { requirePageAuth } from "@/lib/auth";
import { SpeakBtn } from "@/components/cards/Shell";
import { q } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function SavedPage() {
  await requirePageAuth();
  const [items, facts, passages] = await Promise.all([
    q<{ key: string; text: string; meaning_vi: string; example: string; ipa: string | null }>(
      `SELECT i.key, i.text, i.meaning_vi, i.example, i.ipa FROM saved s JOIN items i ON i.key = s.ref
       WHERE s.kind = 'item' ORDER BY s.saved_at DESC`,
    ),
    q<{ key: string; body: string; body_vi: string }>(
      `SELECT f.key, f.body, f.body_vi FROM saved s JOIN facts f ON f.key = s.ref WHERE s.kind = 'fact' ORDER BY s.saved_at DESC`,
    ),
    q<{ key: string; title: string; topic: string }>(
      `SELECT p.key, p.title, p.topic FROM saved s JOIN passages p ON p.key = s.ref WHERE s.kind = 'passage' ORDER BY s.saved_at DESC`,
    ),
  ]);
  const empty = !items.length && !facts.length && !passages.length;
  return (
    <main className="pt-safe mx-auto max-w-md px-4 pb-32">
      <h1 className="mt-6 text-2xl font-extrabold">❤️ Đã lưu</h1>
      {empty && (
        <div className="card mt-4 text-center text-neutral-500">
          Chưa có gì. Bấm ❤️ trên các thẻ trong feed để lưu lại những gì bạn thích.
        </div>
      )}
      {items.length > 0 && (
        <section className="mt-5">
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-neutral-400">Từ & cụm từ</h2>
          <div className="grid gap-2">
            {items.map((i) => (
              <div key={i.key} className="card flex items-start gap-3 p-4">
                <div className="flex-1">
                  <div className="font-extrabold">{i.text} <span className="font-mono text-xs font-normal text-neutral-400">{i.ipa}</span></div>
                  <div className="text-sm text-indigo-700 dark:text-indigo-300">{i.meaning_vi}</div>
                  <div className="mt-1 text-sm text-neutral-500">{i.example}</div>
                </div>
                <SpeakBtn text={i.text} small />
              </div>
            ))}
          </div>
        </section>
      )}
      {passages.length > 0 && (
        <section className="mt-5">
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-neutral-400">Bài đọc</h2>
          <div className="grid gap-2">
            {passages.map((p) => (
              <Link key={p.key} href={`/read/${p.key}`} className="card block p-4">
                <div className="font-bold">{p.title}</div>
                <div className="text-xs text-neutral-500">{p.topic}</div>
              </Link>
            ))}
          </div>
        </section>
      )}
      {facts.length > 0 && (
        <section className="mt-5">
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-neutral-400">Fun facts</h2>
          <div className="grid gap-2">
            {facts.map((f) => (
              <div key={f.key} className="card p-4">
                <div className="font-medium">{f.body}</div>
                <div className="mt-1 text-sm text-neutral-500">{f.body_vi}</div>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
