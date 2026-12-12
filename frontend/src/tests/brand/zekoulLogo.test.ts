import { describe, it, expect } from 'bun:test'
import { existsSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { ZEKOUL_LOGO_ASSETS } from '@/components/brand/ZekoulLogo'

const PUBLIC_DIR = resolve(import.meta.dir, '../../../public')

describe('ZekoulLogo — intégrité des assets officiels de marque', () => {
  it('tous les assets déclarés dans ZEKOUL_LOGO_ASSETS existent et sont optimisés (< 60 Ko)', () => {
    for (const [variant, pair] of Object.entries(ZEKOUL_LOGO_ASSETS)) {
      for (const [mode, relUrl] of Object.entries(pair)) {
        const absPath = resolve(PUBLIC_DIR, relUrl.replace(/^\//, ''))
        expect(existsSync(absPath), `${variant}.${mode} (${relUrl}) manquant`).toBe(true)
        const sizeKb = statSync(absPath).size / 1024
        expect(sizeKb, `${variant}.${mode} trop lourd (${sizeKb.toFixed(1)} Ko)`).toBeLessThan(60)
      }
    }
  })

  it('favicon.png et les icônes PWA 192/512 existent dans public/', () => {
    for (const rel of ['favicon.png', 'logo.png', 'icons/icon-192.png', 'icons/icon-512.png', 'manifest.json']) {
      expect(existsSync(resolve(PUBLIC_DIR, rel)), `${rel} manquant`).toBe(true)
    }
  })
})

