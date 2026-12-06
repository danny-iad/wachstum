import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Opt } from "./lib/compound";
import { indexedDbRepository, type Repository } from "./lib/repository";
import { abgleich } from "./lib/sync";
import type { Plattform, Position, Zustand } from "./lib/types";

type Ctx = {
  z: Zustand;
  opt: Opt;
  aendern: (f: (z: Zustand) => Zustand) => void;
  ersetzen: (z: Zustand) => void;
  plattform: (id: string) => Plattform | undefined;
  position: (id: string) => Position | undefined;
};

const C = createContext<Ctx | null>(null);

export function StoreProvider({ children, repo = indexedDbRepository }: { children: ReactNode; repo?: Repository }) {
  const [z, setZ] = useState<Zustand | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const zRef = useRef<Zustand | null>(null);

  useEffect(() => {
    repo.laden().then(
      async (x) => {
        // Nur Entwicklung: ?demo füllt einen leeren Speicher mit Beispieldaten.
        if (import.meta.env.DEV && location.search.includes("demo") && !x.positionen.length) {
          const { beispielZustand } = await import("./lib/beispiel");
          x = beispielZustand();
        }
        zRef.current = x;
        setZ(x);
        void abgleich.start({
          aktuell: () => zRef.current!,
          anwenden: (n) => {
            zRef.current = n;
            setZ(n);
            repo.speichern(n).catch((e) => setFehler("Speichern fehlgeschlagen: " + String(e?.message ?? e)));
          },
        });
      },
      (e) => setFehler(String(e?.message ?? e)),
    );
  }, [repo]);

  const ersetzen = useCallback(
    (n: Zustand) => {
      zRef.current = n;
      setZ(n);
      repo.speichern(n).catch((e) => setFehler("Speichern fehlgeschlagen: " + String(e?.message ?? e)));
      abgleich.geaendert();
    },
    [repo],
  );
  const aendern = useCallback((f: (z: Zustand) => Zustand) => ersetzen(f(zRef.current!)), [ersetzen]);

  const wert = useMemo<Ctx | null>(() => {
    if (!z) return null;
    return {
      z,
      opt: { zinsart: z.zinsart, basis: z.basis },
      aendern,
      ersetzen,
      plattform: (id) => z.plattformen.find((p) => p.id === id),
      position: (id) => z.positionen.find((p) => p.id === id),
    };
  }, [z, aendern, ersetzen]);

  if (fehler) return <div className="laden" role="alert">{fehler}</div>;
  if (!wert) return <div className="laden">Lädt …</div>;
  return <C.Provider value={wert}>{children}</C.Provider>;
}

export function useStore(): Ctx {
  const c = useContext(C);
  if (!c) throw new Error("useStore ausserhalb des StoreProvider");
  return c;
}

/* ---------- Farben ---------- */

const PLATT = ["var(--s1)", "var(--s4)", "var(--s2)", "var(--s3)"];
const POS = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)"];
export const DONUT = ["var(--d1)", "var(--d2)", "var(--d3)", "var(--d4)", "var(--d5)", "var(--d6)", "var(--d7)", "var(--d8)"];

export const plattformFarbe = (z: Zustand, id: string) =>
  PLATT[Math.max(0, z.plattformen.findIndex((p) => p.id === id)) % PLATT.length];

export const positionFarbe = (z: Zustand, p: Position) => {
  const l = z.positionen.filter((x) => x.plattformId === p.plattformId && !x.abschluss);
  return POS[Math.max(0, l.findIndex((x) => x.id === p.id)) % POS.length];
};
/** Strichstärke variiert zusätzlich zur Farbe, damit Linien nicht nur über den Farbton unterscheidbar sind. */
export const strich = (i: number) => [2, 2.5, 1.5, 2.25][i % 4];
