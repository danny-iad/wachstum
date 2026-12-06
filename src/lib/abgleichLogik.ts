import type { Zustand } from "./types";

/* ---------- Reine Entscheidungslogik (getestet) ---------- */

export type Meta = {
  /** Online-Version, auf der der lokale Stand beruht. null = noch nie abgeglichen. */
  version: number | null;
  /** Lokal geändert seit dem letzten Abgleich. */
  dirty: boolean;
  /** Zeitpunkt der letzten lokalen Änderung (ms), entscheidet bei Konflikten. */
  geaendert: number;
};

export type Entscheid = "nichts" | "hochladen" | "herunterladen" | "konflikt";

export function entscheiden(meta: Meta, online: number | null): Entscheid {
  if (online === null) return "hochladen";
  if (online === meta.version) return meta.dirty ? "hochladen" : "nichts";
  return meta.dirty ? "konflikt" : "herunterladen";
}

/** Bei einem Konflikt gewinnt die jüngere Änderung. Gleichstand: online gewinnt. */
export const lokalGewinnt = (lokal: number, online: number) => lokal > online;

export const istLeer = (z: Zustand) => !z.plattformen.length && !z.positionen.length;
