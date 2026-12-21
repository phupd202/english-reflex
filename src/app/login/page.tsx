import { redirect } from "next/navigation";
import { authEnabled, isAuthed } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  if (!authEnabled() || (await isAuthed())) redirect("/");
  const { err } = await searchParams;
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6">
      <div className="mb-6 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/apple-icon" alt="" width={72} height={72} className="mx-auto mb-3 rounded-[22px] shadow-lg shadow-indigo-500/30" />
        <h1 className="text-2xl font-extrabold">English Reflex</h1>
        <p className="text-neutral-500">Lướt để lấy lại phản xạ ✨</p>
      </div>
      <form action="/api/login" method="post" className="card grid gap-3">
        <input
          name="passcode"
          type="password"
          inputMode="text"
          autoFocus
          placeholder="Passcode"
          className="rounded-2xl border-2 border-neutral-200 bg-transparent px-4 py-3 text-lg outline-none focus:border-indigo-500 dark:border-white/10"
        />
        {err && <p className="text-sm text-rose-500">Sai passcode, thử lại nhé.</p>}
        <button className="btn btn-primary">Vào lướt →</button>
      </form>
    </main>
  );
}
