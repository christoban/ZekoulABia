import { normaliserDateEnIso, readExcelSheetRows } from '@/lib/excel/readExcelSheet'
import type { CepProposeItem } from './types'

export function parseCepSpreadsheet(file: File): Promise<CepProposeItem[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (evt) => {
      try {
        const result = evt.target?.result
        if (!result) {
          resolve([])
          return
        }
        const rawRows = readExcelSheetRows(result, { dateFormat: 'ISO' })

        const items: CepProposeItem[] = []
        for (const row of rawRows) {
          const keys = Object.keys(row)
          const normKey = (k: string) =>
            k.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '')
          const findKey = (candidates: string[], exclude: string[] = []) =>
            keys.find((k) => {
              const nk = normKey(k)
              if (exclude.some((ex) => nk.includes(ex))) return false
              return candidates.some((c) => nk.includes(c))
            })

          const nomKey = findKey(['nom', 'name', 'last'], ['prenom', 'first'])
          const prenomKey = findKey(['prenom', 'first'])
          const dobKey = findKey(['date', 'naissance', 'birth', 'dob'])
          const numKey = findKey(['matricule', 'num', 'candidat'])
          const resKey = findKey(['result', 'decision', 'cep', 'mention'])

          const resVal = String(row[resKey || ''] || '').toLowerCase()
          const isReussi =
            resVal.includes('reussi') ||
            resVal.includes('admis') ||
            resVal.includes('pass') ||
            resVal.includes('oui') ||
            resVal === '1'
          const isEchoue =
            resVal.includes('echou') ||
            resVal.includes('refus') ||
            resVal.includes('fail') ||
            resVal.includes('non') ||
            resVal === '0'

          if (isReussi || isEchoue) {
            const rawDob = dobKey ? String(row[dobKey] || '').trim() : ''
            const dobIso = normaliserDateEnIso(rawDob) || rawDob || undefined
            items.push({
              lastName: nomKey ? String(row[nomKey]).trim() || undefined : undefined,
              firstName: prenomKey ? String(row[prenomKey]).trim() || undefined : undefined,
              dateOfBirth: dobIso,
              candidateNumber: numKey ? String(row[numKey]).trim() || undefined : undefined,
              cepResult: isReussi ? 'REUSSI' : 'ECHOUE',
            })
          }
        }
        resolve(items)
      } catch (err) {
        reject(err)
      }
    }
    reader.onerror = () => reject(new Error('File read error'))
    reader.readAsArrayBuffer(file)
  })
}
