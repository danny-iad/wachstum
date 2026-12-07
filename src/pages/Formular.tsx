import { useState, type FormEvent } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { LoeschButton, Zurueck } from "../components/ui";
import { addTage, aufgelaufen, ausgezahlt, auszahlungen, effektivPa, eingezahlt, heute, iso, monatsbetrag, pd, PLAN, wert } from "../lib/compound";
import { eur, fd, neueId, num, parseNum } from "../lib/format";
import type { Intervall, PlattformTyp, Position, Zinstermin } from "../lib/types";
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
  const [befristet, setBefristet] = useState(!!edit?.laufzeitEnde);
  const [bonus, setBonus] = useState(zahlText(edit?.bonusPa));
  const [termin, setTermin] = useState<Zinstermin>(edit ? (edit.zinstermin ?? "monatsende") : "stichtag");
  const [ertrag, setErtrag] = useState<"thesaurierend" | "ausschuettend">(edit?.ertrag ?? "thesaurierend");
  const [aus, setAus] = useState(zahlText(edit?.ausschuettungPa));
  const [intervall, setIntervall] = useState<Intervall>(edit?.intervall ?? 3);
  const [fehler, setFehler] = useState<string[]>([]);
  const [armiert, setArmiert] = useState(false);

  if (id && !edit) return <NichtGefunden />;

  const typ: PlattformTyp = pl === "neu" ? plTyp : plattform(pl)?.typ ?? "p2p";
  const etf = typ === "etf";
  const kN = parseNum(k);
  const zN = parseNum(zs);
  const srN = parseNum(sr);
  const bN = bonus.trim() ? parseNum(bonus) : 0;
  const aN = aus.trim() ? parseNum(aus) : 0;
  const fest = befristet && !!ende;

  /** Ohne eingegebenen Namen: «Position n», fortlaufend pro Plattform. */
  function standardName(): string {
    const belegt = new Set(z.positionen.filter((x) => x.plattformId === pl && x.id !== edit?.id).map((x) => x.name));
    let n = 1;
    while (belegt.has(`Position ${n}`)) n++;
    return `Position ${n}`;
  }

  function entwurf(): Omit<Position, "id" | "plattformId"> {
    const nm = name.trim() || standardName();
    const lz = fest ? { laufzeitEnde: ende } : {};
    return etf
      ? {
          name: nm, startkapital: isNaN(kN) ? 0 : kN, zinsPa: isNaN(zN) ? 0 : zN, startdatum: start, zinsModus: "wiederanlage", sparrate: isNaN(srN) ? 0 : srN, ...lz,
          ...(ertrag === "ausschuettend" ? { ertrag, ausschuettungPa: isNaN(aN) ? 0 : aN, intervall } : {}),
        }
      : {
          name: nm, startkapital: kN, zinsPa: zN, startdatum: start, zinsModus: modus, ...lz,
          ...(bN > 0 ? { bonusPa: bN } : {}),
          ...(modus === "monatlich" ? { zinstermin: termin } : {}),
        };
  }

  function pruefen(): string[] {
    const e: string[] = [];
    if (pl === "neu" && !plName.trim()) e.push("Gib der neuen Plattform einen Namen.");
    if (!start || isNaN(+pd(start))) e.push("Wähle ein gültiges Startdatum.");
    if (etf) {
      if (sr.trim() && isNaN(srN)) e.push("Die Sparrate ist keine gültige Zahl.");
      if (k.trim() && isNaN(kN)) e.push("Der investierte Betrag ist keine gültige Zahl.");
      if (zs.trim() && (isNaN(zN) || zN < 0)) e.push("Die Renditeannahme muss eine Zahl ab 0 sein.");
      if (!((kN > 0) || (srN > 0))) e.push("Trage eine monatliche Sparrate oder eine Anfangsinvestition ein.");
      if (ertrag === "ausschuettend" && (isNaN(aN) || aN < 0)) e.push("Die Ausschüttungsrendite muss eine Zahl ab 0 sein.");
      if (ertrag === "ausschuettend" && aN > zN) e.push("Die Ausschüttungsrendite ist Teil der Gesamtrendite und kann nicht höher sein.");
    } else {
      if (!(kN > 0)) e.push("Der Anlagebetrag muss grösser als 0 sein.");
      if (!(zN >= 0)) e.push("Trage einen Nominalzins ab 0 % ein.");
      if (isNaN(bN) || bN < 0) e.push("Der Bonuszins muss eine Zahl ab 0 sein.");
    }
    if (befristet && !ende) e.push("Wähle das Fälligkeitsdatum oder stelle die Laufzeit auf «offen».");
    if (befristet && ende && start && ende <= start) e.push("Die Fälligkeit muss nach dem Startdatum liegen.");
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
            for (const k of ["laufzeitEnde", "bonusPa", "zinstermin", "ertrag", "ausschuettungPa", "intervall", "sparrate"] as const)
              if (!(k in daten)) delete n[k];
            return n;
          })
        : [...s.positionen, { id: posId, plattformId: pid, ...daten }];
      return { ...s, plattformen, positionen };
    });
    nav(edit ? `/position/${posId}` : `/plattform/${pid}`, { replace: true });
  }

  // Vorschau
  const t = heute();
  const ok = start && (etf ? kN > 0 || srN > 0 : kN > 0 && zN >= 0 && !isNaN(bN));
  type Kachel = { label: string; w: string; sub?: string; plus?: boolean };
  let vorschau: Kachel[] = [];
  let hinweis = "";
  if (ok) {
    const q: Position = { id: "v", plattformId: "v", ...entwurf() };
    const s0 = pd(start);
    const e = fest ? pd(ende) : null;
    const o = { ...opt, basis: "soll" as const };
    const jetzt = s0 > t ? s0 : t;
    const jetztL = s0 > t ? `Start am ${fd(s0)}` : "Heute";
    if (!etf && modus === "monatlich") {
      const zg = zN + bN;
      const proMonat = termin === "stichtag" ? monatsbetrag(q) : (kN * zg) / 100 / 12;
      const erhalten = auszahlungen(q, t, PLAN);
      vorschau = [
        { label: termin === "stichtag" ? `Zinszahlung monatlich am ${s0.getDate()}.` : "Zinszahlung pro Monat (ca.)", w: eur(proMonat), plus: true },
        { label: `Zinsen erhalten bis heute (${erhalten.length})`, w: eur(ausgezahlt(q, t, PLAN)), sub: `+ ${eur(aufgelaufen(q, t))} Stückzinsen` },
      ];
      if (e) {
        const z = ausgezahlt(q, e, PLAN) + aufgelaufen(q, e);
        vorschau.push({ label: `Zinsertrag bis Fälligkeit ${fd(e)}`, w: eur(z), plus: true }, { label: "Rückzahlung + Zinsen", w: eur(kN + z) });
      } else {
        vorschau.push({ label: "Zinsertrag pro Jahr", w: eur((kN * zg) / 100), plus: true }, { label: "Laufzeit", w: "offen" });
      }
      hinweis = `Ausschüttend: ${eur(kN)} × ${num(zg, 2)} %${bN > 0 ? ` (${num(zN, 2)} % + ${num(bN, 2)} % Bonus)` : ""} ÷ 12 = ${eur(proMonat)} pro Monat. Der Anlagebetrag bleibt gleich, kein Zinseszins.`;
    } else {
      const pts: [string, Date][] = [[jetztL, jetzt]];
      if (e) pts.push([`Bei Fälligkeit ${fd(e)}`, e]);
      else pts.push(["In 1 Jahr", addTage(jetzt, 365)], ["In 5 Jahren", addTage(jetzt, 365 * 5)], ["In 10 Jahren", addTage(jetzt, 3650)]);
      vorschau = pts.map(([label, d]) => ({
        label,
        w: eur(wert(q, d, o)),
        sub: etf ? `eingezahlt ${eur(eingezahlt(q, d))}${ertrag === "ausschuettend" ? `, inkl. ${eur(ausgezahlt(q, d, o))} Ausschüttungen` : ""}` : undefined,
      }));
      hinweis = etf
        ? zN > 0
          ? `Annahme: ${num(zN, 1)} % Gesamtrendite pro Jahr${ertrag === "ausschuettend" ? `, davon ${num(aN, 1)} % Ausschüttungsrendite` : ""}. Ein ETF-Wert schwankt. Die Annahme ist keine Zusage.`
          : "Ohne Renditeannahme zählt die Prognose nur deine Einzahlungen."
        : `Thesaurierend: Täglich verzinst ergeben ${num(zN + bN, 2)} %${bN > 0 ? " (inkl. Bonus)" : ""} effektiv ${num(effektivPa(zN + bN, opt.zinsart) * 100, 2)} % pro Jahr.`;
    }
  }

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
        <label htmlFor="f-k">{etf ? "Anfangsinvestition (optional)" : "Anlagebetrag"}</label>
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
          <p className="small muted">Ausführung jeden Monat am Tag des Startdatums. Ohne Sparplan lässt du das Feld leer.</p>
        </div>
      )}
      <div className="two">
        <div className="field">
          <label htmlFor="f-z">{etf ? "Erwartete Gesamtrendite p.a." : "Nominalzins p.a."}</label>
          <div className="suffix">
            <input className="input" id="f-z" inputMode="decimal" placeholder={etf ? "0,0" : "8,0"} autoComplete="off" value={zs} onChange={(e) => setZs(e.target.value)} />
            <i aria-hidden="true">%</i>
          </div>
        </div>
        {etf ? (
          <div className="field">
            <label htmlFor="f-s">Startdatum</label>
            <input className="input" id="f-s" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
          </div>
        ) : (
          <div className="field">
            <label htmlFor="f-b">Bonuszins p.a. (optional)</label>
            <div className="suffix">
              <input className="input" id="f-b" inputMode="decimal" placeholder="0,0" autoComplete="off" value={bonus} onChange={(e) => setBonus(e.target.value)} />
              <i aria-hidden="true">%</i>
            </div>
          </div>
        )}
      </div>
      {!etf && (
        <div className="field">
          <label htmlFor="f-s">Valutadatum (Zinsbeginn)</label>
          <input className="input" id="f-s" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
        </div>
      )}

      {etf && (
        <div className="field" role="group" aria-labelledby="er-l">
          <span className="lab" id="er-l">Ertragsverwendung</span>
          <div className="stack" style={{ gap: 8 }}>
            <button type="button" className="opt" aria-pressed={ertrag === "thesaurierend"} onClick={() => setErtrag("thesaurierend")}>
              <b>Thesaurierend</b><span>Erträge werden im Fonds wieder angelegt</span>
            </button>
            <button type="button" className="opt" aria-pressed={ertrag === "ausschuettend"} onClick={() => setErtrag("ausschuettend")}>
              <b>Ausschüttend</b><span>Erträge werden regelmässig ausgezahlt</span>
            </button>
          </div>
        </div>
      )}
      {etf && ertrag === "ausschuettend" && (
        <>
          <div className="field">
            <label htmlFor="f-a">Ausschüttungsrendite p.a.</label>
            <div className="suffix">
              <input className="input" id="f-a" inputMode="decimal" placeholder="2,0" autoComplete="off" value={aus} onChange={(e) => setAus(e.target.value)} />
              <i aria-hidden="true">%</i>
            </div>
            <p className="small muted">Teil der Gesamtrendite. Der Kurs wächst um die Differenz (Kursrendite).</p>
          </div>
          <div className="field" role="group" aria-labelledby="iv-l">
            <span className="lab" id="iv-l">Ausschüttungsintervall</span>
            <div className="chips">
              {([1, 3, 6, 12] as const).map((x) => (
                <button type="button" className="chip" key={x} aria-pressed={intervall === x} onClick={() => setIntervall(x)}>
                  {{ 1: "Monatlich", 3: "Quartalsweise", 6: "Halbjährlich", 12: "Jährlich" }[x]}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {!etf && (
        <>
          <div className="field" role="group" aria-labelledby="m-l">
            <span className="lab" id="m-l">Zinsverwendung</span>
            <div className="stack" style={{ gap: 8 }}>
              <button type="button" className="opt" aria-pressed={modus === "wiederanlage"} onClick={() => setModus("wiederanlage")}>
                <b>Thesaurierend</b><span>Zinsen werden täglich dem Saldo gutgeschrieben (Zinseszins)</span>
              </button>
              <button type="button" className="opt" aria-pressed={modus === "monatlich"} onClick={() => setModus("monatlich")}>
                <b>Ausschüttend</b><span>Zinsen werden monatlich ausgezahlt, kein Zinseszins</span>
              </button>
            </div>
          </div>
          {modus === "monatlich" && (
            <div className="field" role="group" aria-labelledby="zt-l">
              <span className="lab" id="zt-l">Zinstermin</span>
              <div className="stack" style={{ gap: 8 }}>
                <button type="button" className="opt" aria-pressed={termin === "stichtag"} onClick={() => setTermin("stichtag")}>
                  <b>Monatlich am Valutatag{start ? ` (jeden ${pd(start).getDate()}.)` : ""}</b><span>Fester Betrag: Anlagebetrag × Zins ÷ 12 (Zinsmethode 30/360)</span>
                </button>
                <button type="button" className="opt" aria-pressed={termin === "monatsende"} onClick={() => setTermin("monatsende")}>
                  <b>Am Monatsende</b><span>Taggenau: Anlagebetrag × Zins ÷ 365 × Tage (act/365)</span>
                </button>
              </div>
            </div>
          )}
        </>
      )}

      <div className="field" role="group" aria-labelledby="lz-l">
        <span className="lab" id="lz-l">Laufzeit</span>
        <div className="seg flat" role="group" aria-label="Laufzeit">
          <button type="button" aria-pressed={!befristet} onClick={() => setBefristet(false)}>Offen (unbefristet)</button>
          <button type="button" aria-pressed={befristet} onClick={() => setBefristet(true)}>Fest (Fälligkeit)</button>
        </div>
      </div>
      {befristet && (
        <div className="field">
          <label htmlFor="f-e">{etf ? "Geplantes Ende (Verkauf)" : "Fälligkeit (Rückzahlung)"}</label>
          <input className="input" id="f-e" type="date" value={ende} onChange={(e) => setEnde(e.target.value)} />
          <p className="small muted">
            {etf ? "Ab diesem Tag laufen keine Sparraten und keine Rendite mehr." : "Ab diesem Tag fallen keine Zinsen mehr an."} Die Übersicht erinnert dich ans Abschliessen.
          </p>
        </div>
      )}

      {hinweis && <p className="small muted">{hinweis}</p>}
      <div className="card stack" style={{ gap: 12 }}>
        <h2 style={{ fontSize: 15 }}>Vorschau</h2>
        <div className="tiles t2">
          {ok ? (
            vorschau.map((x) => (
              <div className="tile" key={x.label}>
                <span>{x.label}</span>
                <b className={x.plus ? "plus" : undefined}>{x.w}</b>
                {x.sub && <span className="small muted">{x.sub}</span>}
              </div>
            ))
          ) : (
            <div className="tile" style={{ gridColumn: "1 / -1" }}>
              <span>{etf ? "Trage Sparrate oder bisher investierten Betrag und ein Startdatum ein, dann erscheint die Prognose." : "Trage Anlagebetrag, Nominalzins und Valutadatum ein, dann erscheint die Prognose."}</span>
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
