/**
 * Ende-zu-Ende-Verschlüsselung für den Abgleich.
 * Aus der Passphrase wird mit PBKDF2 (SHA-256) ein AES-GCM-Schlüssel abgeleitet.
 * Online liegt nur das verschlüsselte Paket, nie die Passphrase oder der Schlüssel.
 */

export type Paket = {
  v: 1;
  /** Salz für PBKDF2, Base64. Pro Konto fest, damit alle Geräte denselben Schlüssel ableiten. */
  salt: string;
  iter: number;
  iv: string;
  ct: string;
};

export type Schluessel = { key: CryptoKey; salt: string; iter: number };

export const ITERATIONEN = 600_000;

const b64 = (b: Uint8Array) => {
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s);
};
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export const neuesSalz = () => b64(crypto.getRandomValues(new Uint8Array(16)));

export async function schluesselAus(passphrase: string, salt: string, iter = ITERATIONEN): Promise<Schluessel> {
  const basis = await crypto.subtle.importKey("raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: unb64(salt), iterations: iter },
    basis,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  return { key, salt, iter };
}

export async function verschluesseln(s: Schluessel, daten: unknown): Promise<Paket> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, s.key, new TextEncoder().encode(JSON.stringify(daten)));
  return { v: 1, salt: s.salt, iter: s.iter, iv: b64(iv), ct: b64(new Uint8Array(ct)) };
}

export class FalschePassphrase extends Error {
  constructor() {
    super("Die Passphrase stimmt nicht.");
  }
}

export async function entschluesseln<T = unknown>(s: Schluessel, p: Paket): Promise<T> {
  let klar: ArrayBuffer;
  try {
    klar = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(p.iv) }, s.key, unb64(p.ct));
  } catch {
    throw new FalschePassphrase();
  }
  return JSON.parse(new TextDecoder().decode(klar)) as T;
}
