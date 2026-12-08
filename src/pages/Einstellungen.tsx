import { Capacitor } from "@capacitor/core";
import { useRef, useState } from "react";
import { SyncKarte } from "../components/SyncKarte";
import { Zurueck } from "../components/ui";
import { beispielZustand } from "../lib/beispiel";
import { exportieren, importieren } from "../lib/repository";
import { leererZustand } from "../lib/types";
import { useStore } from "../store";

export function Einstellungen() {
  const { z, aendern, ersetzen } = useStore();
  const datei = useRef<HTMLInputElement>(null);
  const [meldung, setMeldung] = useState<{ ok: boolean; text: string } | null>(null);
  const [armiert, setArmiert] = useState<"import" | "beispiel" | "leeren" | null>(null);
  const [importDaten, setImportDaten] = useState<ReturnType<typeof leererZustand> | null>(null);
  const nativ = Capacitor.isNativePlatform();

  return (
    <div className="stack">
      <div className="row">
        <Zurueck to="/" label="Zurück zur Übersicht" />
        <h1 className="title">Einstellungen</h1>
      </div>
      {meldung && <div className={meldung.ok ? "card" : "errs"} role="status">{meldung.text}</div>}

      <SyncKarte />

      <div className="card stack" style={{ gap: 10 }}>
        <h2>Zinsberechnung</h2>
        <p className="small muted">
          Nominal: Der Zinssatz wird durch 365 geteilt und täglich gutgeschrieben. 8 % ergeben so effektiv 8,33 % pro Jahr. Effektiv: 8 % ergeben genau 8 % nach einem Jahr. Gilt für «Wieder anlegen» und ETF.
        </p>
        <div className="seg flat" role="group" aria-label="Zinsberechnung">
          {(["nominal", "effektiv"] as const).map((x) => (
            <button key={x} type="button" aria-pressed={z.zinsart === x} onClick={() => aendern((s) => ({ ...s, zinsart: x }))}>
              {x === "nominal" ? "Nominal ÷ 365" : "Effektiv"}
            </button>
          ))}
        </div>
      </div>

      <div className="card stack" style={{ gap: 12 }}>
        <h2>Sicherung</h2>
        <p className="small muted">
          Ohne Synchronisierung liegen deine Daten nur auf diesem Gerät{nativ ? "" : " in diesem Browser"} und sind beim Deinstallieren, Löschen der Browserdaten oder Gerätewechsel weg. Eine Sicherungsdatei schützt zusätzlich, zum Beispiel falls du die Passphrase vergisst.
        </p>
        <button
          type="button"
          className="btn"
          onClick={() =>
            exportieren(z).then(
              () => setMeldung({ ok: true, text: "Sicherung erstellt." }),
              (e) => setMeldung({ ok: false, text: "Export fehlgeschlagen: " + (e?.message ?? e) }),
            )
          }
        >
          Sicherung exportieren
        </button>
        <input
          ref={datei}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            try {
              setImportDaten(await importieren(f));
              setArmiert("import");
              setMeldung(null);
            } catch (err) {
              setMeldung({ ok: false, text: (err as Error).message });
            }
          }}
        />
        {armiert === "import" && importDaten ? (
          <div className="stack" style={{ gap: 8 }}>
            <p>
              Die Datei enthält {importDaten.plattformen.length} Plattformen und {importDaten.positionen.length} Positionen. Sie ersetzt alle aktuellen Daten.
            </p>
            <button type="button" className="btn danger" onClick={() => { ersetzen(importDaten); setArmiert(null); setImportDaten(null); setMeldung({ ok: true, text: "Sicherung importiert." }); }}>
              Ja, Daten ersetzen
            </button>
            <button type="button" className="btn ghost" onClick={() => { setArmiert(null); setImportDaten(null); }}>Abbrechen</button>
          </div>
        ) : (
          <button type="button" className="btn ghost" onClick={() => datei.current?.click()}>Sicherung importieren</button>
        )}
      </div>

      <div className="card stack" style={{ gap: 12 }}>
        <h2>Daten</h2>
        <p className="small muted">Bei aktiver Synchronisierung gilt Ersetzen und Löschen für alle Geräte.</p>
        <button type="button" className="btn ghost" onClick={() => (armiert === "beispiel" ? (ersetzen(beispielZustand()), setArmiert(null), setMeldung({ ok: true, text: "Beispieldaten geladen." })) : setArmiert("beispiel"))}>
          {armiert === "beispiel" ? "Wirklich? Ersetzt alle Daten." : "Beispieldaten laden"}
        </button>
        <button type="button" className="btn danger" onClick={() => (armiert === "leeren" ? (ersetzen(leererZustand()), setArmiert(null), setMeldung({ ok: true, text: "Alle Daten gelöscht." })) : setArmiert("leeren"))}>
          {armiert === "leeren" ? "Wirklich alles löschen?" : "Alle Daten löschen"}
        </button>
      </div>

      <div className="card stack" style={{ gap: 8 }}>
        <h2>Schutz</h2>
        {nativ ? (
          <p className="small muted">
            Die App sperrt sich beim Start und nach 60 Sekunden im Hintergrund. Screenshots und die Vorschau in der App-Übersicht sind blockiert. Die Sperre schützt vor fremden Blicken am entsperrten Handy, nicht vor Root-Zugriff oder Forensik.
          </p>
        ) : (
          <p className="small muted">
            Ohne Anmeldung zeigt die Web-Version nichts an. Angemeldet bleibst du in diesem Browser, bis du dich abmeldest. Die Daten liegen dann unverschlüsselt im Speicher dieses Browsers, online sind sie verschlüsselt. Melde dich auf fremden Geräten nach der Nutzung ab. Für den Schutz per Fingerabdruck nutze die Android-App.
          </p>
        )}
      </div>
    </div>
  );
}
