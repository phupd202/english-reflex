import { requireAuth } from "@/lib/auth";
import { withTiming } from "@/lib/db";
import { handleEvent } from "@/lib/events";
import { getStats } from "@/lib/feed";
import type { FeedEvent } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return withTiming(async () => {
    const deny = await requireAuth();
    if (deny) return deny;
    const body = await req.json().catch(() => null);
    const events: FeedEvent[] = Array.isArray(body?.events) ? body.events : body ? [body] : [];
    // Giữ thứ tự: sự kiện sau có thể phụ thuộc sự kiện trước (vd intro rồi review cùng 1 từ)
    for (const ev of events) await handleEvent(ev);
    return Response.json({ ok: true, stats: await getStats() });
  });
}
