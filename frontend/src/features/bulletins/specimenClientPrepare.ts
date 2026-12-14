'use client'

const PDF_WORKER_SRC = '/pdf.worker.min.mjs'
const MAX_DIMENSION_PX = 1500
const MAX_EXTRACTED_TEXT_CHARS = 3800

export interface PreparedBulletinSpecimen {
  dataUri: string
  mimeType: 'image/jpeg'
  extractedPdfText?: string
  dominantColorHex?: string
  originalFileName: string
  isPdf: boolean
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)))
  return `#${clamp(r).toString(16).padStart(2, '0')}${clamp(g).toString(16).padStart(2, '0')}${clamp(b).toString(16).padStart(2, '0')}`
}

/**
 * Échantillonne la couleur d'accent dominante (hors blanc, gris neutre et noir)
 * dans les 38 % supérieurs du bulletin (bandeau titre / en-tête du tableau).
 */
function sampleDominantAccentColor(canvas: HTMLCanvasElement): string | undefined {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx || canvas.width === 0 || canvas.height === 0) return undefined

  const sampleH = Math.max(1, Math.floor(canvas.height * 0.38))
  const imgData = ctx.getImageData(0, 0, canvas.width, sampleH).data
  const buckets = new Map<string, { count: number; r: number; g: number; b: number }>()

  const step = 4 * 8 // 1 pixel sur 8 pour rester instantané (< 5 ms)
  for (let i = 0; i < imgData.length; i += step) {
    const r = imgData[i]!
    const g = imgData[i + 1]!
    const b = imgData[i + 2]!
    const a = imgData[i + 3]!
    if (a < 200) continue

    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    const sat = max === 0 ? 0 : (max - min) / max
    const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255
    // Ignorer le fond blanc, le texte noir et les gris fades
    if (sat < 0.22 || luma > 0.88 || luma < 0.1) continue

    const key = `${Math.floor(r / 24)}-${Math.floor(g / 24)}-${Math.floor(b / 24)}`
    const bucket = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0 }
    bucket.count += 1
    bucket.r += r
    bucket.g += g
    bucket.b += b
    buckets.set(key, bucket)
  }

  let best: { count: number; r: number; g: number; b: number } | null = null
  for (const b of buckets.values()) {
    if (!best || b.count > best.count) best = b
  }
  if (!best || best.count < 12) return undefined
  return rgbToHex(best.r / best.count, best.g / best.count, best.b / best.count)
}

async function preparePdfSpecimen(file: File): Promise<PreparedBulletinSpecimen> {
  const pdfjs = await import('pdfjs-dist')
  if (pdfjs.GlobalWorkerOptions.workerSrc !== PDF_WORKER_SRC) {
    pdfjs.GlobalWorkerOptions.workerSrc = PDF_WORKER_SRC
  }

  const bytes = new Uint8Array(await file.arrayBuffer())
  const loadingTask = pdfjs.getDocument({ data: bytes })
  try {
    const pdfDoc = await loadingTask.promise
    const page = await pdfDoc.getPage(1)

    // 1. Extraction du texte vectoriel natif (si le PDF n'est pas un scan plat)
    let extractedPdfText: string | undefined
    try {
      const textContent = await page.getTextContent()
      const joined = textContent.items
        .map((item) => ('str' in item && typeof item.str === 'string' ? item.str : ''))
        .filter((s) => s.trim().length > 0)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
      if (joined.length > 20) {
        extractedPdfText = joined.slice(0, MAX_EXTRACTED_TEXT_CHARS)
      }
    } catch {
      // ignore text extraction issues on scanned PDFs
    }

    // 2. Rendu haute netteté de la page 1 sur canvas hors écran
    const baseViewport = page.getViewport({ scale: 1 })
    const scale = Math.min(2.5, MAX_DIMENSION_PX / Math.max(baseViewport.width, baseViewport.height))
    const viewport = page.getViewport({ scale })

    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(viewport.width)
    canvas.height = Math.ceil(viewport.height)

    await page.render({ canvas, viewport }).promise
    const dominantColorHex = sampleDominantAccentColor(canvas)
    const dataUri = canvas.toDataURL('image/jpeg', 0.88)

    return {
      dataUri,
      mimeType: 'image/jpeg',
      extractedPdfText,
      dominantColorHex,
      originalFileName: file.name,
      isPdf: true,
    }
  } finally {
    await loadingTask.destroy().catch(() => {})
  }
}

async function prepareImageSpecimen(file: File): Promise<PreparedBulletinSpecimen> {
  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error("Impossible de lire l'image sélectionnée."))
      el.src = objectUrl
    })

    const ratio = Math.min(1, MAX_DIMENSION_PX / Math.max(img.naturalWidth, img.naturalHeight))
    const targetW = Math.max(1, Math.round(img.naturalWidth * ratio))
    const targetH = Math.max(1, Math.round(img.naturalHeight * ratio))

    const canvas = document.createElement('canvas')
    canvas.width = targetW
    canvas.height = targetH
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Contexte graphique Canvas indisponible.')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, targetW, targetH)
    ctx.drawImage(img, 0, 0, targetW, targetH)

    const dominantColorHex = sampleDominantAccentColor(canvas)
    const dataUri = canvas.toDataURL('image/jpeg', 0.88)

    return {
      dataUri,
      mimeType: 'image/jpeg',
      dominantColorHex,
      originalFileName: file.name,
      isPdf: false,
    }
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

export async function prepareBulletinSpecimenFile(file: File): Promise<PreparedBulletinSpecimen> {
  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
  if (isPdf) {
    return preparePdfSpecimen(file)
  }
  if (!file.type.startsWith('image/')) {
    throw new Error('Format non supporté : importez une photo (JPG, PNG, WebP) ou un bulletin PDF.')
  }
  return prepareImageSpecimen(file)
}

