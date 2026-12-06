import type { Zustand } from "./types";

/** Erfundene Beispieldaten aus dem Brief. Dienen als Testfälle und zum Ausprobieren. */
export const beispielZustand = (): Zustand => ({
  version: 1,
  basis: "soll",
  zinsart: "nominal",
  plattformen: [
    { id: "monefit", name: "Monefit", typ: "p2p" },
    { id: "maclear", name: "Maclear", typ: "p2p" },
    { id: "etf", name: "ETF-Sparplan", typ: "etf" },
  ],
  positionen: [
    { id: "nv", plattformId: "monefit", name: "Normaler Vault", startkapital: 3000, zinsPa: 7.5, startdatum: "2025-02-01", zinsModus: "monatlich", ist: [{ datum: "2026-09-30", betrag: 18.49 }, { datum: "2026-10-31", betrag: 18.4 }] },
    { id: "v1", plattformId: "monefit", name: "Vault 1", startkapital: 2000, zinsPa: 8, startdatum: "2025-06-01", zinsModus: "wiederanlage", ist: [{ datum: "2026-10-31", betrag: 2231.7 }] },
    { id: "v2", plattformId: "monefit", name: "Vault 2", startkapital: 2500, zinsPa: 8, startdatum: "2026-01-15", zinsModus: "wiederanlage" },
    { id: "p1", plattformId: "maclear", name: "Projekt 1", startkapital: 1500, zinsPa: 9.5, startdatum: "2025-09-01", zinsModus: "wiederanlage", ist: [{ datum: "2026-08-31", betrag: 1651.2 }, { datum: "2026-11-01", betrag: 1668.4 }] },
    { id: "p2", plattformId: "maclear", name: "Projekt 2", startkapital: 1000, zinsPa: 11, startdatum: "2026-04-01", zinsModus: "wiederanlage" },
    { id: "p0", plattformId: "maclear", name: "Projekt 0", startkapital: 1000, zinsPa: 10, startdatum: "2025-03-01", zinsModus: "wiederanlage", abschluss: { datum: "2026-09-01", auszahlung: 1150 } },
    { id: "e1", plattformId: "etf", name: "MSCI World", startkapital: 0, zinsPa: 6, startdatum: "2026-05-01", zinsModus: "wiederanlage", sparrate: 100, ist: [{ datum: "2026-11-01", betrag: 596.4 }] },
  ],
});
