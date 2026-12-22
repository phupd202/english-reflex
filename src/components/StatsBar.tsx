"use client";

import { useEffect, useState } from "react";
import type { Stats } from "@/lib/types";

/** Thanh trên cùng kiểu "Stories": chuỗi ngày, vòng tiến độ, số thẻ ôn và từ mới. */
export function StatsBar({ stats }: { stats: Stats | null }) {
  // Lời chào theo giờ trên máy người dùng: chỉ tính ở client để tránh lệch HTML server/client (React #418)
  const [hello, setHello] = useState("");
  useEffect(() => setHello(greeting()), []);
  const newLeft = stats ? Math.max(0, stats.newPerDay - stats.newToday) : 0;
  const total = stats ? stats.dueLeft + newLeft : 1;
  const progress = stats ? (stats.goalMet ? 1 : stats.cardsToday / Math.max(1, stats.cardsToday + total * 2)) : 0;

  return (
    <div className="pt-safe sticky top-0 z-20 bg-[var(--color-paper)]/85 backdrop-blur-lg dark:bg-[#111318]/85">
      <div className="flex items-center gap-3 px-4 py-3">
        <Ring value={progress} done={!!stats?.goalMet} />
        <div className="flex-1">
          <div className="text-[15px] font-extrabold leading-tight">
            {stats?.goalMet ? "Hôm nay xong rồi ✨" : hello || "\u00a0"}
          </div>
          <div className="text-xs text-neutral-500">
            {stats ? `${stats.learned} mục đã thuộc · ${stats.cardsToday} thẻ hôm nay` : "Đang tải…"}
          </div>
        </div>
        <Bubble emoji="🔁" value={stats?.dueLeft ?? "–"} label="ôn" />
        <Bubble emoji="🆕" value={stats ? newLeft : "–"} label="mới" />
        <Bubble emoji="🔥" value={stats?.streak ?? "–"} label="ngày" hot={!!stats?.streak} />
      </div>
    </div>
  );
}

function greeting() {
  const h = new Date().getHours();
  if (h < 11) return "Good morning ☀️";
  if (h < 14) return "Lunch break? 🍜";
  if (h < 18) return "Good afternoon 🌿";
  return "Good evening 🌙";
}

function Bubble({ emoji, value, label, hot }: { emoji: string; value: number | string; label: string; hot?: boolean }) {
  return (
    <div
      className={`flex w-12 flex-col items-center rounded-2xl py-1 ${
        hot ? "bg-orange-100 dark:bg-orange-500/20" : "bg-white dark:bg-white/5"
      } shadow-sm`}
    >
      <span className="text-sm leading-none">{emoji}</span>
      <span className="text-sm font-extrabold leading-tight">{value}</span>
      <span className="text-[10px] leading-none text-neutral-500">{label}</span>
    </div>
  );
}

function Ring({ value, done }: { value: number; done: boolean }) {
  const r = 18;
  const c = 2 * Math.PI * r;
  return (
    <svg width="44" height="44" viewBox="0 0 44 44" className="shrink-0 -rotate-90">
      <circle cx="22" cy="22" r={r} fill="none" strokeWidth="5" className="stroke-neutral-200 dark:stroke-white/10" />
      <circle
        cx="22" cy="22" r={r} fill="none" strokeWidth="5" strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, value))}
        className={`transition-all duration-700 ${done ? "stroke-emerald-500" : "stroke-indigo-500"}`}
      />
    </svg>
  );
}
