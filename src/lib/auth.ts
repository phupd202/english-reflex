import "server-only";
import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AUTH_COOKIE, tokenFor, validToken } from "./token";

export { AUTH_COOKIE, tokenFor };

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
  return validToken((await cookies()).get(AUTH_COOKIE)?.value);
}

/** Dùng trong route handler: trả Response 401 nếu chưa đăng nhập. */
export async function requireAuth(): Promise<Response | null> {
  return (await isAuthed()) ? null : Response.json({ error: "unauthorized" }, { status: 401 });
}

/**
 * Dùng trong trang server đọc dữ liệu: lớp kiểm tra thứ 2 sau proxy.ts
 * (không chỉ dựa vào proxy — nếu proxy bị vượt qua, dữ liệu vẫn được bảo vệ).
 */
export async function requirePageAuth() {
  if (!(await isAuthed())) redirect("/login");
}
