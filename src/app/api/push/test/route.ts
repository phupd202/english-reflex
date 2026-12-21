import { requireAuth } from "@/lib/auth";
import { sendToAll } from "@/lib/push";

export async function POST() {
  const deny = await requireAuth();
  if (deny) return deny;
  const r = await sendToAll({ title: "English Reflex 🌱", body: "Thông báo thử: mọi thứ đã sẵn sàng!", url: "/" });
  return Response.json(r);
}
