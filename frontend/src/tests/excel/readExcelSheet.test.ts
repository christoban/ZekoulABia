import { describe, it, expect } from 'bun:test'
import * as XLSX from 'xlsx'
import { normaliserDateEnIso, readExcelSheetRows } from '@/lib/excel/readExcelSheet'
import { parseExcelCandidates, verifierDoublons } from '@/app/staff/dashboard/_components/concours/ajoutCandidatsUtils'

function buildXlsxArrayBuffer(ws: XLSX.WorkSheet): ArrayBuffer {
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Eleves')
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
}

describe('readExcelSheetRows & dates de naissance frontend', () => {
  it('décode les numéros de série Excel (formatés ou non) en JJ/MM/AAAA sans toucher aux téléphones/matricules', () => {
    const buffer = buildXlsxArrayBuffer({
      A1: { t: 's', v: 'matricule' },
      B1: { t: 's', v: 'nom' },
      C1: { t: 's', v: 'date_naissance' },
      D1: { t: 's', v: 'telephone_parent' },
      A2: { t: 'n', v: 2025001 },
      B2: { t: 's', v: 'NGONO' },
      C2: { t: 'n', v: 40252, z: 'dd/mm/yyyy' }, // 15/03/2010
      D2: { t: 'n', v: 690000001 },
      A3: { t: 's', v: '2025002' },
      B3: { t: 's', v: 'BELA' },
      C3: { t: 'n', v: 40553.625, z: 'General' }, // 10/01/2011 avec fraction horaire
      D3: { t: 's', v: '+237690000002' },
      '!ref': 'A1:D3',
    })

    const rows = readExcelSheetRows(buffer, { dateFormat: 'FR' })
    expect(rows).toHaveLength(2)
    expect(rows[0]).toEqual({
      matricule: '2025001',
      nom: 'NGONO',
      date_naissance: '15/03/2010',
      telephone_parent: '690000001',
    })
    expect(rows[1].date_naissance).toBe('10/01/2011')
  })

  it('normaliserDateEnIso gère JJ/MM/AAAA, JJ-MM-AAAA, JJ.MM.AAAA et ISO complet', () => {
    expect(normaliserDateEnIso('15/03/2010')).toBe('2010-03-15')
    expect(normaliserDateEnIso('15-03-2010')).toBe('2010-03-15')
    expect(normaliserDateEnIso('15.03.2010')).toBe('2010-03-15')
    expect(normaliserDateEnIso('2010-03-15T00:00:00.000Z')).toBe('2010-03-15')
    expect(normaliserDateEnIso('31/02/2010')).toBe('')
  })

  it('parseExcelCandidates + verifierDoublons produisent AAAA-MM-JJ (compatible input[type=date]) et détectent les doublons', () => {
    const buffer = buildXlsxArrayBuffer({
      A1: { t: 's', v: 'Nom' },
      B1: { t: 's', v: 'Prénom' },
      C1: { t: 's', v: 'Date de naissance' },
      A2: { t: 's', v: 'NGONO' },
      B2: { t: 's', v: 'Marie' },
      C2: { t: 'n', v: 40252, z: 'dd/mm/yyyy' }, // 15/03/2010
      A3: { t: 's', v: 'BELA' },
      B3: { t: 's', v: 'Paul' },
      C3: { t: 's', v: '10/01/2011' },
      '!ref': 'A1:C3',
    })

    const candidats = parseExcelCandidates(buffer)
    expect(candidats).toHaveLength(2)
    expect(candidats[0].dateOfBirth).toBe('2010-03-15')
    expect(candidats[1].dateOfBirth).toBe('2011-01-10')

    const verifies = verifierDoublons(candidats, [
      { lastName: 'NGONO', firstName: 'Marie', dateOfBirth: '2010-03-15T00:00:00.000Z' },
    ])
    expect(verifies[0].isDuplicate).toBe(true)
    expect(verifies[1].isDuplicate).toBe(false)
  })
})
