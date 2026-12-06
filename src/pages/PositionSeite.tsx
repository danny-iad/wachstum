import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { bereich, Chart, Segment, type Serie, type Zeitraum } from "../components/Chart";
import { Abweichung, Hero, Icon, Kachel, LoeschButton, modusText, Zurueck } from "../components/ui";
import {
  addMonate,
  addTage,
  auszahlungen,
  effektivPa,
  effektiveRenditeIst,
  eingezahlt,
  heute,
  istEtf,
  istMonatlich,
  istSortiert,
  istZeilen,
  naechsteAuszahlung,
  pd,
  r2,
  realisiert,
  saldoAuf,
  sparTermine,
  stichtage,
  tage,
  wert,
  wertIst,
  wertSoll,
  aufgelaufen,
  ausgezahlt,
} from "../lib/compound";
import { eur, fd, num, pct, sg, zins } from "../lib/format";
import type { Position } from "../lib/types";
import { positionFarbe, useStore } from "../store";
import { NichtGefunden } from "./NichtGefunden";

export function PositionSeite() {
  const { id = "" } = useParams();
  const { position } = useStore();
  const p = position(id);
  if (!p) return <NichtGefunden />;
  if (p.abschluss) return <PositionAbgeschlossen p={p} />;
  return <PositionAktiv p={p} />;
}

function Kopf({ p, rechts }: { p: Position; rechts?: React.ReactNode }) {
  return (
    <div className="row between">
      <Zurueck to={`/plattform/${p.plattformId}`} label="Zurück zur Plattform" />
      {rechts ?? <span />}
    </div>
  );
}

function PositionAbgeschlossen({ p }: { p: Position }) {
  const { aendern, opt, plattform } = useStore();
  const nav = useNavigate();
  const [armiert, setArmiert] = useState(false);
  const a = p.abschluss!;
  const r = realisiert(p, a, opt);
  return (
    <div className="stack">
      <Kopf p={p} rechts={<span className="eyebrow">{plattform(p.plattformId)?.name} · abgeschlossen</span>} />
      <div>
        <h1 className="title">{p.name}</h1>
        <p className="muted small">{zins(p.zinsPa)} p.a. · {fd(pd(p.startdatum))} bis {fd(pd(a.datum))}</p>
      </div>
      <div>
        <div className="eyebrow">Ausgezahlt</div>
        <div className="big">{eur(a.auszahlung)}</div>
        <div className="row wrap" style={{ gap: 8, marginTop: 6 }}>
          <span className={r.gewinn < 0 ? "gain neg" : "gain"}>{sg(r.gewinn)} realisiert</span>
          {r.rendite != null && <span className="muted">{pct(r.rendite * 100)} p.a.</span>}
        </div>
      </div>
      <div className="tiles auto">
        <Kachel titel={istEtf(p) ? "Eingezahlt" : "Startkapital"}>{eur(eingezahlt(p, pd(a.datum)))}</Kachel>
        <Kachel titel="Laufzeit">{r.n} Tage</Kachel>
        <Kachel titel="Rechnerisch">{eur(r.calc)}</Kachel>
        <Kachel titel="Abweichung">{sg(r.diff)}</Kachel>
      </div>
      <p className="muted">Diese Position zählt nicht mehr zum Gesamtvermögen.</p>
      <button type="button" className="btn" onClick={() => aendern((s) => ({ ...s, positionen: s.positionen.map((x) => (x.id === p.id ? { ...x, abschluss: undefined } : x)) }))}>
        Wieder öffnen
      </button>
      <LoeschButton
        armiert={armiert}
        onArm={() => setArmiert(true)}
        onLoesch={() => {
          aendern((s) => ({ ...s, positionen: s.positionen.filter((x) => x.id !== p.id) }));
          nav(`/plattform/${p.plattformId}`);
        }}
        text="Position löschen"
        frage="Wirklich löschen?"
      />
    </div>
  );
}

function PositionAktiv({ p }: { p: Position }) {
  const { z, opt, plattform } = useStore();
  const [hz, setHz] = useState<Zeitraum>("+5J");
  const [idx, setIdx] = useState<number | null>(null);
  const t = heute();
  const s0 = pd(p.startdatum);
  const n = tage(s0, t);
  const etf = istEtf(p);
  const mo = istMonatlich(p);
  const farbe = positionFarbe(z, p);
  const ist = mo ? [] : istSortiert(p);

  const v = useMemo(() => {
    const [s, e] = bereich(hz, s0);
    const ds = stichtage(s, e, [heute(), s0, addTage(s0, -1), ...ist.map((x) => pd(x.datum))]);
    const series: Serie[] = [{ name: ist.length ? "Plan" : p.name, color: farbe, w: 3, vals: ds.map((d) => (d < s0 ? null : wertSoll(p, d, opt))) }];
    if (ist.length) {
      const f0 = pd(ist[0].datum);
      series.push({ name: "Ist", color: "var(--ink)", w: 2, vals: ds.map((d) => (d < f0 ? null : wertIst(p, d, opt))) });
    }
    if (etf) series.push({ name: "Eingezahlt", color: "var(--muted)", w: 1.5, vals: ds.map((d) => (d < s0 ? null : eingezahlt(p, d))) });
    return { ds, series };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p, hz, opt, farbe]);

  const W = wert(p, t, opt);
  const K = eingezahlt(p, t);
  const hW = idx != null ? (v.series[0].vals[idx] ?? W) : W;
  const hK = idx != null ? eingezahlt(p, v.ds[idx]) : K;
  const heroLabel = idx != null ? `Wert am ${fd(v.ds[idx])}` : etf ? (p.zinsPa > 0 ? "Wert (mit Renditeannahme)" : "Wert (nur Einzahlungen)") : mo ? "Gesamtwert aus Saldo und Auszahlungen" : "Saldo";

  return (
    <div className="stack">
      <Kopf p={p} rechts={<Link className="pillbtn" to={`/position/${p.id}/bearbeiten`}><Icon.stift />Bearbeiten</Link>} />
      <div>
        <div className="eyebrow">{plattform(p.plattformId)?.name}</div>
        <h1 className="name">{p.name}</h1>
        <p className="muted small">
          {etf ? `Sparplan ${eur(p.sparrate!)} pro Monat` : `${zins(p.zinsPa)} p.a. · ${modusText(p)}`} · seit {fd(s0)}
          {p.laufzeitEnde && ` · Laufzeit bis ${fd(pd(p.laufzeitEnde))}`}
        </p>
      </div>
      {n < 0 && <div className="notice">Startet am {fd(s0)}. Bis dahin zählt die Position 0 €.</div>}
      <Hero label={heroLabel} wert={hW} gewinn={hW - hK} basis={hK} zusatz={etf ? "auf Einzahlungen" : idx != null ? "seit Start" : `in ${Math.max(0, n)} Tagen`} />
      {z.basis === "ist" && !mo && ist.length > 0 && (
        <p className="small muted" style={{ marginTop: -8 }}>Ist-Basis: Wert vom {fd(pd(ist[ist.length - 1].datum))}, danach mit dem Plan-Zinssatz fortgeschrieben.</p>
      )}

      <div className="card chartcard">
        <Segment werte={["1J", "Alle", "+5J", "+10J"]} aktiv={hz} onChange={setHz} />
        <Chart ds={v.ds} series={v.series} area points={ist.map((x) => ({ d: pd(x.datum), v: x.betrag }))} label={`Verlauf von ${p.name} mit Prognose`} onAktiv={setIdx} />
        <div className="legend">
          {v.series.map((s) => (
            <span className="row" style={{ gap: 6 }} key={s.name}><i className="dot" style={{ background: s.color }} />{s.name}</span>
          ))}
          <span><i className="sw dash" />Prognose</span>
          {ist.length > 0 && <span>Kreise sind deine erfassten Werte.</span>}
          {etf && <span>Die Prognose enthält weitere Sparraten.</span>}
        </div>
      </div>

      {etf ? <EtfTeil p={p} /> : mo ? <MonatlichTeil p={p} /> : <WiederanlageTeil p={p} />}

      <Link className="btn ghost" to={`/position/${p.id}/abschliessen`}>Position abschliessen</Link>
    </div>
  );
}

function IstKarte({ p }: { p: Position }) {
  const { opt } = useStore();
  const rows = istZeilen(p, opt).reverse();
  const mo = istMonatlich(p);
  const art = mo ? "die erhaltene Auszahlung" : istEtf(p) ? "den aktuellen Marktwert" : "den aktuellen Kontostand";
  const eff = effektiveRenditeIst(p);
  const top = rows[0];
  return (
    <div className="card stack" style={{ gap: 12 }}>
      <div className="row between">
        <h2>{mo ? "Echte Auszahlungen" : "Effektive Werte"}</h2>
        <Link className="pillbtn soft" to={`/position/${p.id}/ist`}><Icon.plus />Erfassen</Link>
      </div>
      {rows.length ? (
        <>
          <div className="tiles t2">
            <Kachel titel={`Zuletzt, ${fd(pd(top.datum))}`}>{eur(top.ist)}</Kachel>
            <div className="tile"><span>Abweichung zum Plan</span><div style={{ fontSize: 15 }}><Abweichung diff={top.diff} prozent={top.pct} /></div></div>
          </div>
          {eff != null && tage(pd(p.startdatum), pd(top.datum)) > 30 && (
            <p className="small muted">Effektiv {num(eff * 100, 2)} % pro Jahr (Ist) gegenüber {num(effektivPa(p.zinsPa, opt.zinsart) * 100, 2)} % (Plan).</p>
          )}
          <div>
            {rows.map((x) => (
              <Link className="zeile" to={`/position/${p.id}/ist/${x.datum}`} key={x.datum}>
                <span><div>{fd(pd(x.datum))}</div><div className="small muted">Plan {x.plan == null ? "–" : eur(x.plan)}</div></span>
                <span style={{ textAlign: "right" }}><div style={{ fontWeight: 600 }}>{eur(x.ist)}</div><div className="small"><Abweichung diff={x.diff} prozent={x.pct} /></div></span>
              </Link>
            ))}
          </div>
        </>
      ) : (
        <p className="muted">Noch keine Werte. Trage {art} ein. Die App zeigt dir dann die Abweichung zum Plan.</p>
      )}
    </div>
  );
}

function PrognoseTabelle({ p, titel, spalte, meilensteine }: { p: Position; titel: string; spalte: string; meilensteine: boolean }) {
  const { opt } = useStore();
  const t = heute();
  const s0 = pd(p.startdatum);
  const n = tage(s0, t);
  const K = p.startkapital;
  const ms: [string, Date][] = meilensteine
    ? ([[1, "Tag 1"], [30, "Tag 30"], [365, "Jahr 1"], [730, "Jahr 2"]] as const).filter(([d]) => d < n).map(([d, l]) => [l, addTage(s0, d)])
    : [];
  const rows: [string, number, string][] = [
    ...ms.map(([l, d]) => [l, wertSoll(p, d, opt), ""] as [string, number, string]),
    ["Heute", wert(p, t, opt), "now"],
    ...[1, 5, 10].map((j) => [`+${j} J Prognose`, wert(p, addTage(t, 365 * j), opt), "fc"] as [string, number, string]),
  ];
  return (
    <div className="card stack" style={{ gap: 6 }}>
      <h2 style={{ marginBottom: 6 }}>{titel}</h2>
      <div className="tbl">
        <table>
          <thead><tr><th scope="col">Zeitpunkt</th><th scope="col">{spalte}</th><th scope="col">Zinsen</th></tr></thead>
          <tbody>
            {rows.map(([l, w, c]) => (
              <tr className={c} key={l}>
                <th scope="row" style={{ fontWeight: c === "now" ? 600 : 400 }}>{l}</th>
                <td>{eur(w)}</td>
                <td className={c ? "" : "plus"}>{sg(w - K)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const dez = (r: number) => num(r, (r * 1000) % 1 ? 4 : 3);

function WiederanlageTeil({ p }: { p: Position }) {
  const { opt } = useStore();
  const t = heute();
  const n = Math.max(0, tage(pd(p.startdatum), t));
  const K = p.startkapital;
  const w = wert(p, t, opt);
  const r = p.zinsPa / 100;
  const eff = opt.zinsart === "effektiv";
  return (
    <>
      <div className="tiles t3">
        <Kachel titel="Startkapital">{eur(K)}</Kachel>
        <Kachel titel="Zinsen bisher" className="plus">{sg(w - K)}</Kachel>
        <Kachel titel="Pro Tag heute" className="plus">{sg((saldoAuf(p, t, opt) * r) / 365)}</Kachel>
      </div>
      <IstKarte p={p} />
      <PrognoseTabelle p={p} titel="Entwicklung" spalte="Saldo" meilensteine />
      <div className="card stack" style={{ gap: 10 }}>
        <h2>Rechenweg</h2>
        {eff ? (
          <>
            <p className="muted">Der Zinssatz gilt als effektiver Jahreszins. Nach 365 Tagen sind es genau {zins(p.zinsPa)}.</p>
            <div className="formula"><b>Saldo = Startkapital × (1 + Zinssatz)<sup>Tage ÷ 365</sup></b></div>
            <div className="formula">{eur(K)} × (1 + {dez(r)})<sup>{n} ÷ 365</sup> = <b>{eur(wertSoll(p, t, opt))}</b></div>
          </>
        ) : (
          <>
            <p className="muted">
              Jeden Tag wird der Tageszins von {num(p.zinsPa / 365, 4)} % ({zins(p.zinsPa)} ÷ 365) auf den aktuellen Saldo gutgeschrieben. Effektiv ergibt das {num(effektivPa(p.zinsPa, "nominal") * 100, 2)} % pro Jahr.
            </p>
            <div className="formula"><b>Saldo = Startkapital × (1 + Zinssatz ÷ 365)<sup>Tage</sup></b></div>
            <div className="formula">{eur(K)} × (1 + {dez(r)} ÷ 365)<sup>{n}</sup> = <b>{eur(wertSoll(p, t, opt))}</b></div>
          </>
        )}
      </div>
    </>
  );
}

function MonatlichTeil({ p }: { p: Position }) {
  const { opt } = useStore();
  const [alle, setAlle] = useState(false);
  const t = heute();
  const n = Math.max(0, tage(pd(p.startdatum), t));
  const K = p.startkapital;
  const r = p.zinsPa / 100;
  const pays = auszahlungen(p, t, opt).reverse();
  const np = naechsteAuszahlung(p, t);
  const auf = aufgelaufen(p, t);
  return (
    <>
      <div className="tiles t3">
        <Kachel titel="Auf Plattform">{eur(r2(saldoAuf(p, t, opt)))}</Kachel>
        <Kachel titel="Ausgezahlt" className="plus">{sg(ausgezahlt(p, t, opt))}</Kachel>
        <Kachel titel="Aufgelaufen" className="plus">{sg(auf)}</Kachel>
      </div>
      <div className="card" style={{ background: "var(--soft)" }}>
        <div className="small" style={{ fontWeight: 600, color: "var(--soft-ink)" }}>Nächste Auszahlung</div>
        <div className="row between" style={{ marginTop: 4 }}>
          <span style={{ fontSize: 20, fontWeight: 600 }}>{fd(np.datum)}</span>
          <span style={{ fontSize: 17, fontWeight: 600 }}>ca. {eur(np.betrag)}</span>
        </div>
        <p className="small muted" style={{ marginTop: 2 }}>Bis heute sind {eur(auf)} aufgelaufen.</p>
      </div>
      <div className="card stack" style={{ gap: 4 }}>
        <h2 style={{ marginBottom: 6 }}>Auszahlungen</h2>
        {pays.length ? (
          <>
            {(alle ? pays : pays.slice(0, 4)).map((x) => (
              <Link className="zeile" to={`/position/${p.id}/ist/${x.echt != null ? echtesDatum(p, x.datum) : isoD(x.datum)}`} key={+x.datum}>
                <span>
                  <div>{fd(x.datum)}</div>
                  <div className="small muted">{x.echt != null ? `berechnet ${eur(x.plan)}` : "berechnet · tippen für echten Betrag"}</div>
                </span>
                <span style={{ textAlign: "right" }}>
                  <b className="plus">{sg(x.echt ?? x.plan)}</b>
                  {x.echt != null && <div className="small"><Abweichung diff={x.echt - x.plan} /></div>}
                </span>
              </Link>
            ))}
            {pays.length > 4 && (
              <button type="button" className="linkbtn" onClick={() => setAlle((a) => !a)}>
                {alle ? "Weniger anzeigen" : `Alle ${pays.length} Auszahlungen anzeigen`}
              </button>
            )}
          </>
        ) : (
          <p className="muted">Noch keine Auszahlung. Die erste folgt am Monatsende.</p>
        )}
        <p className="small muted">{z_hinweis(opt.basis)}</p>
      </div>
      <PrognoseTabelle p={p} titel="Prognose" spalte="Gesamtwert" meilensteine={false} />
      <div className="card stack" style={{ gap: 10 }}>
        <h2>Rechenweg</h2>
        <p className="muted">
          Der Saldo bleibt bei {eur(K)}. Jeden Tag laufen {eur((K * r) / 365)} Zinsen auf ({eur(K)} × {zins(p.zinsPa)} ÷ 365). Am Monatsende zahlt die Plattform sie aus. Es gibt keinen Zinseszins.
        </p>
        <div className="formula"><b>Gesamtwert = Startkapital × (1 + Zinssatz × Tage ÷ 365)</b></div>
        <div className="formula">{eur(K)} × (1 + {dez(r)} × {n} ÷ 365) = <b>{eur(wertSoll(p, t, opt))}</b></div>
      </div>
    </>
  );
}
const z_hinweis = (b: string) =>
  b === "ist" ? "Bewertung Ist: Erfasste echte Beträge ersetzen die berechneten." : "Bewertung Plan: Summen nutzen die berechneten Beträge. Echte Beträge siehst du daneben.";
const isoD = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** Datum des Ist-Eintrags, der einem Monatsende zugeordnet ist. */
function echtesDatum(p: Position, me: Date) {
  let best = isoD(me);
  let bd = Infinity;
  for (const e of p.ist ?? []) {
    const q = Math.abs(tage(me, pd(e.datum)));
    if (q < bd) {
      bd = q;
      best = e.datum;
    }
  }
  return best;
}

function EtfTeil({ p }: { p: Position }) {
  const { opt } = useStore();
  const t = heute();
  const w = wert(p, t, opt);
  const inv = eingezahlt(p, t);
  const cnt = sparTermine(p, t).length;
  const naechste = addMonate(pd(p.startdatum), cnt + 1);
  const r = p.zinsPa;
  const rows: [string, number, number, string][] = [
    ["Heute", w, inv, "now"],
    ...[1, 3, 5, 10].map((j) => {
      const d = addTage(t, 365 * j);
      return [`+${j} J Prognose`, wert(p, d, opt), eingezahlt(p, d), "fc"] as [string, number, number, string];
    }),
  ];
  return (
    <>
      <div className="tiles t3">
        <Kachel titel="Eingezahlt">{eur(inv)}</Kachel>
        <Kachel titel="Zuwachs" className={w - inv >= 0 ? "plus" : "minus"}>{sg(w - inv)}</Kachel>
        <Kachel titel="Nächste Sparrate">{p.sparrate! > 0 ? fd(naechste) : "–"}</Kachel>
      </div>
      <IstKarte p={p} />
      <div className="card" style={{ background: "var(--soft)" }}>
        <div className="small" style={{ fontWeight: 600, color: "var(--soft-ink)" }}>Annahme</div>
        <p style={{ marginTop: 4 }}>
          {r > 0
            ? `Du rechnest mit ${zins(r)} Rendite pro Jahr. Ein ETF-Wert schwankt. Die Annahme ist keine Prognose im Sinn einer Zusage, der echte Wert kann unter deinen Einzahlungen liegen.`
            : "Du rechnest ohne Rendite. Die Prognose zählt nur deine Einzahlungen. Trage im Bearbeiten-Formular eine Annahme ein, wenn du eine Simulation willst."}
        </p>
      </div>
      <div className="card stack" style={{ gap: 6 }}>
        <h2 style={{ marginBottom: 6 }}>Prognose</h2>
        <div className="tbl">
          <table>
            <thead><tr><th scope="col">Zeitpunkt</th><th scope="col">Wert</th><th scope="col">Eingezahlt</th><th scope="col" className="hm">Zuwachs</th></tr></thead>
            <tbody>
              {rows.map(([l, w2, i2, c]) => (
                <tr className={c} key={l}>
                  <th scope="row" style={{ fontWeight: c === "now" ? 600 : 400 }}>{l}</th>
                  <td>{eur(w2)}</td><td>{eur(i2)}</td><td className={"hm " + (c ? "" : "plus")}>{sg(w2 - i2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="card stack" style={{ gap: 10 }}>
        <h2>Rechenweg</h2>
        <p className="muted">
          Am Tag des Startdatums kommen jeden Monat {eur(p.sparrate!)} dazu.{" "}
          {r > 0 ? `Jede Einzahlung wächst ab ihrem Tag mit dem Tageszins von ${num(r / 365, 4)} % (${zins(r)} ÷ 365).` : "Ohne Rendite bleibt jede Einzahlung unverändert."}
        </p>
        <div className="formula"><b>Wert = Startbetrag × q<sup>Tage</sup> + Σ Sparrate × q<sup>Tage seit Einzahlung</sup></b></div>
        <div className="formula">
          q = 1 + {num(r / 100, 3)} ÷ 365 = {num(1 + r / 100 / 365, 6)}<br />
          {cnt} Sparraten bisher, {eur(inv)} eingezahlt
        </div>
      </div>
    </>
  );
}

