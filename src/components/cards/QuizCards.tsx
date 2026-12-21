"use client";

import { useMemo, useState } from "react";
import { speak } from "@/lib/tts";
import type { Card } from "@/lib/types";
import { CardProps, Feedback, Highlight, Shell, SpeakBtn, typeLabel, useVisibleTimer } from "./Shell";

type C<K extends Card["kind"]> = Extract<Card, { kind: K }>;

/** Danh sách lựa chọn dùng chung cho các quiz trắc nghiệm. */
function Options({
  options,
  answer,
  onPick,
  cols = 1,
}: {
  options: string[];
  answer: string;
  onPick: (opt: string, correct: boolean) => void;
  cols?: 1 | 2;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <div className={`grid gap-2 ${cols === 2 ? "grid-cols-2" : ""}`}>
      {options.map((o) => {
        const state =
          picked === null ? "" : o === answer ? "opt-good" : o === picked ? "opt-bad anim-shake" : "opt-dim";
        return (
          <button
            key={o}
            disabled={picked !== null}
            onClick={() => {
              setPicked(o);
              onPick(o, o === answer);
            }}
            className={`opt ${state} ${picked !== null && o === answer ? "anim-pop" : ""}`}
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}

/** ❓ Chọn nghĩa đúng */
export function ChoiceCard({ card, onResult }: CardProps<C<"choice">>) {
  const { item } = card;
  const { ref, elapsed } = useVisibleTimer<HTMLDivElement>();
  const [res, setRes] = useState<boolean | null>(null);
  return (
    <Shell tag="⚡ Phản xạ nhanh" sub={typeLabel(item.type)} innerRef={ref} done={res !== null}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="text-2xl font-extrabold">{item.text}</h3>
        <SpeakBtn text={item.text} small />
      </div>
      <Options
        options={card.options}
        answer={card.answer}
        onPick={(_, ok) => {
          setRes(ok);
          onResult({ type: "review", itemKey: item.key, kind: "choice", correct: ok, ms: elapsed() }, ok);
        }}
      />
      {res !== null && (
        <Feedback correct={res}>
          <Highlight text={item.example} word={item.text} />
        </Feedback>
      )}
    </Shell>
  );
}

/** ✍️ Điền vào chỗ trống */
export function ClozeCard({ card, onResult }: CardProps<C<"cloze">>) {
  const { item } = card;
  const { ref, elapsed } = useVisibleTimer<HTMLDivElement>();
  const [picked, setPicked] = useState<string | null>(null);
  const [before, after] = card.sentence.split("___");
  return (
    <Shell tag="✍️ Điền từ" sub={typeLabel(item.type)} innerRef={ref} done={picked !== null}>
      <p className="mb-4 text-lg leading-relaxed">
        {before}
        <span
          className={`mx-1 inline-block min-w-16 rounded-lg border-b-2 px-2 text-center font-bold ${
            picked === null
              ? "border-dashed border-neutral-400 text-transparent"
              : picked === card.answer
                ? "anim-pop border-emerald-400 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                : "border-amber-400 bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
          }`}
        >
          {picked === null ? "____" : card.answer}
        </span>
        {after}
      </p>
      <Options
          cols={2}
          options={card.options}
          answer={card.answer}
          onPick={(o, ok) => {
            setPicked(o);
            if (ok) speak(card.sentence.replace("___", card.answer));
            onResult({ type: "review", itemKey: item.key, kind: "cloze", correct: ok, ms: elapsed() }, ok);
          }}
        />
      {picked !== null && (
        <Feedback correct={picked === card.answer}>
          <b>{item.text}</b> — {item.meaning_vi}
        </Feedback>
      )}
    </Shell>
  );
}

/** 🎧 Nghe và chọn */
export function ListenCard({ card, onResult }: CardProps<C<"listen">>) {
  const { item } = card;
  const { ref, elapsed } = useVisibleTimer<HTMLDivElement>();
  const [res, setRes] = useState<boolean | null>(null);
  const [played, setPlayed] = useState(false);
  return (
    <Shell tag="🎧 Nghe & chọn" sub={typeLabel(item.type)} innerRef={ref} done={res !== null}>
      <button
        onClick={() => {
          speak(card.answer, played ? 0.7 : 0.9);
          setPlayed(true);
        }}
        className="mb-4 flex w-full items-center justify-center gap-3 rounded-2xl bg-indigo-600 py-6 text-lg font-bold text-white shadow-lg shadow-indigo-600/20 active:scale-[.98]"
      >
        <span className="text-3xl">🔊</span> {played ? "Nghe lại (chậm)" : "Chạm để nghe"}
      </button>
      <div className={played ? "" : "pointer-events-none opacity-40"}>
        <Options
          options={card.options}
          answer={card.answer}
          onPick={(_, ok) => {
            setRes(ok);
            onResult({ type: "review", itemKey: item.key, kind: "listen", correct: ok, ms: elapsed() }, ok);
          }}
        />
      </div>
      {res !== null && <Feedback correct={res}>{item.text} — {item.meaning_vi}</Feedback>}
    </Shell>
  );
}

/** 🔤 Xếp chữ cái thành từ */
export function ScrambleCard({ card, onResult }: CardProps<C<"scramble">>) {
  const { item } = card;
  const { ref, elapsed } = useVisibleTimer<HTMLDivElement>();
  const letters = useMemo(() => {
    const arr = card.answer.split("").map((ch, i) => ({ ch, id: i }));
    do {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
    } while (arr.map((x) => x.ch).join("") === card.answer && arr.length > 1);
    return arr;
  }, [card.answer]);
  const [chosen, setChosen] = useState<number[]>([]);
  const [res, setRes] = useState<boolean | null>(null);
  const [shake, setShake] = useState(false);
  const [mistakes, setMistakes] = useState(0);

  const tap = (id: number) => {
    if (res !== null) return;
    const ch = letters.find((l) => l.id === id)!.ch;
    const pos = chosen.length;
    if (card.answer[pos] !== ch) {
      // Sai thứ tự: rung nhẹ, không phạt nặng
      setMistakes((m) => m + 1);
      setShake(true);
      setTimeout(() => setShake(false), 400);
      return;
    }
    const next = [...chosen, id];
    setChosen(next);
    if (next.length === card.answer.length) {
      const ok = mistakes <= 1;
      setRes(ok);
      speak(item.text);
      onResult({ type: "review", itemKey: item.key, kind: "scramble", correct: ok, ms: elapsed() }, ok);
    }
  };

  return (
    <Shell tag="🔤 Xếp chữ" sub={`${card.answer.length} chữ cái`} innerRef={ref} done={res !== null}>
      <p className="mb-3 text-center text-lg font-semibold text-indigo-700 dark:text-indigo-300">{item.meaning_vi}</p>
      <div className={`mb-4 flex min-h-12 flex-wrap justify-center gap-1.5 ${shake ? "anim-shake" : ""}`}>
        {card.answer.split("").map((_, i) => (
          <span
            key={i}
            className={`grid h-11 w-9 place-items-center rounded-lg border-b-2 text-xl font-extrabold uppercase ${
              i < chosen.length ? "anim-pop border-emerald-400 text-emerald-600 dark:text-emerald-300" : "border-neutral-300 dark:border-neutral-700"
            }`}
          >
            {i < chosen.length ? card.answer[i] : ""}
          </span>
        ))}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {letters.map((l) => (
          <button
            key={l.id}
            onClick={() => tap(l.id)}
            className={`tile ${chosen.includes(l.id) ? "invisible" : ""}`}
          >
            {l.ch}
          </button>
        ))}
      </div>
      {res !== null && (
        <Feedback correct={res}>
          <Highlight text={item.example} word={item.text} />
        </Feedback>
      )}
    </Shell>
  );
}

/** 🧱 Sắp xếp câu */
export function SentenceCard({ card, onResult }: CardProps<C<"sentence">>) {
  const { item } = card;
  const { ref, elapsed } = useVisibleTimer<HTMLDivElement>();
  const target = card.answer.split(/\s+/);
  const pieces = useMemo(() => card.pieces.map((w, id) => ({ w, id })), [card.pieces]);
  const [chosen, setChosen] = useState<number[]>([]);
  const [mistakes, setMistakes] = useState(0);
  const [shake, setShake] = useState(false);
  const [res, setRes] = useState<boolean | null>(null);

  const tap = (id: number) => {
    if (res !== null) return;
    const w = pieces.find((p) => p.id === id)!.w;
    if (target[chosen.length] !== w) {
      setMistakes((m) => m + 1);
      setShake(true);
      setTimeout(() => setShake(false), 400);
      return;
    }
    const next = [...chosen, id];
    setChosen(next);
    if (next.length === target.length) {
      const ok = mistakes <= 1;
      setRes(ok);
      speak(card.answer);
      onResult({ type: "review", itemKey: item.key, kind: "sentence", correct: ok, ms: elapsed() }, ok);
    }
  };

  return (
    <Shell tag="🧱 Ghép câu" sub={item.text} innerRef={ref} done={res !== null}>
      {item.example_vi && <p className="mb-3 text-sm text-neutral-500">“{item.example_vi}”</p>}
      <div
        className={`mb-4 flex min-h-14 flex-wrap gap-1.5 rounded-2xl bg-neutral-50 p-3 dark:bg-white/5 ${shake ? "anim-shake" : ""}`}
      >
        {chosen.map((id) => (
          <span key={id} className="anim-pop rounded-lg bg-indigo-600 px-2.5 py-1.5 font-semibold text-white">
            {pieces.find((p) => p.id === id)!.w}
          </span>
        ))}
        {chosen.length === 0 && <span className="py-1.5 text-sm text-neutral-400">Chạm các từ theo đúng thứ tự…</span>}
      </div>
      <div className="flex flex-wrap gap-2">
        {pieces.map((p) => (
          <button
            key={p.id}
            onClick={() => tap(p.id)}
            className={`rounded-xl border-b-4 border-neutral-300 bg-neutral-100 px-3 py-2 font-semibold active:translate-y-0.5 dark:border-neutral-700 dark:bg-neutral-800 ${
              chosen.includes(p.id) ? "invisible" : ""
            }`}
          >
            {p.w}
          </button>
        ))}
      </div>
      {res !== null && (
        <Feedback correct={res}>
          <div className="flex items-center gap-2">
            <span className="flex-1">{card.answer}</span>
            <SpeakBtn text={card.answer} small />
          </div>
        </Feedback>
      )}
    </Shell>
  );
}

/** 🧩 Ghép cặp từ ↔ nghĩa */
export function MatchCard({ card, onResult }: CardProps<C<"match">>) {
  const left = useMemo(() => [...card.pairs].sort(() => Math.random() - 0.5), [card.pairs]);
  const right = useMemo(() => [...card.pairs].sort(() => Math.random() - 0.5), [card.pairs]);
  const [selL, setSelL] = useState<string | null>(null);
  const [selR, setSelR] = useState<string | null>(null);
  const [matched, setMatched] = useState<string[]>([]);
  const [wrong, setWrong] = useState<string | null>(null);
  const [mistakes, setMistakes] = useState(0);
  const done = matched.length === card.pairs.length;

  const attempt = (l: string | null, r: string | null) => {
    if (!l || !r) return;
    if (l === r) {
      const m = [...matched, l];
      setMatched(m);
      speak(card.pairs.find((p) => p.key === l)!.text);
      if (m.length === card.pairs.length) onResult({ type: "light", kind: "match", correct: mistakes <= 1 }, mistakes <= 1);
    } else {
      setMistakes((x) => x + 1);
      setWrong(l + "|" + r);
      setTimeout(() => setWrong(null), 450);
    }
    setSelL(null);
    setSelR(null);
  };

  const cls = (key: string, sel: string | null, side: "l" | "r") => {
    if (matched.includes(key)) return "opt-good opacity-50";
    if (wrong && wrong.split("|")[side === "l" ? 0 : 1] === key) return "opt-bad anim-shake";
    if (sel === key) return "border-indigo-500 bg-indigo-50 dark:bg-indigo-500/15";
    return "";
  };

  return (
    <Shell tag="🧩 Ghép cặp" sub={done ? "Hoàn thành!" : `${matched.length}/${card.pairs.length}`} done={done}>
      <div className="grid grid-cols-2 gap-2">
        <div className="grid gap-2">
          {left.map((p) => (
            <button
              key={p.key}
              disabled={matched.includes(p.key)}
              onClick={() => {
                setSelL(p.key);
                attempt(p.key, selR);
              }}
              className={`opt min-h-14 py-2 text-center font-bold ${cls(p.key, selL, "l")}`}
            >
              {p.text}
            </button>
          ))}
        </div>
        <div className="grid gap-2">
          {right.map((p) => (
            <button
              key={p.key}
              disabled={matched.includes(p.key)}
              onClick={() => {
                setSelR(p.key);
                attempt(selL, p.key);
              }}
              className={`opt min-h-14 py-2 text-center text-sm ${cls(p.key, selR, "r")}`}
            >
              {p.meaning}
            </button>
          ))}
        </div>
      </div>
    </Shell>
  );
}
