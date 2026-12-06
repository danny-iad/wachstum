import { useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Avatar, unterText, Zurueck } from "../components/ui";
import { eingezahlt, heute, iso, istEtf, istMonatlich, pd, r2, realisiert, saldoAuf, wertSoll } from "../lib/compound";
import { eur, fd, num, parseNum, sg } from "../lib/format";
import { plattformFarbe, useStore } from "../store";
import { NichtGefunden } from "./NichtGefunden";

export function Abschliessen() {
  const { id = "" } = useParams();
  const { z, opt, aendern, position, plattform } = useStore();
  const nav = useNavigate();
  const p = position(id);
  const t = heute();
  const plan = { ...opt, basis: "soll" as const };
  const rechnerisch = (d: Date) => (p ? (istMonatlich(p) ? saldoAuf(p, d, plan) : wertSoll(p, d, plan)) : 0);
  const [datum, setDatum] = useState(p?.laufzeitEnde && pd(p.laufzeitEnde) < t ? p.laufzeitEnde : iso(t));
  const [betrag, setBetrag] = useState(num(r2(rechnerisch(pd(datum))), 2));
  const [fehler, setFehler] = useState<string[]>([]);
  if (!p || p.abschluss) return <NichtGefunden />;
  const pl = plattform(p.plattformId)!;
  const b = parseNum(betrag);
  const r = datum && b >= 0 ? realisiert(p, { datum, auszahlung: b }, opt) : null;

  function senden(e: FormEvent) {
    e.preventDefault();
    const err: string[] = [];
    if (!datum) err.push("Wähle ein Enddatum.");
    else if (datum < p!.startdatum) err.push("Das Enddatum liegt vor dem Startdatum.");
    if (!(b >= 0)) err.push("Trage den ausgezahlten Betrag ein.");
    setFehler(err);
    if (err.length) return;
    aendern((s) => ({ ...s, positionen: s.positionen.map((x) => (x.id === id ? { ...x, abschluss: { datum, auszahlung: b } } : x)) }));
    nav(`/plattform/${p!.plattformId}`, { replace: true });
  }

  return (
    <form className="stack" noValidate onSubmit={senden}>
      <div className="row">
        <Zurueck to={`/position/${id}`} label="Abbrechen und zurück" />
        <h1 className="title">Position abschliessen</h1>
      </div>
      {fehler.length > 0 && <div className="errs" role="alert">{fehler.map((f) => <div key={f}>{f}</div>)}</div>}
      <div className="card row">
        <Avatar name={pl.name} farbe={plattformFarbe(z, pl.id)} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 16, fontWeight: 600 }}>{p.name}</div>
          <div className="small muted">{pl.name} · {unterText(p)} · seit {fd(pd(p.startdatum))}</div>
        </span>
        <span style={{ textAlign: "right" }}>
          <div className="small muted">{istEtf(p) ? "Eingezahlt" : "Startkapital"}</div>
          <b>{eur(eingezahlt(p, t))}</b>
        </span>
      </div>
      <div className="field">
        <label htmlFor="c-d">Enddatum</label>
        <input className="input" id="c-d" type="date" value={datum} onChange={(e) => setDatum(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="c-b">{istMonatlich(p) ? "Zurückgezahltes Kapital" : "Ausgezahlter Betrag"}</label>
        <div className="suffix">
          <input className="input" id="c-b" inputMode="decimal" autoComplete="off" value={betrag} onChange={(e) => setBetrag(e.target.value)} />
          <i aria-hidden="true">€</i>
        </div>
        {datum && (
          <p className="small muted">
            Rechnerisch wären es {eur(rechnerisch(pd(datum)))}. Trage ein, was die Plattform überwiesen hat. Dieser Betrag gilt.
            {istMonatlich(p) && " Die monatlich ausgezahlten Zinsen zählen zusätzlich zum Gewinn."}
          </p>
        )}
      </div>
      <div className="card stack" style={{ gap: 12 }}>
        <h2 style={{ fontSize: 15 }}>Ergebnis</h2>
        {r && (
          <div className="tiles t2">
            <div className="tile"><span>Gewinn</span><b className={r.gewinn >= 0 ? "plus" : "minus"}>{sg(r.gewinn)}</b></div>
            <div className="tile"><span>Rendite effektiv</span><b>{r.rendite == null ? "–" : num(r.rendite * 100, 2) + " % p.a."}</b></div>
            <div className="tile"><span>Laufzeit</span><b>{r.n} Tage</b></div>
            <div className="tile"><span>Abweichung zur Rechnung</span><b>{sg(r.diff)}</b></div>
          </div>
        )}
      </div>
      <p className="small muted">
        Ab dem Enddatum wächst die Position nicht mehr. Sie zählt nicht mehr zum Gesamtvermögen und steht bei {pl.name} unter «Abgeschlossen». Dort kannst du sie wieder öffnen.
      </p>
      <button className="btn">Position abschliessen</button>
    </form>
  );
}
