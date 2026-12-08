import { useSyncExternalStore, type ReactNode } from "react";
import { abgleich } from "../lib/sync";
import { Anmeldung, PassphraseForm, Wahl } from "./SyncKarte";

/**
 * Zugangssperre: Ohne Anmeldung und Passphrase wird von der App nichts gezeigt,
 * nur die Anmeldemaske. Ist kein Supabase-Projekt eingetragen (Phase «aus»), läuft die App lokal.
 */
export function Zugang({ children }: { children: ReactNode }) {
  const st = useSyncExternalStore(abgleich.abo, abgleich.status);
  if (st.phase === "aus" || st.phase === "bereit") return <>{children}</>;
  if (st.phase === "start") return <div className="laden">Lädt …</div>;

  return (
    <main className="sperre" style={{ textAlign: "left", alignItems: "stretch" }}>
      <div className="sidebrand" style={{ textAlign: "center" }}>Finance Tracking</div>
      <div className="card stack" style={{ gap: 12 }}>
        {st.phase === "abgemeldet" && (
          <>
            <h1 style={{ fontSize: 20 }}>Anmelden</h1>
            <p className="small muted">Deine Daten sind verschlüsselt gespeichert. Melde dich an, um sie auf diesem Gerät zu sehen.</p>
            <Anmeldung />
          </>
        )}
        {st.phase === "passphrase" && (
          <>
            <h1 style={{ fontSize: 20 }}>{st.neu ? "Passphrase festlegen" : "Entschlüsseln"}</h1>
            <PassphraseForm email={st.email} neu={st.neu} />
          </>
        )}
        {st.phase === "wahl" && (
          <>
            <h1 style={{ fontSize: 20 }}>Welche Daten gelten?</h1>
            <Wahl online={st.online} lokal={st.lokal} />
          </>
        )}
      </div>
    </main>
  );
}
