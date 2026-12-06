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
  laufzeitEnde?: string;
  sparrate?: number;
  ist?: Eintrag[];
  abschluss?: { datum: string; auszahlung: number };
};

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
