import "server-only";
import * as webpush from "web-push";
import { q } from "./db";

export function pushConfigured() {
  return !!(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

let ready = false;
function setup() {
  if (ready) return;
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:you@example.com",
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );
  ready = true;
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
}

/** Gửi tới mọi thiết bị đã đăng ký; tự xoá đăng ký đã hết hạn (404/410). */
export async function sendToAll(payload: PushPayload) {
  if (!pushConfigured()) return { sent: 0, failed: 0, reason: "VAPID chưa cấu hình" };
  setup();
  const subs = await q<{ endpoint: string; p256dh: string; auth: string }>(
    "SELECT endpoint, p256dh, auth FROM push_subs",
  );
  let sent = 0;
  let failed = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(payload),
        { TTL: 60 * 60 * 6, urgency: "normal" },
      );
      sent++;
    } catch (e: any) {
      failed++;
      if (e?.statusCode === 404 || e?.statusCode === 410) {
        await q("DELETE FROM push_subs WHERE endpoint = $1", [s.endpoint]);
      }
    }
  }
  return { sent, failed, total: subs.length };
}
