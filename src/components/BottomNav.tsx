"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

const TABS = [
  { href: "/", icon: "🏠", label: "Feed" },
  { href: "/saved", icon: "❤️", label: "Đã lưu" },
  { href: "/progress", icon: "📈", label: "Tiến độ" },
  { href: "/settings", icon: "⚙️", label: "Cài đặt" },
];

export function BottomNav() {
  const path = usePathname();

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);

  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-black/5 bg-[var(--color-paper)]/90 backdrop-blur-lg dark:border-white/5 dark:bg-[#111318]/90">
      <div className="mx-auto flex max-w-md justify-around pt-1.5">
        {TABS.map((t) => {
          const active = t.href === "/" ? path === "/" : path.startsWith(t.href);
          return (
            <Link
              key={t.href}
              href={t.href}
              onClick={() => t.href === "/" && active && window.scrollTo({ top: 0, behavior: "smooth" })}
              className={`flex w-16 flex-col items-center gap-0.5 rounded-xl py-1 text-[11px] font-semibold transition ${
                active ? "text-indigo-600 dark:text-indigo-300" : "text-neutral-400 grayscale"
              }`}
            >
              <span className="text-xl leading-none">{t.icon}</span>
              {t.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
