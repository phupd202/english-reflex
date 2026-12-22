import Link from "next/link";
import { requirePageAuth } from "@/lib/auth";
import { q, q1 } from "@/lib/db";
import { getStats } from "@/lib/feed";
import { learningDay } from "@/lib/srs";

export const dynamic = "force-dynamic";

export default async function ProgressPage() {
  await requirePageAuth();
  const stats = await getStats();
  const [boxes, total, acc, speed, days, passages] = await Promise.all([
    q<{ box: number; n: string }>("SELECT box, count(*) AS n FROM item_state GROUP BY box ORDER BY box"),
    q1<{ n: string }>("SELECT count(*) AS n FROM items"),
    q1<{ ok: string; n: string }>(
      "SELECT count(*) FILTER (WHERE correct) AS ok, count(*) AS n FROM review_logs WHERE at > now() - interval '7 days'",
    ),
    q<{ wk: string; ms: string }>(
      `SELECT to_char(date_trunc('week', at), 'DD/MM') AS wk, avg(ms)::int AS ms FROM review_logs
       WHERE correct = true AND at >= now() - interval '28 days' AND ms < 30000 AND kind <> 'flip' GROUP BY date_trunc('week', at) ORDER BY date_trunc('week', at) DESC LIMIT 4`,
    ),
    q<{ day: string | Date; cards: number; goal_met: boolean }>(
      "SELECT day, cards, goal_met FROM daily ORDER BY day DESC LIMIT 28",
    ),
    q1<{ n: string }>("SELECT count(*) AS n FROM passages WHERE read_at IS NOT NULL"),
  ]);

  const byBox = new Map(boxes.map((b) => [b.box, Number(b.n)]));
  const mastered = [4, 5, 6].reduce((s, b) => s + (byBox.get(b) ?? 0), 0);
  const learning = [0, 1, 2, 3].reduce((s, b) => s + (byBox.get(b) ?? 0), 0);
  const accuracy = acc && Number(acc.n) ? Math.round((Number(acc.ok) / Number(acc.n)) * 100) : null;

  // Lịch 28 ngày gần nhất
  const map = new Map(days.map((d) => [(d.day instanceof Date ? d.day.toISOString() : String(d.day)).slice(0, 10), d]));
  const today = new Date(learningDay() + "T00:00:00Z");
  const cal = Array.from({ length: 28 }, (_, i) => {
    const d = new Date(today);
    d.setUTCDate(d.getUTCDate() - (27 - i));
    const k = d.toISOString().slice(0, 10);
    return { k, d: map.get(k) };
  });
  const maxCards = Math.max(10, ...cal.map((c) => c.d?.cards ?? 0));

  return (
    <main className="pt-safe mx-auto max-w-md px-4 pb-32">
      <h1 className="mt-6 text-2xl font-extrabold">📈 Tiến độ</h1>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Tile big={`🔥 ${stats.streak}`} label="ngày liên tiếp" />
        <Tile big={`${mastered}`} label="mục đã chắc (≥ 7 ngày)" />
        <Tile big={`${learning}`} label="mục đang học" />
        <Tile big={accuracy === null ? "–" : `${accuracy}%`} label="đúng trong 7 ngày" />
      </div>

      <section className="card mt-4">
        <h2 className="mb-1 font-bold">Hành trình 30 ngày</h2>
        <p className="mb-3 text-sm text-neutral-500">
          {stats.learned + learning > 0 ? `${mastered + learning}/${total?.n ?? 0} mục đã gặp` : "Bắt đầu lướt để mở khoá từ đầu tiên"} · {passages?.n ?? 0} bài đã đọc
        </p>
        <div className="grid grid-cols-7 gap-1.5">
          {cal.map(({ k, d }) => (
            <div
              key={k}
              title={`${k}: ${d?.cards ?? 0} thẻ`}
              className={`aspect-square rounded-lg ${d?.goal_met ? "bg-emerald-500" : d?.cards ? "bg-emerald-200 dark:bg-emerald-800" : "bg-neutral-100 dark:bg-white/5"}`}
              style={d?.cards && !d.goal_met ? { opacity: 0.4 + 0.6 * (d.cards / maxCards) } : undefined}
            />
          ))}
        </div>
        <p className="mt-2 text-xs text-neutral-400">Ô xanh đậm = đạt mục tiêu ngày.</p>
      </section>

      <section className="card mt-4">
        <h2 className="mb-1 font-bold">⚡ Tốc độ phản xạ</h2>
        <p className="mb-3 text-sm text-neutral-500">Thời gian trung bình để trả lời đúng, theo tuần. Càng ngắn càng tốt.</p>
        {speed.length === 0 ? (
          <p className="text-sm text-neutral-400">Chưa có dữ liệu.</p>
        ) : (
          <div className="grid gap-2">
            {[...speed].reverse().map((s) => (
              <div key={s.wk} className="flex items-center gap-3 text-sm">
                <span className="w-20 shrink-0 text-neutral-500">Tuần {s.wk}</span>
                <div className="h-3 flex-1 rounded-full bg-neutral-100 dark:bg-white/5">
                  <div className="h-3 rounded-full bg-indigo-500" style={{ width: `${Math.min(100, Number(s.ms) / 120)}%` }} />
                </div>
                <span className="w-12 text-right font-semibold">{(Number(s.ms) / 1000).toFixed(1)}s</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="card mt-4">
        <h2 className="mb-3 font-bold">🧠 Các hộp ghi nhớ</h2>
        <div className="flex items-end gap-2">
          {[0, 1, 2, 3, 4, 5, 6].map((b) => {
            const n = byBox.get(b) ?? 0;
            const max = Math.max(1, ...[...byBox.values()]);
            return (
              <div key={b} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-xs font-bold">{n}</span>
                <div className="w-full rounded-t-lg bg-gradient-to-t from-indigo-500 to-emerald-400" style={{ height: `${8 + (n / max) * 80}px` }} />
                <span className="text-[10px] text-neutral-400">{["mới", "1n", "2n", "4n", "7n", "14n", "30n"][b]}</span>
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-neutral-400">Mỗi lần nhớ đúng, thẻ lên hộp và được ôn thưa hơn.</p>
      </section>

      <Link href="/" className="btn btn-primary mt-6 w-full">Lướt tiếp →</Link>
    </main>
  );
}

function Tile({ big, label }: { big: string; label: string }) {
  return (
    <div className="card p-4">
      <div className="text-2xl font-extrabold">{big}</div>
      <div className="text-xs text-neutral-500">{label}</div>
    </div>
  );
}
