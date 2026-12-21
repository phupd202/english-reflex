"use client";

import Link from "next/link";
import { useState } from "react";
import { sfx } from "@/lib/sfx";
import { speak } from "@/lib/tts";

export function ReadDone({ passageKey, text, alreadyRead }: { passageKey: string; text: string; alreadyRead: boolean }) {
  const [done, setDone] = useState(alreadyRead);
  const [playing, setPlaying] = useState(false);
  return (
    <div className="mt-8 grid gap-3">
      <button
        className="btn btn-ghost"
        onClick={() => {
          if (playing) {
            speechSynthesis.cancel();
            setPlaying(false);
          } else {
            speak(text, 0.85);
            setPlaying(true);
          }
        }}
      >
        {playing ? "⏹ Dừng đọc" : "🎧 Nghe cả bài"}
      </button>
      {done ? (
        <Link href="/" className="btn btn-primary">✓ Đã đọc · Về feed</Link>
      ) : (
        <button
          className="btn btn-primary"
          onClick={async () => {
            setDone(true);
            sfx.win();
            await fetch("/api/read", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: passageKey }) });
          }}
        >
          Mình đọc xong rồi 🎉
        </button>
      )}
    </div>
  );
}
