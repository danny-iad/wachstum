import { useMemo } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { addTage, heute, tage } from "../lib/compound";
import { eur, fd, num } from "../lib/format";

export type Serie = { name: string; color: string; w: number; vals: (number | null)[] };
export type Zeitraum = "1J" | "Alle" | "+3J" | "+5J" | "+10J";

/** Zeitraum eines Diagramms: Start (frühester Start oder vor einem Jahr) bis heute bzw. heute + n Jahre. */
export function bereich(hz: Zeitraum, startMin: Date): [Date, Date] {
  const t = heute();
  const jahre = { "+3J": 3, "+5J": 5, "+10J": 10, "1J": 0, Alle: 0 }[hz];
  const s = hz === "1J" ? new Date(Math.max(+startMin, +addTage(t, -365))) : startMin;
  let e = jahre ? addTage(t, Math.round(365 * jahre)) : t;
  if (tage(s, e) < 30) e = addTage(s, 30);
  return [s, e];
}

export function Segment({ werte, aktiv, onChange, label = "Zeitraum" }: { werte: Zeitraum[]; aktiv: Zeitraum; onChange: (z: Zeitraum) => void; label?: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {werte.map((w) => (
        <button key={w} type="button" aria-pressed={w === aktiv} onClick={() => onChange(w)}>
          {w === "Alle" ? "Alle" : w.replace("J", " J")}
        </button>
      ))}
    </div>
  );
}

const achse = (v: number) => (v >= 1000 ? num(v / 1000, v % 1000 ? 1 : 0) + " Tsd. €" : num(v, 0) + " €");

type Props = {
  ds: Date[];
  series: Serie[];
  label: string;
  area?: boolean;
  points?: { d: Date; v: number }[];
  gross?: boolean;
  /** Index des berührten Stichtags, null beim Verlassen. Für den grossen Betrag oben. */
  onAktiv?: (i: number | null) => void;
};

export function Chart({ ds, series, label, area, points = [], gross, onAktiv }: Props) {
  const T = +heute();
  const t0 = +ds[0];
  const t1 = +ds[ds.length - 1];
  const heuteSichtbar = T > t0 && T < t1;

  const daten = useMemo(
    () =>
      ds.map((d, i) => {
        const row: Record<string, number | null> = { t: +d };
        series.forEach((s, k) => {
          const v = s.vals[i];
          row[`h${k}`] = !heuteSichtbar || +d <= T ? v : null;
          row[`f${k}`] = heuteSichtbar && +d >= T ? v : null;
        });
        return row;
      }),
    [ds, series, T, heuteSichtbar],
  );

  const ticks = useMemo(() => {
    const span = tage(new Date(t0), new Date(t1));
    const out: number[] = [];
    const a = new Date(t0);
    const b = new Date(t1);
    if (span > 700) {
      for (let y = a.getFullYear() + 1; y <= b.getFullYear(); y++) out.push(+new Date(y, 0, 1));
    } else {
      const sm = span > 300 ? 3 : span > 120 ? 2 : 1;
      for (let d = new Date(a.getFullYear(), a.getMonth() + 1, 1); +d <= t1; d = new Date(d.getFullYear(), d.getMonth() + sm, 1)) out.push(+d);
    }
    const k = Math.ceil(out.length / 6);
    return out.filter((_, i) => i % k === 0);
  }, [t0, t1]);
  const jahresTicks = tage(new Date(t0), new Date(t1)) > 700;

  const heuteIdx = ds.findIndex((d) => +d === T);
  const reihenfolge = series.map((s, k) => ({ s, k })).sort((a, b) => a.s.w - b.s.w);

  return (
    <div className={gross ? "chart gross" : "chart"} role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={daten}
          margin={{ top: 22, right: 12, bottom: 4, left: 0 }}
          onMouseMove={(e) => onAktiv?.(e.activeTooltipIndex == null ? null : Number(e.activeTooltipIndex))}
          onMouseLeave={() => onAktiv?.(null)}
          onTouchEnd={() => onAktiv?.(null)}
        >
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis
            dataKey="t"
            type="number"
            scale="time"
            domain={[t0, t1]}
            ticks={ticks}
            tickFormatter={(v: number) => {
              const d = new Date(v);
              return jahresTicks ? String(d.getFullYear()) : d.toLocaleDateString("de-DE", { month: "short" }) + (d.getMonth() === 0 ? " " + String(d.getFullYear()).slice(2) : "");
            }}
            tick={{ fontSize: 10, fill: "var(--muted)" }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis tickFormatter={achse} tick={{ fontSize: 10, fill: "var(--muted)" }} axisLine={false} tickLine={false} width={78} domain={[0, "auto"]} />
          <Tooltip
            cursor={{ stroke: "var(--muted)" }}
            isAnimationActive={false}
            content={({ active, label: l }) => {
              if (!active || l == null) return null;
              const i = daten.findIndex((r) => r.t === Number(l));
              if (i < 0) return null;
              return (
                <div className="tip">
                  <b>{fd(new Date(Number(l)))}</b>
                  {Number(l) > T && <span className="muted"> · Prognose</span>}
                  {series.map((s) =>
                    s.vals[i] == null ? null : (
                      <div className="tr" key={s.name}>
                        <span>
                          <i className="dot" style={{ background: s.color }} />
                          {s.name}
                        </span>
                        <b>{eur(s.vals[i]!)}</b>
                      </div>
                    ),
                  )}
                </div>
              );
            }}
          />
          {area && series[0] && (
            <Area dataKey="h0" stroke="none" fill={series[0].color} fillOpacity={0.09} isAnimationActive={false} connectNulls={false} activeDot={false} tooltipType="none" />
          )}
          {heuteSichtbar && (
            <ReferenceLine x={T} stroke="var(--muted)" strokeDasharray="3 3" label={{ value: "Heute", position: "top", fontSize: 10, fontWeight: 600, fill: "var(--ink)" }} />
          )}
          {reihenfolge.flatMap(({ s, k }) => [
            <Line key={`f${k}`} dataKey={`f${k}`} stroke={s.color} strokeWidth={s.w} strokeDasharray="1 5" strokeLinecap="round" dot={false} activeDot={false} isAnimationActive={false} tooltipType="none" />,
            <Line key={`h${k}`} dataKey={`h${k}`} stroke={s.color} strokeWidth={s.w} strokeLinejoin="round" strokeLinecap="round" dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--card)" }} isAnimationActive={false} />,
          ])}
          {heuteIdx >= 0 &&
            series.map((s, k) =>
              s.vals[heuteIdx] == null ? null : (
                <ReferenceDot key={`d${k}`} x={T} y={s.vals[heuteIdx]!} r={s.w > 2 ? 5 : 4} fill={s.color} stroke="var(--card)" strokeWidth={2} />
              ),
            )}
          {points
            .filter((q) => +q.d >= t0 && +q.d <= t1)
            .map((q) => (
              <ReferenceDot key={+q.d} x={+q.d} y={q.v} r={5} fill="var(--card)" stroke="var(--ink)" strokeWidth={2.5} />
            ))}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Legende({ eintraege, sprung = true }: { eintraege?: { name: string; color: string }[]; sprung?: boolean }) {
  return (
    <div className="legend">
      {eintraege?.map((e) => (
        <span className="row" style={{ gap: 6 }} key={e.name}>
          <i className="dot" style={{ background: e.color }} />
          {e.name}
        </span>
      ))}
      <span>
        <i className="sw" />
        Verlauf
      </span>
      <span>
        <i className="sw dash" />
        Prognose
      </span>
      {sprung && <span>Sprünge entstehen, wenn eine neue Position startet.</span>}
    </div>
  );
}
