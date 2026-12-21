"use client";

import { useEffect, useRef, useState } from "react";
import { speak } from "@/lib/tts";
import type { FeedEvent } from "@/lib/types";

export interface CardProps<C> {
  card: C;
  /** Gọi khi người dùng hoàn thành thẻ. `correct` = undefined với thẻ không có đúng/sai. */
  onResult: (ev: FeedEvent | null, correct?: boolean) => void;
}

/** Đo thời gian từ lúc thẻ hiện ra trên màn hình → chỉ số "phản xạ". */
export function useVisibleTimer<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const since = useRef<number | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && e.intersectionRatio > 0.6 && since.current === null) since.current = Date.now();
      },
      { threshold: [0.6] },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const elapsed = () => (since.current ? Date.now() - since.current : 5000);
  return { ref, elapsed };
}

const TYPE_LABEL: Record<string, string> = {
  word: "Từ vựng",
  phrasal: "Phrasal verb",
  collocation: "Collocation",
  pattern: "Mẫu câu",
};

export function typeLabel(t?: string) {
  return t ? TYPE_LABEL[t] ?? t : "";
}

export function Shell({
  tag,
  sub,
  children,
  done,
  innerRef,
  className = "",
}: {
  tag: string;
  sub?: string;
  children: React.ReactNode;
  done?: boolean;
  innerRef?: React.Ref<HTMLDivElement>;
  className?: string;
}) {
  return (
    <article ref={innerRef} className={`card anim-rise transition-opacity ${done ? "opacity-80" : ""} ${className}`}>
      <header className="mb-3 flex items-center justify-between">
        <span className="chip">{tag}</span>
        {sub && <span className="text-xs font-medium text-neutral-400">{sub}</span>}
      </header>
      {children}
    </article>
  );
}

export function SpeakBtn({ text, small }: { text: string; small?: boolean }) {
  const [on, setOn] = useState(false);
  return (
    <button
      type="button"
      aria-label="Nghe phát âm"
      onClick={(e) => {
        e.stopPropagation();
        speak(text);
        setOn(true);
        setTimeout(() => setOn(false), 600);
      }}
      className={`grid shrink-0 place-items-center rounded-full bg-indigo-50 text-indigo-600 transition active:scale-90 dark:bg-indigo-500/15 dark:text-indigo-300 ${
        small ? "h-8 w-8 text-sm" : "h-11 w-11 text-lg"
      } ${on ? "anim-pop" : ""}`}
    >
      🔊
    </button>
  );
}

export function HeartBtn({ saved, onToggle }: { saved: boolean; onToggle: (on: boolean) => void }) {
  const [on, setOn] = useState(saved);
  return (
    <button
      type="button"
      aria-label={on ? "Bỏ lưu" : "Lưu"}
      onClick={() => {
        setOn(!on);
        onToggle(!on);
      }}
      className={`text-2xl transition active:scale-75 ${on ? "anim-pop" : "grayscale opacity-50"}`}
    >
      ❤️
    </button>
  );
}

/** Dòng phản hồi sau khi trả lời. */
export function Feedback({ correct, children }: { correct: boolean; children?: React.ReactNode }) {
  return (
    <div
      className={`mt-3 rounded-2xl px-4 py-3 text-sm anim-rise ${
        correct
          ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300"
          : "bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"
      }`}
    >
      <div className="font-semibold">{correct ? pickPraise() : "Gần đúng rồi — xem lại nhé 👇"}</div>
      {children && <div className="mt-1">{children}</div>}
    </div>
  );
}

const PRAISE = ["Chuẩn! ✨", "Nhanh đấy! ⚡", "Đúng rồi! 🎯", "Tuyệt! 🌟", "Nice! 👏", "Quá đỉnh! 🚀"];
function pickPraise() {
  return PRAISE[Math.floor(Math.random() * PRAISE.length)];
}

/** Tô đậm từ mục tiêu trong câu ví dụ. */
export function Highlight({ text, word }: { text: string; word: string }) {
  const stem = word.toLowerCase().split(" ")[0].replace(/e$/, "");
  const parts = text.split(/(\s+)/);
  return (
    <>
      {parts.map((p, i) =>
        stem.length > 2 && p.toLowerCase().replace(/[^a-z']/g, "").startsWith(stem) ? (
          <b key={i} className="text-indigo-600 dark:text-indigo-300">{p}</b>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}
