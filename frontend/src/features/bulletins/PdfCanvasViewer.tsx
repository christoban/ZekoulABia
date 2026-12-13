'use client'

import { useEffect, useRef, useState } from 'react'
import { AlertCircle, Loader2 } from 'lucide-react'

interface PdfCanvasViewerProps {
  pdfBlob: Blob | null
  loading?: boolean
  zoom?: number
  emptyMessage?: string
  minHeight?: number
  onPageCountChange?: (count: number) => void
}

const PDF_WORKER_SRC = '/pdf.worker.min.mjs'

export default function PdfCanvasViewer({
  pdfBlob,
  loading = false,
  zoom = 100,
  emptyMessage = 'Aperçu PDF en attente de génération.',
  minHeight = 560,
  onPageCountChange,
}: PdfCanvasViewerProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null)
  const pagesHostRef = useRef<HTMLDivElement | null>(null)
  const [rendering, setRendering] = useState(false)
  const [renderError, setRenderError] = useState<string | null>(null)
  const [hasRenderedPages, setHasRenderedPages] = useState(false)
  const onPageCountRef = useRef(onPageCountChange)
  onPageCountRef.current = onPageCountChange

  useEffect(() => {
    if (!pdfBlob) {
      setRenderError(null)
      setHasRenderedPages(false)
      if (pagesHostRef.current) pagesHostRef.current.innerHTML = ''
      return
    }

    let cancelled = false
    const activeRenderTasks: Array<{ cancel: () => void }> = []
    let loadingTaskDestroy: (() => Promise<void>) | null = null

    const renderPdf = async () => {
      setRendering(true)
      setRenderError(null)
      try {
        const pdfjs = await import('pdfjs-dist')
        if (pdfjs.GlobalWorkerOptions.workerSrc !== PDF_WORKER_SRC) {
          pdfjs.GlobalWorkerOptions.workerSrc = PDF_WORKER_SRC
        }

        const buffer = await pdfBlob.arrayBuffer()
        if (cancelled) return

        const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) })
        loadingTaskDestroy = () => loadingTask.destroy()
        const pdfDoc = await loadingTask.promise
        if (cancelled) {
          await loadingTask.destroy()
          return
        }

        const numPages = pdfDoc.numPages
        onPageCountRef.current?.(numPages)

        const containerWidth = scrollContainerRef.current?.clientWidth
          ? Math.max(320, scrollContainerRef.current.clientWidth - 32)
          : 560
        const dpr = Math.min(window.devicePixelRatio || 1, 2)
        const zoomFactor = Math.max(0.5, Math.min(2, zoom / 100))

        const fragment = document.createDocumentFragment()

        for (let pageNum = 1; pageNum <= numPages; pageNum++) {
          if (cancelled) break
          const page = await pdfDoc.getPage(pageNum)
          const baseViewport = page.getViewport({ scale: 1 })
          const fitScale = (containerWidth / baseViewport.width) * zoomFactor
          const cssViewport = page.getViewport({ scale: fitScale })
          const renderViewport = page.getViewport({ scale: fitScale * dpr })

          const wrapper = document.createElement('div')
          wrapper.style.position = 'relative'
          wrapper.style.background = '#ffffff'
          wrapper.style.boxShadow = '0 2px 10px rgba(15, 23, 42, 0.14)'
          wrapper.style.borderRadius = '4px'
          wrapper.style.overflow = 'hidden'
          wrapper.style.flexShrink = '0'

          const canvas = document.createElement('canvas')
          canvas.width = Math.ceil(renderViewport.width)
          canvas.height = Math.ceil(renderViewport.height)
          canvas.style.width = `${Math.floor(cssViewport.width)}px`
          canvas.style.height = `${Math.floor(cssViewport.height)}px`
          canvas.style.display = 'block'

          const renderTask = page.render({
            canvas,
            viewport: renderViewport,
          })
          activeRenderTasks.push(renderTask)
          await renderTask.promise

          if (cancelled) break
          wrapper.appendChild(canvas)
          fragment.appendChild(wrapper)
        }

        await loadingTask.destroy()
        loadingTaskDestroy = null
        if (cancelled) return

        const scroller = scrollContainerRef.current
        const prevScrollTop = scroller?.scrollTop ?? 0
        const prevScrollLeft = scroller?.scrollLeft ?? 0

        if (pagesHostRef.current) {
          pagesHostRef.current.innerHTML = ''
          pagesHostRef.current.appendChild(fragment)
          setHasRenderedPages(true)
        }

        if (scroller) {
          scroller.scrollTop = prevScrollTop
          scroller.scrollLeft = prevScrollLeft
        }
      } catch (err) {
        if (cancelled) return
        const msg = err instanceof Error ? err.message : 'Impossible de rendre le PDF'
        if (!/RenderingCancelledException/i.test(msg)) {
          setRenderError(msg)
        }
      } finally {
        if (!cancelled) setRendering(false)
      }
    }

    void renderPdf()

    return () => {
      cancelled = true
      for (const task of activeRenderTasks) {
        try {
          task.cancel()
        } catch {
          // ignore already finished render tasks
        }
      }
      if (loadingTaskDestroy) {
        void loadingTaskDestroy().catch(() => {})
      }
    }
  }, [pdfBlob, zoom])

  const showOverlay = loading || rendering

  return (
    <div
      style={{
        position: 'relative',
        flex: 1,
        minHeight,
        display: 'flex',
        flexDirection: 'column',
        border: '1px solid var(--border)',
        borderRadius: 8,
        background: 'var(--bg)',
        overflow: 'hidden',
      }}
    >
      {showOverlay && (
        <div
          aria-live="polite"
          style={{
            position: 'absolute',
            top: 10,
            right: 12,
            zIndex: 10,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '4px 10px',
            borderRadius: 999,
            background: 'var(--surface)',
            border: '1px solid var(--border2)',
            boxShadow: '0 2px 8px rgba(0,0,0,0.12)',
            fontSize: 11.5,
            fontWeight: 700,
            color: 'var(--primary)',
          }}
        >
          <Loader2 size={13} className="animate-spin" />
          Actualisation…
        </div>
      )}

      {renderError && (
        <div
          style={{
            margin: 12,
            padding: '10px 12px',
            borderRadius: 8,
            border: '1px solid var(--danger, #dc2626)',
            background: 'var(--surface)',
            color: 'var(--danger, #dc2626)',
            fontSize: 12,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <AlertCircle size={15} />
          <span>Erreur d&apos;affichage PDF : {renderError}</span>
        </div>
      )}

      <div
        ref={scrollContainerRef}
        style={{
          flex: 1,
          overflow: 'auto',
          padding: 14,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
        }}
      >
        <div
          ref={pagesHostRef}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 14,
            opacity: showOverlay && hasRenderedPages ? 0.88 : 1,
            transition: 'opacity 140ms ease',
          }}
        />

        {!pdfBlob && !loading && !renderError && (
          <div
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text3)',
              fontSize: 12.5,
              textAlign: 'center',
              padding: 24,
            }}
          >
            {emptyMessage}
          </div>
        )}
      </div>
    </div>
  )
}
