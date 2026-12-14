'use client'

import { useState } from 'react'
import { Columns2, Eye, SlidersHorizontal } from 'lucide-react'
import PdfCanvasViewer from '@/features/bulletins/PdfCanvasViewer'

export type ComparatorViewMode = 'pdf' | 'side-by-side' | 'curtain'

interface Props {
  specimenPreviewUrl: string | null
  pdfBlob: Blob | null
  loading: boolean
  zoom: number
  onPageCountChange: (count: number) => void
}

export default function AtelierComparatorViewport({
  specimenPreviewUrl,
  pdfBlob,
  loading,
  zoom,
  onPageCountChange,
}: Props) {
  const [mode, setMode] = useState<ComparatorViewMode>('pdf')
  const [curtainPct, setCurtainPct] = useState(50)

  const effectiveMode: ComparatorViewMode = specimenPreviewUrl ? mode : 'pdf'

  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
      {specimenPreviewUrl && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'inline-flex', gap: 4 }}>
            {([
              { id: 'pdf', label: 'PDF ZekoulABia', icon: Eye },
              { id: 'side-by-side', label: 'Côte-à-côte', icon: Columns2 },
              { id: 'curtain', label: 'Rideau avant/après', icon: SlidersHorizontal },
            ] as const).map((item) => {
              const Icon = item.icon
              const active = effectiveMode === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMode(item.id)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '4px 8px',
                    borderRadius: 6,
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                    border: '1px solid var(--border2)',
                    background: active ? 'var(--primary)' : 'var(--bg)',
                    color: active ? '#fff' : 'var(--text2)',
                  }}
                >
                  <Icon size={12} /> {item.label}
                </button>
              )
            })}
          </div>

          {effectiveMode === 'curtain' && (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text2)', fontWeight: 700 }}>
              <span>Spécimen {curtainPct}%</span>
              <input
                type="range"
                min={0}
                max={100}
                value={curtainPct}
                onChange={(e) => setCurtainPct(Number(e.target.value))}
                style={{ width: 110 }}
              />
            </label>
          )}
        </div>
      )}

      {effectiveMode === 'pdf' && (
        <PdfCanvasViewer
          pdfBlob={pdfBlob}
          loading={loading}
          zoom={zoom}
          minHeight={440}
          onPageCountChange={onPageCountChange}
          emptyMessage="L'aperçu PDF se génère automatiquement dès qu'une école est sélectionnée."
        />
      )}

      {effectiveMode === 'side-by-side' && specimenPreviewUrl && (
        <div
          style={{
            flex: 1,
            minHeight: 440,
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 8,
            overflow: 'hidden',
          }}
        >
          <div style={paneBox}>
            <div style={paneHeader}>Spécimen d&apos;origine</div>
            <div style={{ flex: 1, overflow: 'auto', padding: 8, display: 'flex', justifyContent: 'center', alignItems: 'flex-start' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={specimenPreviewUrl}
                alt="Spécimen bulletin établissement"
                style={{ width: `${zoom}%`, maxWidth: 'none', borderRadius: 4, boxShadow: '0 2px 8px rgba(0,0,0,0.12)' }}
              />
            </div>
          </div>

          <div style={paneBox}>
            <div style={paneHeader}>Modèle ZekoulABia (live)</div>
            <PdfCanvasViewer
              pdfBlob={pdfBlob}
              loading={loading}
              zoom={zoom}
              minHeight={390}
              onPageCountChange={onPageCountChange}
            />
          </div>
        </div>
      )}

      {effectiveMode === 'curtain' && specimenPreviewUrl && (
        <div
          style={{
            position: 'relative',
            flex: 1,
            minHeight: 440,
            border: '1px solid var(--border)',
            borderRadius: 8,
            overflow: 'hidden',
            background: 'var(--bg)',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <PdfCanvasViewer
            pdfBlob={pdfBlob}
            loading={loading}
            zoom={zoom}
            minHeight={430}
            onPageCountChange={onPageCountChange}
          />
          <div
            style={{
              position: 'absolute',
              inset: 0,
              pointerEvents: 'none',
              clipPath: `inset(0 ${100 - curtainPct}% 0 0)`,
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'flex-start',
              padding: 14,
              background: 'rgba(15, 23, 42, 0.04)',
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={specimenPreviewUrl}
              alt="Superposition spécimen"
              style={{
                width: `${zoom}%`,
                maxWidth: 'calc(100% - 28px)',
                borderRadius: 4,
                opacity: 0.94,
              }}
            />
          </div>
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: `${curtainPct}%`,
              width: 2,
              background: 'var(--primary)',
              pointerEvents: 'none',
              boxShadow: '0 0 6px rgba(0,0,0,0.25)',
            }}
          />
        </div>
      )}
    </div>
  )
}

const paneBox: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  border: '1px solid var(--border)',
  borderRadius: 8,
  background: 'var(--bg)',
  overflow: 'hidden',
  minHeight: 0,
}

const paneHeader: React.CSSProperties = {
  padding: '4px 8px',
  fontSize: 10.5,
  fontWeight: 800,
  color: 'var(--text2)',
  background: 'var(--surface)',
  borderBottom: '1px solid var(--border)',
  textAlign: 'center',
}

