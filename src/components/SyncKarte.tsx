import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { exportieren } from "../lib/repository";
import { abgleich, konfliktLaden, konfliktVerwerfen } from "../lib/sync";
import type { Zustand } from "../lib/types";

const zeit = (ms: number) => new Date(ms).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });

function useAktion() {
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const ausfuehren = async (f: () => Promise<unknown>) => {
    setLaeuft(true);
    setFehler(null);
    setInfo(null);
    try {
      await f();
    } catch (e) {
      setFehler((e as Error)?.message ?? String(e));
    } finally {
      setLaeuft(false);
    }
  };
  return { laeuft, fehler, info, setInfo, ausfuehren };
}

export function SyncKarte() {
  const st = useSyncExternalStore(abgleich.abo, abgleich.status);
  if (st.phase === "aus") return null;

  return (
    <div className="card stack" style={{ gap: 12 }}>
      <h2>Synchronisierung</h2>
      {st.phase === "start" && <p className="small muted">Verbindung wird geprüft …</p>}
      {st.phase === "abgemeldet" && <Anmeldung />}
      {st.phase === "passphrase" && <PassphraseForm email={st.email} neu={st.neu} />}
      {st.phase === "wahl" && <Wahl online={st.online} lokal={st.lokal} />}
      {st.phase === "bereit" && <Bereit email={st.email} laeuft={st.laeuft} letzte={st.letzte} fehler={st.fehler} />}
    </div>
  );
}

function Meldungen({ fehler, info }: { fehler: string | null; info?: string | null }) {
  return (
    <>
      {fehler && <div className="errs" role="alert">{fehler}</div>}
      {info && <p role="status">{info}</p>}
    </>
  );
}

function Anmeldung() {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const a = useAktion();
  const senden = (ev: FormEvent, neu: boolean) => {
    ev.preventDefault();
    if (!email.trim() || !pw) return a.ausfuehren(async () => { throw new Error("Gib E-Mail und Passwort ein."); });
    return a.ausfuehren(async () => {
      if (neu) {
        if (pw.length < 8) throw new Error("Das Passwort braucht mindestens 8 Zeichen.");
        const bestaetigen = await abgleich.registrieren(email.trim(), pw);
        if (bestaetigen) a.setInfo("Konto angelegt. Bestätige den Link in deinem Postfach und melde dich dann hier an.");
      } else {
        await abgleich.anmelden(email.trim(), pw);
      }
    });
  };
  return (
    <form className="stack" style={{ gap: 12 }} noValidate onSubmit={(e) => senden(e, false)}>
      <p className="small muted">Melde dich an, damit Web-Version und Android-App dieselben Daten haben. Die Daten werden auf dem Gerät verschlüsselt, bevor sie hochgeladen werden.</p>
      <div className="field">
        <label htmlFor="s-mail">E-Mail</label>
        <input className="input" id="s-mail" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="s-pw">Passwort</label>
        <input className="input" id="s-pw" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
      </div>
      <Meldungen fehler={a.fehler} info={a.info} />
      <button className="btn" disabled={a.laeuft}>Anmelden</button>
      <button type="button" className="btn ghost" disabled={a.laeuft} onClick={(e) => senden(e, true)}>Konto anlegen</button>
    </form>
  );
}

function PassphraseForm({ email, neu }: { email: string; neu: boolean }) {
  const [pp, setPp] = useState("");
  const [pp2, setPp2] = useState("");
  const a = useAktion();
  const senden = (ev: FormEvent) => {
    ev.preventDefault();
    a.ausfuehren(async () => {
      if (neu) {
        if (pp.length < 10) throw new Error("Die Passphrase braucht mindestens 10 Zeichen.");
        if (pp !== pp2) throw new Error("Die beiden Eingaben stimmen nicht überein.");
      }
      await abgleich.passphrase(pp);
    });
  };
  return (
    <form className="stack" style={{ gap: 12 }} noValidate onSubmit={senden}>
      <p className="small muted">Angemeldet als {email}.</p>
      {neu ? (
        <p className="small">
          Lege eine Passphrase fest. Sie verschlüsselt deine Daten, bevor sie das Gerät verlassen. Du gibst sie auf jedem Gerät einmal ein. <b>Ohne Passphrase lassen sich die Online-Daten nicht wiederherstellen</b>, auch nicht durch den Anbieter.
        </p>
      ) : (
        <p className="small">Gib deine Passphrase ein, um die Daten auf diesem Gerät zu entschlüsseln.</p>
      )}
      <div className="field">
        <label htmlFor="s-pp">Passphrase</label>
        <input className="input" id="s-pp" type="password" autoComplete={neu ? "new-password" : "current-password"} value={pp} onChange={(e) => setPp(e.target.value)} />
      </div>
      {neu && (
        <div className="field">
          <label htmlFor="s-pp2">Passphrase wiederholen</label>
          <input className="input" id="s-pp2" type="password" autoComplete="new-password" value={pp2} onChange={(e) => setPp2(e.target.value)} />
        </div>
      )}
      <Meldungen fehler={a.fehler} />
      <button className="btn" disabled={a.laeuft}>{a.laeuft ? "Wird geprüft …" : neu ? "Passphrase festlegen" : "Entschlüsseln"}</button>
      <button type="button" className="btn ghost" disabled={a.laeuft} onClick={() => a.ausfuehren(() => abgleich.abmelden())}>Abmelden</button>
    </form>
  );
}

type Anzahl = { plattformen: number; positionen: number };
const txt = (x: Anzahl) => `${x.plattformen} Plattformen, ${x.positionen} Positionen`;

function Wahl({ online, lokal }: { online: Anzahl; lokal: Anzahl }) {
  const a = useAktion();
  return (
    <div className="stack" style={{ gap: 10 }}>
      <p>Online und auf diesem Gerät liegen unterschiedliche Daten. Welche sollen gelten? Die anderen werden ersetzt.</p>
      <p className="small muted">Online: {txt(online)}<br />Dieses Gerät: {txt(lokal)}</p>
      <Meldungen fehler={a.fehler} />
      <button type="button" className="btn" disabled={a.laeuft} onClick={() => a.ausfuehren(() => abgleich.waehlen("online"))}>Online-Daten übernehmen</button>
      <button type="button" className="btn ghost" disabled={a.laeuft} onClick={() => a.ausfuehren(() => abgleich.waehlen("geraet"))}>Daten dieses Geräts hochladen</button>
    </div>
  );
}

function Bereit({ email, laeuft, letzte, fehler }: { email: string; laeuft: boolean; letzte?: number; fehler?: string }) {
  const a = useAktion();
  const [armiert, setArmiert] = useState(false);
  const [konflikt, setKonflikt] = useState<Zustand | undefined>();
  useEffect(() => {
    konfliktLaden().then(setKonflikt);
  }, [letzte]);

  return (
    <div className="stack" style={{ gap: 10 }}>
      <p className="small muted">Angemeldet als {email}. Änderungen werden automatisch verschlüsselt übertragen.</p>
      <p role="status">
        {laeuft ? "Wird synchronisiert …" : fehler ? "" : letzte ? `Synchronisiert um ${zeit(letzte)}` : "Noch nicht synchronisiert"}
      </p>
      <Meldungen fehler={fehler ?? a.fehler} />
      {konflikt && (
        <div className="card stack" style={{ gap: 8 }}>
          <p className="small">
            Auf zwei Geräten wurde gleichzeitig geändert. Die jüngere Fassung gilt, die ältere ({txt({ plattformen: konflikt.plattformen.length, positionen: konflikt.positionen.length })}) ist hier zurückgestellt.
          </p>
          <button type="button" className="btn ghost klein" onClick={() => exportieren(konflikt)}>Ältere Fassung exportieren</button>
          <button type="button" className="btn ghost klein" onClick={() => konfliktVerwerfen().then(() => setKonflikt(undefined))}>Verwerfen</button>
        </div>
      )}
      <button type="button" className="btn ghost" disabled={laeuft} onClick={() => abgleich.abgleichen()}>Jetzt synchronisieren</button>
      <button
        type="button"
        className="btn ghost"
        disabled={a.laeuft}
        onClick={() => (armiert ? a.ausfuehren(() => abgleich.abmelden()).then(() => setArmiert(false)) : setArmiert(true))}
      >
        {armiert ? "Wirklich? Entfernt die Daten von diesem Gerät." : "Abmelden"}
      </button>
      {armiert && <p className="small muted">Online bleiben die Daten erhalten. Nach dem Anmelden und der Passphrase sind sie wieder da.</p>}
    </div>
  );
}
