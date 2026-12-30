"use client";

import { useSyncExternalStore } from "react";
import { catalog, episodeName, previewLength } from "./data/provider";

type Progress = { slug: string; season: number; episode: number; seconds: number };
type Preferences = {
  theme: "dark" | "light" | "system";
  reduced: boolean;
  saved: string[];
  progress: Progress[];
};
const key = "panflix.guest.v1";
const defaults: Preferences = { theme: "dark", reduced: false, saved: [], progress: [] };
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
    return {
      ...initial,
      theme: data.theme === "system" || data.theme === "light" ? data.theme : defaults.theme,
      reduced: data.reduced === true,
      saved: [...new Set(ids.filter(id => typeof id === "string" && catalog.find(id)))],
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
  const { theme, reduced, saved, progress, temporary } = snapshot;
  if (!temporary) {
    try {
      localStorage.setItem(key, JSON.stringify({ theme, reduced, saved, progress }));
    } catch {
      snapshot.temporary = true;
    }
  }
  listeners.forEach(notify => notify());
}

export function save(slug: string) {
  const { saved } = current();
  const removing = saved.includes(slug);
  update({
    saved: removing ? saved.filter(id => id !== slug) : [slug, ...saved],
    notice: catalog.find(slug)?.name + (removing ? " removed from watchlist" : " saved to watchlist"),
    undo: removing ? slug : ""
  });
}

export function record(entry: Progress) {
  const rest = current().progress.filter(p => p.slug !== entry.slug);
  update({ progress: validProgress(entry) ? [entry, ...rest] : rest });
}
