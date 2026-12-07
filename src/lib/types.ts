export type PlattformTyp = "p2p" | "etf";

export type Plattform = { id: string; name: string; typ: PlattformTyp };

export type Eintrag = { datum: string; betrag: number };

export type Position = {
  id: string;
  plattformId: string;
  name: string;
  startkapital: number;
  zinsPa: number;
  startdatum: string;
  zinsModus: "wiederanlage" | "monatlich";
  /** Fälligkeit. Fehlt = offene Laufzeit. */
  laufzeitEnde?: string;
  /** Bonuszins p.a. zusätzlich zum Nominalzins (z. B. Aktion der Plattform). */
  bonusPa?: number;
  /** Nur bei Ausschüttung: «stichtag» = fester Monatsbetrag am Valutatag (30/360), sonst Monatsende taggenau (act/365). */
  zinstermin?: Zinstermin;
  sparrate?: number;
  /** ETF: Ertragsverwendung. Fehlt = thesaurierend. */
  ertrag?: "thesaurierend" | "ausschuettend";
  /** ETF ausschüttend: Ausschüttungsrendite p.a. (Teil der Gesamtrendite `zinsPa`). */
  ausschuettungPa?: number;
  /** ETF ausschüttend: Ausschüttungsintervall in Monaten. */
  intervall?: Intervall;
  ist?: Eintrag[];
  abschluss?: { datum: string; auszahlung: number };
};

export type Zinstermin = "monatsende" | "stichtag";
export type Intervall = 1 | 3 | 6 | 12;

export type Zinsart = "nominal" | "effektiv";
export type Basis = "soll" | "ist";

export type Zustand = {
  version: 1;
  plattformen: Plattform[];
  positionen: Position[];
  basis: Basis;
  zinsart: Zinsart;
};

export const leererZustand = (): Zustand => ({
  version: 1,
  plattformen: [],
  positionen: [],
  basis: "soll",
  zinsart: "nominal",
});
