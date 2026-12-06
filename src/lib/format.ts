const eurF = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });

export const eur = (v: number) => eurF.format(v);
/** Betrag mit Vorzeichen, z. B. «+12,30 €» oder «−4,00 €». */
export const sg = (v: number) => (Math.round(v * 100) < 0 ? "−" : "+") + eurF.format(Math.abs(v));
export const num = (v: number, dg: number) =>
  v.toLocaleString("de-DE", { minimumFractionDigits: dg, maximumFractionDigits: dg });
export const pct = (v: number, dg = 2) => (Math.round(v * 10 ** dg) < 0 ? "−" : "+") + num(Math.abs(v), dg) + " %";
export const zins = (v: number) => num(v, 1) + " %";
export const fd = (d: Date) => d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });

/** Deutsche Zahleneingabe lesen: «1.500,50», «1500.5», «8 %». Ungültig → NaN. */
export function parseNum(input: string): number {
  let s = String(input).trim().replace(/\s/g, "").replace("€", "").replace("%", "");
  if (!s) return NaN;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  return /^-?\d+(\.\d+)?$/.test(s) ? parseFloat(s) : NaN;
}

export const neueId = () => "x" + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
