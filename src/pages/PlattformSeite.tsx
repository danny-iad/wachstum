import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Chart, Legende, Segment, type Zeitraum } from "../components/Chart";
import { Hero, Icon, LoeschButton, Zurueck } from "../components/ui";
import { aktiv, ausgezahlt, eingezahlt, heute, istEtf, istMonatlich, pd, summe, wert } from "../lib/compound";
import { verlauf } from "../lib/diagramm";
import { eur, fd, sg, zins } from "../lib/format";
import { positionFarbe, strich, useStore } from "../store";
import { Abgeschlossen } from "./Uebersicht";
import { NichtGefunden } from "./NichtGefunden";

export function PlattformSeite() {
  const { id = "" } = useParams();
  const { z, opt, aendern, plattform } = useStore();
  const nav = useNavigate();
  const [hz, setHz] = useState<Zeitraum>("+3J");
  const [idx, setIdx] = useState<number | null>(null);
  const [umbenennen, setUmbenennen] = useState(false);
  const [armiert, setArmiert] = useState(false);
  const pl = plattform(id);
  const t = heute();
  const l = aktiv(z.positionen).filter((p) => p.plattformId === id);
  const cl = z.positionen.filter((p) => p.plattformId === id && p.abschluss);

  const v = useMemo(
    () => (pl ? verlauf(l, hz, opt, { name: pl.name + " gesamt", color: "var(--ink)" }, l.map((p, i) => ({ name: p.name, color: positionFarbe(z, p), w: strich(i), pos: [p] }))) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [z, hz, opt, id],
  );
  if (!pl) return <NichtGefunden />;

  const K = summe(l, (p) => eingezahlt(p, t));
  const W = summe(l, (p) => wert(p, t, opt));
  const paid = summe(l, (p) => ausgezahlt(p, t, opt));
  const hW = idx != null && v ? v.series[0].vals[idx] ?? W : W;
  const hK = idx != null && v ? v.eingezahlt[idx] : K;

  return (
    <div className="stack">
      <div className="row between">
        <Zurueck to="/" label="Zurück zur Übersicht" />
        <button type="button" className="pillbtn" onClick={() => setUmbenennen((x) => !x)} aria-expanded={umbenennen}>
          <Icon.stift />Umbenennen
        </button>
      </div>
      {umbenennen && (
        <form
          className="card row wrap"
          style={{ gap: 8 }}
          onSubmit={(e) => {
            e.preventDefault();
            const n = String(new FormData(e.currentTarget).get("name") ?? "").trim();
            if (n) aendern((s) => ({ ...s, plattformen: s.plattformen.map((x) => (x.id === id ? { ...x, name: n } : x)) }));
            setUmbenennen(false);
          }}
        >
          <div className="field" style={{ flex: 1, minWidth: 180 }}>
            <label htmlFor="rn">Neuer Name</label>
            <input className="input" id="rn" name="name" defaultValue={pl.name} maxLength={40} autoFocus />
          </div>
          <button className="btn" style={{ width: "auto", alignSelf: "flex-end", minHeight: 52 }}>Speichern</button>
        </form>
      )}
      <div>
        <div className="eyebrow">Plattform · {pl.typ === "etf" ? "ETF / Sparplan" : "P2P / verzinst"}</div>
        <h1 className="title">{pl.name}</h1>
        <p className="muted small" style={{ marginTop: 2 }}>
          {l.length} {l.length === 1 ? "Position" : "Positionen"} · Investiert {eur(K)}
          {paid > 0 && ` · ${eur(paid)} Zinsen ausgezahlt`}
        </p>
      </div>
      {l.length && v ? (
        <>
          <Hero label={idx != null ? `Wert am ${fd(v.ds[idx])}` : "Wert der Plattform"} wert={hW} gewinn={hW - hK} basis={hK} />
          <div className="card chartcard">
            <Segment werte={["1J", "Alle", "+3J", "+5J"]} aktiv={hz} onChange={setHz} />
            <Chart ds={v.ds} series={v.series} area label={`Verlauf der Plattform ${pl.name} mit Prognose`} onAktiv={setIdx} />
            <Legende eintraege={[{ name: "Gesamt", color: "var(--ink)" }, ...l.map((p) => ({ name: p.name, color: positionFarbe(z, p) }))]} />
          </div>
        </>
      ) : (
        <div className="card"><h2>Noch keine aktive Position</h2></div>
      )}

      <div className="stack" style={{ gap: 12 }}>
        <h2>Positionen</h2>
        {l.map((p) => (
          <Link className="card row" to={`/position/${p.id}`} style={{ padding: "12px 14px", minHeight: 44 }} key={p.id}>
            <i className="dot" style={{ background: positionFarbe(z, p) }} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 600 }}>{p.name}</div>
              <div className="small muted">
                {istEtf(p)
                  ? `Sparplan ${eur(p.sparrate!)} / Monat · seit ${fd(pd(p.startdatum))}`
                  : `${zins(p.zinsPa)} p.a. · ${istMonatlich(p) ? "Auszahlung monatlich" : "seit " + fd(pd(p.startdatum))}`}
              </div>
            </span>
            <span style={{ textAlign: "right" }}>
              <div style={{ fontSize: 15, fontWeight: 600 }}>{eur(wert(p, t, opt))}</div>
              <div className="small plus" style={{ fontWeight: 500 }}>{sg(wert(p, t, opt) - eingezahlt(p, t))}</div>
            </span>
          </Link>
        ))}
        <Link className="btn" to={`/neu?plattform=${id}`}><Icon.plus />Position zu {pl.name} hinzufügen</Link>
      </div>

      {cl.length > 0 && (
        <div className="card plat"><Abgeschlossen liste={cl} offen /></div>
      )}

      <LoeschButton
        armiert={armiert}
        onArm={() => setArmiert(true)}
        onLoesch={() => {
          aendern((s) => ({ ...s, plattformen: s.plattformen.filter((x) => x.id !== id), positionen: s.positionen.filter((x) => x.plattformId !== id) }));
          nav("/");
        }}
        text="Plattform löschen"
        frage={`Wirklich löschen? ${z.positionen.filter((p) => p.plattformId === id).length} Positionen gehen mit.`}
      />
    </div>
  );
}
