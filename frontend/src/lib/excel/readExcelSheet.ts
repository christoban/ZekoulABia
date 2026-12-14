/**
 * Utilitaire partagé de lecture Excel (SheetJS) avec décodage fiable des dates.
 *
 * Évite que les dates saisies dans Excel / LibreOffice / Google Sheets apparaissent
 * comme des numéros de série numériques (ex. 40252) dans les aperçus ou soient perdues
 * dans les champs <input type="date">, sans altérer les matricules, téléphones ou notes.
 */
import * as XLSX from 'xlsx'

export type ExcelDateFormat = 'FR' | 'ISO'

export interface ReadExcelOptions {
  /** Format de sortie des dates Excel : 'FR' -> JJ/MM/AAAA (défaut), 'ISO' -> AAAA-MM-JJ. */
  dateFormat?: ExcelDateFormat
  /** Index de la feuille (0 par défaut). */
  sheetIndex?: number
}

const EXCEL_SERIAL_MIN = 1
const EXCEL_SERIAL_MAX = 80_000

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
]

function normalizeHeaderKey(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
}

export function estColonneDateExcel(header: string): boolean {
  const norm = normalizeHeaderKey(header)
  if (!norm) return false
  return DATE_HEADER_PATTERNS.some((p) => norm === p || norm.includes(p)) || norm === 'date' || norm === 'naissance'
}

function formatDateParts(year: number, month: number, day: number, format: ExcelDateFormat): string {
  const y = String(year).padStart(4, '0')
  const m = String(month).padStart(2, '0')
  const d = String(day).padStart(2, '0')
  return format === 'ISO' ? `${y}-${m}-${d}` : `${d}/${m}/${y}`
}

export function decodeExcelSerialDate(
  serial: number,
  date1904: boolean,
  format: ExcelDateFormat = 'FR',
): string | null {
  if (!Number.isFinite(serial) || serial < EXCEL_SERIAL_MIN || serial > EXCEL_SERIAL_MAX) {
    return null
  }
  const parsed = XLSX.SSF.parse_date_code(serial, { date1904 })
  if (!parsed || !parsed.y || !parsed.m || !parsed.d) return null
  if (parsed.y < 1900 || parsed.y > 2150) return null
  return formatDateParts(parsed.y, parsed.m, parsed.d, format)
}

/**
 * Normalise une date texte (JJ/MM/AAAA, JJ-MM-AAAA, JJ.MM.AAAA, AAAA-MM-JJ ou ISO)
 * vers AAAA-MM-JJ (format natif de <input type="date"> et des comparaisons doublons).
 */
export function normaliserDateEnIso(raw: string | undefined | null): string {
  if (!raw) return ''
  const s = raw.trim()
  if (!s) return ''

  const iso = s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})(?:[T\s].*)?$/)
  if (iso) {
    const y = Number(iso[1])
    const m = Number(iso[2])
    const d = Number(iso[3])
    if (estDateCalendaireValide(y, m, d)) return formatDateParts(y, m, d, 'ISO')
    return ''
  }

  const fr = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/)
  if (fr) {
    const d = Number(fr[1])
    const m = Number(fr[2])
    const y = Number(fr[3])
    if (estDateCalendaireValide(y, m, d)) return formatDateParts(y, m, d, 'ISO')
    return ''
  }

  return ''
}

function estDateCalendaireValide(year: number, month: number, day: number): boolean {
  if (year < 1900 || year > 2150 || month < 1 || month > 12 || day < 1 || day > 31) return false
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    !Number.isNaN(date.getTime()) &&
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

function isCellExcelDate(cell: XLSX.CellObject, isDateColumn: boolean): boolean {
  if (cell.t === 'd') return true
  if (cell.t === 'n' && typeof cell.v === 'number') {
    if (cell.z !== undefined && cell.z !== null) {
      const fmt = typeof cell.z === 'number' ? XLSX.SSF.get_table()[cell.z] : String(cell.z)
      if (fmt && fmt !== 'General' && XLSX.SSF.is_date(fmt)) {
        return true
      }
    }
    if (isDateColumn && cell.v >= EXCEL_SERIAL_MIN && cell.v <= EXCEL_SERIAL_MAX) {
      return true
    }
  }
  return false
}

function formatCellValue(
  cell: XLSX.CellObject | undefined,
  isDateColumn: boolean,
  date1904: boolean,
  dateFormat: ExcelDateFormat,
): string {
  if (!cell || cell.v === undefined || cell.v === null) return ''

  if (cell.t === 'd' && cell.v instanceof Date) {
    const ms = cell.v.getTime()
    if (Number.isNaN(ms)) return ''
    const rounded = new Date(ms + 500)
    return formatDateParts(rounded.getUTCFullYear(), rounded.getUTCMonth() + 1, rounded.getUTCDate(), dateFormat)
  }

  if (isCellExcelDate(cell, isDateColumn) && typeof cell.v === 'number') {
    const decoded = decodeExcelSerialDate(cell.v, date1904, dateFormat)
    if (decoded) return decoded
  }

  if (isDateColumn && typeof cell.v === 'string') {
    const trimmed = cell.v.trim()
    if (/^\d{4,5}(?:\.\d+)?$/.test(trimmed)) {
      const decoded = decodeExcelSerialDate(Number(trimmed), date1904, dateFormat)
      if (decoded) return decoded
    }
    if (dateFormat === 'ISO') {
      const iso = normaliserDateEnIso(trimmed)
      if (iso) return iso
    }
    return trimmed
  }

  return String(cell.v).trim()
}

export function readExcelSheetRows(
  input: ArrayBuffer | Uint8Array | string,
  options: ReadExcelOptions = {},
): Record<string, string>[] {
  const dateFormat = options.dateFormat ?? 'FR'
  const sheetIndex = options.sheetIndex ?? 0

  const wb =
    typeof input === 'string'
      ? XLSX.read(input, { type: 'binary', cellNF: true, cellDates: false })
      : XLSX.read(input, { type: 'array', cellNF: true, cellDates: false })

  const sheetName = wb.SheetNames[sheetIndex]
  if (!sheetName) return []

  const ws = wb.Sheets[sheetName]
  if (!ws || !ws['!ref']) return []

  const date1904 = Boolean(wb.Workbook?.WBProps?.date1904)
  const range = XLSX.utils.decode_range(ws['!ref'])

  const headers: Array<{ col: number; name: string; isDate: boolean }> = []
  const usedNames = new Map<string, number>()

  for (let col = range.s.c; col <= range.e.c; col++) {
    const addr = XLSX.utils.encode_cell({ r: range.s.r, c: col })
    const cell = ws[addr] as XLSX.CellObject | undefined
    const rawHeader = cell?.v !== undefined && cell?.v !== null ? String(cell.v).trim() : ''
    if (!rawHeader) continue

    const count = usedNames.get(rawHeader) ?? 0
    const finalName = count === 0 ? rawHeader : `${rawHeader}_${count}`
    usedNames.set(rawHeader, count + 1)
    headers.push({ col, name: finalName, isDate: estColonneDateExcel(rawHeader) })
  }

  if (headers.length === 0) return []

  const rows: Record<string, string>[] = []
  for (let rowIdx = range.s.r + 1; rowIdx <= range.e.r; rowIdx++) {
    const record: Record<string, string> = {}
    let hasValue = false

    for (const h of headers) {
      const addr = XLSX.utils.encode_cell({ r: rowIdx, c: h.col })
      const cell = ws[addr] as XLSX.CellObject | undefined
      const value = formatCellValue(cell, h.isDate, date1904, dateFormat)
      if (value !== '') hasValue = true
      record[h.name] = value
    }

    if (hasValue) rows.push(record)
  }

  return rows
}

