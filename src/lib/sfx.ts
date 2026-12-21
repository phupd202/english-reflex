"use client";

/** Âm thanh nhỏ khi trả lời – tạo bằng WebAudio, không cần file. */
let ctx: AudioContext | null = null;

function tone(freq: number, start: number, dur: number, type: OscillatorType = "sine", gain = 0.08) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, ctx.currentTime + start);
  g.gain.linearRampToValueAtTime(gain, ctx.currentTime + start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);
  o.connect(g).connect(ctx.destination);
  o.start(ctx.currentTime + start);
  o.stop(ctx.currentTime + start + dur + 0.02);
}

function ensure() {
  if (typeof window === "undefined") return false;
  if (localStorage.getItem("er_sound") === "off") return false;
  ctx ??= new (window.AudioContext || (window as any).webkitAudioContext)();
  if (ctx.state === "suspended") ctx.resume();
  return true;
}

export const sfx = {
  correct(combo = 1) {
    if (!ensure()) return;
    const base = 660 + Math.min(combo, 8) * 30;
    tone(base, 0, 0.12, "triangle");
    tone(base * 1.5, 0.08, 0.18, "triangle");
  },
  wrong() {
    if (!ensure()) return;
    tone(220, 0, 0.18, "sine", 0.06);
  },
  tap() {
    if (!ensure()) return;
    tone(520, 0, 0.05, "triangle", 0.04);
  },
  win() {
    if (!ensure()) return;
    [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.25, "triangle"));
  },
};
