import { useState, type FormEvent } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { LoeschButton, Zurueck } from "../components/ui";
import { addTage, effektivPa, eingezahlt, heute, iso, pd, wert } from "../lib/compound";
import { eur, fd, neueId, num, parseNum } from "../lib/format";
import type { PlattformTyp, Position } from "../lib/types";
import { useStore } from "../store";
import { NichtGefunden } from "./NichtGefunden";

const zahlText = (v: number | undefined, dg = 2) => (v == null || v === 0 ? "" : num(v, dg));

export function Formular() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const { z, opt, aendern, position, plattform } = useStore();
  const nav = useNavigate();
  const edit = id ? position(id) : undefined;
  const vorwahl = sp.get("plattform");

  const startPl = edit?.plattformId ?? (vorwahl === "neu" || !z.plattformen.length ? "neu" : vorwahl && plattform(vorwahl) ? vorwahl : z.plattformen[0].id);
  const [pl, setPl] = useState(startPl);
  const [plName, setPlName] = useState("");
  const [plTyp, setPlTyp] = useState<PlattformTyp>("p2p");
  const [name, setName] = useState(edit?.name ?? "");
  const [k, setK] = useState(edit ? num(edit.startkapital, 2) : "");
  const [zs, setZs] = useState(edit ? num(edit.zinsPa, 2).replace(/,00$/, ",0") : "");
  const [sr, setSr] = useState(zahlText(edit?.sparrate));
  const [start, setStart] = useState(edit?.startdatum ?? iso(heute()));
  const [modus, setModus] = useState<Position["zinsModus"]>(edit?.zinsModus ?? "wiederanlage");
  const [ende, setEnde] = useState(edit?.laufzeitEnde ?? "");
  const [fehler, setFehler] = useState<string[]>([]);
  const [armiert, setArmiert] = useState(false);

  if (id && !edit) return <NichtGefunden />;

  const typ: PlattformTyp = pl === "neu" ? plTyp : plattform(pl)?.typ ?? "p2p";
  const etf = typ === "etf";
  const kN = parseNum(k);
  const zN = parseNum(zs);
  const srN = parseNum(sr);

  /** Ohne eingegebenen Namen: «Position n», fortlaufend pro Plattform. */
  function standardName(): string {
    const belegt = new Set(z.positionen.filter((x) => x.plattformId === pl && x.id !== edit?.id).map((x) => x.name));
    let n = 1;
    while (belegt.has(`Position ${n}`)) n++;
    return `Position ${n}`;
  }

  function entwurf(): Omit<Position, "id" | "plattformId"> {
    const nm = name.trim() || standardName();
    return etf
      ? { name: nm, startkapital: isNaN(kN) ? 0 : kN, zinsPa: isNaN(zN) ? 0 : zN, startdatum: start, zinsModus: "wiederanlage", sparrate: isNaN(srN) ? 0 : srN }
      : { name: nm, startkapital: kN, zinsPa: zN, startdatum: start, zinsModus: modus, ...(ende ? { laufzeitEnde: ende } : {}) };
  }

  function pruefen(): string[] {
    const e: string[] = [];
    if (pl === "neu" && !plName.trim()) e.push("Gib der neuen Plattform einen Namen.");
    if (!start || isNaN(+pd(start))) e.push("Wähle ein gültiges Startdatum.");
    if (etf) {
      if (sr.trim() && isNaN(srN)) e.push("Die Sparrate ist keine gültige Zahl.");
      if (k.trim() && isNaN(kN)) e.push("Der investierte Betrag ist keine gültige Zahl.");
      if (zs.trim() && (isNaN(zN) || zN < 0)) e.push("Die Renditeannahme muss eine Zahl ab 0 sein.");
      if (!((kN > 0) || (srN > 0))) e.push("Trage eine monatliche Sparrate oder einen bisher investierten Betrag ein.");
    } else {
      if (!(kN > 0)) e.push("Der Anfangssaldo muss grösser als 0 sein.");
      if (!(zN >= 0)) e.push("Trage einen Zinssatz ab 0 % ein.");
      if (ende && start && ende <= start) e.push("Das Laufzeitende muss nach dem Startdatum liegen.");
    }
    return e;
  }

  function speichern(ev: FormEvent) {
    ev.preventDefault();
    const e = pruefen();
    setFehler(e);
    if (e.length) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    let pid = pl;
    const neuePl = pl === "neu" ? { id: neueId(), name: plName.trim(), typ: plTyp } : null;
    if (neuePl) pid = neuePl.id;
    const daten = entwurf();
    const posId = edit?.id ?? neueId();
    aendern((s) => {
      const plattformen = neuePl ? [...s.plattformen, neuePl] : s.plattformen;
      const positionen = edit
        ? s.positionen.map((x) => {
            if (x.id !== edit.id) return x;
            const n: Position = { ...x, ...daten, plattformId: pid };
            if (!daten.laufzeitEnde) delete n.laufzeitEnde;
            if (!etf) delete n.sparrate;
            return n;
          })
        : [...s.positionen, { id: posId, plattformId: pid, ...daten }];
      return { ...s, plattformen, positionen };
    });
    nav(edit ? `/position/${posId}` : `/plattform/${pid}`, { replace: true });
  }

  // Vorschau
  const t = heute();
  const ok = start && (etf ? kN > 0 || srN > 0 : kN > 0 && zN >= 0);
  let vorschau: { label: string; w: number; ein: number }[] = [];
  if (ok) {
    const q: Position = { id: "v", plattformId: "v", ...entwurf() };
    const s0 = pd(start);
    const pts: [string, Date][] = [
      [s0 > t ? `Start am ${fd(s0)}` : "Heute", s0 > t ? s0 : t],
      ["Nach 1 Jahr", addTage(s0, 365)],
      ["Nach 5 Jahren", addTage(s0, 365 * 5)],
      ["Nach 10 Jahren", addTage(s0, 3650)],
    ];
    vorschau = pts.map(([label, d]) => ({ label, w: wert(q, d, { ...opt, basis: "soll" }), ein: eingezahlt(q, d) }));
  }
  const hinweis = !ok
    ? ""
    : etf
      ? zN > 0
        ? `Annahme: ${num(zN, 1)} % pro Jahr. Ein ETF-Wert schwankt. Die Annahme ist keine Zusage.`
        : "Ohne Renditeannahme zählt die Prognose nur deine Einzahlungen."
      : modus === "monatlich"
        ? `Der Zinssatz gilt nur für diese Position. Ohne Zinseszins entspricht er ${num(zN, 1)} % pro Jahr.`
        : `Der Zinssatz gilt nur für diese Position. Täglich verzinst ergeben ${num(zN, 1)} % effektiv ${num(effektivPa(zN, opt.zinsart) * 100, 2)} % pro Jahr.`;

  return (
    <form className="stack" noValidate onSubmit={speichern}>
      <div className="row">
        <Zurueck to={edit ? `/position/${edit.id}` : "/"} label="Abbrechen und zurück" />
        <h1 className="title">{edit ? "Position bearbeiten" : "Neue Position"}</h1>
      </div>
      {fehler.length > 0 && (
        <div className="errs" role="alert">{fehler.map((f) => <div key={f}>{f}</div>)}</div>
      )}

      <div className="field" role="group" aria-labelledby="pl-l">
        <span className="lab" id="pl-l">Plattform</span>
        <div className="chips">
          {z.plattformen.map((x) => (
            <button type="button" className="chip" key={x.id} aria-pressed={pl === x.id} onClick={() => setPl(x.id)}>{x.name}</button>
          ))}
          <button type="button" className="chip" style={{ borderStyle: "dashed" }} aria-pressed={pl === "neu"} onClick={() => setPl("neu")}>+ Neue Plattform</button>
        </div>
        {pl === "neu" && (
          <div className="stack" style={{ marginTop: 8, gap: 12 }}>
            <div className="field">
              <label htmlFor="f-plname">Name der neuen Plattform</label>
              <input className="input" id="f-plname" maxLength={40} placeholder="z. B. Monefit" autoComplete="off" value={plName} onChange={(e) => setPlName(e.target.value)} />
            </div>
            <div className="field" role="group" aria-labelledby="ty-l">
              <span className="lab" id="ty-l">Art der Plattform</span>
              <div className="chips">
                <button type="button" className="chip" aria-pressed={plTyp === "p2p"} onClick={() => setPlTyp("p2p")}>P2P / verzinst</button>
                <button type="button" className="chip" aria-pressed={plTyp === "etf"} onClick={() => setPlTyp("etf")}>ETF / Sparplan</button>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="field">
        <label htmlFor="f-name">Name der Position (optional)</label>
        <input className="input" id="f-name" maxLength={50} placeholder={standardName()} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="f-k">{etf ? "Bisher investiert (optional)" : "Anfangssaldo"}</label>
        <div className="suffix">
          <input className="input" id="f-k" inputMode="decimal" placeholder={etf ? "0,00" : "1.500,00"} autoComplete="off" value={k} onChange={(e) => setK(e.target.value)} />
          <i aria-hidden="true">€</i>
        </div>
      </div>
      {etf && (
        <div className="field">
          <label htmlFor="f-r">Sparrate pro Monat</label>
          <div className="suffix">
            <input className="input" id="f-r" inputMode="decimal" placeholder="100,00" autoComplete="off" value={sr} onChange={(e) => setSr(e.target.value)} />
            <i aria-hidden="true">€</i>
          </div>
          <p className="small muted">Du zahlst jeden Monat am Tag des Startdatums ein. Ohne Sparrate lässt du das Feld leer.</p>
        </div>
      )}
      <div className="two">
        <div className="field">
          <label htmlFor="f-z">{etf ? "Rendite p.a. (Annahme)" : "Zinssatz p.a."}</label>
          <div className="suffix">
            <input className="input" id="f-z" inputMode="decimal" placeholder={etf ? "0,0" : "8,0"} autoComplete="off" value={zs} onChange={(e) => setZs(e.target.value)} />
            <i aria-hidden="true">%</i>
          </div>
        </div>
        <div className="field">
          <label htmlFor="f-s">Startdatum</label>
          <input className="input" id="f-s" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
        </div>
      </div>

      {!etf && (
        <>
          <div className="field" role="group" aria-labelledby="m-l">
            <span className="lab" id="m-l">Was passiert mit den Zinsen?</span>
            <div className="stack" style={{ gap: 8 }}>
              <button type="button" className="opt" aria-pressed={modus === "wiederanlage"} onClick={() => setModus("wiederanlage")}>
                <b>Wieder anlegen</b><span>Täglich auf den Saldo, mit Zinseszins</span>
              </button>
              <button type="button" className="opt" aria-pressed={modus === "monatlich"} onClick={() => setModus("monatlich")}>
                <b>Monatlich ausgezahlt</b><span>Am Monatsende von der Plattform, ohne Zinseszins</span>
              </button>
            </div>
          </div>
          <div className="field">
            <label htmlFor="f-e">Laufzeitende (optional)</label>
            <input className="input" id="f-e" type="date" value={ende} onChange={(e) => setEnde(e.target.value)} />
            <p className="small muted">Ab diesem Tag wächst die Position nicht mehr. Die Übersicht erinnert dich ans Abschliessen.</p>
          </div>
        </>
      )}

      {hinweis && <p className="small muted">{hinweis}</p>}
      <div className="card stack" style={{ gap: 12 }}>
        <h2 style={{ fontSize: 15 }}>Vorschau</h2>
        <div className="tiles t2">
          {ok ? (
            vorschau.map((x) => (
              <div className="tile" key={x.label}>
                <span>{x.label}</span>
                <b>{eur(x.w)}</b>
                {etf && <span className="small muted">eingezahlt {eur(x.ein)}</span>}
              </div>
            ))
          ) : (
            <div className="tile" style={{ gridColumn: "1 / -1" }}>
              <span>{etf ? "Trage Sparrate oder bisher investierten Betrag und ein Startdatum ein, dann erscheint die Prognose." : "Trage Saldo, Zinssatz und Startdatum ein, dann erscheint die Prognose."}</span>
            </div>
          )}
        </div>
      </div>

      <button className="btn">{edit ? "Änderungen speichern" : "Position speichern"}</button>
      {edit && (
        <LoeschButton
          armiert={armiert}
          onArm={() => setArmiert(true)}
          onLoesch={() => {
            aendern((s) => ({ ...s, positionen: s.positionen.filter((x) => x.id !== edit.id) }));
            nav(`/plattform/${edit.plattformId}`, { replace: true });
          }}
          text="Position löschen"
          frage="Wirklich löschen?"
        />
      )}
    </form>
  );
}
