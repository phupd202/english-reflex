import { requireAuth } from "@/lib/auth";
import { q } from "@/lib/db";

export async function POST(req: Request) {
  const deny = await requireAuth();
  if (deny) return deny;
  const sub = await req.json();
  if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) {
    return Response.json({ error: "invalid subscription" }, { status: 400 });
  }
  await q(
    `INSERT INTO push_subs (endpoint, p256dh, auth) VALUES ($1, $2, $3)
     ON CONFLICT (endpoint) DO UPDATE SET p256dh = $2, auth = $3`,
    [sub.endpoint, sub.keys.p256dh, sub.keys.auth],
  );
  return Response.json({ ok: true });
}

export async function DELETE(req: Request) {
  const deny = await requireAuth();
  if (deny) return deny;
  const { endpoint } = await req.json();
  await q("DELETE FROM push_subs WHERE endpoint = $1", [endpoint]);
  return Response.json({ ok: true });
}
