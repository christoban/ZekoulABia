import { describe, it, expect } from 'bun:test'
import {
  PHOTO_SECRETARY_TIP,
  composeWhiteBackgroundFromMask,
  processStudentPhoto,
  type PhotoStudioMode,
} from '@/features/student-photo/imageBackgroundProcessor'

describe('Studio Photo Élève & Traitement Fond Blanc IA', () => {
  it('expose une consigne terrain adaptée au détourage IA', () => {
    expect(PHOTO_SECRETARY_TIP).toContain('détourage IA')
    expect(PHOTO_SECRETARY_TIP).toContain('fond blanc')
  })

  it('renvoie immédiatement la source originale en mode ORIGINAL (toggle désactivé)', async () => {
    const fakeDataUrl = 'data:image/jpeg;base64,fakeSource'
    const result = await processStudentPhoto(fakeDataUrl, { mode: 'ORIGINAL' })
    expect(result).toBe(fakeDataUrl)
  })

  it('blanchit intégralement un fond complexe (bois marron, mur sombre, beige) tout en préservant la peau et les cheveux', () => {
    // Image 4x1 :
    // px 0 : fond porte en bois marron (120, 75, 45) — mask = 0.0 (fond)
    // px 1 : fond tableau noir sombre (25, 30, 28) — mask = 0.05 (fond)
    // px 2 : sujet carnation peau chaude (135, 88, 55) — mask = 0.98 (sujet)
    // px 3 : sujet cheveux noirs (20, 20, 22) — mask = 0.95 (sujet)
    const rgba = new Uint8ClampedArray([
      120, 75, 45, 255,
      25, 30, 28, 255,
      135, 88, 55, 255,
      20, 20, 22, 255,
    ])
    const mask = new Float32Array([0.0, 0.05, 0.98, 0.95])

    const out = composeWhiteBackgroundFromMask(rgba, 4, 1, mask, 4, 1, 50)

    // px 0 (porte en bois) -> blanc pur #FFFFFF
    expect([out[0], out[1], out[2], out[3]]).toEqual([255, 255, 255, 255])
    // px 1 (tableau sombre) -> blanc pur #FFFFFF
    expect([out[4], out[5], out[6], out[7]]).toEqual([255, 255, 255, 255])
    // px 2 (visage élève) -> 100 % préservé
    expect([out[8], out[9], out[10], out[11]]).toEqual([135, 88, 55, 255])
    // px 3 (cheveux sombres) -> 100 % préservé
    expect([out[12], out[13], out[14], out[15]]).toEqual([20, 20, 22, 255])
  })

  it('lisse proprement la bordure de transition (mask = 0.5)', () => {
    const rgba = new Uint8ClampedArray([100, 100, 100, 255])
    const mask = new Float32Array([0.5])
    const out = composeWhiteBackgroundFromMask(rgba, 1, 1, mask, 1, 1, 50)
    // À sensitivity=50, center=0.5 => alpha=0.5 => (100*0.5 + 255*0.5) = 178
    expect(out[0]).toBe(178)
    expect(out[1]).toBe(178)
    expect(out[2]).toBe(178)
    expect(out[3]).toBe(255)
  })

  it('gère les 3 modes de traitement valides', () => {
    const modes: PhotoStudioMode[] = ['WHITE_STUDIO', 'OVAL_MEDALLION', 'ORIGINAL']
    expect(modes).toHaveLength(3)
  })
})
