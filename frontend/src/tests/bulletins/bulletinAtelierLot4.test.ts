import { describe, expect, it } from 'bun:test'
import fs from 'node:fs'
import path from 'node:path'
import { filterAndPaginateReportCards } from '@/features/bulletins/filterAndPaginateReportCards'

describe('Atelier Bulletins — Lot 4 (Pagination Admin & Parité i18n fr/en)', () => {
  const sampleCards = Array.from({ length: 58 }, (_, i) => ({
    id: `rc-${i + 1}`,
    generalAverage: Number((10 + (i % 9)).toFixed(2)),
    rank: i + 1,
    student: {
      firstName: i === 42 ? 'Élodie' : `Prénom${i + 1}`,
      lastName: i === 42 ? 'Mbarga' : `Nom${i + 1}`,
    },
  }))

  it('pagine 58 bulletins sans jamais tronquer après le 15e élève', () => {
    const page1 = filterAndPaginateReportCards(sampleCards, '', 1, 15)
    expect(page1.items).toHaveLength(15)
    expect(page1.totalFiltered).toBe(58)
    expect(page1.totalPages).toBe(4)
    expect(page1.startIndex).toBe(1)
    expect(page1.endIndex).toBe(15)

    const page4 = filterAndPaginateReportCards(sampleCards, '', 4, 15)
    expect(page4.items).toHaveLength(13)
    expect(page4.startIndex).toBe(46)
    expect(page4.endIndex).toBe(58)
    expect(page4.items[page4.items.length - 1]?.id).toBe('rc-58')

    // Page hors bornes clampée proprement
    const clamped = filterAndPaginateReportCards(sampleCards, '', 99, 15)
    expect(clamped.currentPage).toBe(4)
  })

  it('filtre les élèves de façon insensible aux accents et à la casse (y compris au-delà du 15e)', () => {
    const res = filterAndPaginateReportCards(sampleCards, 'elodie mbarga', 1, 15)
    expect(res.totalFiltered).toBe(1)
    expect(res.items[0]?.id).toBe('rc-43')

    const reversed = filterAndPaginateReportCards(sampleCards, 'MBARGA elod', 1, 15)
    expect(reversed.totalFiltered).toBe(1)
    expect(reversed.items[0]?.id).toBe('rc-43')
  })

  it('assure une parité stricte 100 % des clés atelier.* entre fr/master.json et en/master.json', () => {
    const localesDir = path.resolve(import.meta.dir, '../../locales')
    const fr = JSON.parse(fs.readFileSync(path.join(localesDir, 'fr', 'master.json'), 'utf8')) as {
      atelier?: Record<string, string>
    }
    const en = JSON.parse(fs.readFileSync(path.join(localesDir, 'en', 'master.json'), 'utf8')) as {
      atelier?: Record<string, string>
    }

    expect(fr.atelier).toBeDefined()
    expect(en.atelier).toBeDefined()
    const frKeys = Object.keys(fr.atelier!).sort()
    const enKeys = Object.keys(en.atelier!).sort()
    expect(frKeys.length).toBeGreaterThanOrEqual(20)
    expect(frKeys).toEqual(enKeys)
    for (const k of frKeys) {
      expect(fr.atelier![k]!.trim().length).toBeGreaterThan(0)
      expect(en.atelier![k]!.trim().length).toBeGreaterThan(0)
    }
  })
})

