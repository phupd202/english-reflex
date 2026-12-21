import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const AUTH_COOKIE = "er_auth";

/** Token cookie = sha256(passcode) → đổi passcode là mọi phiên cũ mất hiệu lực. */
export function tokenFor(passcode: string) {
  return createHash("sha256").update(`english-reflex:${passcode}`).digest("hex");
}

export function authEnabled() {
  return !!process.env.APP_PASSCODE;
}

export function checkPasscode(input: string) {
  const expected = process.env.APP_PASSCODE ?? "";
  const a = Buffer.from(tokenFor(input));
  const b = Buffer.from(tokenFor(expected));
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function isAuthed() {
  if (!authEnabled()) return true;
  const c = (await cookies()).get(AUTH_COOKIE)?.value;
  return !!c && c === tokenFor(process.env.APP_PASSCODE!);
}

/** Dùng trong route handler: trả Response 401 nếu chưa đăng nhập. */
export async function requireAuth(): Promise<Response | null> {
  return (await isAuthed()) ? null : Response.json({ error: "unauthorized" }, { status: 401 });
}
