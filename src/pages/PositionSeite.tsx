import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { bereich, Chart, Segment, type Serie, type Zeitraum } from "../components/Chart";
import { Abweichung, Hero, Icon, INTERVALL, Kachel, laufzeitText, LoeschButton, modusText, zinsText, Zurueck } from "../components/ui";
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
  etfAusschuettungen,
  istAusschuettendEtf,
  kurswert,
  monatsbetrag,
  naechsteAusschuettung,
  wachstumPa,
  zinsGesamt,
  PLAN,
} from "../lib/compound";
import { eur, fd, num, pct, sg, zins } from "../lib/format";
import type { Position } from "../lib/types";
import { positionFarbe, useStore } from "../store";
import { NichtGefunden } from "./NichtGefunden";

/** Prognose-Zeitpunkte: +1/+5/+10 Jahre, bei fester Laufzeit nur bis zur Fälligkeit und die Fälligkeit selbst. */
function prognosePunkte(p: Position, t: Date, jahre: number[]): [string, Date][] {
  const e = p.laufzeitEnde ? pd(p.laufzeitEnde) : null;
  const out: [string, Date][] = jahre.map((j) => [`+${j} J Prognose`, addTage(t, 365 * j)] as [string, Date]).filter(([, d]) => !e || d < e);
  if (e && e > t) out.push([`Fälligkeit ${fd(e)}`, e]);
  return out;
}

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
  const heroLabel =
    idx != null
      ? `Wert am ${fd(v.ds[idx])}`
      : etf
        ? p.zinsPa > 0
          ? istAusschuettendEtf(p) ? "Depotwert + Ausschüttungen (mit Renditeannahme)" : "Depotwert (mit Renditeannahme)"
          : "Wert (nur Einzahlungen)"
        : mo
          ? "Anlagebetrag + Zinsen bisher"
          : "Saldo";

  return (
    <div className="stack">
      <Kopf p={p} rechts={<Link className="pillbtn" to={`/position/${p.id}/bearbeiten`}><Icon.stift />Bearbeiten</Link>} />
      <div>
        <div className="eyebrow">{plattform(p.plattformId)?.name}</div>
        <h1 className="name">{p.name}</h1>
        <p className="muted small">
          {etf ? `Sparplan ${eur(p.sparrate!)} pro Monat · ${modusText(p)}` : `${zinsText(p)} p.a. · ${modusText(p)}`} · Valuta {fd(s0)} · {laufzeitText(p)}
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
  const art = mo ? "die erhaltene Zinszahlung" : istAusschuettendEtf(p) ? "den aktuellen Depotwert (ohne Ausschüttungen)" : istEtf(p) ? "den aktuellen Depotwert" : "den aktuellen Kontostand";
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
            <p className="small muted">Effektiv {num(eff * 100, 2)} % pro Jahr (Ist) gegenüber {num(effektivPa(zinsGesamt(p), opt.zinsart) * 100, 2)} % (Plan).</p>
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
    ...prognosePunkte(p, t, [1, 5, 10]).map(([l, d]) => [l, wert(p, d, opt), "fc"] as [string, number, string]),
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
  const zg = zinsGesamt(p);
  const r = zg / 100;
  const eff = opt.zinsart === "effektiv";
  return (
    <>
      <div className="tiles t3">
        <Kachel titel="Anlagebetrag">{eur(K)}</Kachel>
        <Kachel titel="Zinsen bisher" className="plus">{sg(w - K)}</Kachel>
        <Kachel titel="Pro Tag heute" className="plus">{sg((saldoAuf(p, t, opt) * r) / 365)}</Kachel>
      </div>
      <IstKarte p={p} />
      <PrognoseTabelle p={p} titel="Entwicklung" spalte="Saldo" meilensteine />
      <div className="card stack" style={{ gap: 10 }}>
        <h2>Rechenweg</h2>
        {eff ? (
          <>
            <p className="muted">Der Zinssatz gilt als effektiver Jahreszins. Nach 365 Tagen sind es genau {zins(zg)}.</p>
            <div className="formula"><b>Saldo = Anlagebetrag × (1 + Zinssatz)<sup>Tage ÷ 365</sup></b></div>
            <div className="formula">{eur(K)} × (1 + {dez(r)})<sup>{n} ÷ 365</sup> = <b>{eur(wertSoll(p, t, opt))}</b></div>
          </>
        ) : (
          <>
            <p className="muted">
              Thesaurierend: Jeden Tag wird der Tageszins von {num(zg / 365, 4)} % ({zins(zg)}{p.bonusPa ? ` inkl. ${zins(p.bonusPa)} Bonus` : ""} ÷ 365) dem Saldo gutgeschrieben und ab dann mitverzinst (Zinseszins). Effektiv ergibt das {num(effektivPa(zg, "nominal") * 100, 2)} % pro Jahr.
            </p>
            <div className="formula"><b>Saldo = Anlagebetrag × (1 + Zinssatz ÷ 365)<sup>Tage</sup></b></div>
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
  const zg = zinsGesamt(p);
  const r = zg / 100;
  const st = p.zinstermin === "stichtag";
  const pays = auszahlungen(p, t, opt).reverse();
  const np = naechsteAuszahlung(p, t);
  const auf = aufgelaufen(p, t);
  const ende = p.laufzeitEnde ? pd(p.laufzeitEnde) : null;
  const npGilt = !ende || np.datum <= ende;
  const bisEnde = ende ? auszahlungen(p, ende, PLAN).reduce((s, x) => s + x.plan, 0) + aufgelaufen(p, ende) : null;
  return (
    <>
      <div className="tiles t3">
        <Kachel titel="Anlagebetrag">{eur(K)}</Kachel>
        <Kachel titel={`Zinsen erhalten (${pays.length})`} className="plus">{sg(ausgezahlt(p, t, opt))}</Kachel>
        <Kachel titel="Stückzinsen" className="plus">{sg(auf)}</Kachel>
      </div>
      {npGilt && (
        <div className="card" style={{ background: "var(--soft)" }}>
          <div className="small" style={{ fontWeight: 600, color: "var(--soft-ink)" }}>Nächste Zinszahlung</div>
          <div className="row between" style={{ marginTop: 4 }}>
            <span style={{ fontSize: 20, fontWeight: 600 }}>{fd(np.datum)}</span>
            <span style={{ fontSize: 17, fontWeight: 600 }}>{st ? "" : "ca. "}{eur(np.betrag)}</span>
          </div>
          <p className="small muted" style={{ marginTop: 2 }}>Seit der letzten Zahlung sind {eur(auf)} Stückzinsen aufgelaufen.</p>
        </div>
      )}
      {ende && bisEnde != null && (
        <div className="tiles t2">
          <Kachel titel={`Zinsertrag bis Fälligkeit ${fd(ende)}`} className="plus">{sg(bisEnde)}</Kachel>
          <Kachel titel="Rückzahlung + Zinsen gesamt">{eur(K + bisEnde)}</Kachel>
        </div>
      )}
      <div className="card stack" style={{ gap: 4 }}>
        <h2 style={{ marginBottom: 6 }}>Zinszahlungen</h2>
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
                {alle ? "Weniger anzeigen" : `Alle ${pays.length} Zinszahlungen anzeigen`}
              </button>
            )}
          </>
        ) : (
          <p className="muted">Noch keine Zinszahlung. Die erste folgt am {fd(np.datum)}.</p>
        )}
        <p className="small muted">{z_hinweis(opt.basis)}</p>
      </div>
      <PrognoseTabelle p={p} titel="Prognose" spalte="Wert" meilensteine={false} />
      <div className="card stack" style={{ gap: 10 }}>
        <h2>Rechenweg</h2>
        {st ? (
          <>
            <p className="muted">
              Ausschüttend mit festem Zinstermin: Die Plattform zahlt jeden Monat am {pd(p.startdatum).getDate()}. denselben Betrag (Zinsmethode 30/360). Der Anlagebetrag bleibt bei {eur(K)}, es gibt keinen Zinseszins.
            </p>
            <div className="formula"><b>Zinszahlung = Anlagebetrag × Zinssatz ÷ 12</b></div>
            <div className="formula">{eur(K)} × {zins(zg)}{p.bonusPa ? ` (${zins(p.zinsPa)} + ${zins(p.bonusPa)} Bonus)` : ""} ÷ 12 = <b>{eur(monatsbetrag(p))}</b></div>
          </>
        ) : (
          <>
            <p className="muted">
              Ausschüttend am Monatsende, taggenau (Zinsmethode act/365): Jeden Tag laufen {eur((K * r) / 365)} Zinsen auf ({eur(K)} × {zins(zg)} ÷ 365). Am Monatsende zahlt die Plattform sie aus. Der Anlagebetrag bleibt gleich, es gibt keinen Zinseszins.
            </p>
            <div className="formula"><b>Anlagebetrag + Zinsen = Anlagebetrag × (1 + Zinssatz × Tage ÷ 365)</b></div>
            <div className="formula">{eur(K)} × (1 + {dez(r)} × {n} ÷ 365) = <b>{eur(wertSoll(p, t, opt))}</b></div>
          </>
        )}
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
  const aus = istAusschuettendEtf(p);
  const g = wachstumPa(p);
  const na = naechsteAusschuettung(p, t, opt);
  const ausBisher = etfAusschuettungen(p, t, opt);
  const rows: [string, number, number, string][] = [
    ["Heute", w, inv, "now"],
    ...prognosePunkte(p, t, [1, 3, 5, 10]).map(([l, d]) => [l, wert(p, d, opt), eingezahlt(p, d), "fc"] as [string, number, number, string]),
  ];
  return (
    <>
      <div className="tiles t3">
        <Kachel titel="Eingezahlt">{eur(inv)}</Kachel>
        <Kachel titel="Zuwachs" className={w - inv >= 0 ? "plus" : "minus"}>{sg(w - inv)}</Kachel>
        <Kachel titel="Nächste Sparrate">{p.sparrate! > 0 && (!p.laufzeitEnde || naechste <= pd(p.laufzeitEnde)) ? fd(naechste) : "–"}</Kachel>
      </div>
      {aus && (
        <div className="tiles t3">
          <Kachel titel="Depotwert">{eur(kurswert(p, t, opt))}</Kachel>
          <Kachel titel={`Ausschüttungen (${ausBisher.length})`} className="plus">{sg(ausgezahlt(p, t, opt))}</Kachel>
          <Kachel titel={na ? `Nächste ${fd(na.datum)}` : "Nächste Ausschüttung"}>{na ? "ca. " + eur(na.betrag) : "–"}</Kachel>
        </div>
      )}
      <IstKarte p={p} />
      <div className="card" style={{ background: "var(--soft)" }}>
        <div className="small" style={{ fontWeight: 600, color: "var(--soft-ink)" }}>Annahme</div>
        <p style={{ marginTop: 4 }}>
          {r > 0
            ? `Du rechnest mit ${zins(r)} Gesamtrendite pro Jahr${aus ? `, davon ${zins(p.ausschuettungPa ?? 0)} Ausschüttungsrendite (${INTERVALL[p.intervall ?? 12]} ausgezahlt) und ${zins(g)} Kursrendite` : ""}. Ein ETF-Wert schwankt. Die Annahme ist keine Prognose im Sinn einer Zusage, der echte Wert kann unter deinen Einzahlungen liegen.`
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
          {g > 0 || r > 0 ? `Jede Einzahlung wächst ab ihrem Tag mit dem Tageszins von ${num(g / 365, 4)} % (${zins(g)} ÷ 365).` : "Ohne Rendite bleibt jede Einzahlung unverändert."}
          {aus && ` Ausschüttend: Der Kurs wächst nur um die Kursrendite (Gesamtrendite − Ausschüttungsrendite). ${INTERVALL[p.intervall ?? 12].replace(/^./, (c) => c.toUpperCase())} werden Depotwert × ${zins(p.ausschuettungPa ?? 0)} × ${p.intervall ?? 12} ÷ 12 ausgeschüttet.`}
        </p>
        <div className="formula"><b>Depotwert = Startbetrag × q<sup>Tage</sup> + Σ Sparrate × q<sup>Tage seit Einzahlung</sup></b></div>
        <div className="formula">
          q = 1 + {num(g / 100, 3)} ÷ 365 = {num(1 + g / 100 / 365, 6)}<br />
          {cnt} Sparraten bisher, {eur(inv)} eingezahlt
        </div>
      </div>
    </>
  );
}

