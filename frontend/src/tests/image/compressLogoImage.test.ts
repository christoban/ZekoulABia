import { describe, it, expect } from 'bun:test'
import {
  LOGO_MAX_INPUT_BYTES,
  estimateDataUrlBytes,
  formatBytesHuman,
  getLogoErrorMessage,
  getLogoSuccessMessage,
  prepareLogoImage,
  validateLogoFileMetadata,
} from '@/lib/image/compressLogoImage'

describe('compressLogoImage — Validation, messages clairs & compression logo', () => {
  it('rejette un fichier qui n’est pas une image avec un message FR/EN explicite', () => {
    const code = validateLogoFileMetadata({ name: 'dossier.pdf', type: 'application/pdf', size: 120_000 })
    expect(code).toBe('NOT_AN_IMAGE')

    const msgFr = getLogoErrorMessage({ ok: false, code: 'NOT_AN_IMAGE', extension: 'pdf' }, 'fr')
    const msgEn = getLogoErrorMessage({ ok: false, code: 'NOT_AN_IMAGE', extension: 'pdf' }, 'en')
    expect(msgFr).toContain("n'est pas une image")
    expect(msgEn).toContain('not an image')
  })

  it('rejette les formats photo non décodables (.heic / .heif) avec une consigne claire', () => {
    const code = validateLogoFileMetadata({ name: 'IMG_2026.HEIC', type: 'image/heic', size: 900_000 })
    expect(code).toBe('UNSUPPORTED_FORMAT')

    const msgFr = getLogoErrorMessage({ ok: false, code: 'UNSUPPORTED_FORMAT', extension: 'heic' }, 'fr')
    expect(msgFr).toContain('.heic')
    expect(msgFr).toContain('JPG ou PNG')
  })

  it('accepte en entrée une photo smartphone lourde (> 1,5 Mo jusqu’à 20 Mo) pour compression automatique, et rejette > 20 Mo', () => {
    expect(validateLogoFileMetadata({ name: 'blason.jpg', type: 'image/jpeg', size: 4.5 * 1024 * 1024 })).toBeNull()
    expect(validateLogoFileMetadata({ name: 'photo.png', type: '', size: 8 * 1024 * 1024 })).toBeNull()
    expect(
      validateLogoFileMetadata({ name: 'enorme.png', type: 'image/png', size: LOGO_MAX_INPUT_BYTES + 1 }),
    ).toBe('INPUT_TOO_LARGE')
  })

  it('traite correctement un SVG léger et rejette un SVG trop volumineux', async () => {
    const svgSmall = new File(['<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"></svg>'], 'logo.svg', {
      type: 'image/svg+xml',
    })
    const okRes = await prepareLogoImage(svgSmall)
    expect(okRes.ok).toBe(true)
    if (okRes.ok) {
      expect(okRes.wasCompressed).toBe(false)
      expect(okRes.dataUrl.startsWith('data:image/svg+xml')).toBe(true)
    }

    const hugeSvg = new File([`<svg>${'a'.repeat(1_300_000)}</svg>`], 'huge.svg', { type: 'image/svg+xml' })
    const errRes = await prepareLogoImage(hugeSvg)
    expect(errRes.ok).toBe(false)
    if (!errRes.ok) expect(errRes.code).toBe('SVG_TOO_LARGE')
  })

  it('formate les tailles et messages de succès avec gain de compression en FR et EN', () => {
    expect(formatBytesHuman(84 * 1024, 'fr')).toBe('84 Ko')
    expect(formatBytesHuman(3.8 * 1024 * 1024, 'fr')).toBe('3,8 Mo')
    expect(formatBytesHuman(3.8 * 1024 * 1024, 'en')).toBe('3.8 MB')

    const msgFr = getLogoSuccessMessage(
      {
        ok: true,
        dataUrl: 'data:image/jpeg;base64,AAAA',
        fileName: 'blason.jpg',
        originalSizeBytes: 3.8 * 1024 * 1024,
        finalSizeBytes: 84 * 1024,
        wasCompressed: true,
      },
      'fr',
    )
    expect(msgFr).toBe('Logo prêt — optimisé automatiquement (3,8 Mo → 84 Ko)')
    expect(estimateDataUrlBytes('data:image/jpeg;base64,AAAA')).toBe(3)
  })
})

