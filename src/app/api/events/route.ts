import { requireAuth } from "@/lib/auth";
import { handleEvent } from "@/lib/events";
import { getStats } from "@/lib/feed";
import type { FeedEvent } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const deny = await requireAuth();
  if (deny) return deny;
  const body = await req.json().catch(() => null);
  const events: FeedEvent[] = Array.isArray(body?.events) ? body.events : body ? [body] : [];
  for (const ev of events) await handleEvent(ev);
  return Response.json({ ok: true, stats: await getStats() });
}
