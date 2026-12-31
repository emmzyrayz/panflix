"use client";

import { useSyncExternalStore } from "react";
import { catalog, episodeName, previewLength, remoteSlug, type Card } from "./data/provider";

type Progress = { slug: string; season: number; episode: number; seconds: number };
type Preferences = {
  theme: "dark" | "light" | "system";
  reduced: boolean;
  saved: string[];
  cards: Record<string, Card>;
  progress: Progress[];
};
const key = "panflix.guest.v1";
const defaults: Preferences = { theme: "dark", reduced: false, saved: [], cards: {}, progress: [] };
const initial = { ...defaults, temporary: false, notice: "", undo: "" };
let snapshot: typeof initial | undefined;
const listeners = new Set<() => void>();

function validProgress(value: unknown): value is Progress {
  if (!value || typeof value !== "object") return false;
  const { slug, seconds, season, episode } = value as Partial<Progress>;
  const item = slug && catalog.find(slug);
  return !!item && typeof seconds === "number" && seconds > 0 && seconds < previewLength &&
    typeof season === "number" && typeof episode === "number" &&
    (item.kind === "Movie" ? season === 1 && episode === 1 : !!episodeName(item, season, episode));
}

function read() {
  try {
    const data: Partial<Preferences> | null = JSON.parse(localStorage.getItem(key) ?? "null");
    if (!data) return initial;
    const ids = Array.isArray(data.saved) ? data.saved : [];
    const cards: Record<string, Card> = {};
    for (const slug of ids) {
      if (typeof slug !== "string" || !remoteSlug(slug)) continue;
      const card = data.cards?.[slug];
      if (!card || typeof card.name !== "string" || !Number.isInteger(card.year) ||
          (card.kind !== "Movie" && card.kind !== "Series")) continue;
      const {name, year, kind, poster} = card;
      cards[slug] = { slug, name, year, kind, poster: typeof poster === "string" && /^\/[\w-]+\.(jpg|png|webp)$/i.test(poster) ? poster : undefined };
    }
    return {
      ...initial,
      theme: data.theme === "system" || data.theme === "light" ? data.theme : defaults.theme,
      reduced: data.reduced === true,
      cards,
      saved: [...new Set(ids.filter(id => typeof id === "string" && (catalog.find(id) || Object.hasOwn(cards,id))))],
      progress: Array.isArray(data.progress) ? data.progress.filter(validProgress) : []
    };
  } catch {
    return { ...initial, temporary: true };
  }
}

function current(): typeof initial {
  return snapshot ??= read();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useGuest() {
  return useSyncExternalStore(subscribe, current, () => initial);
}

export function update(patch: Partial<typeof initial>) {
  snapshot = { ...current(), ...patch };
  const { theme, reduced, saved, cards, progress, temporary } = snapshot;
  if (!temporary) {
    try {
      localStorage.setItem(key, JSON.stringify({ theme, reduced, saved, cards: Object.fromEntries(saved.filter(remoteSlug).map(id => [id, cards[id]])), progress }));
    } catch {
      snapshot.temporary = true;
    }
  }
  listeners.forEach(notify => notify());
}

export function save(slug: string, item?: Card) {
  const { saved, cards } = current();
  const removing = saved.includes(slug);
  const card = item ?? catalog.find(slug) ?? cards[slug];
  if (!card) return;
  const { name, kind, year, poster } = card;
  update({
    cards: remoteSlug(slug) ? { ...cards, [slug]: { slug, name, kind, year, poster } } : cards,
    saved: removing ? saved.filter(id => id !== slug) : [slug, ...saved],
    notice: name + (removing ? " removed from watchlist" : " saved to watchlist"),
    undo: removing ? slug : ""
  });
}

export function record(entry: Progress) {
  const rest = current().progress.filter(p => p.slug !== entry.slug);
  update({ progress: validProgress(entry) ? [entry, ...rest] : rest });
}
