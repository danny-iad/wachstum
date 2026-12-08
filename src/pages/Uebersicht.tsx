import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Chart, Legende, Segment, type Zeitraum } from "../components/Chart";
import { Abweichung, Avatar, chipText, Hero, Icon, PlanChip, zinsText } from "../components/ui";
import {
  addTage,
  aktiv,
  ausgezahlt,
  eingezahlt,
  heute,
  istMonatlich,
  letzteAbweichung,
  pd,
  realisiert,
  saldoAuf,
  summe,
  wert,
} from "../lib/compound";
import { verlauf } from "../lib/diagramm";
import { eur, fd, sg } from "../lib/format";
import type { Position } from "../lib/types";
import { plattformFarbe, strich, useStore } from "../store";

export function Uebersicht() {
  const { z, opt, aendern } = useStore();
  const [hz, setHz] = useState<Zeitraum>("+3J");
  const [aus, setAus] = useState<string[]>([]);
  const [aktivIdx, setAktivIdx] = useState<number | null>(null);
  const t = heute();
  const act = aktiv(z.positionen);
  const posVon = (id: string) => act.filter((p) => p.plattformId === id);

  const W = summe(act, (p) => wert(p, t, opt));
  const K = summe(act, (p) => eingezahlt(p, t));
  const auf = summe(act, (p) => saldoAuf(p, t, opt));
  const paid = summe(act, (p) => ausgezahlt(p, t, opt));
  const abgelaufen = act.filter((p) => p.laufzeitEnde && pd(p.laufzeitEnde) <= t);

  const v = useMemo(
    () =>
      verlauf(
        act,
        hz,
        opt,
        { name: "Gesamt", color: "var(--ink)" },
        z.plattformen.filter((pl) => !aus.includes(pl.id)).map((pl, i) => ({ name: pl.name, color: plattformFarbe(z, pl.id), w: strich(i), pos: posVon(pl.id) })),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [z, hz, aus, opt],
  );

  const hW = aktivIdx != null && v ? v.series[0].vals[aktivIdx] ?? W : W;
  const hK = aktivIdx != null && v ? v.eingezahlt[aktivIdx] : K;
  const hLabel = aktivIdx != null && v ? `Gesamtvermögen am ${fd(v.ds[aktivIdx])}` : "Gesamtvermögen";

  const devs = act.filter((p) => !istMonatlich(p)).map((p) => letzteAbweichung(p, opt)).filter((x) => x && x.diff != null);
  const hatIst = act.some((p) => p.ist?.length);

  return (
    <div className="stack">
      <div className="row between">
        <div>
          <div className="eyebrow">Finance Tracking</div>
          <h1 className="title">Übersicht</h1>
        </div>
        <Link className="circle primary" to="/neu" aria-label="Neue Position hinzufügen">
          <Icon.plus />
        </Link>
      </div>

      {abgelaufen.map((p) => (
        <div className="notice" role="status" key={p.id}>
          <span style={{ flex: 1, minWidth: 200 }}>
            <b>{p.name}</b> ist seit {fd(pd(p.laufzeitEnde!))} fällig. Erfasse die Rückzahlung.
          </span>
          <Link to={`/position/${p.id}/abschliessen`}>Abschliessen</Link>
        </div>
      ))}

      {act.length ? (
        <>
          <Hero label={hLabel} wert={hW} gewinn={hW - hK} basis={hK} />
          <div className="tiles t2 schmal">
            <div className="tile"><span>Auf Plattformen</span><b>{eur(auf)}</b></div>
            <div className="tile"><span>Zinsen ausgezahlt</span><b>{eur(paid)}</b></div>
          </div>

          <div className="card stack" style={{ gap: 10 }}>
            <div>
              <b>Bewertung</b>
              <div className="small muted">Plan rechnet mit dem Soll-Zinssatz. Ist startet bei deinem letzten erfassten Wert.</div>
            </div>
            <div className="seg flat" role="group" aria-label="Bewertung">
              {(["soll", "ist"] as const).map((b) => (
                <button key={b} type="button" aria-pressed={z.basis === b} onClick={() => aendern((s) => ({ ...s, basis: b }))}>
                  {b === "soll" ? "Plan" : "Ist"}
                </button>
              ))}
            </div>
            {devs.length > 0 && (
              <div className="small">
                Abweichung zum Plan bei {devs.length} {devs.length === 1 ? "Position" : "Positionen"}:{" "}
                <Abweichung diff={devs.reduce((s, x) => s + x!.diff!, 0)} />
              </div>
            )}
            {!hatIst && <div className="small muted">Erfasse in einer Position den tatsächlichen Kontostand, um Plan und Ist zu vergleichen.</div>}
          </div>

          {v && (
            <div className="card chartcard">
              <Segment werte={["1J", "Alle", "+3J", "+5J"]} aktiv={hz} onChange={setHz} />
              <Chart ds={v.ds} series={v.series} area label="Verlauf des Gesamtvermögens und der Plattformen mit Prognose" onAktiv={setAktivIdx} gross={false} />
              <div className="legend">
                <span className="lchip" aria-hidden="true"><i className="dot" style={{ background: "var(--ink)" }} />Gesamt</span>
                {z.plattformen.map((pl) => (
                  <button key={pl.id} type="button" className="lchip" aria-pressed={!aus.includes(pl.id)} onClick={() => setAus((a) => (a.includes(pl.id) ? a.filter((x) => x !== pl.id) : [...a, pl.id]))}>
                    <i className="dot" style={{ background: plattformFarbe(z, pl.id) }} />
                    {pl.name}
                  </button>
                ))}
              </div>
              <Legende />
            </div>
          )}
        </>
      ) : (
        <div className="card">
          <h2>Noch keine aktive Position</h2>
          <p className="muted" style={{ marginTop: 6 }}>
            Lege eine Plattform und deine erste Position an. Zum Ausprobieren kannst du in den <Link to="/einstellungen" style={{ textDecoration: "underline" }}>Einstellungen</Link> Beispieldaten laden.
          </p>
        </div>
      )}

      <Link className="card row between" to="/aufteilung" style={{ minHeight: 56 }}>
        <span className="row" style={{ gap: 10, fontWeight: 600 }}><Icon.torte />Aufteilung ansehen</span>
        <span className="muted small">Position, Plattform, Klasse</span>
      </Link>

      <div className="stack" style={{ gap: 12 }}>
        <h2>Plattformen</h2>
        <div className="grid-plat">
          {z.plattformen.map((pl) => {
            const l = posVon(pl.id);
            const cl = z.positionen.filter((p) => p.plattformId === pl.id && p.abschluss);
            const pw = summe(l, (p) => wert(p, t, opt));
            const pk = summe(l, (p) => eingezahlt(p, t));
            return (
              <section className="card plat" aria-label={pl.name} key={pl.id}>
                <Link className="plat-head" to={`/plattform/${pl.id}`}>
                  <Avatar name={pl.name} farbe={plattformFarbe(z, pl.id)} />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 16, fontWeight: 600 }}>{pl.name}</div>
                    <div className="small muted">{l.length} {l.length === 1 ? "Position" : "Positionen"}</div>
                  </span>
                  <span style={{ textAlign: "right" }}>
                    <div style={{ fontSize: 16, fontWeight: 600 }}>{eur(pw)}</div>
                    <div className="small plus" style={{ fontWeight: 500 }}>{sg(pw - pk)}</div>
                  </span>
                </Link>
                {l.map((p) => (
                  <Link className="prow" to={`/position/${p.id}`} key={p.id}>
                    <span className="nm">
                      <span style={{ fontWeight: 500 }}>{p.name}</span>
                      <span className="rate">{chipText(p)}</span>
                      {istMonatlich(p) && <span className="small muted">Auszahlung monatlich</span>}
                      <PlanChip p={p} opt={opt} />
                    </span>
                    <span style={{ fontWeight: 500 }}>{eur(wert(p, t, opt))}</span>
                  </Link>
                ))}
                <Link className="addrow" to={`/neu?plattform=${pl.id}`}><Icon.plus />Position hinzufügen</Link>
                {cl.length > 0 && <Abgeschlossen liste={cl} />}
              </section>
            );
          })}
        </div>
        <Link className="dashed" to="/neu?plattform=neu"><Icon.plus />Plattform hinzufügen</Link>
      </div>

      {act.length > 0 && <PositionenTabelle />}
      {act.length > 0 && <EntwicklungTabelle />}
      {act.length > 0 && <RechenwegAllgemein />}

      <div className="foot nur-mobil">
        <Link className="linkbtn row" style={{ gap: 8 }} to="/einstellungen"><Icon.zahnrad />Einstellungen und Sicherung</Link>
      </div>
    </div>
  );
}

export function Abgeschlossen({ liste, offen }: { liste: Position[]; offen?: boolean }) {
  const { opt } = useStore();
  return (
    <details className="closed" open={offen}>
      <summary>Abgeschlossen · {liste.length}</summary>
      {liste.map((p) => {
        const r = realisiert(p, p.abschluss!, opt);
        return (
          <Link className="prow" to={`/position/${p.id}`} key={p.id}>
            <span style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 500 }}>{p.name}</div>
              <div className="small">{zinsText(p)} · {fd(pd(p.startdatum))} bis {fd(pd(p.abschluss!.datum))} · {r.n} Tage</div>
            </span>
            <span style={{ textAlign: "right" }}>
              <div style={{ fontWeight: 500 }}>{eur(p.abschluss!.auszahlung)}</div>
              <div className={"small " + (r.gewinn >= 0 ? "plus" : "minus")} style={{ fontWeight: 500 }}>{sg(r.gewinn)} realisiert</div>
            </span>
          </Link>
        );
      })}
    </details>
  );
}

/** Desktop: Tabelle aller Positionen, gruppiert nach Plattform. */
function PositionenTabelle() {
  const { z, opt } = useStore();
  const t = heute();
  return (
    <div className="card stack nur-desktop" style={{ gap: 12 }}>
      <h2>Positionen</h2>
      <div className="tbl">
        <table className="breit">
          <thead>
            <tr><th scope="col">Position</th><th scope="col">Zins</th><th scope="col">Start</th><th scope="col">Eingezahlt</th><th scope="col">Wert</th><th scope="col">Gewinn</th></tr>
          </thead>
          <tbody>
            {z.plattformen.map((pl) => {
              const l = aktiv(z.positionen).filter((p) => p.plattformId === pl.id);
              const cl = z.positionen.filter((p) => p.plattformId === pl.id && p.abschluss);
              const w = summe(l, (p) => wert(p, t, opt));
              const k = summe(l, (p) => eingezahlt(p, t));
              return [
                <tr className="gruppe" key={pl.id + "g"}><th colSpan={6} scope="rowgroup">{pl.name}</th></tr>,
                ...l.map((p) => (
                  <tr key={p.id}>
                    <th scope="row" style={{ fontWeight: 500 }}><Link to={`/position/${p.id}`}>{p.name}</Link></th>
                    <td>{chipText(p)}</td>
                    <td>{fd(pd(p.startdatum))}</td>
                    <td>{eur(eingezahlt(p, t))}</td>
                    <td>{eur(wert(p, t, opt))}</td>
                    <td className="plus">{sg(wert(p, t, opt) - eingezahlt(p, t))}</td>
                  </tr>
                )),
                <tr className="zwischen" key={pl.id + "s"}>
                  <th scope="row">Summe {pl.name}</th><td /><td /><td>{eur(k)}</td><td>{eur(w)}</td><td className="plus">{sg(w - k)}</td>
                </tr>,
                ...cl.map((p) => {
                  const r = realisiert(p, p.abschluss!, opt);
                  return (
                    <tr key={p.id} className="fc">
                      <th scope="row"><Link to={`/position/${p.id}`}>{p.name}</Link> <span className="small">(abgeschlossen)</span></th>
                      <td>{chipText(p)}</td>
                      <td>bis {fd(pd(p.abschluss!.datum))}</td>
                      <td>{eur(p.startkapital)}</td>
                      <td>{eur(p.abschluss!.auszahlung)}</td>
                      <td>{sg(r.gewinn)}</td>
                    </tr>
                  );
                }),
              ];
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function EntwicklungTabelle() {
  const { z, opt } = useStore();
  const t = heute();
  const act = aktiv(z.positionen);
  const zeilen: [string, number][] = [["Heute", 0], ["+1 Jahr", 1], ["+3 Jahre", 3], ["+5 Jahre", 5], ["+10 Jahre", 10]];
  return (
    <div className="card stack" style={{ gap: 12 }}>
      <h2>Entwicklung nach Zeitpunkt</h2>
      <div className="tbl">
        <table className="breit">
          <thead>
            <tr>
              <th scope="col">Zeitpunkt</th>
              <th scope="col" style={{ color: "var(--ink)" }}>Gesamt</th>
              {z.plattformen.map((p) => <th scope="col" key={p.id}>{p.name}</th>)}
              <th scope="col" className="hm">Zuwachs</th>
            </tr>
          </thead>
          <tbody>
            {zeilen.map(([name, j]) => {
              const d = addTage(t, Math.round(365 * j));
              const tot = summe(act, (p) => wert(p, d, opt));
              return (
                <tr className={j ? "fc" : "now"} key={name}>
                  <th scope="row">{name}</th>
                  <td style={{ color: "var(--ink)", fontWeight: 600 }}>{eur(tot)}</td>
                  {z.plattformen.map((pl) => <td key={pl.id}>{eur(summe(act.filter((p) => p.plattformId === pl.id), (p) => wert(p, d, opt)))}</td>)}
                  <td className={"hm " + (j ? "" : "plus")}>{sg(tot - summe(act, (p) => eingezahlt(p, d)))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="small muted">Die Prognose rechnet vereinfacht weiter. Ist ein Laufzeitende gesetzt, endet das Wachstum dort.</p>
    </div>
  );
}

function RechenwegAllgemein() {
  const { z } = useStore();
  return (
    <div className="card stack nur-desktop" style={{ gap: 10 }}>
      <h2>Rechenweg</h2>
      <div className="formula"><b>Wieder anlegen:</b> Saldo = Startkapital × {z.zinsart === "effektiv" ? "(1 + Zinssatz)^(Tage ÷ 365)" : "(1 + Zinssatz ÷ 365)^Tage"}</div>
      <div className="formula"><b>Monatlich ausgezahlt:</b> Gesamtwert = Startkapital × (1 + Zinssatz × Tage ÷ 365)</div>
      <div className="formula"><b>ETF-Sparplan:</b> Wert = Startbetrag × q^Tage + Σ Sparrate × q^(Tage seit Einzahlung)</div>
      <p className="small muted">Vor dem Startdatum zählt eine Position 0 €. Gesamtvermögen = Startkapital + Zinsen aller aktiven Positionen.</p>
    </div>
  );
}
