import Link from "next/link";
import { requirePageAuth } from "@/lib/auth";
import { notFound } from "next/navigation";
import { GlossText } from "@/components/cards/LightCards";
import { ReadDone } from "@/components/ReadDone";
import { q1 } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function ReadPage({ params }: { params: Promise<{ key: string }> }) {
  await requirePageAuth();
  const { key } = await params;
  const p = await q1<{ key: string; title: string; topic: string; body: string; glossary: Record<string, string>; read_at: string | null }>(
    "SELECT key, title, topic, body, glossary, read_at FROM passages WHERE key = $1",
    [key],
  );
  if (!p) notFound();
  const paras = p.body.split(/\n\s*\n/);
  const words = p.body.split(/\s+/).length;
  return (
    <main className="pt-safe mx-auto max-w-md px-4 pb-32">
      <Link href="/" className="mt-4 inline-block text-sm font-semibold text-neutral-500">← Về feed</Link>
      <div className="mt-3 flex gap-2">
        <span className="chip">📰 {p.topic}</span>
        <span className="chip">⏱ {Math.max(1, Math.round(words / 130))} phút · {words} từ</span>
      </div>
      <h1 className="mt-3 text-3xl font-extrabold leading-tight tracking-tight">{p.title}</h1>
      <p className="mt-2 text-sm text-neutral-500">Chạm vào từ được gạch chân để xem nghĩa.</p>
      <div className="mt-5 flex flex-col gap-4">
        {paras.map((para, i) => (
          <GlossText key={i} text={para} glossary={p.glossary} />
        ))}
      </div>
      <ReadDone passageKey={p.key} text={p.body.replace(/\*\*/g, "")} alreadyRead={!!p.read_at} />
    </main>
  );
}
