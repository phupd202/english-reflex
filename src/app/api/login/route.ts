import { AUTH_COOKIE, checkPasscode, tokenFor } from "@/lib/auth";

export async function POST(req: Request) {
  const form = await req.formData();
  const pass = String(form.get("passcode") ?? "");
  const url = new URL(req.url);
  if (!process.env.APP_PASSCODE || !checkPasscode(pass)) {
    return Response.redirect(new URL("/login?err=1", url), 303);
  }
  const res = new Response(null, { status: 303, headers: { Location: "/" } });
  res.headers.append(
    "Set-Cookie",
    `${AUTH_COOKIE}=${tokenFor(pass)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 400}${url.protocol === "https:" ? "; Secure" : ""}`,
  );
  return res;
}
