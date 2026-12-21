"use client";

import { useState } from "react";
import { speak } from "@/lib/tts";
import type { Card } from "@/lib/types";
import { CardProps, HeartBtn, Highlight, Shell, SpeakBtn, typeLabel, useVisibleTimer } from "./Shell";

type C<K extends Card["kind"]> = Extract<Card, { kind: K }>;

/** 🆕 Thẻ giới thiệu từ mới */
export function NewCard({ card, onResult }: CardProps<C<"new">>) {
  const { item } = card;
  const [done, setDone] = useState(false);
  return (
    <Shell tag={`🆕 ${typeLabel(item.type)} mới`} sub={item.topic ?? undefined} done={done}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-3xl font-extrabold tracking-tight">{item.text}</h2>
          <p className="mt-1 text-sm text-neutral-500">
            {item.ipa && <span className="mr-2 font-mono">{item.ipa}</span>}
            {item.pos && <i>{item.pos}</i>}
          </p>
        </div>
        <SpeakBtn text={item.text} />
      </div>
      <p className="mt-3 text-lg font-semibold text-indigo-700 dark:text-indigo-300">{item.meaning_vi}</p>
      <div className="mt-4 rounded-2xl bg-neutral-50 p-4 dark:bg-white/5">
        <div className="flex items-start gap-2">
          <p className="flex-1 text-[15px] leading-relaxed">
            <Highlight text={item.example} word={item.text} />
          </p>
          <SpeakBtn text={item.example} small />
        </div>
        {item.example_vi && <p className="mt-2 text-sm text-neutral-500">{item.example_vi}</p>}
      </div>
      <div className="mt-4 flex items-center gap-3">
        <HeartBtn
          saved={card.saved}
          onToggle={(on) => onResult({ type: "save", kind: "item", ref: item.key, on })}
        />
        <button
          disabled={done}
          onClick={() => {
            setDone(true);
            onResult({ type: "intro", itemKey: item.key });
          }}
          className={`btn flex-1 ${done ? "btn-ghost" : "btn-primary"}`}
        >
          {done ? "✓ Đã thêm vào bộ nhớ" : "Đã hiểu, học tiếp 👇"}
        </button>
      </div>
    </Shell>
  );
}

/** 🔁 Thẻ lật – tự chấm 4 mức */
export function FlipCard({ card, onResult }: CardProps<C<"flip">>) {
  const { item } = card;
  const { ref, elapsed } = useVisibleTimer<HTMLDivElement>();
  const [open, setOpen] = useState(false);
  const [graded, setGraded] = useState<number | null>(null);
  const grades = [
    { g: 1, label: "Quên", cls: "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" },
    { g: 2, label: "Khó", cls: "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" },
    { g: 3, label: "Nhớ", cls: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
    { g: 4, label: "Dễ ợt", cls: "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300" },
  ] as const;
  return (
    <Shell tag="🔁 Bạn còn nhớ?" sub={typeLabel(item.type)} innerRef={ref} done={graded !== null}>
      <button
        className="w-full rounded-2xl bg-gradient-to-br from-indigo-50 to-emerald-50 p-6 text-center dark:from-indigo-500/10 dark:to-emerald-500/10"
        onClick={() => {
          if (!open) speak(item.text);
          setOpen(true);
        }}
      >
        <div className="text-3xl font-extrabold">{item.text}</div>
        {open ? (
          <div className="anim-rise mt-3">
            <div className="text-lg font-semibold text-indigo-700 dark:text-indigo-300">{item.meaning_vi}</div>
            <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-300">
              <Highlight text={item.example} word={item.text} />
            </p>
          </div>
        ) : (
          <div className="mt-3 text-sm text-neutral-500">Nghĩ ra nghĩa trong đầu, rồi chạm để lật 👆</div>
        )}
      </button>
      {open && (
        <div className="mt-3 grid grid-cols-4 gap-2 anim-rise">
          {grades.map(({ g, label, cls }) => (
            <button
              key={g}
              disabled={graded !== null}
              onClick={() => {
                setGraded(g);
                onResult(
                  { type: "review", itemKey: item.key, kind: "flip", correct: g >= 3, ms: elapsed(), grade: g },
                  g >= 3,
                );
              }}
              className={`btn px-0 text-sm ${cls} ${graded !== null && graded !== g ? "opacity-30" : ""} ${graded === g ? "anim-pop ring-2 ring-current" : ""}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </Shell>
  );
}
