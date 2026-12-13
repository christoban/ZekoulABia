/**
 * MODULE : Studio Photo Élèves — Traitement & Détourage Fond Blanc IA
 * Conçu pour les établissements scolaires du Cameroun (cartes d'identité, fiches MINESEC, bulletins).
 *
 * Fonctionnalités :
 * 1. Recadrage officiel au ratio portrait identité 3:4 (480x640).
 * 2. Détourage réel par segmentation portrait IA locale (MediaPipe SelfieSegmenter, 100 % offline)
 *    avec composition douce sur fond blanc studio (#FFFFFF), respectant toutes carnations,
 *    cheveux texturés et uniformes scolaires (y compris chemises blanches).
 * 3. Cadrage officiel en médaillon ovale ou conservation de la photo originale.
 */
import { segmentPortraitMask, type PortraitMaskResult } from './selfieSegmenter'

export type PhotoStudioMode = 'WHITE_STUDIO' | 'OVAL_MEDALLION' | 'ORIGINAL'

export interface ProcessPhotoOptions {
  mode: PhotoStudioMode
  sensitivity?: number // 20 à 80, défaut 50 (pilote le seuil de coupe du masque IA)
  /** Injecté en test unitaire pour valider le compositing pixel sans navigateur/WebGL. */
  customSegmenter?: (canvas: HTMLCanvasElement) => Promise<PortraitMaskResult | null>
}

export interface ProcessPhotoResult {
  dataUrl: string
  usedAiSegmentation: boolean
}

export const PHOTO_SECRETARY_TIP =
  "Placez l'élève face à une source de lumière naturelle ou bien éclairée, sans contre-jour direct. Le détourage IA isole automatiquement la silhouette sur fond blanc officiel, quel que soit le mur derrière."

/**
 * Recadre une source (vidéo webcam ou image) au format portrait identité 3:4 (480x640).
 */
export function cropToPortraitIdentity(
  source: HTMLVideoElement | HTMLImageElement,
  mirror = false,
): string | null {
  const isVideo = typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement
  const sw = isVideo ? (source.videoWidth || 640) : (source.width || 640)
  const sh = isVideo ? (source.videoHeight || 480) : (source.height || 480)

  const targetRatio = 3 / 4
  let cropW = Math.round(sh * targetRatio)
  let cropH = sh
  if (cropW > sw) {
    cropW = sw
    cropH = Math.round(sw / targetRatio)
  }

  const startX = Math.round((sw - cropW) / 2)
  const startY = Math.round((sh - cropH) / 2)

  const canvas = document.createElement('canvas')
  const finalW = 480
  const finalH = 640
  canvas.width = finalW
  canvas.height = finalH

  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  if (mirror) {
    ctx.translate(finalW, 0)
    ctx.scale(-1, 1)
  }

  ctx.drawImage(source, startX, startY, cropW, cropH, 0, 0, finalW, finalH)
  return canvas.toDataURL('image/jpeg', 0.92)
}

/**
 * Échantillonnage bilinéaire d'un masque de confiance [0..1] aux coordonnées (x, y) de l'image cible.
 */
function sampleMaskBilinear(
  mask: Float32Array,
  mw: number,
  mh: number,
  x: number,
  y: number,
  w: number,
  h: number,
): number {
  const gx = (x / Math.max(1, w - 1)) * Math.max(0, mw - 1)
  const gy = (y / Math.max(1, h - 1)) * Math.max(0, mh - 1)
  const x0 = Math.floor(gx)
  const y0 = Math.floor(gy)
  const x1 = Math.min(mw - 1, x0 + 1)
  const y1 = Math.min(mh - 1, y0 + 1)
  const dx = gx - x0
  const dy = gy - y0

  const v00 = mask[y0 * mw + x0] ?? 0
  const v10 = mask[y0 * mw + x1] ?? 0
  const v01 = mask[y1 * mw + x0] ?? 0
  const v11 = mask[y1 * mw + x1] ?? 0

  const top = v00 * (1 - dx) + v10 * dx
  const bottom = v01 * (1 - dx) + v11 * dx
  return top * (1 - dy) + bottom * dy
}

/**
 * Fonction pure de compositing sur fond blanc studio (#FFFFFF) à partir d'un masque de
 * probabilité sujet [0..1]. Testable directement sur des buffers RGBA sans dépendance DOM.
 *
 * - `sensitivity` (20..80, défaut 50) ajuste le seuil de découpe :
 *   - plus élevé → découpe plus agressive du fond (seuil de confiance sujet plus haut) ;
 *   - plus bas → préserve davantage les contours fins / mèches de cheveux.
 */
export function composeWhiteBackgroundFromMask(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  mask: Float32Array,
  maskWidth: number,
  maskHeight: number,
  sensitivity = 50,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba.length)
  const clampedSens = Math.min(85, Math.max(15, sensitivity))
  // sensitivity 50 → center 0.50 ; 20 → 0.32 ; 80 → 0.68
  const center = 0.2 + (clampedSens / 100) * 0.6
  const halfFeather = 0.14
  const low = Math.max(0.05, center - halfFeather)
  const high = Math.min(0.95, center + halfFeather)
  const span = Math.max(0.01, high - low)

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4
      const conf = sampleMaskBilinear(mask, maskWidth, maskHeight, x, y, width, height)

      // Smoothstep pour des bords naturels sans halo crénelé
      const t = Math.min(1, Math.max(0, (conf - low) / span))
      const alpha = t * t * (3 - 2 * t)

      const r = rgba[idx] ?? 0
      const g = rgba[idx + 1] ?? 0
      const b = rgba[idx + 2] ?? 0

      out[idx] = Math.round(r * alpha + 255 * (1 - alpha))
      out[idx + 1] = Math.round(g * alpha + 255 * (1 - alpha))
      out[idx + 2] = Math.round(b * alpha + 255 * (1 - alpha))
      out[idx + 3] = 255
    }
  }

  return out
}

/**
 * Traite une image capturée (base64) selon le mode choisi et indique si la segmentation IA a été appliquée.
 */
export async function processStudentPhotoDetailed(
  sourceDataUrl: string,
  options: ProcessPhotoOptions,
): Promise<ProcessPhotoResult> {
  const { mode, sensitivity = 50, customSegmenter } = options

  if (mode === 'ORIGINAL') {
    return { dataUrl: sourceDataUrl, usedAiSegmentation: false }
  }

  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = async () => {
      try {
        const width = img.width || 480
        const height = img.height || 640

        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d', { willReadFrequently: true })

        if (!ctx) {
          resolve({ dataUrl: sourceDataUrl, usedAiSegmentation: false })
          return
        }

        ctx.drawImage(img, 0, 0, width, height)

        if (mode === 'OVAL_MEDALLION') {
          resolve({
            dataUrl: renderOvalMedallion(img, width, height),
            usedAiSegmentation: false,
          })
          return
        }

        if (mode === 'WHITE_STUDIO') {
          const runSeg = customSegmenter ?? segmentPortraitMask
          const seg = await runSeg(canvas)
          if (seg && seg.mask.length > 0) {
            const imgData = ctx.getImageData(0, 0, width, height)
            const composed = composeWhiteBackgroundFromMask(
              imgData.data,
              width,
              height,
              seg.mask,
              seg.width,
              seg.height,
              sensitivity,
            )
            imgData.data.set(composed)
            ctx.putImageData(imgData, 0, 0)
            resolve({
              dataUrl: canvas.toDataURL('image/jpeg', 0.92),
              usedAiSegmentation: true,
            })
            return
          }

          // Repli honnête si WASM/WebGL indisponible : ne pas détruire la photo
          resolve({ dataUrl: sourceDataUrl, usedAiSegmentation: false })
          return
        }

        resolve({ dataUrl: sourceDataUrl, usedAiSegmentation: false })
      } catch (err: unknown) {
        console.error('[PhotoStudio] Échec traitement image:', err)
        resolve({ dataUrl: sourceDataUrl, usedAiSegmentation: false })
      }
    }
    img.onerror = () => reject(new Error("Impossible de charger l'image pour traitement"))
    img.src = sourceDataUrl
  })
}

/** Compatibilité descendante : renvoie directement le dataUrl traité. */
export async function processStudentPhoto(
  sourceDataUrl: string,
  options: ProcessPhotoOptions,
): Promise<string> {
  const res = await processStudentPhotoDetailed(sourceDataUrl, options)
  return res.dataUrl
}

/**
 * Mode Médaillon Ovale Officiel : découpe l'élève dans un ovale propre sur fond blanc pur.
 */
function renderOvalMedallion(img: HTMLImageElement, w: number, h: number): string {
  const outCanvas = document.createElement('canvas')
  outCanvas.width = w
  outCanvas.height = h
  const outCtx = outCanvas.getContext('2d')
  if (!outCtx) return img.src

  outCtx.fillStyle = '#FFFFFF'
  outCtx.fillRect(0, 0, w, h)

  outCtx.save()
  outCtx.beginPath()
  const centerX = w / 2
  const centerY = h * 0.48
  const radiusX = w * 0.44
  const radiusY = h * 0.46
  outCtx.ellipse(centerX, centerY, radiusX, radiusY, 0, 0, Math.PI * 2)
  outCtx.clip()
  outCtx.drawImage(img, 0, 0, w, h)
  outCtx.restore()

  outCtx.beginPath()
  outCtx.ellipse(centerX, centerY, radiusX, radiusY, 0, 0, Math.PI * 2)
  outCtx.lineWidth = 2
  outCtx.strokeStyle = 'rgba(230, 230, 230, 0.8)'
  outCtx.stroke()

  return outCanvas.toDataURL('image/jpeg', 0.92)
}
