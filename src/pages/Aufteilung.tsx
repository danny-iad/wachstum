import { useState } from "react";
import { Link } from "react-router-dom";
import { Zurueck } from "../components/ui";
import { aktiv, ausgezahlt, heute, summe, saldoAuf } from "../lib/compound";
import { eur, num } from "../lib/format";
import { DONUT, plattformFarbe, useStore } from "../store";

type Gruppe = "pos" | "plat" | "typ";
type Item = { key: string; name: string; sub: string; v: number; c: string; href?: string; si: number };
type Scheibe = { name: string; v: number; c: string };

export function Aufteilung() {
  const { z, opt } = useStore();
  const [grp, setGrp] = useState<Gruppe>("pos");
  const [sel, setSel] = useState<number | null>(null);
  const t = heute();
  const act = aktiv(z.positionen);
  const anz = (n: number) => `${n} ${n === 1 ? "Position" : "Positionen"}`;

  let items: Omit<Item, "si">[] = [];
  if (grp === "plat")
    items = z.plattformen.map((pl) => {
      const l = act.filter((p) => p.plattformId === pl.id);
      return { key: pl.id, name: pl.name, sub: anz(l.length), v: summe(l, (p) => saldoAuf(p, t, opt)), c: plattformFarbe(z, pl.id), href: `/plattform/${pl.id}` };
    });
  else if (grp === "typ") {
    const istE = (pid: string) => z.plattformen.find((x) => x.id === pid)?.typ === "etf";
    items = ([["P2P-Kredite", false, "var(--d1)"], ["ETF & Fonds", true, "var(--d2)"]] as const).map(([name, e, c]) => {
      const l = act.filter((p) => istE(p.plattformId) === e);
      return { key: name, name, sub: anz(l.length), v: summe(l, (p) => saldoAuf(p, t, opt)), c };
    });
  } else
    // Farbe folgt der Position (Reihenfolge der Anlage), nicht dem Rang. Ab der 9. grau.
    items = act.map((p, i) => ({ key: p.id, name: p.name, sub: z.plattformen.find((x) => x.id === p.plattformId)?.name ?? "", v: saldoAuf(p, t, opt), c: i < 8 ? DONUT[i] : "var(--gray)", href: `/position/${p.id}` }));

  const sorted = items.filter((x) => x.v > 0.005).sort((a, b) => b.v - a.v);
  const total = sorted.reduce((s, x) => s + x.v, 0);
  const scheiben: Scheibe[] = sorted.filter((x) => x.c !== "var(--gray)").map((x) => ({ name: x.name, v: x.v, c: x.c }));
  const rest = sorted.filter((x) => x.c === "var(--gray)");
  if (rest.length) scheiben.push({ name: `Weitere (${rest.length})`, v: rest.reduce((s, x) => s + x.v, 0), c: "var(--gray)" });
  let gi = 0;
  const liste: Item[] = sorted.map((x) => ({ ...x, si: x.c === "var(--gray)" ? scheiben.length - 1 : gi++ }));
  const paid = summe(act, (p) => ausgezahlt(p, t, opt));

  return (
    <div className="stack">
      <div className="row between">
        <Zurueck to="/" label="Zurück zur Übersicht" />
        <span className="eyebrow">Bestand</span>
      </div>
      <div>
        <h1 className="title">Aufteilung</h1>
        <p className="muted small" style={{ marginTop: 2 }}>So verteilt sich dein aktueller Bestand.</p>
      </div>
      <div className="seg flat" role="group" aria-label="Gruppierung">
        {([["pos", "Position"], ["plat", "Plattform"], ["typ", "Klasse"]] as const).map(([g, l]) => (
          <button key={g} type="button" aria-pressed={grp === g} onClick={() => { setGrp(g); setSel(null); }}>{l}</button>
        ))}
      </div>
      {total > 0 ? (
        <>
          <div className="card">
            <Donut scheiben={scheiben} total={total} sel={sel} setSel={setSel} />
            <div style={{ marginTop: 8 }}>
              {liste.map((x) => {
                const pc = (x.v / total) * 100;
                const inner = (
                  <>
                    <i className="dot" style={{ background: x.c }} />
                    <span className="nm2"><b>{x.name}</b><span className="small muted">{x.sub}</span></span>
                    <span className="num"><b>{num(pc, 2)} %</b><span className="small muted">{eur(x.v)}</span></span>
                    <span className="bar"><i style={{ width: `${Math.max(1, pc).toFixed(1)}%`, background: x.c }} /></span>
                  </>
                );
                const props = { className: "arow", "aria-current": sel === x.si ? ("true" as const) : undefined, onPointerEnter: () => setSel(x.si), onFocus: () => setSel(x.si), onBlur: () => setSel(null) };
                return x.href ? <Link key={x.key} to={x.href} {...props}>{inner}</Link> : <div key={x.key} {...props}>{inner}</div>;
              })}
            </div>
          </div>
          <p className="small muted">
            Bestand ohne ausgezahlte Zinsen{paid > 0 ? ` (${eur(paid)} bereits ausgezahlt)` : ""}. Abgeschlossene Positionen zählen nicht mit.
            {grp === "pos" && act.length > 8 && " Ab der 9. Position fasst die Grafik Positionen unter «Weitere» zusammen."}
          </p>
        </>
      ) : (
        <div className="card">
          <h2>Noch kein Bestand</h2>
          <p className="muted" style={{ marginTop: 6 }}>Lege eine aktive Position an, dann erscheint hier die Aufteilung.</p>
        </div>
      )}
    </div>
  );
}

function Donut({ scheiben, total, sel, setSel }: { scheiben: Scheibe[]; total: number; sel: number | null; setSel: (i: number | null) => void }) {
  const W = 300;
  const R = W / 2 - 6;
  const r0 = R * 0.62;
  const c = W / 2;
  const P = (rad: number, ang: number) => [c + rad * Math.cos(ang), c + rad * Math.sin(ang)];
  const fit = (txt: string, max: number, fs: number) => Math.min(fs, max / (txt.length * 0.58));
  let a = -Math.PI / 2;
  const pfade = scheiben.map((s, i) => {
    const f = s.v / total;
    const a1 = a + f * 2 * Math.PI;
    let d: string;
    if (f > 0.9999) d = `M${c - R} ${c}a${R} ${R} 0 1 1 ${2 * R} 0a${R} ${R} 0 1 1 ${-2 * R} 0ZM${c - r0} ${c}a${r0} ${r0} 0 1 0 ${2 * r0} 0a${r0} ${r0} 0 1 0 ${-2 * r0} 0Z`;
    else {
      const [o0, o1, i1, i0] = [P(R, a), P(R, a1), P(r0, a1), P(r0, a)];
      const lg = f > 0.5 ? 1 : 0;
      d = `M${o0[0]} ${o0[1]}A${R} ${R} 0 ${lg} 1 ${o1[0]} ${o1[1]}L${i1[0]} ${i1[1]}A${r0} ${r0} 0 ${lg} 0 ${i0[0]} ${i0[1]}Z`;
    }
    const mitte = P((R + r0) / 2, a + (a1 - a) / 2);
    a = a1;
    return { d, f, mitte, s, i };
  });
  const s = sel != null ? scheiben[sel] : null;
  const nm = s ? (s.name.length > 20 ? s.name.slice(0, 19) + "…" : s.name) : "";
  const tx = eur(s ? s.v : total);
  return (
    <div className="donutwrap">
      <svg width={W} height={W} viewBox={`0 0 ${W} ${W}`} role="img" aria-label="Aufteilung des Bestands als Ringdiagramm" style={{ maxWidth: "100%", height: "auto" }}>
        {pfade.map(({ d, f, mitte, s: x, i }) => (
          <g key={i}>
            <path
              d={d}
              fillRule="evenodd"
              strokeWidth={2}
              style={{ fill: x.c, stroke: "var(--card)", cursor: "pointer", opacity: sel == null || sel === i ? 1 : 0.4 }}
              tabIndex={0}
              aria-label={`${x.name}: ${num(f * 100, 2)} Prozent`}
              onPointerEnter={() => setSel(i)}
              onPointerLeave={(e) => e.pointerType === "mouse" && setSel(null)}
              onClick={() => setSel(i)}
              onFocus={() => setSel(i)}
              onBlur={() => setSel(null)}
            />
            {f >= 0.07 && x.c !== "var(--gray)" && (
              <text x={mitte[0]} y={mitte[1] + 4} textAnchor="middle" fontSize={12} fontWeight={600} pointerEvents="none" fill={x.c === "var(--d4)" ? "#0b0b0b" : "#fff"}>
                {num(f * 100, 1)} %
              </text>
            )}
          </g>
        ))}
        <g pointerEvents="none" textAnchor="middle">
          {s ? (
            <>
              <text x={c} y={c - 14} fontSize={fit(nm, r0 * 2 - 14, 12)} style={{ fill: "var(--muted)" }}>{nm}</text>
              <text x={c} y={c + 8} fontSize={fit(tx, r0 * 2 - 14, 20)} fontWeight={600} style={{ fill: "var(--ink)", fontFamily: "var(--font-num)" }}>{tx}</text>
              <text x={c} y={c + 28} fontSize={13} fontWeight={600} style={{ fill: "var(--ink)" }}>{num((s.v / total) * 100, 2)} %</text>
            </>
          ) : (
            <>
              <text x={c} y={c - 8} fontSize={12} style={{ fill: "var(--muted)" }}>Bestand</text>
              <text x={c} y={c + 16} fontSize={fit(tx, r0 * 2 - 14, 22)} fontWeight={600} style={{ fill: "var(--ink)", fontFamily: "var(--font-num)" }}>{tx}</text>
            </>
          )}
        </g>
      </svg>
    </div>
  );
}
