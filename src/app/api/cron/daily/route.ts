import { q1 } from "@/lib/db";
import { getStats } from "@/lib/feed";
import { sendToAll } from "@/lib/push";

export const dynamic = "force-dynamic";

/**
 * Vercel Cron gọi mỗi ngày (xem vercel.json, 13:00 UTC = 20:00 giờ VN).
 * Nếu dùng cron ngoài chạy mỗi giờ: gọi /api/cron/daily?hourly=1 → chỉ gửi đúng giờ đã chọn trong Cài đặt.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const url = new URL(req.url);
  if (url.searchParams.get("hourly")) {
    const s = await q1<{ reminder_hour: number }>("SELECT reminder_hour FROM settings WHERE id = 1");
    const vnHour = (new Date().getUTCHours() + 7) % 24;
    if (vnHour !== (s?.reminder_hour ?? 20)) return Response.json({ skipped: "not reminder hour" });
  }

  const st = await getStats();
  if (st.goalMet) return Response.json({ skipped: "goal already met" });

  const newLeft = Math.max(0, st.newPerDay - st.newToday);
  const parts = [];
  if (st.dueLeft) parts.push(`${st.dueLeft} thẻ ôn`);
  if (newLeft) parts.push(`${newLeft} từ mới`);
  const body = parts.length
    ? `${parts.join(" + ")} đang chờ bạn ☕ (~10 phút)`
    : "Lướt vài thẻ cho tỉnh não nhé ☕";
  const title = st.streak > 0 ? `🔥 Giữ chuỗi ${st.streak} ngày!` : "English Reflex 🌱";
  return Response.json(await sendToAll({ title, body, url: "/" }));
}
