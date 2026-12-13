/**
 * Segmentation portrait locale par IA (MediaPipe SelfieSegmenter).
 *
 * - 100 % client-side (aucun coût serveur Railway, aucune fuite de photo vers un tiers).
 * - Modèle TFLite (~244 Ko) + runtime WASM hébergés localement dans `/models/selfie-segmenter/`
 *   et mis en cache CacheFirst par le Service Worker : fonctionne même hors-ligne.
 * - Chargé paresseusement uniquement à l'utilisation du Studio Photo.
 */
import type { ImageSegmenter } from '@mediapipe/tasks-vision'

const WASM_ROOT = '/models/selfie-segmenter/wasm'
const MODEL_PATH = '/models/selfie-segmenter/selfie_segmenter.tflite'

export interface PortraitMaskResult {
  mask: Float32Array
  width: number
  height: number
}

let segmenterPromise: Promise<ImageSegmenter | null> | null = null

async function createSegmenterWithDelegate(delegate: 'GPU' | 'CPU'): Promise<ImageSegmenter> {
  const { FilesetResolver, ImageSegmenter: MediaPipeImageSegmenter } = await import('@mediapipe/tasks-vision')
  const vision = await FilesetResolver.forVisionTasks(WASM_ROOT)
  return MediaPipeImageSegmenter.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath: MODEL_PATH,
      delegate,
    },
    runningMode: 'IMAGE',
    outputCategoryMask: false,
    outputConfidenceMasks: true,
  })
}

async function getSegmenter(): Promise<ImageSegmenter | null> {
  if (typeof window === 'undefined') return null
  if (!segmenterPromise) {
    segmenterPromise = (async () => {
      try {
        return await createSegmenterWithDelegate('GPU')
      } catch {
        try {
          return await createSegmenterWithDelegate('CPU')
        } catch (err) {
          console.warn('[PhotoStudio] Impossible d’initialiser MediaPipe SelfieSegmenter:', err)
          return null
        }
      }
    })()
  }
  const instance = await segmenterPromise
  if (!instance) {
    // Autoriser une nouvelle tentative si une erreur transitoire s'est produite
    segmenterPromise = null
  }
  return instance
}

/** Précharge le modèle en arrière-plan à l'ouverture du studio pour un détourage quasi instantané. */
export function warmupPortraitSegmenter(): void {
  void getSegmenter()
}

/**
 * Calcule le masque de confiance [0..1] où 1 = élève (premier plan) et 0 = arrière-plan.
 */
export async function segmentPortraitMask(
  source: HTMLImageElement | HTMLCanvasElement,
): Promise<PortraitMaskResult | null> {
  const segmenter = await getSegmenter()
  if (!segmenter) return null

  const result = segmenter.segment(source)
  try {
    const masks = result.confidenceMasks
    if (!masks || masks.length === 0) return null

    const labels = segmenter.getLabels()

    if (masks.length === 1) {
      const m = masks[0]
      const raw = m.getAsFloat32Array()
      const isBgMask = labels.length > 0 && /background/i.test(labels[0] ?? '')
      const copy = new Float32Array(raw.length)
      for (let i = 0; i < raw.length; i++) {
        const v = raw[i] ?? 0
        copy[i] = isBgMask ? 1 - v : v
      }
      return { mask: copy, width: m.width, height: m.height }
    }

    // Modèle 2 classes : trouver l'indice du sujet (sinon 1 si 0 est 'background', ou 0 par défaut)
    let fgIndex = labels.findIndex((l) => /person|selfie|foreground/i.test(l))
    if (fgIndex < 0) {
      fgIndex = /background/i.test(labels[0] ?? '') ? 1 : 0
    }
    const targetMask = masks[Math.min(fgIndex, masks.length - 1)]
    const raw = targetMask.getAsFloat32Array()
    return {
      mask: new Float32Array(raw),
      width: targetMask.width,
      height: targetMask.height,
    }
  } finally {
    result.close()
  }
}

