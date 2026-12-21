import { requireAuth } from "@/lib/auth";
import { q } from "@/lib/db";
import { handleEvent } from "@/lib/events";

export async function POST(req: Request) {
  const deny = await requireAuth();
  if (deny) return deny;
  const { key } = await req.json();
  const r = await q("UPDATE passages SET read_at = now() WHERE key = $1 AND read_at IS NULL RETURNING key", [key]);
  if (r.length) await handleEvent({ type: "light", kind: "snippet", correct: false });
  return Response.json({ ok: true });
}
