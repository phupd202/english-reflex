export type ItemType = "word" | "phrasal" | "collocation" | "pattern";

export interface ItemView {
  key: string;
  type: ItemType;
  text: string;
  pos?: string | null;
  ipa?: string | null;
  meaning_vi: string;
  example: string;
  example_vi?: string | null;
  topic?: string | null;
}

interface Base {
  id: string;
}

export type Card =
  | (Base & { kind: "new"; item: ItemView; saved: boolean })
  | (Base & { kind: "flip"; item: ItemView })
  | (Base & { kind: "choice"; item: ItemView; options: string[]; answer: string })
  | (Base & { kind: "cloze"; item: ItemView; sentence: string; options: string[]; answer: string })
  | (Base & { kind: "listen"; item: ItemView; options: string[]; answer: string })
  | (Base & { kind: "scramble"; item: ItemView; answer: string })
  | (Base & { kind: "sentence"; item: ItemView; answer: string; pieces: string[] })
  | (Base & { kind: "match"; pairs: { key: string; text: string; meaning: string }[] })
  | (Base & { kind: "fact"; key: string; topic: string; body: string; body_vi: string; saved: boolean })
  | (Base & { kind: "snippet"; key: string; title: string; topic: string; excerpt: string; glossary: Record<string, string>; saved: boolean })
  | (Base & { kind: "milestone"; streak: number; cards: number; correct: number })
  | (Base & { kind: "end" });

export type CardKind = Card["kind"];

export interface Stats {
  day: string;
  dueLeft: number;
  newToday: number;
  newPerDay: number;
  cardsToday: number;
  goalMet: boolean;
  streak: number;
  learned: number;
}

export interface FeedResponse {
  cards: Card[];
  stats: Stats;
  done: boolean;
}

export type FeedEvent =
  | { type: "intro"; itemKey: string }
  | { type: "review"; itemKey: string; kind: CardKind; correct: boolean; ms: number; grade?: 1 | 2 | 3 | 4 }
  | { type: "light"; kind: CardKind; correct: boolean }
  | { type: "save"; kind: "item" | "fact" | "passage"; ref: string; on: boolean }
  | { type: "seen-fact"; ref: string };
