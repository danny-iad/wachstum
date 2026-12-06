import { Link } from "react-router-dom";

export function NichtGefunden() {
  return (
    <div className="card stack" style={{ gap: 12 }}>
      <h2>Nicht gefunden</h2>
      <p className="muted">Diesen Eintrag gibt es nicht mehr.</p>
      <Link className="btn ghost" to="/">Zur Übersicht</Link>
    </div>
  );
}
