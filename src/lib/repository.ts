import { Capacitor } from "@capacitor/core";
import { createStore, get, set } from "idb-keyval";
import { leererZustand, type Zustand } from "./types";

/** Alle Datenzugriffe laufen über dieses Interface. Ein späterer Cloud-Abgleich ersetzt nur die Umsetzung. */
export interface Repository {
  laden(): Promise<Zustand>;
  speichern(zustand: Zustand): Promise<void>;
}

const KEY = "zustand.v1";
const store = createStore("wachstum", "daten");

/** Prüft eine Struktur (z. B. aus einem Import) und ergänzt fehlende Felder. */
export function pruefen(x: unknown): Zustand {
  const o = x as Partial<Zustand> | null;
  if (!o || !Array.isArray(o.plattformen) || !Array.isArray(o.positionen))
    throw new Error("Die Datei enthält keine Finance-Tracking-Daten.");
  for (const p of o.positionen) {
    if (typeof p.id !== "string" || typeof p.plattformId !== "string" || typeof p.startkapital !== "number" || typeof p.startdatum !== "string")
      throw new Error("Die Datei enthält eine ungültige Position.");
  }
  return {
    ...leererZustand(),
    plattformen: o.plattformen.map((p) => ({ ...p, typ: p.typ === "etf" ? "etf" : "p2p" })),
    positionen: o.positionen,
    basis: o.basis === "ist" ? "ist" : "soll",
    zinsart: o.zinsart === "effektiv" ? "effektiv" : "nominal",
  };
}

export const indexedDbRepository: Repository = {
  async laden() {
    const x = await get(KEY, store);
    return x ? pruefen(x) : leererZustand();
  },
  async speichern(z) {
    await set(KEY, z, store);
  },
};

/* ---------- Sicherung ---------- */

const dateiname = () => `finance-tracking-sicherung-${new Date().toISOString().slice(0, 10)}.json`;

export async function exportieren(z: Zustand): Promise<void> {
  const json = JSON.stringify({ app: "wachstum", exportiert: new Date().toISOString(), ...z }, null, 2);
  if (Capacitor.isNativePlatform()) {
    const { Filesystem, Directory, Encoding } = await import("@capacitor/filesystem");
    const { Share } = await import("@capacitor/share");
    const r = await Filesystem.writeFile({ path: dateiname(), data: json, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ title: "Finance-Tracking-Sicherung", files: [r.uri] });
    return;
  }
  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = dateiname();
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function importieren(datei: File): Promise<Zustand> {
  let x: unknown;
  try {
    x = JSON.parse(await datei.text());
  } catch {
    throw new Error("Die Datei ist kein gültiges JSON.");
  }
  return pruefen(x);
}
