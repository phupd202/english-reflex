"use client";

import { useEffect, useState } from "react";
import { speak } from "@/lib/tts";

interface S {
  new_per_day: number;
  max_reviews: number;
  reminder_hour: number;
}

function urlB64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

export function SettingsForm({
  initial, pushReady, vapidKey, canLogout,
}: { initial: S; pushReady: boolean; vapidKey: string; canLogout: boolean }) {
  const [s, setS] = useState(initial);
  const [saved, setSaved] = useState(false);
  const [pushState, setPushState] = useState<"unknown" | "unsupported" | "need-install" | "off" | "on" | "denied">("unknown");
  const [msg, setMsg] = useState("");
  const [sound, setSound] = useState(true);

  useEffect(() => {
    setSound(localStorage.getItem("er_sound") !== "off");
    (async () => {
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone;
      const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        setPushState(isIOS && !standalone ? "need-install" : "unsupported");
        return;
      }
      if (Notification.permission === "denied") return setPushState("denied");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      setPushState(sub ? "on" : "off");
    })();
  }, []);

  const save = async (next: S) => {
    setS(next);
    await fetch("/api/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next) });
    setSaved(true);
    setTimeout(() => setSaved(false), 1200);
  };

  const enablePush = async () => {
    setMsg("");
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setPushState("denied");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8Array(vapidKey) });
      const r = await fetch("/api/push/subscribe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub) });
      if (!r.ok) throw new Error("subscribe " + r.status);
      setPushState("on");
      setMsg("Đã bật! Thử bấm “Gửi thông báo thử”.");
    } catch (e: any) {
      setMsg("Lỗi: " + (e?.message ?? e));
    }
  };

  const disablePush = async () => {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      await fetch("/api/push/subscribe", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
      await sub.unsubscribe();
    }
    setPushState("off");
  };

  const test = async () => {
    const r = await fetch("/api/push/test", { method: "POST" }).then((r) => r.json());
    setMsg(r.sent ? `Đã gửi tới ${r.sent} thiết bị 📲` : `Chưa gửi được (${r.reason ?? `lỗi ${r.failed}/${r.total}`})`);
  };

  return (
    <div className="mt-4 grid gap-4">
      <section className="card">
        <h2 className="mb-3 font-bold">🎯 Nhịp học mỗi ngày</h2>
        <Seg label="Từ mới / ngày" value={s.new_per_day} options={[3, 5, 7, 10]} onChange={(v) => save({ ...s, new_per_day: v })} />
        <Seg label="Ôn tối đa / ngày" value={s.max_reviews} options={[10, 20, 30, 40]} onChange={(v) => save({ ...s, max_reviews: v })} />
        <p className="text-xs text-neutral-400">Khuyên dùng: 5 từ mới, 20 thẻ ôn — ít mà chắc. {saved && <b className="text-emerald-500">Đã lưu ✓</b>}</p>
      </section>

      <section className="card">
        <h2 className="mb-1 font-bold">🔔 Nhắc nhở hằng ngày</h2>
        {!pushReady && <p className="mb-2 text-sm text-amber-600">Máy chủ chưa cấu hình khoá VAPID (xem README).</p>}
        {pushState === "need-install" && (
          <div className="rounded-2xl bg-indigo-50 p-4 text-sm dark:bg-indigo-500/10">
            <b>Trên iPhone, cần cài app vào Màn hình chính trước:</b>
            <ol className="mt-2 list-decimal pl-5 leading-relaxed">
              <li>Mở trang này bằng <b>Safari</b></li>
              <li>Bấm nút <b>Chia sẻ</b> (ô vuông có mũi tên ↑)</li>
              <li>Chọn <b>“Thêm vào MH chính”</b></li>
              <li>Mở app từ biểu tượng mới → vào Cài đặt → bật thông báo</li>
            </ol>
          </div>
        )}
        {pushState === "unsupported" && <p className="text-sm text-neutral-500">Trình duyệt này không hỗ trợ thông báo đẩy.</p>}
        {pushState === "denied" && <p className="text-sm text-rose-500">Bạn đã chặn thông báo. Vào Cài đặt iPhone → Thông báo → Reflex để bật lại.</p>}
        {pushState === "off" && <button disabled={!pushReady} className="btn btn-primary mt-2 w-full" onClick={enablePush}>Bật thông báo</button>}
        {pushState === "on" && (
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button className="btn btn-primary" onClick={test}>Gửi thông báo thử</button>
            <button className="btn btn-ghost" onClick={disablePush}>Tắt</button>
          </div>
        )}
        <label className="mt-3 flex items-center justify-between text-sm">
          <span>Giờ nhắc (giờ VN)</span>
          <select
            value={s.reminder_hour}
            onChange={(e) => save({ ...s, reminder_hour: Number(e.target.value) })}
            className="rounded-xl bg-neutral-100 px-3 py-2 font-semibold dark:bg-white/10"
          >
            {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}
          </select>
        </label>
        <p className="mt-1 text-xs text-neutral-400">Mặc định Vercel Cron gửi lúc 20:00. Giờ tuỳ chọn chỉ có tác dụng khi dùng cron theo giờ (xem README).</p>
        {msg && <p className="mt-2 text-sm font-medium">{msg}</p>}
      </section>

      <section className="card">
        <h2 className="mb-3 font-bold">🔊 Âm thanh</h2>
        <label className="flex items-center justify-between text-sm">
          <span>Hiệu ứng âm thanh khi trả lời</span>
          <input
            type="checkbox" checked={sound} className="h-5 w-5 accent-indigo-600"
            onChange={(e) => {
              setSound(e.target.checked);
              localStorage.setItem("er_sound", e.target.checked ? "on" : "off");
            }}
          />
        </label>
        <button className="btn btn-ghost mt-3 w-full" onClick={() => speak("Hello! This is how I sound. Let's practise English together.")}>
          🎧 Thử giọng đọc
        </button>
      </section>

      {canLogout && (
        <form action="/api/logout" method="post">
          <button className="btn btn-ghost w-full">Đăng xuất</button>
        </form>
      )}
    </div>
  );
}

function Seg({ label, value, options, onChange }: { label: string; value: number; options: number[]; onChange: (v: number) => void }) {
  return (
    <div className="mb-3">
      <div className="mb-1.5 text-sm text-neutral-500">{label}</div>
      <div className="grid grid-cols-4 gap-1 rounded-2xl bg-neutral-100 p-1 dark:bg-white/5">
        {options.map((o) => (
          <button
            key={o}
            onClick={() => onChange(o)}
            className={`rounded-xl py-2 text-sm font-bold transition ${value === o ? "bg-white shadow dark:bg-neutral-700" : "text-neutral-500"}`}
          >
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}
