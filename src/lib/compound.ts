import type { Basis, Eintrag, Position, Zinsart } from "./types";

/** Rechenoptionen: Zinsart (Einstellung) und Bewertung Plan/Ist. */
export type Opt = { zinsart: Zinsart; basis: Basis };
export const PLAN: Opt = { zinsart: "nominal", basis: "soll" };

/* ---------- Datum ---------- */

const TAG_MS = 86_400_000;

/** ISO "2025-06-01" als lokales Datum (nicht UTC). */
export const pd = (s: string): Date => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const iso = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const tage = (von: Date, bis: Date): number =>
  Math.round(
    (Date.UTC(bis.getFullYear(), bis.getMonth(), bis.getDate()) -
      Date.UTC(von.getFullYear(), von.getMonth(), von.getDate())) /
      TAG_MS,
  );

export const addTage = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const monatsende = (y: number, m: number) => new Date(y, m + 1, 0);
export const addMonate = (d: Date, k: number) => {
  const y = d.getFullYear();
  const m = d.getMonth() + k;
  return new Date(y, m, Math.min(d.getDate(), monatsende(y, m).getDate()));
};
export const heute = () => {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate());
};
const minD = (a: Date, b: Date) => (a < b ? a : b);

/* ---------- Grundgrössen ---------- */

export const r2 = (v: number) => Math.round(v * 100) / 100;
export const istEtf = (p: Position) => typeof p.sparrate === "number";
export const istMonatlich = (p: Position) => p.zinsModus === "monatlich" && !istEtf(p);
export const istAusschuettendEtf = (p: Position) => istEtf(p) && p.ertrag === "ausschuettend";
/** Nominalzins + Bonuszins in Prozent. */
export const zinsGesamt = (p: Position) => p.zinsPa + (istEtf(p) ? 0 : p.bonusPa ?? 0);
/** Wachstum des Kapitals in Prozent. Beim ausschüttenden ETF ohne Ausschüttungsrendite (Kursrendite). */
export const wachstumPa = (p: Position) => (istAusschuettendEtf(p) ? p.zinsPa - (p.ausschuettungPa ?? 0) : zinsGesamt(p));
const rate = (p: Position) => zinsGesamt(p) / 100;
const amStichtag = (p: Position) => p.zinstermin === "stichtag";

/** Letzter Tag, an dem die Position wächst (Abschluss oder Laufzeitende), sonst null. */
export function wachstumsEnde(p: Position): Date | null {
  const kand = [p.abschluss?.datum, p.laufzeitEnde].filter(Boolean).map((s) => pd(s!));
  if (!kand.length) return null;
  return kand.reduce(minD);
}
/** Stichtag auf das Wachstumsende begrenzen. */
const kappe = (p: Position, d: Date) => {
  const e = wachstumsEnde(p);
  return e && e < d ? e : d;
};

/** Zinsfaktor für n Tage bei Wiederanlage. */
export function faktor(zinsPa: number, n: number, zinsart: Zinsart): number {
  const r = zinsPa / 100;
  return zinsart === "effektiv" ? Math.pow(1 + r, n / 365) : Math.pow(1 + r / 365, n);
}

/** Effektive Jahresrendite einer täglich verzinsten Position. */
export const effektivPa = (zinsPa: number, zinsart: Zinsart) =>
  zinsart === "effektiv" ? zinsPa / 100 : Math.pow(1 + zinsPa / 100 / 365, 365) - 1;

/* ---------- ETF ---------- */

/** Termine der Sparraten bis d (ohne den Startbetrag). */
export function sparTermine(p: Position, d: Date): Date[] {
  const out: Date[] = [];
  if (!istEtf(p) || !(p.sparrate! > 0)) return out;
  const s0 = pd(p.startdatum);
  const bis = kappe(p, d);
  for (let k = 1; k <= 1200; k++) {
    const c = addMonate(s0, k);
    if (c > bis) break;
    out.push(c);
  }
  return out;
}

/** Eingezahltes Kapital bis d. Für verzinste Positionen das Startkapital. */
export function eingezahlt(p: Position, d: Date): number {
  if (tage(pd(p.startdatum), d) < 0) return 0;
  return p.startkapital + (istEtf(p) ? sparTermine(p, d).length * p.sparrate! : 0);
}

/* ---------- Plan-Wert ---------- */

/** Kurswert eines ETF bzw. Saldo einer thesaurierenden Position (ohne Ausschüttungen). */
export function kurswert(p: Position, d: Date, o: Opt = PLAN): number {
  const s0 = pd(p.startdatum);
  if (tage(s0, d) < 0) return 0;
  const bis = kappe(p, d);
  const n = tage(s0, bis);
  const g = wachstumPa(p);
  let v = p.startkapital * faktor(g, n, o.zinsart);
  if (istEtf(p)) for (const c of sparTermine(p, d)) v += p.sparrate! * faktor(g, tage(c, bis), o.zinsart);
  return v;
}

export function wertSoll(p: Position, d: Date, o: Opt = PLAN): number {
  if (tage(pd(p.startdatum), d) < 0) return 0;
  if (istMonatlich(p)) return p.startkapital + auszahlungen(p, d, PLAN).reduce((s, x) => s + x.plan, 0) + aufgelaufen(p, d);
  if (istAusschuettendEtf(p)) return kurswert(p, d, o) + ausgezahlt(p, d, o);
  return kurswert(p, d, o);
}

/* ---------- ETF-Ausschüttungen ---------- */

/** Ausschüttungstermine eines ausschüttenden ETF bis d. */
function ausschuettTermine(p: Position, d: Date): Date[] {
  const out: Date[] = [];
  if (!istAusschuettendEtf(p) || !(p.ausschuettungPa! > 0)) return out;
  const s0 = pd(p.startdatum);
  const bis = kappe(p, d);
  const iv = p.intervall ?? 12;
  for (let k = 1; k <= 1200; k++) {
    const c = addMonate(s0, k * iv);
    if (c > bis) break;
    out.push(c);
  }
  return out;
}

/** Ausschüttung = Kurswert am Termin × Ausschüttungsrendite × Intervall / 12. */
export function etfAusschuettungen(p: Position, d: Date, o: Opt = PLAN): { datum: Date; betrag: number }[] {
  const q = (p.ausschuettungPa ?? 0) / 100;
  const iv = p.intervall ?? 12;
  return ausschuettTermine(p, d).map((t) => ({ datum: t, betrag: (kurswert(p, t, o) * q * iv) / 12 }));
}

export function naechsteAusschuettung(p: Position, d: Date, o: Opt = PLAN): { datum: Date; betrag: number } | null {
  if (!istAusschuettendEtf(p) || !(p.ausschuettungPa! > 0)) return null;
  const s0 = pd(p.startdatum);
  const iv = p.intervall ?? 12;
  let t = addMonate(s0, iv);
  for (let k = 2; t <= d && k < 1200; k++) t = addMonate(s0, k * iv);
  const e = wachstumsEnde(p);
  if (e && t > e) return null;
  return { datum: t, betrag: (kurswert(p, t, o) * ((p.ausschuettungPa ?? 0) / 100) * iv) / 12 };
}

/* ---------- Monatliche Auszahlung ---------- */

export type Auszahlung = { datum: Date; plan: number; echt: number | null; betrag: number };

const tageszins = (p: Position) => (p.startkapital * rate(p)) / 365;
/** Fester Monatsbetrag bei Zinstermin am Valutatag (30/360). */
export const monatsbetrag = (p: Position) => (p.startkapital * rate(p)) / 12;

/** Ist-Einträge einer monatlichen Position dem nächsten Monatsende zuordnen (max. 15 Tage). */
function echteZuordnung(p: Position, termine: Date[]): Map<number, number> {
  const m = new Map<number, number>();
  for (const e of istSortiert(p)) {
    const ed = pd(e.datum);
    let best: Date | null = null;
    let bd = Infinity;
    for (const t of termine) {
      const q = Math.abs(tage(t, ed));
      if (q < bd) {
        bd = q;
        best = t;
      }
    }
    if (best && bd <= 15) m.set(+best, e.betrag);
  }
  return m;
}

/** Zinstermine bis d (inklusive): Monatsenden oder Monatstag der Valuta. */
function auszahlTermine(p: Position, d: Date): Date[] {
  const out: Date[] = [];
  if (!istMonatlich(p)) return out;
  const s0 = pd(p.startdatum);
  const bis = kappe(p, d);
  if (amStichtag(p)) {
    for (let k = 1; k <= 1200; k++) {
      const c = addMonate(s0, k);
      if (c > bis) break;
      out.push(c);
    }
    return out;
  }
  let y = s0.getFullYear();
  let m = s0.getMonth();
  for (let i = 0; i < 1200; i++) {
    const me = monatsende(y, m);
    if (me > bis) break;
    if (me >= s0) out.push(me);
    m++;
    if (m > 11) {
      m = 0;
      y++;
    }
  }
  return out;
}

/** Alle Auszahlungen bis d, älteste zuerst. `betrag` folgt der Bewertung (Ist: echter Betrag, falls erfasst). */
export function auszahlungen(p: Position, d: Date, o: Opt = PLAN): Auszahlung[] {
  const termine = auszahlTermine(p, d);
  if (!termine.length) return [];
  // Zuordnung auch über d hinaus, damit eine Gutschrift am 2. des Folgemonats zählt.
  const echt = echteZuordnung(p, auszahlTermine(p, addTage(d, 20)));
  let prev = pd(p.startdatum);
  return termine.map((t) => {
    const plan = amStichtag(p) ? monatsbetrag(p) : tageszins(p) * tage(prev, t);
    prev = t;
    const e = echt.has(+t) ? echt.get(+t)! : null;
    return { datum: t, plan, echt: e, betrag: o.basis === "ist" && e != null ? e : plan };
  });
}

/** Summe der Zinszahlungen bzw. ETF-Ausschüttungen bis d. */
export const ausgezahlt = (p: Position, d: Date, o: Opt = PLAN) =>
  istAusschuettendEtf(p)
    ? etfAusschuettungen(p, d, o).reduce((s, x) => s + x.betrag, 0)
    : auszahlungen(p, d, o).reduce((s, x) => s + x.betrag, 0);

/** Nächster Zinstermin am Valutatag nach `letzte`. */
function folgeStichtag(p: Position, letzte: Date): Date {
  const s0 = pd(p.startdatum);
  let k = 1;
  while (addMonate(s0, k) <= letzte) k++;
  return addMonate(s0, k);
}

/** Zinsen seit dem letzten Monatsende, noch nicht ausgezahlt. */
export function aufgelaufen(p: Position, d: Date): number {
  if (!istMonatlich(p) || tage(pd(p.startdatum), d) < 0) return 0;
  const bis = kappe(p, d);
  const t = auszahlTermine(p, d);
  const letzte = t.length ? t[t.length - 1] : pd(p.startdatum);
  if (amStichtag(p)) return (monatsbetrag(p) * tage(letzte, bis)) / tage(letzte, folgeStichtag(p, letzte));
  return tageszins(p) * tage(letzte, bis);
}

export function naechsteAuszahlung(p: Position, d: Date): { datum: Date; betrag: number } {
  if (amStichtag(p)) return { datum: folgeStichtag(p, d), betrag: monatsbetrag(p) };
  const t = auszahlTermine(p, d);
  const letzte = t.length ? t[t.length - 1] : pd(p.startdatum);
  const start = d < pd(p.startdatum) ? pd(p.startdatum) : d;
  let me = monatsende(start.getFullYear(), start.getMonth());
  if (+me === +letzte) me = monatsende(start.getFullYear(), start.getMonth() + 1);
  return { datum: me, betrag: tageszins(p) * tage(letzte, me) };
}

/* ---------- Ist-Werte ---------- */

export const istSortiert = (p: Position): Eintrag[] =>
  (p.ist ?? []).slice().sort((a, b) => (a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : 0));

export function wertIst(p: Position, d: Date, o: Opt = PLAN): number {
  const oi: Opt = { ...o, basis: "ist" };
  if (istMonatlich(p)) {
    if (tage(pd(p.startdatum), d) < 0) return 0;
    return p.startkapital + ausgezahlt(p, d, oi) + aufgelaufen(p, d);
  }
  let e: Eintrag | null = null;
  for (const x of istSortiert(p)) {
    if (pd(x.datum) <= d) e = x;
    else break;
  }
  if (!e) return wertSoll(p, d, o);
  const ed = pd(e.datum);
  const bis = kappe(p, d);
  const g = wachstumPa(p);
  let v = e.betrag * faktor(g, Math.max(0, tage(ed, bis)), o.zinsart);
  if (istEtf(p))
    for (const c of sparTermine(p, d)) if (c > ed) v += p.sparrate! * faktor(g, tage(c, bis), o.zinsart);
  // Beim ausschüttenden ETF ist der Ist-Eintrag der Depotwert. Ausschüttungen kommen dazu.
  if (istAusschuettendEtf(p)) v += ausgezahlt(p, d, o);
  return v;
}

/** Gesamtwert (Saldo + ausgezahlte Zinsen) nach gewählter Bewertung. */
export const wert = (p: Position, d: Date, o: Opt = PLAN) => (o.basis === "ist" ? wertIst(p, d, o) : wertSoll(p, d, o));

/** Saldo, der auf der Plattform liegt. Bei monatlicher Auszahlung Startkapital + aufgelaufen. */
export const saldoAuf = (p: Position, d: Date, o: Opt = PLAN) =>
  istMonatlich(p)
    ? tage(pd(p.startdatum), d) < 0
      ? 0
      : p.startkapital + aufgelaufen(p, d)
    : istAusschuettendEtf(p)
      ? wert(p, d, o) - ausgezahlt(p, d, o)
      : wert(p, d, o);

/** Gewinn = Gesamtwert − eingezahltes Kapital. */
export const gewinn = (p: Position, d: Date, o: Opt = PLAN) => wert(p, d, o) - eingezahlt(p, d);

/** Plan-Wert zum Datum eines Ist-Eintrags. Bei monatlicher Auszahlung die geplante Auszahlung am nächsten Monatsende. */
export function planBei(p: Position, d: Date, o: Opt = PLAN): number | null {
  if (istMonatlich(p)) {
    let best: Auszahlung | null = null;
    let bd = Infinity;
    for (const x of auszahlungen(p, addTage(d, 20), PLAN)) {
      const q = Math.abs(tage(x.datum, d));
      if (q < bd) {
        bd = q;
        best = x;
      }
    }
    return best && bd <= 15 ? best.plan : null;
  }
  return wertSoll(p, d, { ...o, basis: "soll" });
}

export type IstZeile = { datum: string; ist: number; plan: number | null; diff: number | null; pct: number | null };

export const istZeilen = (p: Position, o: Opt = PLAN): IstZeile[] =>
  istSortiert(p).map((e) => {
    const plan = planBei(p, pd(e.datum), o);
    return {
      datum: e.datum,
      ist: e.betrag,
      plan,
      diff: plan == null ? null : e.betrag - plan,
      pct: plan != null && plan > 0 ? ((e.betrag - plan) / plan) * 100 : null,
    };
  });

export function letzteAbweichung(p: Position, o: Opt = PLAN): IstZeile | null {
  const z = istZeilen(p, o).filter((x) => x.diff != null);
  return z.length ? z[z.length - 1] : null;
}

/** Effektive Rendite p.a. laut letztem Ist-Eintrag (nur verzinste Positionen, nicht ETF/monatlich). */
export function effektiveRenditeIst(p: Position): number | null {
  if (istEtf(p) || istMonatlich(p)) return null;
  const l = istSortiert(p);
  if (!l.length) return null;
  const e = l[l.length - 1];
  const n = tage(pd(p.startdatum), pd(e.datum));
  if (n <= 0 || e.betrag <= 0 || p.startkapital <= 0) return null;
  return Math.pow(e.betrag / p.startkapital, 365 / n) - 1;
}

/* ---------- Abschluss ---------- */

export type Realisiert = { n: number; calc: number; gewinn: number; diff: number; rendite: number | null };

export function realisiert(p: Position, abschluss: { datum: string; auszahlung: number }, o: Opt = PLAN): Realisiert {
  const q: Position = { ...p, abschluss };
  const end = pd(abschluss.datum);
  const n = tage(pd(p.startdatum), end);
  const plan: Opt = { ...o, basis: "soll" };
  const calc = istMonatlich(q) || istAusschuettendEtf(q) ? saldoAuf(q, end, plan) : wertSoll(q, end, plan);
  const g = abschluss.auszahlung - eingezahlt(q, end) + ausgezahlt(q, end, { ...o, basis: "ist" });
  const endB = p.startkapital + g;
  return {
    n,
    calc,
    gewinn: g,
    diff: abschluss.auszahlung - calc,
    rendite: n > 0 && endB > 0 && p.startkapital > 0 && !istEtf(p) ? Math.pow(endB / p.startkapital, 365 / n) - 1 : null,
  };
}

/* ---------- Summen und Diagrammdaten ---------- */

export const aktiv = (l: Position[]) => l.filter((p) => !p.abschluss);

/** Summe der auf Cent gerundeten Einzelwerte, damit Summen zu den angezeigten Zeilen passen. */
export const summe = (l: Position[], f: (p: Position) => number) => r2(l.reduce((s, p) => s + r2(f(p)), 0));

/** Stichtage für Diagramme: alle 7 Tage, ab 3 Jahren alle 30 Tage, plus Sondertage. */
export function stichtage(start: Date, ende: Date, extra: Date[] = []): Date[] {
  const span = Math.max(1, tage(start, ende));
  const schritt = span > 365 * 3 ? 30 : 7;
  const set = new Map<number, Date>();
  for (let i = 0; i <= span; i += schritt) {
    const d = addTage(start, i);
    set.set(+d, d);
  }
  for (const d of [ende, ...extra]) if (d >= start && d <= ende) set.set(+d, d);
  return [...set.values()].sort((a, b) => +a - +b);
}

/** Sondertage einer Position: Tag vor dem Start und Starttag. */
export const startTage = (l: Position[]) => l.flatMap((p) => [addTage(pd(p.startdatum), -1), pd(p.startdatum)]);
