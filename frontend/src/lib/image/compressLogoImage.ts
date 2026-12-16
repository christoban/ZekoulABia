/**
 * Validation et compression automatique côté navigateur des logos d'établissement.
 *
 * - Accepte tous les formats d'image décodables par le navigateur (PNG, JPG, WEBP, GIF, BMP, AVIF, SVG).
 * - Refuse avec un message clair les fichiers non-image (PDF, Word...) et les formats non décodables (HEIC/HEIF).
 * - Redimensionne et compresse automatiquement toute image lourde (> 900 Ko ou > 1024 px, jusqu'à 20 Mo en entrée)
 *   pour garantir un Data URL <= 1,2 Mo (toujours bien sous le plafond backend de 2,2 Mo Base64).
 */

export const LOGO_MAX_INPUT_BYTES = 20 * 1024 * 1024 // 20 Mo plafond sécurité mémoire
export const LOGO_FAST_PATH_BYTES = 900 * 1024 // 900 Ko -> ~1,2 Mo Base64
export const LOGO_MAX_BASE64_LENGTH = 1_200_000 // Garanti sous la limite backend
export const LOGO_MAX_SVG_BASE64_LENGTH = 1_500_000
export const LOGO_TARGET_MAX_PX = 512

const KNOWN_IMAGE_EXTENSIONS = new Set([
  'png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif', 'svg', 'ico', 'jfif',
])
const UNSUPPORTED_BROWSER_IMAGE_EXTENSIONS = new Set(['heic', 'heif', 'raw', 'cr2', 'nef', 'psd', 'tif', 'tiff'])
const STANDARD_FAST_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp'])

export type LogoErrorCode =
  | 'NOT_AN_IMAGE'
  | 'UNSUPPORTED_FORMAT'
  | 'INPUT_TOO_LARGE'
  | 'SVG_TOO_LARGE'
  | 'UNREADABLE_IMAGE'
  | 'COMPRESSION_FAILED'

export type LogoProcessResult =
  | {
      ok: true
      dataUrl: string
      fileName: string
      originalSizeBytes: number
      finalSizeBytes: number
      wasCompressed: boolean
    }
  | {
      ok: false
      code: LogoErrorCode
      extension?: string
      fileSizeBytes?: number
    }

export function extractFileExtension(fileName: string): string {
  const dot = fileName.lastIndexOf('.')
  if (dot < 0 || dot === fileName.length - 1) return ''
  return fileName.slice(dot + 1).trim().toLowerCase()
}

export function formatBytesHuman(bytes: number, lang: 'fr' | 'en' = 'fr'): string {
  if (bytes >= 1024 * 1024) {
    const mb = (bytes / (1024 * 1024)).toFixed(1)
    return lang === 'fr' ? `${mb.replace('.', ',')} Mo` : `${mb} MB`
  }
  const kb = Math.max(1, Math.round(bytes / 1024))
  return lang === 'fr' ? `${kb} Ko` : `${kb} KB`
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',')
  if (commaIdx < 0) return dataUrl.length
  const base64Part = dataUrl.slice(commaIdx + 1)
  return Math.round((base64Part.length * 3) / 4)
}

export function validateLogoFileMetadata(file: Pick<File, 'name' | 'type' | 'size'>): LogoErrorCode | null {
  const ext = extractFileExtension(file.name)
  const mime = (file.type || '').toLowerCase()

  if (UNSUPPORTED_BROWSER_IMAGE_EXTENSIONS.has(ext) || mime === 'image/heic' || mime === 'image/heif') {
    return 'UNSUPPORTED_FORMAT'
  }

  const looksLikeImage = mime.startsWith('image/') || KNOWN_IMAGE_EXTENSIONS.has(ext)
  if (!looksLikeImage) {
    return 'NOT_AN_IMAGE'
  }

  if (file.size > LOGO_MAX_INPUT_BYTES) {
    return 'INPUT_TOO_LARGE'
  }

  return null
}

export function getLogoErrorMessage(
  result: Extract<LogoProcessResult, { ok: false }>,
  lang: 'fr' | 'en' = 'fr',
): string {
  const isEn = lang === 'en'
  switch (result.code) {
    case 'NOT_AN_IMAGE':
      return isEn
        ? 'This file is not an image. Please upload an image (PNG, JPG, WEBP, SVG...).'
        : "Ce fichier n'est pas une image. Veuillez sélectionner une image (PNG, JPG, WEBP, SVG...)."
    case 'UNSUPPORTED_FORMAT': {
      const extLabel = result.extension ? ` (.${result.extension})` : ''
      return isEn
        ? `Image format${extLabel} is not supported by browsers. Please save it as JPG or PNG.`
        : `Format d'image${extLabel} non pris en charge par le navigateur. Veuillez l'enregistrer en JPG ou PNG.`
    }
    case 'INPUT_TOO_LARGE': {
      const sizeStr = result.fileSizeBytes ? ` (${formatBytesHuman(result.fileSizeBytes, lang)})` : ''
      return isEn
        ? `Image is too large${sizeStr}. Maximum allowed before compression is 20 MB.`
        : `Image trop volumineuse${sizeStr}. Taille maximale acceptée avant compression : 20 Mo.`
    }
    case 'SVG_TOO_LARGE':
      return isEn
        ? 'This SVG file is too large (max 1.1 MB). Simplify it or export it as PNG.'
        : 'Ce fichier SVG est trop volumineux (max 1,1 Mo). Simplifiez-le ou exportez-le en PNG.'
    case 'UNREADABLE_IMAGE':
      return isEn
        ? 'Unable to read this image. The file may be corrupted or in an unsupported format.'
        : "Impossible de lire cette image. Le fichier est peut-être corrompu ou dans un format non pris en charge."
    case 'COMPRESSION_FAILED':
      return isEn
        ? 'Unable to optimize this image automatically. Try another PNG or JPG image.'
        : "Impossible d'optimiser automatiquement cette image. Essayez un autre fichier PNG ou JPG."
  }
}

export function getLogoSuccessMessage(
  result: Extract<LogoProcessResult, { ok: true }>,
  lang: 'fr' | 'en' = 'fr',
): string {
  const isEn = lang === 'en'
  if (result.wasCompressed) {
    const before = formatBytesHuman(result.originalSizeBytes, lang)
    const after = formatBytesHuman(result.finalSizeBytes, lang)
    return isEn
      ? `Logo ready — auto-optimized (${before} → ${after})`
      : `Logo prêt — optimisé automatiquement (${before} → ${after})`
  }
  const size = formatBytesHuman(result.finalSizeBytes, lang)
  return isEn ? `Logo ready (${size})` : `Logo prêt (${size})`
}

async function readFileAsDataUrl(file: File): Promise<string> {
  if (typeof FileReader !== 'undefined') {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result ?? ''))
      reader.onerror = () => reject(new Error('READ_ERROR'))
      reader.readAsDataURL(file)
    })
  }
  const buf = new Uint8Array(await file.arrayBuffer())
  let binary = ''
  for (let i = 0; i < buf.length; i++) binary += String.fromCharCode(buf[i])
  const mime = file.type || 'application/octet-stream'
  return `data:${mime};base64,${btoa(binary)}`
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('IMAGE_DECODE_ERROR'))
    }
    img.src = objectUrl
  })
}

function detectTransparency(ctx: CanvasRenderingContext2D, width: number, height: number): boolean {
  try {
    const pixels = ctx.getImageData(0, 0, width, height).data
    for (let i = 3; i < pixels.length; i += 16) {
      if (pixels[i] < 250) return true
    }
  } catch {
    return false
  }
  return false
}

function renderCompressedCanvas(img: HTMLImageElement, maxSide: number): {
  dataUrl: string
  hasAlpha: boolean
} | null {
  const ratio = Math.min(1, maxSide / Math.max(img.naturalWidth || img.width || 1, img.naturalHeight || img.height || 1))
  const width = Math.max(1, Math.round((img.naturalWidth || img.width) * ratio))
  const height = Math.max(1, Math.round((img.naturalHeight || img.height) * ratio))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  ctx.clearRect(0, 0, width, height)
  ctx.drawImage(img, 0, 0, width, height)
  const hasAlpha = detectTransparency(ctx, width, height)

  if (hasAlpha) {
    // Préserver la transparence : WEBP en priorité (léger + alpha), repli PNG
    for (const q of [0.88, 0.76, 0.62]) {
      const webp = canvas.toDataURL('image/webp', q)
      if (webp.startsWith('data:image/webp') && webp.length <= LOGO_MAX_BASE64_LENGTH) {
        return { dataUrl: webp, hasAlpha: true }
      }
    }
    const png = canvas.toDataURL('image/png')
    return { dataUrl: png, hasAlpha: true }
  }

  // Opaque : fond blanc propre + JPEG progressif
  ctx.globalCompositeOperation = 'destination-over'
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.globalCompositeOperation = 'source-over'

  for (const q of [0.86, 0.76, 0.64, 0.52]) {
    const jpeg = canvas.toDataURL('image/jpeg', q)
    if (jpeg.length <= LOGO_MAX_BASE64_LENGTH) {
      return { dataUrl: jpeg, hasAlpha: false }
    }
  }

  return { dataUrl: canvas.toDataURL('image/jpeg', 0.45), hasAlpha: false }
}

/**
 * Valide une image logo et la compresse automatiquement si nécessaire.
 */
export async function prepareLogoImage(file: File): Promise<LogoProcessResult> {
  const ext = extractFileExtension(file.name)
  const metaError = validateLogoFileMetadata(file)
  if (metaError) {
    return { ok: false, code: metaError, extension: ext, fileSizeBytes: file.size }
  }

  const mime = (file.type || '').toLowerCase()
  const isSvg = mime === 'image/svg+xml' || ext === 'svg'

  if (isSvg) {
    try {
      const dataUrl = await readFileAsDataUrl(file)
      if (!dataUrl.startsWith('data:image/')) {
        return { ok: false, code: 'UNREADABLE_IMAGE', extension: ext }
      }
      if (dataUrl.length > LOGO_MAX_SVG_BASE64_LENGTH) {
        return { ok: false, code: 'SVG_TOO_LARGE', fileSizeBytes: file.size }
      }
      return {
        ok: true,
        dataUrl,
        fileName: file.name,
        originalSizeBytes: file.size,
        finalSizeBytes: estimateDataUrlBytes(dataUrl),
        wasCompressed: false,
      }
    } catch {
      return { ok: false, code: 'UNREADABLE_IMAGE', extension: ext }
    }
  }

  let img: HTMLImageElement
  try {
    img = await loadImageElement(file)
  } catch {
    return { ok: false, code: 'UNREADABLE_IMAGE', extension: ext }
  }

  const maxDim = Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height)
  // Voie rapide : déjà légère et dans un format standard → conserver telle quelle sans recompression
  if (file.size <= LOGO_FAST_PATH_BYTES && maxDim <= 1024 && STANDARD_FAST_MIMES.has(mime)) {
    try {
      const dataUrl = await readFileAsDataUrl(file)
      if (dataUrl.startsWith('data:image/') && dataUrl.length <= LOGO_MAX_BASE64_LENGTH) {
        return {
          ok: true,
          dataUrl,
          fileName: file.name,
          originalSizeBytes: file.size,
          finalSizeBytes: file.size,
          wasCompressed: false,
        }
      }
    } catch {
      // Poursuivre vers la compression canvas en repli
    }
  }

  // Compression / redimensionnement progressif via canvas (512 -> 384 -> 256 px)
  for (const side of [LOGO_TARGET_MAX_PX, 384, 256]) {
    const rendered = renderCompressedCanvas(img, side)
    if (rendered && rendered.dataUrl.startsWith('data:image/') && rendered.dataUrl.length <= LOGO_MAX_BASE64_LENGTH) {
      return {
        ok: true,
        dataUrl: rendered.dataUrl,
        fileName: file.name,
        originalSizeBytes: file.size,
        finalSizeBytes: estimateDataUrlBytes(rendered.dataUrl),
        wasCompressed: true,
      }
    }
  }

  return { ok: false, code: 'COMPRESSION_FAILED', fileSizeBytes: file.size }
}
