"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Card } from "@/lib/types";
import { CardProps, HeartBtn, Shell, SpeakBtn } from "./Shell";

type C<K extends Card["kind"]> = Extract<Card, { kind: K }>;

/** 💡 Fun fact */
export function FactCard({ card, onResult }: CardProps<C<"fact">>) {
  const [showVi, setShowVi] = useState(false);
  const [react, setReact] = useState<string | null>(null);
  return (
    <Shell tag="💡 Did you know?" sub={card.topic} className="bg-gradient-to-br from-amber-50 to-white dark:from-amber-500/10 dark:to-neutral-900">
      <div className="flex items-start gap-2">
        <p className="flex-1 text-lg leading-relaxed font-medium">{card.body}</p>
        <SpeakBtn text={card.body} small />
      </div>
      {showVi && <p className="mt-2 text-sm text-neutral-500 anim-rise">{card.body_vi}</p>}
      <div className="mt-4 flex items-center gap-2">
        {["👍", "🤯", "😂"].map((e) => (
          <button
            key={e}
            disabled={react !== null}
            onClick={() => {
              setReact(e);
              onResult({ type: "seen-fact", ref: card.key });
            }}
            className={`rounded-full px-3 py-1.5 text-xl transition active:scale-90 ${
              react === e ? "anim-pop bg-amber-100 dark:bg-amber-500/20" : react ? "opacity-30" : "bg-neutral-100 dark:bg-white/10"
            }`}
          >
            {e}
          </button>
        ))}
        <button onClick={() => setShowVi(!showVi)} className="ml-auto text-sm font-semibold text-neutral-500">
          {showVi ? "Ẩn dịch" : "Dịch 🇻🇳"}
        </button>
        <HeartBtn saved={card.saved} onToggle={(on) => onResult({ type: "save", kind: "fact", ref: card.key, on })} />
      </div>
    </Shell>
  );
}

/** Đoạn văn có từ khoá chạm được để xem nghĩa. */
export function GlossText({ text, glossary }: { text: string; glossary: Record<string, string> }) {
  const [open, setOpen] = useState<string | null>(null);
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <p className="text-[16px] leading-[1.75]">
      {parts.map((p, i) => {
        const m = p.match(/^\*\*(.+)\*\*$/);
        if (!m) return <span key={i}>{p}</span>;
        const word = m[1];
        const meaning = glossary[word.toLowerCase()] ?? glossary[word];
        return (
          <span key={i} className="relative">
            <button
              onClick={() => setOpen(open === word + i ? null : word + i)}
              className="rounded-md bg-indigo-50 px-1 font-semibold text-indigo-700 underline decoration-dotted underline-offset-4 dark:bg-indigo-500/15 dark:text-indigo-300"
            >
              {word}
            </button>
            {open === word + i && meaning && (
              <span className="anim-rise absolute bottom-full left-0 z-10 mb-1 w-max max-w-56 rounded-xl bg-neutral-900 px-3 py-2 text-sm font-medium text-white shadow-xl">
                {meaning}
              </span>
            )}
          </span>
        );
      })}
    </p>
  );
}

/** 📰 Mẩu đọc ngắn – "Đọc tiếp" mở bài đầy đủ */
export function SnippetCard({ card, onResult }: CardProps<C<"snippet">>) {
  return (
    <Shell tag="📰 Đọc nhanh" sub={card.topic}>
      <h3 className="mb-2 text-xl font-extrabold leading-snug">{card.title}</h3>
      <GlossText text={card.excerpt} glossary={card.glossary} />
      <div className="mt-4 flex items-center gap-3">
        <HeartBtn saved={card.saved} onToggle={(on) => onResult({ type: "save", kind: "passage", ref: card.key, on })} />
        <Link href={`/read/${card.key}`} onClick={() => onResult(null)} className="btn btn-ghost flex-1">
          Đọc tiếp bài này →
        </Link>
      </div>
    </Shell>
  );
}

/** 🏁 Đạt mục tiêu ngày */
export function MilestoneCard({ card, onResult }: CardProps<C<"milestone">>) {
  useEffect(() => {
    // Đánh dấu đã xem → quay lại feed sẽ hiện dạng thu gọn, không bắn pháo giấy lần nữa
    onResult(null);
    import("canvas-confetti").then(({ default: confetti }) => {
      confetti({ particleCount: 120, spread: 80, origin: { y: 0.7 } });
      setTimeout(() => confetti({ particleCount: 60, spread: 120, origin: { y: 0.6 } }), 350);
    });
    import("@/lib/sfx").then(({ sfx }) => sfx.win());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <article className="card anim-rise bg-gradient-to-br from-indigo-600 to-emerald-500 text-center text-white dark:from-indigo-600 dark:to-emerald-600">
      <div className="text-5xl">🎉</div>
      <h2 className="mt-2 text-2xl font-extrabold">Xong mục tiêu hôm nay!</h2>
      <p className="mt-1 text-white/85">Não bạn vừa được tập một bài nhẹ nhàng.</p>
      <div className="mt-5 grid grid-cols-3 gap-2">
        <Stat label="Chuỗi ngày" value={`🔥 ${card.streak}`} />
        <Stat label="Thẻ đã lướt" value={String(card.cards)} />
        <Stat label="Trả lời đúng" value={String(card.correct)} />
      </div>
      <p className="mt-5 text-sm text-white/80">
        Lướt tiếp xuống là <b>phần ôn thêm</b> (không có từ mới). Hoặc nghỉ mắt, mai gặp lại nhé 👋
      </p>
    </article>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white/15 p-3">
      <div className="text-xl font-extrabold">{value}</div>
      <div className="text-xs text-white/80">{label}</div>
    </div>
  );
}

/** 🌙 Hết feed */
export function EndCard() {
  return (
    <article className="card anim-rise text-center">
      <div className="text-5xl">🌙</div>
      <h2 className="mt-2 text-xl font-extrabold">Bạn đã xem hết rồi</h2>
      <p className="mt-2 text-neutral-500">
        Học ít mà chắc. Đặt điện thoại xuống, uống ngụm nước, nhìn ra xa một chút nhé. Mai feed sẽ có thẻ mới 🌱
      </p>
      <Link href="/progress" className="btn btn-ghost mt-4 w-full">
        Xem tiến độ của bạn
      </Link>
    </article>
  );
}
