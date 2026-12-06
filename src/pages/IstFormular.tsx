import { useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Avatar, LoeschButton, unterText, Zurueck } from "../components/ui";
import { heute, iso, istEtf, istMonatlich, pd, planBei } from "../lib/compound";
import { eur, fd, num, parseNum, pct, sg } from "../lib/format";
import { plattformFarbe, useStore } from "../store";
import { NichtGefunden } from "./NichtGefunden";

export function IstFormular() {
  const { id = "", datum: orig } = useParams();
  const { z, opt, aendern, position, plattform } = useStore();
  const nav = useNavigate();
  const p = position(id);
  const vorhanden = orig ? p?.ist?.find((x) => x.datum === orig) : undefined;
  const [datum, setDatum] = useState(vorhanden?.datum ?? orig ?? iso(heute()));
  const [betrag, setBetrag] = useState(vorhanden ? num(vorhanden.betrag, 2) : "");
  const [fehler, setFehler] = useState<string[]>([]);
  const [armiert, setArmiert] = useState(false);
  if (!p || p.abschluss) return <NichtGefunden />;
  const pl = plattform(p.plattformId)!;
  const mo = istMonatlich(p);
  const art = mo ? "Erhaltene Auszahlung" : istEtf(p) ? "Aktueller Marktwert" : "Aktueller Kontostand";
  const hilfe = mo
    ? "Trage ein, was die Plattform tatsächlich ausgezahlt hat. Datum: Tag der Gutschrift."
    : istEtf(p)
      ? "Trage den Wert dieser Position ein, wie ihn dein Broker anzeigt. Er enthält deine bisherigen Einzahlungen."
      : "Trage den Betrag ein, den die Plattform anzeigt. Aufgelaufene Zinsen sind darin enthalten.";
  const b = parseNum(betrag);
  const plan = datum ? planBei(p, pd(datum), opt) : null;
  const diff = plan != null && b >= 0 ? b - plan : null;

  function senden(e: FormEvent) {
    e.preventDefault();
    const err: string[] = [];
    if (!datum) err.push("Wähle ein Datum.");
    else if (datum < p!.startdatum) err.push("Das Datum liegt vor dem Startdatum.");
    else if (datum > iso(heute())) err.push("Das Datum liegt in der Zukunft. Trage nur Werte ein, die du schon kennst.");
    if (!(b >= 0)) err.push("Trage einen Betrag ein.");
    setFehler(err);
    if (err.length) return;
    aendern((s) => ({
      ...s,
      positionen: s.positionen.map((x) =>
        x.id !== id ? x : { ...x, ist: [...(x.ist ?? []).filter((e2) => e2.datum !== datum && e2.datum !== orig), { datum, betrag: b }].sort((a, c) => (a.datum < c.datum ? -1 : 1)) },
      ),
    }));
    nav(`/position/${id}`, { replace: true });
  }

  return (
    <form className="stack" noValidate onSubmit={senden}>
      <div className="row">
        <Zurueck to={`/position/${id}`} label="Abbrechen und zurück" />
        <h1 className="title">{vorhanden ? "Wert bearbeiten" : "Wert erfassen"}</h1>
      </div>
      {fehler.length > 0 && <div className="errs" role="alert">{fehler.map((f) => <div key={f}>{f}</div>)}</div>}
      <div className="card row">
        <Avatar name={pl.name} farbe={plattformFarbe(z, pl.id)} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 16, fontWeight: 600 }}>{p.name}</div>
          <div className="small muted">{pl.name} · {unterText(p)}</div>
        </span>
      </div>
      <div className="field">
        <label htmlFor="i-d">Datum</label>
        <input className="input" id="i-d" type="date" value={datum} max={iso(heute())} onChange={(e) => setDatum(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="i-b">{art}</label>
        <div className="suffix">
          <input className="input" id="i-b" inputMode="decimal" placeholder="0,00" autoComplete="off" value={betrag} onChange={(e) => setBetrag(e.target.value)} autoFocus={!vorhanden} />
          <i aria-hidden="true">€</i>
        </div>
        <p className="small muted">{hilfe}</p>
      </div>
      <div className="card stack" style={{ gap: 12 }}>
        <h2 style={{ fontSize: 15 }}>Vergleich mit dem Plan</h2>
        <div className="tiles t2">
          <div className="tile"><span>Plan{datum ? ` am ${fd(pd(datum))}` : ""}</span><b>{plan == null ? "–" : eur(plan)}</b></div>
          <div className="tile">
            <span>Abweichung</span>
            <b className={diff == null ? "" : diff >= 0 ? "plus" : "minus"}>
              {diff == null ? "–" : Math.abs(diff) < 0.005 ? "im Plan" : `${sg(diff)}${plan! > 0 ? ` (${pct((diff / plan!) * 100)})` : ""}`}
            </b>
          </div>
          {plan == null && mo && <p className="small muted" style={{ gridColumn: "1 / -1" }}>Für diesen Tag gibt es keine geplante Auszahlung. Wähle einen Tag um das Monatsende.</p>}
        </div>
      </div>
      <p className="small muted">Der Plan bleibt unverändert. Dein Wert erscheint als Kreis im Diagramm und als Abweichung in der Liste.</p>
      <button className="btn">Wert speichern</button>
      {vorhanden && (
        <LoeschButton
          armiert={armiert}
          onArm={() => setArmiert(true)}
          onLoesch={() => {
            aendern((s) => ({ ...s, positionen: s.positionen.map((x) => (x.id !== id ? x : { ...x, ist: (x.ist ?? []).filter((e2) => e2.datum !== orig) })) }));
            nav(`/position/${id}`, { replace: true });
          }}
          text="Wert löschen"
          frage="Wirklich löschen?"
        />
      )}
    </form>
  );
}
