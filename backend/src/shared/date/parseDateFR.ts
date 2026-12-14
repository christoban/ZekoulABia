/**
 * UTILS — Parsing de dates de naissance venant de sources externes (Excel, IA, formulaires).
 *
 * Toujours construire en UTC (Date.UTC), jamais new Date(année, mois, jour) en heure
 * locale : le serveur tourne en Africa/Lagos (UTC+1), et une construction en heure locale
 * se retrouve décalée d'un jour en arrière une fois stockée/affichée en UTC. Source unique
 * de cette logique — ne pas la réimplémenter ailleurs.
 *
 * Accepte :
 * - ISO : AAAA-MM-JJ (ou ISO-8601 complet AAAA-MM-JJTHH:mm...)
 * - FR / Cameroun : JJ/MM/AAAA, JJ-MM-AAAA, JJ.MM.AAAA
 *
 * Refuse volontairement les entiers bruts (ex. "40252") afin qu'un champ manuel invalide
 * ne soit jamais pris pour une date : le décodage des numéros de série Excel est assuré
 * en amont par le lecteur Excel dédié (excelDateReader.ts).
 */
export function parseDateFR(raw: string | undefined | null): Date | null {
  if (!raw) return null;
  const s = raw.trim();
  if (!s) return null;

  // Format ISO : AAAA-MM-JJ (avec ou sans suffixe horaire T...) ou AAAA/MM/JJ
  const iso = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})(?:[T\s].*)?$/);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]) - 1;
    const day = Number(iso[3]);
    return buildValidatedUtcDate(year, month, day);
  }

  // Formats jour/mois/année : JJ/MM/AAAA, JJ-MM-AAAA, JJ.MM.AAAA
  const fr = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (fr) {
    const day = Number(fr[1]);
    const month = Number(fr[2]) - 1;
    const year = Number(fr[3]);
    return buildValidatedUtcDate(year, month, day);
  }

  return null;
}

export function formatDateFRFromUtc(date: Date): string {
  const d = String(date.getUTCDate()).padStart(2, '0');
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const y = String(date.getUTCFullYear()).padStart(4, '0');
  return `${d}/${m}/${y}`;
}

export function formatDateIsoFromUtc(date: Date): string {
  const y = String(date.getUTCFullYear()).padStart(4, '0');
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildValidatedUtcDate(year: number, monthIndex: number, day: number): Date | null {
  const maxYear = new Date().getUTCFullYear() + 2;
  if (!Number.isInteger(year) || !Number.isInteger(monthIndex) || !Number.isInteger(day)) return null;
  if (year < 1900 || year > maxYear) return null;
  if (monthIndex < 0 || monthIndex > 11) return null;
  if (day < 1 || day > 31) return null;

  const d = new Date(Date.UTC(year, monthIndex, day));
  if (
    Number.isNaN(d.getTime()) ||
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== monthIndex ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return d;
}
