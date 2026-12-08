import { useEffect } from "react";
import { HashRouter, Link, NavLink, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { Sperre } from "./components/Sperre";
import { Zugang } from "./components/Zugang";
import { chipText, Icon } from "./components/ui";
import { aktiv, heute, summe, wert } from "./lib/compound";
import { eur } from "./lib/format";
import { Abschliessen } from "./pages/Abschliessen";
import { Aufteilung } from "./pages/Aufteilung";
import { Einstellungen } from "./pages/Einstellungen";
import { Formular } from "./pages/Formular";
import { IstFormular } from "./pages/IstFormular";
import { NichtGefunden } from "./pages/NichtGefunden";
import { PlattformSeite } from "./pages/PlattformSeite";
import { PositionSeite } from "./pages/PositionSeite";
import { Uebersicht } from "./pages/Uebersicht";
import { plattformFarbe, StoreProvider, useStore } from "./store";

function Seitenleiste() {
  const { z, opt } = useStore();
  const t = heute();
  const act = aktiv(z.positionen);
  return (
    <aside className="side" aria-label="Navigation">
      <span className="sidebrand">Finance Tracking</span>
      <nav aria-label="Hauptnavigation">
        <NavLink className="sidelink" to="/" end><Icon.chart />Übersicht</NavLink>
        <NavLink className="sidelink" to="/aufteilung"><Icon.torte />Aufteilung</NavLink>
      </nav>
      <nav aria-label="Plattformen">
        <div className="sidehead">PLATTFORMEN</div>
        {z.plattformen.map((pl) => {
          const l = act.filter((p) => p.plattformId === pl.id);
          return (
            <div className="sidegruppe" key={pl.id}>
              <NavLink className="sidelink" to={`/plattform/${pl.id}`} style={{ fontWeight: 600 }}>
                <i className="dot" style={{ background: plattformFarbe(z, pl.id) }} />
                <span style={{ flex: 1 }}>{pl.name}</span>
                <span className="small muted" style={{ fontWeight: 500 }}>{eur(summe(l, (p) => wert(p, t, opt)))}</span>
              </NavLink>
              {l.map((p) => (
                <NavLink className="sidelink sub" to={`/position/${p.id}`} key={p.id}>
                  <span style={{ flex: 1 }}>{p.name}</span>
                  <span className="small muted">{chipText(p)}</span>
                </NavLink>
              ))}
            </div>
          );
        })}
      </nav>
      <div className="stack" style={{ gap: 8 }}>
        <Link className="btn klein" to="/neu"><Icon.plus />Neue Position</Link>
        <Link className="btn ghost klein" to="/neu?plattform=neu">Neue Plattform</Link>
      </div>
      <nav className="sidefuss" aria-label="Einstellungen">
        <NavLink className="sidelink" to="/einstellungen"><Icon.zahnrad />Einstellungen</NavLink>
      </nav>
    </aside>
  );
}

function Rahmen() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <div className="shell">
      <Seitenleiste />
      <main className="inhalt">
        <Outlet />
      </main>
    </div>
  );
}

export default function App() {
  return (
    <Sperre>
      <StoreProvider>
        <Zugang>
          <HashRouter>
            <Routes>
              <Route element={<Rahmen />}>
                <Route index element={<Uebersicht />} />
                <Route path="plattform/:id" element={<PlattformSeite />} />
                <Route path="position/:id" element={<PositionSeite />} />
                <Route path="position/:id/bearbeiten" element={<Formular key="edit" />} />
                <Route path="position/:id/abschliessen" element={<Abschliessen />} />
                <Route path="position/:id/ist" element={<IstFormular />} />
                <Route path="position/:id/ist/:datum" element={<IstFormular />} />
                <Route path="neu" element={<Formular key="neu" />} />
                <Route path="aufteilung" element={<Aufteilung />} />
                <Route path="einstellungen" element={<Einstellungen />} />
                <Route path="*" element={<NichtGefunden />} />
              </Route>
            </Routes>
          </HashRouter>
        </Zugang>
      </StoreProvider>
    </Sperre>
  );
}
