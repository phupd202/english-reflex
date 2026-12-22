import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, validToken } from "@/lib/token";

/**
 * Chặn trang khi chưa đăng nhập, trước khi render → layout và trang Feed được render tĩnh
 * (HTML phục vụ ngay từ CDN, không phải chạy function).
 * API tự kiểm tra (trả 401 JSON); các trang đọc DB kiểm tra lại lần nữa (requirePageAuth).
 */
export function proxy(req: NextRequest) {
  const authed = validToken(req.cookies.get(AUTH_COOKIE)?.value);
  const isLogin = req.nextUrl.pathname === "/login";
  if (!authed && !isLogin) return NextResponse.redirect(new URL("/login", req.url));
  if (authed && isLogin && process.env.APP_PASSCODE) return NextResponse.redirect(new URL("/", req.url));
  return NextResponse.next();
}

export const config = {
  // Bỏ qua API, file tĩnh, icon, manifest, service worker
  matcher: ["/((?!api|_next/static|_next/image|icon.svg|apple-icon|favicon.ico|manifest.webmanifest|sw.js).*)"],
};
