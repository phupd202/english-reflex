"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { fetchFeed, sendEvent } from "@/lib/client";
import { sfx } from "@/lib/sfx";
import { learningDay } from "@/lib/srs";
import type { Card, FeedEvent, Stats } from "@/lib/types";
import { FlipCard, NewCard } from "./cards/LearnCards";
import { EndCard, FactCard, MilestoneCard, SnippetCard } from "./cards/LightCards";
import { ChoiceCard, ClozeCard, ListenCard, MatchCard, ScrambleCard, SentenceCard } from "./cards/QuizCards";
import { StatsBar } from "./StatsBar";

type OnResult = (ev: FeedEvent | null, correct?: boolean) => void;

function renderCard(card: Card, onResult: OnResult) {
  switch (card.kind) {
    case "new": return <NewCard card={card} onResult={onResult} />;
    case "flip": return <FlipCard card={card} onResult={onResult} />;
    case "choice": return <ChoiceCard card={card} onResult={onResult} />;
    case "cloze": return <ClozeCard card={card} onResult={onResult} />;
    case "listen": return <ListenCard card={card} onResult={onResult} />;
    case "scramble": return <ScrambleCard card={card} onResult={onResult} />;
    case "sentence": return <SentenceCard card={card} onResult={onResult} />;
    case "match": return <MatchCard card={card} onResult={onResult} />;
    case "fact": return <FactCard card={card} onResult={onResult} />;
    case "snippet": return <SnippetCard card={card} onResult={onResult} />;
    case "milestone": return <MilestoneCard card={card} onResult={onResult} />;
    case "end": return <EndCard />;
  }
}

/** Nhãn ngắn cho thẻ đã làm (hiển thị thu gọn khi quay lại feed). */
function doneLabel(c: Card): string {
  switch (c.kind) {
    case "fact": return `💡 ${c.topic}`;
    case "snippet": return `📰 ${c.title}`;
    case "match": return `🧩 Ghép cặp: ${c.pairs.map((p) => p.text).join(", ")}`;
    case "milestone": return "🎉 Đã xong mục tiêu hôm nay";
    case "end": return "🌙";
    default: return `${c.kind === "new" ? "🆕" : "✓"} ${c.item.text} — ${c.item.meaning_vi}`;
  }
}

/**
 * Bộ nhớ feed ở cấp module: tồn tại suốt phiên dùng app (chuyển tab không mất).
 * Quay lại Feed → khôi phục ngay, không gọi API, cuộn tới thẻ chưa làm.
 */
const MAX_AGE = 30 * 60_000;
const memory = {
  day: "",
  cards: [] as Card[],
  stats: null as Stats | null,
  done: false,
  completed: new Set<string>(),
  savedAt: 0,
};

function memoryValid() {
  return memory.cards.length > 0 && memory.day === learningDay() && Date.now() - memory.savedAt < MAX_AGE;
}

export function Feed() {
  // Khôi phục 1 lần lúc mount (useState initializer chỉ chạy lần đầu)
  const [restored] = useState(() => {
    const ok = memoryValid();
    if (!ok) {
      memory.cards = [];
      memory.completed = new Set();
    }
    return ok;
  });
  const [compact] = useState(() => (restored ? new Set(memory.completed) : new Set<string>()));
  const [cards, setCards] = useState<Card[]>(() => (restored ? memory.cards : []));
  const [stats, setStats] = useState<Stats | null>(() => (restored ? memory.stats : null));
  const [done, setDone] = useState(() => (restored ? memory.done : false));
  const [error, setError] = useState(false);
  const [toast, setToast] = useState<{ text: string; id: number } | null>(null);
  const loading = useRef(false);
  const combo = useRef(0);
  const sentinel = useRef<HTMLDivElement>(null);
  const cardsRef = useRef<Card[]>(cards);
  cardsRef.current = cards;

  // Đồng bộ state → bộ nhớ module
  useEffect(() => {
    memory.cards = cards;
    memory.stats = stats;
    memory.done = done;
    if (stats) memory.day = stats.day;
  }, [cards, stats, done]);

  const loadMore = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    setError(false);
    try {
      const res = await fetchFeed(cardsRef.current.map((c) => c.id));
      setCards((prev) => [...prev, ...res.cards]);
      setStats(res.stats);
      setDone(res.done || res.cards.length === 0);
      memory.savedAt = Date.now();
    } catch {
      setError(true);
    } finally {
      loading.current = false;
    }
  }, []);

  useEffect(() => {
    if (!restored) loadMore();
  }, [restored, loadMore]);

  // Quay lại feed: cuộn tới thẻ đầu tiên chưa làm (trước khi trình duyệt vẽ → không nháy)
  useLayoutEffect(() => {
    if (!restored) return;
    const target = cards.find((c) => !compact.has(c.id));
    const el = target && document.querySelector(`[data-card="${CSS.escape(target.id)}"]`);
    if (el) el.scrollIntoView({ block: "start" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Gần cuối feed → tải thêm (infinite scroll có điểm dừng)
  useEffect(() => {
    const el = sentinel.current;
    if (!el || done) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && loadMore(), { rootMargin: "800px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [loadMore, done, cards.length]);

  const onResult = useCallback((id: string, ev: FeedEvent | null, correct?: boolean) => {
    if (ev?.type !== "save") {
      memory.completed.add(id);
      memory.savedAt = Date.now();
    }
    if (correct === true) {
      combo.current++;
      sfx.correct(combo.current);
      if ([3, 5, 10, 15, 20].includes(combo.current)) {
        setToast({ text: `🔥 Combo ×${combo.current}`, id: Date.now() });
        if (combo.current >= 5) {
          import("canvas-confetti").then(({ default: c }) =>
            c({ particleCount: 40 + combo.current * 3, spread: 60, origin: { y: 0.8 }, scalar: 0.8 }),
          );
        }
      }
    } else if (correct === false) {
      combo.current = 0;
      sfx.wrong();
    } else if (ev?.type === "intro") {
      sfx.tap();
    }
    if (ev) sendEvent(ev).then((s) => s && setStats(s));
  }, []);

  return (
    <div className="mx-auto max-w-md">
      <StatsBar stats={stats} />
      <div className="flex flex-col gap-4 px-3 pt-3 pb-28">
        {cards.map((c) =>
          compact.has(c.id) ? (
            <div
              key={c.id}
              data-card={c.id}
              className="truncate rounded-2xl bg-white/60 px-4 py-2.5 text-sm text-neutral-500 dark:bg-white/5"
            >
              {doneLabel(c)}
            </div>
          ) : (
            <div key={c.id} data-card={c.id} className="scroll-mt-20">
              {renderCard(c, (ev, correct) => onResult(c.id, ev, correct))}
            </div>
          ),
        )}
        {cards.length === 0 && !error && <Skeleton />}
        {error && (
          <div className="card text-center">
            <p className="mb-3">Không tải được feed 😕</p>
            <button className="btn btn-primary" onClick={loadMore}>Thử lại</button>
          </div>
        )}
        {!done && cards.length > 0 && <div ref={sentinel} className="h-10" />}
        {!done && cards.length > 0 && <Skeleton />}
      </div>
      {toast && (
        <div
          key={toast.id}
          className="anim-toast pointer-events-none fixed bottom-28 left-1/2 z-30 rounded-full bg-neutral-900 px-5 py-2.5 text-lg font-extrabold text-white shadow-xl"
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}

function Skeleton() {
  return (
    <div className="card animate-pulse">
      <div className="mb-4 h-5 w-24 rounded-full bg-neutral-200 dark:bg-white/10" />
      <div className="mb-3 h-8 w-40 rounded-xl bg-neutral-200 dark:bg-white/10" />
      <div className="h-20 rounded-2xl bg-neutral-100 dark:bg-white/5" />
    </div>
  );
}
