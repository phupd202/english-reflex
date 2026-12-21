import { requireAuth } from "@/lib/auth";
import { q } from "@/lib/db";

export async function POST(req: Request) {
  const deny = await requireAuth();
  if (deny) return deny;
  const b = await req.json();
  const clamp = (v: unknown, lo: number, hi: number, d: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d;
  };
  await q(
    "UPDATE settings SET new_per_day = $1, max_reviews = $2, reminder_hour = $3 WHERE id = 1",
    [clamp(b.new_per_day, 1, 15, 5), clamp(b.max_reviews, 5, 60, 20), clamp(b.reminder_hour, 0, 23, 20)],
  );
  return Response.json({ ok: true });
}
