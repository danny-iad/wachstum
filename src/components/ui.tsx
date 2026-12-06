import { Link } from "react-router-dom";
import type { ReactNode } from "react";
import { istEtf, istMonatlich, letzteAbweichung, type Opt } from "../lib/compound";
import { eur, pct, sg, zins } from "../lib/format";
import type { Position } from "../lib/types";

const svg = { fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
export const Icon = {
  zurueck: () => (<svg width="22" height="22" viewBox="0 0 24 24" strokeWidth={2.2} {...svg}><path d="M15 5l-7 7 7 7" /></svg>),
  plus: () => (<svg width="20" height="20" viewBox="0 0 24 24" strokeWidth={2.3} {...svg}><path d="M12 5v14M5 12h14" /></svg>),
  stift: () => (<svg width="18" height="18" viewBox="0 0 24 24" strokeWidth={2} {...svg}><path d="M4 20h4L19 9l-4-4L4 16v4z" /></svg>),
  chart: () => (<svg width="20" height="20" viewBox="0 0 24 24" strokeWidth={2} {...svg}><path d="M4 18l5-6 4 3 7-9" /></svg>),
  torte: () => (<svg width="20" height="20" viewBox="0 0 24 24" strokeWidth={2} {...svg}><path d="M12 3v9h9" /><path d="M20.5 15A9 9 0 1 1 9 3.5" /></svg>),
  zahnrad: () => (<svg width="20" height="20" viewBox="0 0 24 24" strokeWidth={2} {...svg}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>),
};

export function Zurueck({ to, label }: { to: string; label: string }) {
  return (
    <Link className="circle backbtn" to={to} aria-label={label}>
      <Icon.zurueck />
    </Link>
  );
}

export function Hero({ label, wert, gewinn, basis, zusatz = "seit Start" }: { label: string; wert: number; gewinn: number; basis: number; zusatz?: string }) {
  const p = basis > 0 ? (gewinn / basis) * 100 : 0;
  return (
    <div>
      <div className="eyebrow">{label}</div>
      <div className="big" aria-live="polite">{eur(wert)}</div>
      <div className="row wrap" style={{ gap: 8, marginTop: 6 }}>
        <span className={gewinn < -0.005 ? "gain neg" : "gain"}>{sg(gewinn)}</span>
        <span className="muted">
          {pct(p)} {zusatz}
        </span>
      </div>
    </div>
  );
}

export const Kachel = ({ titel, children, className }: { titel: ReactNode; children: ReactNode; className?: string }) => (
  <div className="tile">
    <span>{titel}</span>
    <b className={className}>{children}</b>
  </div>
);

export const chipText = (p: Position) => (istEtf(p) ? eur(p.sparrate!) + " / Monat" : zins(p.zinsPa));
export const unterText = (p: Position) => (istEtf(p) ? `Sparplan ${eur(p.sparrate!)} / Monat` : `${zins(p.zinsPa)} p.a.`);
export const modusText = (p: Position) => (istMonatlich(p) ? "Auszahlung monatlich" : "Zinsen werden wieder angelegt");

/** Abweichungs-Text mit Vorzeichen, negativ in Warnfarbe. */
export function Abweichung({ diff, prozent }: { diff: number | null; prozent?: number | null }) {
  if (diff == null) return <span className="muted">kein Plan-Wert</span>;
  if (Math.abs(diff) < 0.005) return <b>im Plan</b>;
  return (
    <b className={diff >= 0 ? "plus" : "minus"}>
      {sg(diff)}
      {prozent != null && ` (${pct(prozent)})`}
    </b>
  );
}

export function PlanChip({ p, opt }: { p: Position; opt: Opt }) {
  const x = letzteAbweichung(p, opt);
  if (!x || x.diff == null) return null;
  return (
    <span className={"small " + (x.diff >= 0 ? "plus" : "minus")} style={{ fontWeight: 600 }}>
      {Math.abs(x.diff) < 0.005 ? "im Plan" : `${sg(x.diff)} zum Plan`}
    </span>
  );
}

export const Avatar = ({ name, farbe }: { name: string; farbe: string }) => (
  <span className="avatar" style={{ background: farbe }} aria-hidden="true">
    {name.charAt(0).toUpperCase()}
  </span>
);

/** Zweistufiges Löschen: erster Klick fragt nach, zweiter löscht. */
export function LoeschButton({ armiert, onArm, onLoesch, text, frage }: { armiert: boolean; onArm: () => void; onLoesch: () => void; text: string; frage: string }) {
  return (
    <button type="button" className="btn danger" onClick={armiert ? onLoesch : onArm}>
      {armiert ? frage : text}
    </button>
  );
}
