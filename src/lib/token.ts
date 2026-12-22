import { createHash } from "node:crypto";

export const AUTH_COOKIE = "er_auth";

/** Token cookie = sha256(passcode) → đổi passcode là mọi phiên cũ mất hiệu lực. */
export function tokenFor(passcode: string) {
  return createHash("sha256").update(`english-reflex:${passcode}`).digest("hex");
}

/** Cookie hợp lệ? (không bật passcode = luôn hợp lệ, chỉ dùng khi chạy local) */
export function validToken(cookie: string | undefined) {
  const pass = process.env.APP_PASSCODE;
  if (!pass) return true;
  return !!cookie && cookie === tokenFor(pass);
}
