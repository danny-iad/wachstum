import { bereich, type Serie, type Zeitraum } from "../components/Chart";
import { eingezahlt, heute, pd, startTage, stichtage, summe, wert, type Opt } from "./compound";
import type { Position } from "./types";

export type Verlauf = { ds: Date[]; series: Serie[]; eingezahlt: number[] };

/** Stichtage für eine Gruppe von Positionen im gewählten Zeitraum. */
export function tageFuer(l: Position[], hz: Zeitraum, extra: Date[] = []): Date[] {
  const sm = new Date(Math.min(...l.map((p) => +pd(p.startdatum))));
  const [s, e] = bereich(hz, sm);
  return stichtage(s, e, [heute(), ...startTage(l), ...extra]);
}

/** Summenlinie plus eine Linie je Gruppe. */
export function verlauf(
  l: Position[],
  hz: Zeitraum,
  opt: Opt,
  summeSerie: { name: string; color: string },
  gruppen: { name: string; color: string; w: number; pos: Position[] }[],
): Verlauf | null {
  if (!l.length) return null;
  const ds = tageFuer(l, hz);
  const series: Serie[] = [{ ...summeSerie, w: 3, vals: ds.map((d) => summe(l, (p) => wert(p, d, opt))) }];
  for (const g of gruppen) {
    if (!g.pos.length) continue;
    const first = Math.min(...g.pos.map((p) => +pd(p.startdatum)));
    series.push({ name: g.name, color: g.color, w: g.w, vals: ds.map((d) => (+d < first ? null : summe(g.pos, (p) => wert(p, d, opt)))) });
  }
  return { ds, series, eingezahlt: ds.map((d) => summe(l, (p) => eingezahlt(p, d))) };
}
