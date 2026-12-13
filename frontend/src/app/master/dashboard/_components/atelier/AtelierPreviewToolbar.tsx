'use client'

import { CheckCircle2, Download, Eye, Loader2, RefreshCw, ZoomIn, ZoomOut } from 'lucide-react'
import type { AtelierPreviewScenarioDto } from '../../_api/bulletinAtelier'

interface Props {
  selectedSpecId: string
  selectedSpecVersion: number
  previewLoading: boolean
  isDirty: boolean
  pageCount: number
  zoom: number
  pdfDownloadUrl: string | null
  scenario: AtelierPreviewScenarioDto
  onZoomChange: (nextZoom: number) => void
  onScenarioChange: (next: AtelierPreviewScenarioDto) => void
  onManualRefresh: () => void
}

export default function AtelierPreviewToolbar({
  selectedSpecId,
  selectedSpecVersion,
  previewLoading,
  isDirty,
  pageCount,
  zoom,
  pdfDownloadUrl,
  scenario,
  onZoomChange,
  onScenarioChange,
  onManualRefresh,
}: Props) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--text)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Eye size={14} /> Aperçu PDF en direct — {selectedSpecId} v{selectedSpecVersion}
          </span>
          {pageCount > 0 && (
            <span style={{ fontSize: 11, color: 'var(--text3)', fontWeight: 600 }}>
              ({pageCount} {pageCount > 1 ? 'pages' : 'page'})
            </span>
          )}
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: '2px 7px',
              borderRadius: 999,
              fontSize: 10.5,
              fontWeight: 700,
              border: '1px solid var(--border)',
              background: 'var(--bg)',
              color: previewLoading || isDirty ? 'var(--warning, #d97706)' : 'var(--success, #16a34a)',
            }}
          >
            {previewLoading ? (
              <>
                <Loader2 size={11} className="animate-spin" /> Actualisation…
              </>
            ) : isDirty ? (
              'Synchronisation…'
            ) : (
              <>
                <CheckCircle2 size={11} /> À jour
              </>
            )}
          </span>
        </div>

        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            title="Zoom arrière"
            onClick={() => onZoomChange(Math.max(60, zoom - 15))}
            style={iconBtn}
          >
            <ZoomOut size={13} />
          </button>
          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text2)', minWidth: 36, textAlign: 'center' }}>
            {zoom}%
          </span>
          <button
            type="button"
            title="Zoom avant"
            onClick={() => onZoomChange(Math.min(180, zoom + 15))}
            style={iconBtn}
          >
            <ZoomIn size={13} />
          </button>
          <button
            type="button"
            title="Forcer le rafraîchissement"
            disabled={previewLoading}
            onClick={onManualRefresh}
            style={iconBtn}
          >
            <RefreshCw size={13} className={previewLoading ? 'animate-spin' : ''} />
          </button>
          {pdfDownloadUrl && (
            <a
              href={pdfDownloadUrl}
              download={`apercu-${selectedSpecId}-v${selectedSpecVersion}.pdf`}
              style={{
                fontSize: 11.5,
                fontWeight: 700,
                color: 'var(--primary)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                textDecoration: 'none',
                padding: '4px 8px',
                borderRadius: 6,
                border: '1px solid var(--border)',
                background: 'var(--bg)',
              }}
            >
              <Download size={12} /> PDF
            </a>
          )}
        </div>
      </div>

      {/* Scénario d'aperçu fictif (Langue, Période, Profil élève) */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', padding: '6px 8px', borderRadius: 8, background: 'var(--bg)', border: '1px solid var(--border)' }}>
        <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--text3)' }}>Scénario :</span>
        <select
          aria-label="Langue d'aperçu"
          value={scenario.previewLanguage ?? ''}
          onChange={(e) =>
            onScenarioChange({
              ...scenario,
              previewLanguage: (e.target.value || undefined) as AtelierPreviewScenarioDto['previewLanguage'],
            })
          }
          style={miniSelect}
        >
          <option value="">Langue : Auto</option>
          <option value="fr">Aperçu FR</option>
          <option value="en">Aperçu EN</option>
        </select>

        <select
          aria-label="Période d'aperçu"
          value={scenario.periodKind ?? ''}
          onChange={(e) =>
            onScenarioChange({
              ...scenario,
              periodKind: (e.target.value || undefined) as AtelierPreviewScenarioDto['periodKind'],
            })
          }
          style={miniSelect}
        >
          <option value="">Période : Auto</option>
          <option value="SEQUENCE">Séquence</option>
          <option value="TRIMESTER">Trimestre</option>
          <option value="MONTHLY">Mensuel</option>
          <option value="ANNUAL">Annuel</option>
        </select>

        <select
          aria-label="Profil élève fictif"
          value={scenario.studentProfile ?? 'standard'}
          onChange={(e) =>
            onScenarioChange({
              ...scenario,
              studentProfile: e.target.value as AtelierPreviewScenarioDto['studentProfile'],
            })
          }
          style={miniSelect}
        >
          <option value="standard">Élève fictif : Admis (14,7/20)</option>
          <option value="struggling">Élève fictif : En difficulté (8,1/20)</option>
        </select>
      </div>
    </div>
  )
}

const iconBtn: React.CSSProperties = {
  padding: '4px 6px',
  borderRadius: 6,
  border: '1px solid var(--border)',
  background: 'var(--bg)',
  color: 'var(--text2)',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
}

const miniSelect: React.CSSProperties = {
  padding: '3.5px 7px',
  borderRadius: 6,
  border: '1px solid var(--border2)',
  background: 'var(--surface)',
  color: 'var(--text)',
  fontSize: 11,
  fontWeight: 600,
  fontFamily: 'inherit',
}

