import { describe, expect, it } from "vitest";
import { entscheiden, lokalGewinnt } from "./abgleichLogik";
import { entschluesseln, FalschePassphrase, neuesSalz, schluesselAus, verschluesseln } from "./krypto";

const m = (version: number | null, dirty: boolean) => ({ version, dirty, geaendert: 0 });

describe("Abgleich: Entscheid", () => {
  it("lädt hoch, wenn online noch nichts liegt", () => {
    expect(entscheiden(m(null, false), null)).toBe("hochladen");
    expect(entscheiden(m(3, true), null)).toBe("hochladen");
  });
  it("tut nichts bei gleichem Stand", () => expect(entscheiden(m(4, false), 4)).toBe("nichts"));
  it("lädt lokale Änderungen hoch", () => expect(entscheiden(m(4, true), 4)).toBe("hochladen"));
  it("lädt neuere Online-Daten herunter", () => expect(entscheiden(m(4, false), 5)).toBe("herunterladen"));
  it("erkennt Konflikte", () => {
    expect(entscheiden(m(4, true), 5)).toBe("konflikt");
    expect(entscheiden(m(null, true), 1)).toBe("konflikt");
  });
  it("bei Konflikt gewinnt die jüngere Änderung, bei Gleichstand online", () => {
    expect(lokalGewinnt(2000, 1000)).toBe(true);
    expect(lokalGewinnt(1000, 2000)).toBe(false);
    expect(lokalGewinnt(1000, 1000)).toBe(false);
  });
});

describe("Verschlüsselung", () => {
  it("entschlüsselt mit derselben Passphrase, auch auf einem zweiten Gerät", async () => {
    const salt = neuesSalz();
    const a = await schluesselAus("korrekt pferd batterie", salt, 1000);
    const p = await verschluesseln(a, { x: 1, t: "Grüezi" });
    expect(p.ct).not.toContain("Grüezi");
    const b = await schluesselAus("korrekt pferd batterie", p.salt, p.iter);
    expect(await entschluesseln(b, p)).toEqual({ x: 1, t: "Grüezi" });
  });
  it("lehnt eine falsche Passphrase ab", async () => {
    const a = await schluesselAus("richtig richtig", neuesSalz(), 1000);
    const p = await verschluesseln(a, { x: 1 });
    const b = await schluesselAus("falsch falsch", p.salt, p.iter);
    await expect(entschluesseln(b, p)).rejects.toBeInstanceOf(FalschePassphrase);
  });
  it("erzeugt bei jedem Verschlüsseln einen neuen IV", async () => {
    const a = await schluesselAus("x".repeat(12), neuesSalz(), 1000);
    const [p, q] = await Promise.all([verschluesseln(a, 1), verschluesseln(a, 1)]);
    expect(p.iv).not.toBe(q.iv);
  });
});
