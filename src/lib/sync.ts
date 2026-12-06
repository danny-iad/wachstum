import { Capacitor } from "@capacitor/core";
import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import { createStore, del, get, set } from "idb-keyval";
import { SUPABASE_KEY, SUPABASE_URL, WEB_URL } from "./konfig";
import { entschluesseln, neuesSalz, schluesselAus, verschluesseln, type Paket, type Schluessel } from "./krypto";
import { pruefen } from "./repository";
import type { Zustand } from "./types";
import { entscheiden, istLeer, lokalGewinnt, type Meta } from "./abgleichLogik";

/* ---------- Abgleich ---------- */

/** Inhalt des verschlüsselten Pakets. */
type Inhalt = { zustand: Zustand; geaendert: number };

type Anzahl = { plattformen: number; positionen: number };
const anzahl = (z: Zustand): Anzahl => ({ plattformen: z.plattformen.length, positionen: z.positionen.length });

export type Status =
  | { phase: "aus" }
  | { phase: "start" }
  | { phase: "abgemeldet" }
  | { phase: "passphrase"; email: string; neu: boolean }
  | { phase: "wahl"; email: string; online: Anzahl; lokal: Anzahl }
  | { phase: "bereit"; email: string; laeuft: boolean; letzte?: number; fehler?: string };

const META = "sync.meta";
const SCHLUESSEL = "sync.schluessel";
export const KONFLIKT = "sync.konflikt";
const idb = createStore("wachstum", "daten");
const TABELLE = "tresor";

type Anbindung = {
  aktuell: () => Zustand;
  /** Übernimmt einen Stand von online (lokal speichern, nicht als Änderung zählen). */
  anwenden: (z: Zustand) => void;
};

class Abgleich {
  private sb: SupabaseClient | null = SUPABASE_URL && SUPABASE_KEY ? createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { detectSessionInUrl: false } }) : null;
  private st: Status = this.sb ? { phase: "start" } : { phase: "aus" };
  private hoerer = new Set<() => void>();
  private session: Session | null = null;
  private schluessel: Schluessel | null = null;
  private meta: Meta = { version: null, dirty: false, geaendert: 0 };
  private an: Anbindung | null = null;
  private laeuft = false;
  private nochmal = false;
  private zaehler = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private wahlInhalt: { inhalt: Inhalt; version: number } | null = null;
  private gestartet = false;

  /* Für useSyncExternalStore */
  abo = (f: () => void) => {
    this.hoerer.add(f);
    return () => this.hoerer.delete(f);
  };
  status = () => this.st;
  private setzen(s: Status) {
    this.st = s;
    this.hoerer.forEach((f) => f());
  }
  private get email() {
    return this.session?.user.email ?? "";
  }

  async start(an: Anbindung) {
    this.an = an;
    if (!this.sb || this.gestartet) return;
    this.gestartet = true;
    this.meta = (await get<Meta>(META, idb)) ?? this.meta;
    this.schluessel = (await get<Schluessel>(SCHLUESSEL, idb)) ?? null;
    this.session = (await this.sb.auth.getSession()).data.session;
    this.sb.auth.onAuthStateChange((_e, s) => {
      this.session = s;
    });
    const anstossen = () => document.visibilityState === "visible" && this.abgleichen();
    document.addEventListener("visibilitychange", anstossen);
    window.addEventListener("online", anstossen);
    setInterval(anstossen, 5 * 60_000);
    await this.weiter();
  }

  private async weiter() {
    if (!this.session) return this.setzen({ phase: "abgemeldet" });
    if (!this.schluessel) {
      try {
        const row = await this.holen();
        return this.setzen({ phase: "passphrase", email: this.email, neu: !row });
      } catch {
        return this.setzen({ phase: "passphrase", email: this.email, neu: false });
      }
    }
    this.setzen({ phase: "bereit", email: this.email, laeuft: false });
    await this.abgleichen();
  }

  /* ---------- Konto ---------- */

  async anmelden(email: string, passwort: string) {
    const { data, error } = await this.sb!.auth.signInWithPassword({ email, password: passwort });
    if (error) throw new Error(fehlerText(error.message));
    this.session = data.session;
    await this.weiter();
  }

  /** Liefert true, wenn die E-Mail noch bestätigt werden muss. */
  async registrieren(email: string, passwort: string): Promise<boolean> {
    const redirect = Capacitor.isNativePlatform() ? WEB_URL : location.origin + location.pathname;
    const { data, error } = await this.sb!.auth.signUp({ email, password: passwort, options: { emailRedirectTo: redirect } });
    if (error) throw new Error(fehlerText(error.message));
    if (!data.session) return true;
    this.session = data.session;
    await this.weiter();
    return false;
  }

  /** Abmelden entfernt Schlüssel und lokale Daten von diesem Gerät. Online bleibt alles erhalten. */
  async abmelden() {
    if (this.meta.dirty && this.st.phase === "bereit") await this.abgleichen();
    if (this.meta.dirty && this.st.phase === "bereit") throw new Error("Nicht alle Änderungen sind online. Prüfe die Verbindung und versuche es erneut.");
    await this.sb!.auth.signOut();
    this.session = null;
    this.schluessel = null;
    this.meta = { version: null, dirty: false, geaendert: 0 };
    await Promise.all([del(SCHLUESSEL, idb), del(META, idb), del(KONFLIKT, idb)]);
    this.an?.anwenden({ ...this.an.aktuell(), plattformen: [], positionen: [] });
    this.setzen({ phase: "abgemeldet" });
  }

  /* ---------- Passphrase ---------- */

  async passphrase(pp: string) {
    const row = await this.holen();
    if (!row) {
      this.schluessel = await schluesselAus(pp, neuesSalz());
      await set(SCHLUESSEL, this.schluessel, idb);
      await this.metaSetzen({ version: null, dirty: true, geaendert: this.meta.geaendert || Date.now() });
      this.setzen({ phase: "bereit", email: this.email, laeuft: false });
      await this.abgleichen();
      return;
    }
    const s = await schluesselAus(pp, row.paket.salt, row.paket.iter);
    const inhalt = await entschluesseln<Inhalt>(s, row.paket); // wirft bei falscher Passphrase
    inhalt.zustand = pruefen(inhalt.zustand);
    this.schluessel = s;
    await set(SCHLUESSEL, s, idb);
    const lokal = this.an!.aktuell();
    if (istLeer(lokal) || this.meta.version === row.version) {
      await this.uebernehmen(inhalt, row.version);
      this.setzen({ phase: "bereit", email: this.email, laeuft: false, letzte: Date.now() });
      return;
    }
    this.wahlInhalt = { inhalt, version: row.version };
    this.setzen({ phase: "wahl", email: this.email, online: anzahl(inhalt.zustand), lokal: anzahl(lokal) });
  }

  /** Erste Verbindung, wenn online und auf dem Gerät Daten liegen. */
  async waehlen(quelle: "online" | "geraet") {
    const w = this.wahlInhalt!;
    this.wahlInhalt = null;
    if (quelle === "online") await this.uebernehmen(w.inhalt, w.version);
    else await this.metaSetzen({ version: w.version, dirty: true, geaendert: Date.now() });
    this.setzen({ phase: "bereit", email: this.email, laeuft: false });
    await this.abgleichen();
  }

  /* ---------- Abgleich ---------- */

  /** Vom Store bei jeder Änderung aufgerufen. */
  geaendert() {
    this.zaehler++;
    this.meta = { ...this.meta, dirty: true, geaendert: Date.now() };
    void set(META, this.meta, idb);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.abgleichen(), 1500);
  }

  async abgleichen(): Promise<void> {
    if (!this.sb || !this.session || !this.schluessel || !this.an || this.st.phase !== "bereit") return;
    if (this.laeuft) {
      this.nochmal = true;
      return;
    }
    this.laeuft = true;
    this.setzen({ ...this.st, laeuft: true });
    let fehler: string | undefined;
    try {
      const z0 = this.zaehler;
      const row = await this.holen();
      const e = entscheiden(this.meta, row?.version ?? null);
      if (e === "hochladen") {
        await this.hochladen(row?.version ?? null, z0);
      } else if (e === "herunterladen") {
        const inhalt = await this.oeffnen(row!.paket);
        if (this.zaehler === z0) await this.uebernehmen(inhalt, row!.version);
        else this.nochmal = true;
      } else if (e === "konflikt") {
        const inhalt = await this.oeffnen(row!.paket);
        if (lokalGewinnt(this.meta.geaendert, inhalt.geaendert)) {
          await set(KONFLIKT, inhalt.zustand, idb);
          await this.metaSetzen({ ...this.meta, version: row!.version });
          await this.hochladen(row!.version, z0);
        } else {
          await set(KONFLIKT, this.an.aktuell(), idb);
          await this.uebernehmen(inhalt, row!.version);
        }
      }
    } catch (err) {
      fehler = navigator.onLine === false ? "Keine Verbindung. Änderungen werden später übertragen." : (err as Error)?.message ?? String(err);
    } finally {
      this.laeuft = false;
      if (this.st.phase === "bereit") this.setzen({ ...this.st, laeuft: false, fehler, letzte: fehler ? this.st.letzte : Date.now() });
      if (this.nochmal) {
        this.nochmal = false;
        void this.abgleichen();
      }
    }
  }

  private async hochladen(basis: number | null, z0: number) {
    const paket = await verschluesseln(this.schluessel!, { zustand: this.an!.aktuell(), geaendert: this.meta.geaendert } satisfies Inhalt);
    const v = basis === null ? await this.anlegen(paket) : await this.aktualisieren(paket, basis);
    if (v === "konflikt") {
      this.nochmal = true;
      return;
    }
    // Änderungen während des Hochladens bleiben «dirty» und gehen beim nächsten Lauf hoch.
    await this.metaSetzen({ ...this.meta, version: v, dirty: this.zaehler !== z0 });
    if (this.zaehler !== z0) this.nochmal = true;
  }

  private async uebernehmen(inhalt: Inhalt, version: number) {
    this.an!.anwenden(inhalt.zustand);
    await this.metaSetzen({ version, dirty: false, geaendert: inhalt.geaendert });
  }

  private async oeffnen(p: Paket): Promise<Inhalt> {
    const inhalt = await entschluesseln<Inhalt>(this.schluessel!, p);
    return { zustand: pruefen(inhalt.zustand), geaendert: inhalt.geaendert ?? 0 };
  }

  private async metaSetzen(m: Meta) {
    this.meta = m;
    await set(META, m, idb);
  }

  /* ---------- Supabase ---------- */

  private async holen(): Promise<{ paket: Paket; version: number } | null> {
    const { data, error } = await this.sb!.from(TABELLE).select("paket, version").maybeSingle();
    if (error) throw new Error(error.message);
    return data as { paket: Paket; version: number } | null;
  }

  private async anlegen(paket: Paket): Promise<number | "konflikt"> {
    const { data, error } = await this.sb!.from(TABELLE).insert({ paket }).select("version").single();
    if (error?.code === "23505") return "konflikt";
    if (error) throw new Error(error.message);
    return data.version as number;
  }

  private async aktualisieren(paket: Paket, basis: number): Promise<number | "konflikt"> {
    const { data, error } = await this.sb!.from(TABELLE)
      .update({ paket, version: basis + 1, aktualisiert: new Date().toISOString() })
      .eq("user_id", this.session!.user.id)
      .eq("version", basis)
      .select("version");
    if (error) throw new Error(error.message);
    return data.length ? (data[0].version as number) : "konflikt";
  }
}

function fehlerText(m: string): string {
  if (/invalid login credentials/i.test(m)) return "E-Mail oder Passwort stimmt nicht.";
  if (/email not confirmed/i.test(m)) return "Bitte bestätige zuerst deine E-Mail-Adresse (Link im Postfach).";
  if (/already registered/i.test(m)) return "Für diese E-Mail gibt es schon ein Konto. Melde dich an.";
  if (/password should be at least/i.test(m)) return "Das Passwort ist zu kurz.";
  if (/signups not allowed/i.test(m)) return "Neue Konten sind in diesem Projekt gesperrt.";
  return m;
}

export const abgleich = new Abgleich();

export const konfliktLaden = () => get<Zustand>(KONFLIKT, idb);
export const konfliktVerwerfen = () => del(KONFLIKT, idb);
