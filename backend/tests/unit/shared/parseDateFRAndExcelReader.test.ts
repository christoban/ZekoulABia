import { describe, it, expect } from 'bun:test';
import * as XLSX from 'xlsx';
import {
  parseDateFR,
  formatDateFRFromUtc,
  formatDateIsoFromUtc,
} from '../../../src/shared/date/parseDateFR';
import { parseDateFR as validatorParseDateFR } from '../../../src/application/user/helpers/importRowFieldValidators';
import { readExcelSheetRows } from '../../../src/infrastructure/http/helpers/excelDateReader';

function buildWorkbookBuffer(
  buildSheet: () => XLSX.WorkSheet,
  options?: { date1904?: boolean },
): Buffer {
  const wb = XLSX.utils.book_new();
  if (options?.date1904) {
    wb.Workbook = { WBProps: { date1904: true } };
  }
  XLSX.utils.book_append_sheet(wb, buildSheet(), 'Feuille1');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

describe('parseDateFR — Source unique UTC & cohérence validation/confirmation', () => {
  it('utilise strictement la même fonction dans importRowFieldValidators et shared/date/parseDateFR', () => {
    expect(validatorParseDateFR).toBe(parseDateFR);
  });

  it('parse JJ/MM/AAAA, JJ-MM-AAAA, JJ.MM.AAAA, AAAA-MM-JJ et ISO complet en UTC exact', () => {
    const expectedMs = Date.UTC(2010, 2, 15); // 15 mars 2010 00:00:00 UTC

    for (const sample of [
      '15/03/2010',
      '15-03-2010',
      '15.03.2010',
      '2010-03-15',
      '2010-03-15T00:00:00.000Z',
    ]) {
      const parsed = parseDateFR(sample);
      expect(parsed).not.toBeNull();
      expect(parsed!.getTime()).toBe(expectedMs);
      expect(formatDateFRFromUtc(parsed!)).toBe('15/03/2010');
      expect(formatDateIsoFromUtc(parsed!)).toBe('2010-03-15');
    }
  });

  it('rejette les dates calendaires impossibles et les entiers bruts (formulaires manuels)', () => {
    expect(parseDateFR('31/02/2010')).toBeNull();
    expect(parseDateFR('29/02/2011')).toBeNull();
    expect(parseDateFR('40252')).toBeNull();
    expect(parseDateFR('')).toBeNull();
    expect(parseDateFR('29/02/2012')?.getTime()).toBe(Date.UTC(2012, 1, 29));
  });
});

describe('readExcelSheetRows — Décodage fiable des dates Excel (.xlsx)', () => {
  it('convertit les numéros de série Excel (format FR, format US, décimal long et valeur nue) en JJ/MM/AAAA sans casser matricules ni téléphones', () => {
    // 40252 en calendrier Excel 1900 = 15/03/2010
    const buf = buildWorkbookBuffer(() => {
      const ws: XLSX.WorkSheet = {
        A1: { t: 's', v: 'matricule' },
        B1: { t: 's', v: 'nom' },
        C1: { t: 's', v: 'date_naissance' },
        D1: { t: 's', v: 'telephone' },
        E1: { t: 's', v: 'note' },
        // Ligne 2 : vraie date Excel format FR dd/mm/yyyy
        A2: { t: 'n', v: 2025001 },
        B2: { t: 's', v: 'NGONO' },
        C2: { t: 'n', v: 40252, z: 'dd/mm/yyyy' },
        D2: { t: 'n', v: 690000001 },
        E2: { t: 'n', v: 15.5 },
        // Ligne 3 : vraie date Excel format US m/d/yy + fraction horaire (long flottant)
        A3: { t: 'n', v: 2025002 },
        B3: { t: 's', v: 'ESSOMBA' },
        C3: { t: 'n', v: 40252.4583333333, z: 'm/d/yy' },
        D3: { t: 's', v: '+237690000002' },
        E3: { t: 'n', v: 12 },
        // Ligne 4 : numéro de série collé en valeur nue (format General) dans colonne date_naissance
        A4: { t: 's', v: '2025003' },
        B4: { t: 's', v: 'BELA' },
        C4: { t: 'n', v: 40553, z: 'General' }, // 10/01/2011
        D4: { t: 'n', v: 677112233 },
        E4: { t: 'n', v: 18 },
        '!ref': 'A1:E4',
      };
      return ws;
    });

    // Preuve de non-régression : l'ancien sheet_to_json brut renvoyait bien 40252 (number)
    const rawWb = XLSX.read(buf, { type: 'buffer' });
    const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(rawWb.Sheets[rawWb.SheetNames[0]], { defval: '' });
    expect(rawRows[0].date_naissance).toBe(40252);

    // Avec le lecteur sûr : dates décodées exactement, nombres non-date préservés
    const rowsFR = readExcelSheetRows(buf, { dateFormat: 'FR' });
    expect(rowsFR).toHaveLength(3);
    expect(rowsFR[0]).toEqual({
      matricule: '2025001',
      nom: 'NGONO',
      date_naissance: '15/03/2010',
      telephone: '690000001',
      note: '15.5',
    });
    expect(rowsFR[1].date_naissance).toBe('15/03/2010');
    expect(rowsFR[2].date_naissance).toBe('10/01/2011');

    // Et chaque date produite est acceptée par parseDateFR en UTC exact
    expect(parseDateFR(rowsFR[0].date_naissance)?.getTime()).toBe(Date.UTC(2010, 2, 15));
    expect(parseDateFR(rowsFR[2].date_naissance)?.getTime()).toBe(Date.UTC(2011, 0, 10));

    // Mode ISO également exact
    const rowsISO = readExcelSheetRows(buf, { dateFormat: 'ISO' });
    expect(rowsISO[0].date_naissance).toBe('2010-03-15');
    expect(rowsISO[2].date_naissance).toBe('2011-01-10');
  });

  it('supporte le calendrier macOS 1904 sans décalage de 4 ans', () => {
    // En système 1904, 15/03/2010 correspond à 40252 - 1462 = 38790
    const buf1904 = buildWorkbookBuffer(
      () => ({
        A1: { t: 's', v: 'nom' },
        B1: { t: 's', v: 'Date de naissance' },
        A2: { t: 's', v: 'MBELE' },
        B2: { t: 'n', v: 38790, z: 'dd/mm/yyyy' },
        '!ref': 'A1:B2',
      }),
      { date1904: true },
    );

    const rows = readExcelSheetRows(buf1904, { dateFormat: 'FR' });
    expect(rows[0]['Date de naissance']).toBe('15/03/2010');
  });
});

