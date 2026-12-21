"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchFeed, sendEvent } from "@/lib/client";
import { sfx } from "@/lib/sfx";
import type { Card, FeedEvent, Stats } from "@/lib/types";
import { FlipCard, NewCard } from "./cards/LearnCards";
import { EndCard, FactCard, MilestoneCard, SnippetCard } from "./cards/LightCards";
import { ChoiceCard, ClozeCard, ListenCard, MatchCard, ScrambleCard, SentenceCard } from "./cards/QuizCards";
import { StatsBar } from "./StatsBar";

function renderCard(card: Card, onResult: (ev: FeedEvent | null, correct?: boolean) => void) {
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

export function Feed() {
  const [cards, setCards] = useState<Card[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [done, setDone] = useState(false);
  const [error, setError] = useState(false);
  const [toast, setToast] = useState<{ text: string; id: number } | null>(null);
  const loading = useRef(false);
  const combo = useRef(0);
  const sentinel = useRef<HTMLDivElement>(null);
  const cardsRef = useRef<Card[]>([]);
  cardsRef.current = cards;

  const loadMore = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    setError(false);
    try {
      const res = await fetchFeed(cardsRef.current.map((c) => c.id));
      setCards((prev) => [...prev, ...res.cards]);
      setStats(res.stats);
      setDone(res.done || res.cards.length === 0);
    } catch {
      setError(true);
    } finally {
      loading.current = false;
    }
  }, []);

  useEffect(() => {
    loadMore();
  }, [loadMore]);

  // Gần cuối feed → tải thêm (infinite scroll có điểm dừng)
  useEffect(() => {
    const el = sentinel.current;
    if (!el || done) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && loadMore(), { rootMargin: "800px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [loadMore, done, cards.length]);

  const onResult = useCallback((ev: FeedEvent | null, correct?: boolean) => {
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
        {cards.map((c) => (
          <div key={c.id}>{renderCard(c, onResult)}</div>
        ))}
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
