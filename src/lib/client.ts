"use client";

import type { FeedEvent, FeedResponse, Stats } from "./types";

const QUEUE_KEY = "er_event_queue";

function readQueue(): FeedEvent[] {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]");
  } catch {
    return [];
  }
}

/** Gửi sự kiện; mất mạng thì lưu tạm vào localStorage và gửi lại lần sau. */
export async function sendEvent(ev: FeedEvent): Promise<Stats | null> {
  const events = [...readQueue(), ev];
  try {
    const res = await fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ events }),
      keepalive: true,
    });
    if (res.status === 401) {
      location.href = "/login";
      return null;
    }
    if (!res.ok) throw new Error(String(res.status));
    localStorage.removeItem(QUEUE_KEY);
    return (await res.json()).stats as Stats;
  } catch {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(events.slice(-200)));
    return null;
  }
}

export async function fetchFeed(seen: string[]): Promise<FeedResponse> {
  const pending = readQueue();
  if (pending.length) {
    await fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ events: pending }),
    })
      .then((r) => r.ok && localStorage.removeItem(QUEUE_KEY))
      .catch(() => {});
  }
  const res = await fetch("/api/feed", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ seen }),
  });
  if (res.status === 401) {
    location.href = "/login";
    throw new Error("unauthorized");
  }
  if (!res.ok) throw new Error("feed " + res.status);
  return res.json();
}
