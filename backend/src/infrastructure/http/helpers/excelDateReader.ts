/**
 * INFRASTRUCTURE HTTP — Lecteur Excel sûr vis-à-vis des dates (SheetJS).
 *
 * Résout le piège classique d'Excel qui stocke les dates en numéros de série numériques
 * (ex. 40252 pour le 15/03/2010) sans casser les colonnes numériques non-date (matricules,
 * téléphones, capacités, notes) et sans subir de décalage de fuseau horaire ni d'ambiguïté
 * locale US (MM/DD/YY) vs FR (DD/MM/YYYY).
 */
import * as XLSX from 'xlsx';

export type ExcelDateFormat = 'FR' | 'ISO';

export interface ReadExcelOptions {
  /** Format de sortie des cellules de type date : 'FR' -> JJ/MM/AAAA (défaut), 'ISO' -> AAAA-MM-JJ. */
  dateFormat?: ExcelDateFormat;
  /** Index de la feuille à lire (0 par défaut). */
  sheetIndex?: number;
}

const EXCEL_SERIAL_MIN = 1;
// 80000 couvre ~2119 en calendrier 1900 (bien au-delà des dates de naissance/scolarité, tout en excluant téléphones/matricules longs).
const EXCEL_SERIAL_MAX = 80_000;

const DATE_HEADER_PATTERNS = [
  'datenaissance',
  'datedenaissance',
  'datenaiss',
  'dateofbirth',
  'birthdate',
  'dob',
  'dateembauche',
  'datedebut',
  'datefin',
  'dateexamen',
];

function normalizeHeaderKey(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

export function estColonneDateExcel(header: string): boolean {
  const norm = normalizeHeaderKey(header);
  if (!norm) return false;
  return DATE_HEADER_PATTERNS.some((p) => norm === p || norm.includes(p)) || norm === 'date' || norm === 'naissance';
}

function formatDateParts(year: number, month: number, day: number, format: ExcelDateFormat): string {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return format === 'ISO' ? `${y}-${m}-${d}` : `${d}/${m}/${y}`;
}

export function decodeExcelSerialDate(
  serial: number,
  date1904: boolean,
  format: ExcelDateFormat = 'FR',
): string | null {
  if (!Number.isFinite(serial) || serial < EXCEL_SERIAL_MIN || serial > EXCEL_SERIAL_MAX) {
    return null;
  }
  const parsed = XLSX.SSF.parse_date_code(serial, { date1904 });
  if (!parsed || !parsed.y || !parsed.m || !parsed.d) return null;
  if (parsed.y < 1900 || parsed.y > 2150) return null;
  return formatDateParts(parsed.y, parsed.m, parsed.d, format);
}

function isCellExcelDate(cell: XLSX.CellObject, isDateColumn: boolean): boolean {
  if (cell.t === 'd') return true;
  if (cell.t === 'n' && typeof cell.v === 'number') {
    if (cell.z !== undefined && cell.z !== null) {
      const fmt = typeof cell.z === 'number' ? XLSX.SSF.get_table()[cell.z] : String(cell.z);
      if (fmt && fmt !== 'General' && XLSX.SSF.is_date(fmt)) {
        return true;
      }
    }
    if (isDateColumn && cell.v >= EXCEL_SERIAL_MIN && cell.v <= EXCEL_SERIAL_MAX) {
      return true;
    }
  }
  return false;
}

function formatCellValue(
  cell: XLSX.CellObject | undefined,
  isDateColumn: boolean,
  date1904: boolean,
  dateFormat: ExcelDateFormat,
): string {
  if (!cell || cell.v === undefined || cell.v === null) return '';

  if (cell.t === 'd' && cell.v instanceof Date) {
    // SheetJS stocke les dates en UTC/local selon l'option : pour une date pure sans heure,
    // on lit les composantes UTC (ou on arrondit si 23:59:59 suite à imprécision flottante).
    const ms = cell.v.getTime();
    if (Number.isNaN(ms)) return '';
    const rounded = new Date(ms + 500);
    return formatDateParts(rounded.getUTCFullYear(), rounded.getUTCMonth() + 1, rounded.getUTCDate(), dateFormat);
  }

  if (isCellExcelDate(cell, isDateColumn) && typeof cell.v === 'number') {
    const decoded = decodeExcelSerialDate(cell.v, date1904, dateFormat);
    if (decoded) return decoded;
  }

  if (isDateColumn && typeof cell.v === 'string') {
    const trimmed = cell.v.trim();
    // Si un numéro de série Excel a déjà été enregistré comme texte (ex. "40252" ou "40252.0")
    if (/^\d{4,5}(?:\.\d+)?$/.test(trimmed)) {
      const num = Number(trimmed);
      const decoded = decodeExcelSerialDate(num, date1904, dateFormat);
      if (decoded) return decoded;
    }
    return trimmed;
  }

  return String(cell.v).trim();
}

/**
 * Lit la première feuille (ou sheetIndex) d'un classeur Excel (.xlsx/.xls) en retournant
 * un tableau de lignes clé/valeur texte, avec conversion fiable des dates Excel en JJ/MM/AAAA
 * (ou AAAA-MM-JJ) sans altérer les matricules, téléphones ou notes.
 */
export function readExcelSheetRows(
  buffer: Buffer | Uint8Array,
  options: ReadExcelOptions = {},
): Record<string, string>[] {
  const dateFormat = options.dateFormat ?? 'FR';
  const sheetIndex = options.sheetIndex ?? 0;

  const wb = XLSX.read(buffer, { type: 'buffer', cellNF: true, cellDates: false });
  const sheetName = wb.SheetNames[sheetIndex];
  if (!sheetName) return [];

  const ws = wb.Sheets[sheetName];
  if (!ws || !ws['!ref']) return [];

  const date1904 = Boolean(wb.Workbook?.WBProps?.date1904);
  const range = XLSX.utils.decode_range(ws['!ref']);

  // 1. Extraire les en-têtes de la première ligne non vide de la plage
  const headers: Array<{ col: number; name: string; isDate: boolean }> = [];
  const usedNames = new Map<string, number>();

  for (let col = range.s.c; col <= range.e.c; col++) {
    const addr = XLSX.utils.encode_cell({ r: range.s.r, c: col });
    const cell = ws[addr] as XLSX.CellObject | undefined;
    const rawHeader = cell?.v !== undefined && cell?.v !== null ? String(cell.v).trim() : '';
    if (!rawHeader) continue;

    const count = usedNames.get(rawHeader) ?? 0;
    const finalName = count === 0 ? rawHeader : `${rawHeader}_${count}`;
    usedNames.set(rawHeader, count + 1);
    headers.push({ col, name: finalName, isDate: estColonneDateExcel(rawHeader) });
  }

  if (headers.length === 0) return [];

  // 2. Parcourir les lignes de données et ignorer les lignes totalement vides
  const rows: Record<string, string>[] = [];
  for (let rowIdx = range.s.r + 1; rowIdx <= range.e.r; rowIdx++) {
    const record: Record<string, string> = {};
    let hasValue = false;

    for (const h of headers) {
      const addr = XLSX.utils.encode_cell({ r: rowIdx, c: h.col });
      const cell = ws[addr] as XLSX.CellObject | undefined;
      const value = formatCellValue(cell, h.isDate, date1904, dateFormat);
      if (value !== '') hasValue = true;
      record[h.name] = value;
    }

    if (hasValue) rows.push(record);
  }

  return rows;
}

