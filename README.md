# Finance Tracking

Persönliches Finanztool für P2P-Investments und ETF-Sparpläne. Läuft als Web-Version (GitHub Pages) und als Android-App (Capacitor). Daten werden optional über Supabase abgeglichen, Ende-zu-Ende-verschlüsselt mit einer Passphrase.

```bash
npm install
npm run dev        # http://localhost:5173/?demo
npm test
npm run build
npm run android    # Build und Übernahme ins Android-Projekt
```

Android-APK bauen:

```bash
cd android
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew assembleDebug
# → android/app/build/outputs/apk/debug/app-debug.apk
```

## Synchronisierung einrichten

1. Projekt auf supabase.com anlegen.
2. Im SQL Editor `supabase/schema.sql` ausführen.
3. Project URL und Publishable Key in `src/lib/konfig.ts` eintragen.
4. Unter Authentication → URL Configuration die Web-Adresse als Site URL eintragen.
5. Nach dem eigenen Konto: Authentication → Sign In / Providers → «Allow new users to sign up» ausschalten.

Online liegt nur ein verschlüsseltes Paket (AES-GCM, Schlüssel per PBKDF2 aus der Passphrase). Ohne Passphrase sind die Online-Daten nicht lesbar, auch nicht für den Anbieter.
