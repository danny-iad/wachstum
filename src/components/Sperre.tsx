import { Capacitor } from "@capacitor/core";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

const HINTERGRUND_MS = 60_000;

/**
 * Sperrbildschirm für die Android-App. Beim Start und nach 60 Sekunden im Hintergrund
 * wird der Inhalt nicht gerendert, bis Biometrie oder Geräte-PIN ihn freigeben.
 * Im Browser (Entwicklung, Web-Version) ist die Sperre aus.
 */
export function Sperre({ children }: { children: ReactNode }) {
  const nativ = Capacitor.isNativePlatform();
  const [gesperrt, setGesperrt] = useState(nativ);
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const weg = useRef<number | null>(null);

  const entsperren = useCallback(async () => {
    setLaeuft(true);
    setFehler(null);
    try {
      const { BiometricAuth } = await import("@aparajita/capacitor-biometric-auth");
      await BiometricAuth.authenticate({
        reason: "Finance Tracking entsperren",
        androidTitle: "Finance Tracking entsperren",
        androidSubtitle: "Fingerabdruck, Gesicht oder Geräte-PIN",
        allowDeviceCredential: true,
      });
      setGesperrt(false);
    } catch (e) {
      const m = (e as { message?: string })?.message;
      setFehler(m ? `Nicht entsperrt: ${m}` : "Nicht entsperrt.");
    } finally {
      setLaeuft(false);
    }
  }, []);

  useEffect(() => {
    if (!nativ) return;
    let handle: { remove: () => void } | undefined;
    (async () => {
      const { App } = await import("@capacitor/app");
      handle = await App.addListener("appStateChange", ({ isActive }) => {
        if (!isActive) weg.current = Date.now();
        else if (weg.current && Date.now() - weg.current > HINTERGRUND_MS) setGesperrt(true);
      });
    })();
    entsperren();
    return () => handle?.remove();
  }, [nativ, entsperren]);

  useEffect(() => {
    if (gesperrt && nativ && weg.current) entsperren();
  }, [gesperrt, nativ, entsperren]);

  if (!gesperrt) return <>{children}</>;
  return (
    <main className="sperre">
      <div className="sidebrand">Finance Tracking</div>
      <p className="muted">Die App ist gesperrt.</p>
      {fehler && <p className="errs" role="alert">{fehler}</p>}
      <button type="button" className="btn" onClick={entsperren} disabled={laeuft}>
        Entsperren
      </button>
    </main>
  );
}
