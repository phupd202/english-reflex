import { requireAuth } from "@/lib/auth";
import { buildFeed } from "@/lib/feed";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const deny = await requireAuth();
  if (deny) return deny;
  const body = await req.json().catch(() => ({}));
  const seen: string[] = Array.isArray(body?.seen) ? body.seen.filter((s: unknown) => typeof s === "string").slice(-300) : [];
  return Response.json(await buildFeed(seen));
}
