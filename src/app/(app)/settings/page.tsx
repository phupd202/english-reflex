import { SettingsForm } from "@/components/SettingsForm";
import { authEnabled, requirePageAuth } from "@/lib/auth";
import { q1 } from "@/lib/db";
import { pushConfigured } from "@/lib/push";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  await requirePageAuth();
  const s = await q1<{ new_per_day: number; max_reviews: number; reminder_hour: number }>(
    "SELECT new_per_day, max_reviews, reminder_hour FROM settings WHERE id = 1",
  );
  return (
    <main className="pt-safe mx-auto max-w-md px-4 pb-32">
      <h1 className="mt-6 text-2xl font-extrabold">⚙️ Cài đặt</h1>
      <SettingsForm
        initial={s ?? { new_per_day: 5, max_reviews: 20, reminder_hour: 20 }}
        pushReady={pushConfigured()}
        vapidKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""}
        canLogout={authEnabled()}
      />
    </main>
  );
}
