import { describe, expect, it } from "vitest";
import {
  addTage,
  aktiv,
  aufgelaufen,
  ausgezahlt,
  auszahlungen,
  eingezahlt,
  effektivPa,
  etfAusschuettungen,
  iso,
  kurswert,
  r2,
  naechsteAuszahlung,
  pd,
  planBei,
  realisiert,
  saldoAuf,
  sparTermine,
  stichtage,
  summe,
  tage,
  wert,
  wertIst,
  wertSoll,
  type Opt,
} from "./compound";
import { beispielZustand } from "./beispiel";
import type { Position } from "./types";

const STICHTAG = pd("2026-11-15");
const S = beispielZustand();
const pos = (id: string) => S.positionen.find((p) => p.id === id)!;
const cent = (v: number) => Math.round(v * 100) / 100;
const PLAN: Opt = { zinsart: "nominal", basis: "soll" };

describe("Grundlagen", () => {
  it("zählt Tage taggenau", () => {
    expect(tage(pd("2025-02-01"), STICHTAG)).toBe(652);
  });
  it("Vault 1 nach 1, 30 und 365 Tagen", () => {
    const p = pos("v1");
    const s = pd(p.startdatum);
    expect(cent(wertSoll(p, addTage(s, 1)))).toBe(2000.44);
    expect(cent(wertSoll(p, addTage(s, 30)))).toBe(2013.19);
    expect(cent(wertSoll(p, addTage(s, 365)))).toBe(2166.56);
  });
  it("vor dem Start zählt eine Position 0 €", () => {
    expect(wertSoll(pos("v2"), pd("2026-01-14"))).toBe(0);
    expect(wertSoll(pos("v2"), pd("2026-01-15"))).toBe(2500);
  });
  it("effektive Jahresrendite bei Wiederanlage", () => {
    expect(effektivPa(8, "nominal")).toBeCloseTo(0.08328, 5);
    expect(effektivPa(8, "effektiv")).toBe(0.08);
  });
  it("Zinsart effektiv: 8 % ergeben nach 365 Tagen genau 8 %", () => {
    const p = pos("v1");
    expect(cent(wertSoll(p, addTage(pd(p.startdatum), 365), { zinsart: "effektiv", basis: "soll" }))).toBe(2160);
  });
});

describe("Beispieldaten am 15.11.2026", () => {
  const tabelle: [string, number, number][] = [
    ["nv", 3401.92, 401.92],
    ["v1", 2247.32, 247.32],
    ["v2", 2672.23, 172.23],
    ["p1", 1681.98, 181.98],
    ["p2", 1071.12, 71.12],
  ];
  it.each(tabelle)("%s: Gesamtwert und Zinsen", (id, w, z) => {
    const p = pos(id);
    expect(cent(wertSoll(p, STICHTAG))).toBe(w);
    expect(cent(wertSoll(p, STICHTAG) - p.startkapital)).toBe(z);
  });

  it("Summen je Plattform und gesamt", () => {
    const act = aktiv(S.positionen).filter((p) => !p.sparrate && p.sparrate !== 0);
    const mon = act.filter((p) => p.plattformId === "monefit");
    const mac = act.filter((p) => p.plattformId === "maclear");
    expect(summe(mon, (p) => wert(p, STICHTAG))).toBe(8321.47);
    expect(summe(mac, (p) => wert(p, STICHTAG))).toBe(2753.1);
    expect(summe(act, (p) => wert(p, STICHTAG))).toBe(11074.57);
    expect(summe(act, (p) => eingezahlt(p, STICHTAG))).toBe(10000);
    expect(summe(act, (p) => saldoAuf(p, STICHTAG))).toBe(10681.9);
    expect(summe(act, (p) => ausgezahlt(p, STICHTAG))).toBe(392.67);
  });

  it("Prognose gesamt", () => {
    const act = aktiv(S.positionen).filter((p) => p.sparrate == null);
    const f = (j: number) => summe(act, (p) => wert(p, addTage(STICHTAG, 365 * j)));
    expect(Math.abs(f(1) - 12001.37)).toBeLessThanOrEqual(0.011);
    expect(Math.abs(f(3) - 14057.08)).toBeLessThanOrEqual(0.011);
    expect(Math.abs(f(5) - 16426.54)).toBeLessThanOrEqual(0.011);
    expect(Math.abs(f(10) - 24165.46)).toBeLessThanOrEqual(0.011);
  });
});

describe("Normaler Vault (monatlich ausgezahlt)", () => {
  const p = pos("nv");
  it("Auszahlungen, aufgelaufen, Saldo", () => {
    const l = auszahlungen(p, STICHTAG);
    expect(l.length).toBe(21);
    expect(cent(ausgezahlt(p, STICHTAG))).toBe(392.67);
    expect(cent(aufgelaufen(p, STICHTAG))).toBe(9.25);
    expect(cent(saldoAuf(p, STICHTAG))).toBe(3009.25);
    const letzte = l.slice(-4).reverse().map((x) => cent(x.plan));
    expect(letzte).toEqual([19.11, 18.49, 19.11, 19.11]);
  });
  it("nächste Auszahlung am 30.11.2026", () => {
    const n = naechsteAuszahlung(p, STICHTAG);
    expect(n.datum.getDate()).toBe(30);
    expect(n.datum.getMonth()).toBe(10);
    expect(cent(n.betrag)).toBe(18.49);
  });
  it("Prognose", () => {
    expect(cent(wertSoll(p, addTage(STICHTAG, 365)))).toBe(3626.92);
    expect(cent(wertSoll(p, addTage(STICHTAG, 365 * 5)))).toBe(4526.92);
    expect(cent(wertSoll(p, addTage(STICHTAG, 3650)))).toBe(5651.92);
  });
  it("echte Auszahlung ersetzt die berechnete nur bei Bewertung Ist", () => {
    const q: Position = { ...p, ist: [{ datum: "2026-11-02", betrag: 20 }] };
    const ist: Opt = { zinsart: "nominal", basis: "ist" };
    expect(cent(ausgezahlt(q, STICHTAG, ist))).toBe(cent(392.67 - 19.11 + 20));
    expect(cent(ausgezahlt(q, STICHTAG, PLAN))).toBe(392.67);
    expect(cent(wertIst(q, STICHTAG))).toBe(cent(3000 + 392.67 - 19.11 + 20 + 9.25));
    expect(cent(planBei(q, pd("2026-11-02"))!)).toBe(19.11);
    expect(planBei(q, pd("2025-02-01"))).toBeNull();
  });
});

describe("ETF-Sparplan", () => {
  const e: Position = {
    id: "e",
    plattformId: "etf",
    name: "ETF",
    startkapital: 0,
    zinsPa: 6,
    startdatum: "2026-05-01",
    zinsModus: "wiederanlage",
    sparrate: 100,
  };
  it("6 Raten, 600 € eingezahlt, Wert 609,03 €", () => {
    expect(sparTermine(e, STICHTAG).length).toBe(6);
    expect(eingezahlt(e, STICHTAG)).toBe(600);
    expect(cent(wertSoll(e, STICHTAG))).toBe(609.03);
  });
  it("klemmt den 31. auf das Monatsende", () => {
    const f = { ...e, startdatum: "2026-01-31" };
    const t = sparTermine(f, pd("2026-04-30")).map((d) => d.getDate());
    expect(t).toEqual([28, 31, 30]);
  });
  it("Ist-Bewertung schreibt ab dem letzten Eintrag fort und addiert spätere Raten", () => {
    const f = { ...e, zinsPa: 0, ist: [{ datum: "2026-10-15", betrag: 550 }] };
    expect(wertIst(f, STICHTAG)).toBe(650);
  });
});

describe("Abschluss", () => {
  const p = pos("p0");
  it("Projekt 0", () => {
    const r = realisiert(p, p.abschluss!);
    expect(r.n).toBe(549);
    expect(cent(r.calc)).toBe(1162.29);
    expect(cent(r.gewinn)).toBe(150);
    expect(r.rendite! * 100).toBeCloseTo(9.74, 2);
    expect(cent(r.diff)).toBe(-12.29);
  });
  it("zählt nicht zum Gesamtvermögen", () => {
    expect(aktiv(S.positionen).some((x) => x.id === "p0")).toBe(false);
  });
  it("wächst nach dem Laufzeitende nicht weiter", () => {
    const q = { ...pos("v1"), laufzeitEnde: "2026-06-01" };
    expect(wertSoll(q, STICHTAG)).toBe(wertSoll(q, pd("2026-06-01")));
  });
});

describe("Stichtage", () => {
  it("7 Tage, ab 3 Jahren 30 Tage, plus Sondertage", () => {
    const a = pd("2026-01-01");
    expect(stichtage(a, addTage(a, 70)).length).toBe(11);
    const l = stichtage(a, addTage(a, 365 * 4), [pd("2026-01-05")]);
    expect(tage(l[0], l[2])).toBe(30);
    expect(l.some((d) => +d === +pd("2026-01-05"))).toBe(true);
  });
});

describe("Zinszahlung am Valutatag (30/360) mit Bonuszins", () => {
  const bv = {
    id: "bv", plattformId: "x", name: "BV Development Jinočany", startkapital: 5000, zinsPa: 14.5, bonusPa: 1.5,
    startdatum: "2026-08-26", zinsModus: "monatlich", zinstermin: "stichtag", laufzeitEnde: "2027-08-26",
  } as Position;
  const bonus = { ...bv, id: "b", startkapital: 300 } as Position;
  const tag = pd("2026-12-07");

  it("zahlt 66,67 € pro Monat am 26. (5.000 × 16 % / 12)", () => {
    const a = auszahlungen(bv, tag);
    expect(a.map((x) => iso(x.datum))).toEqual(["2026-09-26", "2026-10-26", "2026-11-26"]);
    a.forEach((x) => expect(r2(x.plan)).toBe(66.67));
    expect(r2(ausgezahlt(bv, tag))).toBe(200);
  });
  it("Bonusposition 300 € zahlt 4,00 € pro Monat", () => expect(r2(naechsteAuszahlung(bonus, tag).betrag)).toBe(4));
  it("nächste Zahlung am 26.12.2026", () => expect(iso(naechsteAuszahlung(bv, tag).datum)).toBe("2026-12-26"));
  it("bis zur Fälligkeit 12 Zahlungen, 800 € Zinsertrag", () => {
    const e = pd("2027-08-26");
    expect(auszahlungen(bv, e).length).toBe(12);
    expect(r2(ausgezahlt(bv, e))).toBe(800);
    expect(r2(wertSoll(bv, pd("2030-01-01")))).toBe(5800);
  });
  it("Wert heute = Anlagebetrag + erhaltene + aufgelaufene Zinsen", () => {
    expect(r2(aufgelaufen(bv, tag))).toBe(r2((66.666666 * 11) / 30));
    expect(r2(wertSoll(bv, tag))).toBe(r2(5000 + 200 + (66.666666 * 11) / 30));
  });
});

describe("Ausschüttender ETF", () => {
  const etf = {
    id: "a", plattformId: "x", name: "FTSE All-World Dist", startkapital: 10000, zinsPa: 6, startdatum: "2026-01-01",
    zinsModus: "wiederanlage", sparrate: 0, ertrag: "ausschuettend", ausschuettungPa: 2, intervall: 3,
  } as Position;
  const d = pd("2027-01-01");
  it("schüttet quartalsweise aus, Kurs wächst um Gesamtrendite − Ausschüttungsrendite", () => {
    const a = etfAusschuettungen(etf, d);
    expect(a.map((x) => iso(x.datum))).toEqual(["2026-04-01", "2026-07-01", "2026-10-01", "2027-01-01"]);
    expect(r2(a[0].betrag)).toBe(r2(kurswert(etf, pd("2026-04-01")) * 0.005));
    expect(r2(kurswert(etf, d))).toBe(r2(10000 * Math.pow(1 + 0.04 / 365, 365)));
  });
  it("Wert = Kurswert + Ausschüttungen, Saldo = Kurswert", () => {
    expect(r2(wertSoll(etf, d))).toBe(r2(kurswert(etf, d) + ausgezahlt(etf, d)));
    expect(r2(saldoAuf(etf, d))).toBe(r2(kurswert(etf, d)));
  });
  it("thesaurierend bleibt unverändert", () => {
    const th = { ...etf, ertrag: undefined } as Position;
    expect(r2(wertSoll(th, d))).toBe(r2(10000 * Math.pow(1 + 0.06 / 365, 365)));
    expect(ausgezahlt(th, d)).toBe(0);
  });
});
