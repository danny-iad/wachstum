# Finance Tracking (Projektordner «wachstum») – Projektanweisungen

Antworte immer auf Deutsch.

Persönliches Finanztool für P2P-Investments und ETF-Sparpläne. Mobile-first Web-App (Vite, React, TypeScript, Recharts, Vitest, react-router-dom, reines CSS), verpackt mit Capacitor als Android-App. Daten liegen lokal (IndexedDB). Optionaler Abgleich zwischen Web und Android über Supabase, Ende-zu-Ende-verschlüsselt. Web-Version auf GitHub Pages (Repo `danny-iad/wachstum`, Deploy per GitHub Action bei Push auf `main`).

## Befehle

```bash
npm run dev          # http://localhost:5173
npm test             # Vitest, Berechnungslogik
npm run build        # dist/
npm run android      # build + cap sync android
```

Nach jeder Änderung `npm test` und `npm run build` ausführen.

## Aufbau

- `src/lib/compound.ts` – alle Rechenformeln, rein funktional. Tests in `compound.test.ts` (Stichtag 15.11.2026, Werte aus dem Brief).
- `src/lib/repository.ts` – Interface `Repository` (`laden()`, `speichern()`), Umsetzung mit IndexedDB, Export/Import.
- `src/store.tsx` – globaler Zustand und Aktionen.
- `src/components/Sperre.tsx` – Biometrie-Sperre (nur nativ).
- `src/lib/sync.ts` – Abgleich mit Supabase (Konto, Passphrase, Hoch-/Herunterladen). Entscheidungslogik rein in `abgleichLogik.ts`, Verschlüsselung in `krypto.ts`, Tests in `abgleich.test.ts`.
- `src/lib/konfig.ts` – Supabase-URL und Publishable Key (öffentlich, leer = Abgleich aus).
- `supabase/schema.sql` – Tabelle `tresor` mit Row Level Security.
- `src/pages/*` – Screens. Routing über `HashRouter` (funktioniert im WebView und auf statischem Hosting).

## Fachliche Regeln (Kurzfassung des Briefs)

- Plattform (Art `p2p` oder `etf`) → Positionen. Summen werden nie gespeichert.
- Zinsmodus `wiederanlage`: täglicher Zinseszins `(1 + r/365)^n` (Einstellung «effektiv»: `(1 + r)^(n/365)`).
- Zinsmodus `monatlich`: Saldo bleibt beim Startkapital, Zinsen werden am Monatsende ausgezahlt, kein Zinseszins.
- ETF: Startbetrag am Startdatum, danach monatlich `sparrate` am Tag des Startdatums (am Monatsende geklemmt). Gewinn bezieht sich auf `eingezahlt`.
- Nur aktive Positionen zählen. Abgeschlossene stehen separat bei der Plattform.
- Laufzeitende: Wachstum endet dort, die Übersicht zeigt einen Hinweis «abgelaufen».
- Ist-Werte (`ist[]`) verändern den Plan nie. Bewertung «Plan/Ist» ist ein globaler Schalter.
- Monatlich ausgezahlte Positionen: Ist-Einträge sind echte Auszahlungen. Sie werden dem nächsten Monatsende (max. 15 Tage) zugeordnet und ersetzen dort bei Bewertung «Ist» den berechneten Betrag.
- Beträge `Intl.NumberFormat("de-DE", {style:"currency", currency:"EUR"})`, Zahlen `tabular-nums`.

## Design

Tokens in `src/styles.css`. Inter (Text), Space Grotesk (grosse Beträge). Touch-Ziele ≥ 44 px, Felder 52 px, Haupt-Button 56 px. Gewinn immer mit Vorzeichen. Keine Emojis. Charts mit `role="img"` und `aria-label`. Ab 900 px Seitenleiste.

## Sicherheit (Android)

- `@aparajita/capacitor-biometric-auth` mit `allowDeviceCredential: true`. Sperre beim Start und nach 60 s im Hintergrund, Inhalt wird bis zur Freigabe nicht gerendert.
- Bildschirmschutz über `FLAG_SECURE` direkt in `android/app/src/main/java/ch/wachstum/app/MainActivity.java` (blockiert Screenshots, keine Vorschau in der App-Übersicht). Das Plugin `@capacitor-community/privacy-screen` 8.0 lief nicht mit Capacitor 9 / AGP (Proguard-Fehler) und wurde deshalb nicht verwendet.
- `android:allowBackup="false"`.
- Kein Capawesome-Plugin (kostenpflichtig).
- Gradle lädt das von den Plugins verlangte JDK 21 automatisch (Foojay-Resolver in `android/settings.gradle`). Build: `cd android && JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew assembleDebug` → `android/app/build/outputs/apk/debug/app-debug.apk`.

## Synchronisierung

- Eine Zeile pro Konto in `tresor`: verschlüsseltes Paket `{zustand, geaendert}` plus `version`. Online nie Klartext.
- Schlüssel: PBKDF2-SHA256 (600 000 Iterationen, Salz pro Konto im Paket) → AES-GCM 256. Der abgeleitete Schlüssel liegt nicht exportierbar in IndexedDB, die Passphrase wird nie gespeichert.
- Optimistische Sperre über `version`. Lokal geändert und online neuer → Konflikt: die jüngere Änderung gewinnt, die ältere wird lokal zurückgestellt (`sync.konflikt`, exportierbar in den Einstellungen).
- Abgleich nach Änderungen (1,5 s), beim Start, beim Zurückkehren in die App, bei Netzrückkehr und alle 5 Minuten.
- Abmelden entfernt Schlüssel und lokale Daten vom Gerät.

## Entwicklung

- `http://localhost:5173/?demo` lädt im Dev-Modus Beispieldaten in einen leeren Speicher.
- Web-Version: keine Sperre, Daten lokal unverschlüsselt im Browser. Abgleich mit der App über die Synchronisierung.

## Nicht im Umfang

Teilauszahlungen, Nachschüsse (ausser ETF-Sparrate), Steuern, Gebühren, Kurse aus dem Netz, iOS.
