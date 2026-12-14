'use client'

import { useEffect, useState } from 'react'
import { ExternalLink, FileText, Loader2, X, ZoomIn, ZoomOut } from 'lucide-react'
import { fetchApi } from '@/lib/fetchApi'
import PdfCanvasViewer from './PdfCanvasViewer'

export interface BulletinSessionPreviewTarget {
  classId: string
  className: string
  academicPeriodId: string
  periodName: string
}

interface ReportCardSummary {
  id: string
  generalAverage?: number | null
  rank?: number | null
  student?: { firstName: string; lastName: string }
}

interface Props {
  target: BulletinSessionPreviewTarget | null
  onClose: () => void
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void
}

export default function BulletinSessionPreviewModal({ target, onClose, onToast }: Props) {
  const [cards, setCards] = useState<ReportCardSummary[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [loadingList, setLoadingList] = useState(false)
  const [loadingPdf, setLoadingPdf] = useState(false)
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null)
  const [zoom, setZoom] = useState(100)

  useEffect(() => {
    if (!target) {
      setCards([])
      setSelectedId('')
      setPdfBlob(null)
      return
    }

    let active = true
    setLoadingList(true)
    setPdfBlob(null)
    fetchApi(
      `/api/v2/report-cards?classId=${encodeURIComponent(target.classId)}&academicPeriodId=${encodeURIComponent(target.academicPeriodId)}&limit=50`,
      { credentials: 'include' },
    )
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Impossible de charger les bulletins de cette classe'))))
      .then((data) => {
        if (!active) return
        const list: ReportCardSummary[] = data.reportCards ?? data.data ?? []
        setCards(list)
        setSelectedId(list[0]?.id ?? '')
      })
      .catch((err) => {
        if (active) onToast(err instanceof Error ? err.message : 'Erreur chargement bulletins', 'error')
      })
      .finally(() => {
        if (active) setLoadingList(false)
      })

    return () => { active = false }
  }, [target, onToast])

  useEffect(() => {
    if (!target || !selectedId) {
      setPdfBlob(null)
      return
    }
    const controller = new AbortController()
    setLoadingPdf(true)
    fetch(`/api/v2/report-cards/${encodeURIComponent(selectedId)}/pdf`, {
      credentials: 'include',
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('Aperçu PDF indisponible pour ce bulletin')
        return res.blob()
      })
      .then((blob) => {
        if (!controller.signal.aborted) setPdfBlob(blob)
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          onToast(err instanceof Error ? err.message : 'Erreur aperçu PDF', 'error')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingPdf(false)
      })

    return () => controller.abort()
  }, [target, selectedId, onToast])

  if (!target) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Aperçu des bulletins — ${target.className}`}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2100,
        background: 'rgba(15, 23, 42, 0.58)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: 'min(920px, 96vw)',
          height: 'min(86vh, 840px)',
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 12,
          padding: 14,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          boxShadow: '0 20px 50px rgba(0,0,0,0.28)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 14, fontWeight: 800, color: 'var(--text)' }}>
            <FileText size={16} /> Aperçu PDF avant validation — {target.className} ({target.periodName})
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer l'aperçu" style={iconBtn}>
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          {loadingList ? (
            <span style={{ fontSize: 12, color: 'var(--text3)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Loader2 size={13} className="animate-spin" /> Chargement des bulletins générés…
            </span>
          ) : cards.length === 0 ? (
            <span style={{ fontSize: 12, color: 'var(--text3)' }}>
              Aucun bulletin individuel trouvé pour cette classe et cette période.
            </span>
          ) : (
            <select
              aria-label="Choisir un élève à prévisualiser"
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              style={{
                padding: '5.5px 9px',
                borderRadius: 7,
                border: '1px solid var(--border2)',
                background: 'var(--bg)',
                color: 'var(--text)',
                fontSize: 12,
                fontWeight: 700,
                fontFamily: 'inherit',
                minWidth: 220,
              }}
            >
              {cards.map((c) => {
                const name = c.student ? `${c.student.firstName} ${c.student.lastName}` : 'Élève'
                const avg = c.generalAverage != null ? ` — ${c.generalAverage.toFixed(2)}/20` : ''
                return (
                  <option key={c.id} value={c.id}>
                    {name}{avg}
                  </option>
                )
              })}
            </select>
          )}

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <button type="button" onClick={() => setZoom((z) => Math.max(60, z - 15))} style={iconBtn} title="Zoom arrière">
              <ZoomOut size={13} />
            </button>
            <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text2)', minWidth: 38, textAlign: 'center' }}>{zoom}%</span>
            <button type="button" onClick={() => setZoom((z) => Math.min(180, z + 15))} style={iconBtn} title="Zoom avant">
              <ZoomIn size={13} />
            </button>
            {selectedId && (
              <button
                type="button"
                onClick={() => window.open(`/api/v2/report-cards/${encodeURIComponent(selectedId)}/pdf`, '_blank')}
                style={{ ...iconBtn, padding: '4px 9px', fontSize: 11.5, fontWeight: 700, gap: 4 }}
              >
                <ExternalLink size={12} /> Ouvrir PDF
              </button>
            )}
          </div>
        </div>

        <PdfCanvasViewer
          pdfBlob={pdfBlob}
          loading={loadingList || loadingPdf}
          zoom={zoom}
          minHeight={360}
          emptyMessage="Sélectionnez un élève ci-dessus pour inspecter son bulletin avant validation."
        />
      </div>
    </div>
  )
}

const iconBtn: React.CSSProperties = {
  padding: '5px 7px',
  borderRadius: 7,
  border: '1px solid var(--border2)',
  background: 'var(--bg)',
  color: 'var(--text2)',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontFamily: 'inherit',
}

