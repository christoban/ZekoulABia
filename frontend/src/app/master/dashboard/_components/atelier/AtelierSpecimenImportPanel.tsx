'use client'

import { useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react'
import type { AtelierAiProposalDto } from '../../_api/bulletinAtelier'
import type { PreparedBulletinSpecimen } from '@/features/bulletins/specimenClientPrepare'

interface Props {
  canEdit: boolean
  specimenPreviewUrl: string | null
  preparedSpecimen: PreparedBulletinSpecimen | null
  hasStoredSpecimen: boolean
  preparingFile: boolean
  extractingAi: boolean
  aiProposal: AtelierAiProposalDto | null
  onSelectSpecimenFile: (file: File) => void
  onTriggerAiExtraction: () => void
  onApplyAiProposal: (proposal: AtelierAiProposalDto) => void
  onPurgeStoredSpecimen: () => void
}

function confidenceColor(score: number): string {
  if (score >= 80) return 'var(--success, #16a34a)'
  if (score >= 60) return 'var(--warning, #d97706)'
  return 'var(--danger, #dc2626)'
}

export default function AtelierSpecimenImportPanel({
  canEdit,
  specimenPreviewUrl,
  preparedSpecimen,
  hasStoredSpecimen,
  preparingFile,
  extractingAi,
  aiProposal,
  onSelectSpecimenFile,
  onTriggerAiExtraction,
  onApplyAiProposal,
  onPurgeStoredSpecimen,
}: Props) {
  const [confirmPurge, setConfirmPurge] = useState(false)
  const [dragOver, setDragOver] = useState(false)

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files?.[0]
    if (file) onSelectSpecimenFile(file)
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault()
        setDragOver(true)
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      style={{
        background: 'var(--surface)',
        border: `1.5px ${dragOver ? 'dashed var(--primary)' : 'solid var(--border)'}`,
        borderRadius: 10,
        padding: 12,
        display: 'flex',
        flexDirection: 'column',
        gap: 9,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--text)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Sparkles size={14} style={{ color: 'var(--primary)' }} /> Usine IA — Photo ou PDF du bulletin d&apos;école
        </span>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <label
            style={{
              fontSize: 11.5,
              fontWeight: 700,
              color: 'var(--primary)',
              cursor: preparingFile ? 'wait' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <FileUp size={13} /> {preparingFile ? 'Préparation…' : 'Charger Photo ou PDF'}
            <input
              type="file"
              accept="image/*,application/pdf,.pdf"
              disabled={preparingFile || extractingAi}
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) onSelectSpecimenFile(f)
                e.target.value = ''
              }}
            />
          </label>

          {canEdit && hasStoredSpecimen && !confirmPurge && (
            <button
              type="button"
              onClick={() => setConfirmPurge(true)}
              style={ghostDangerBtn}
              title="Supprimer le spécimen témoin archivé (confidentialité)"
            >
              <Trash2 size={12} /> Purger
            </button>
          )}
        </div>
      </div>

      {confirmPurge && (
        <div style={confirmBar}>
          <span>Supprimer définitivement la pièce témoin archivée pour cette école ?</span>
          <div style={{ display: 'inline-flex', gap: 6 }}>
            <button
              type="button"
              onClick={() => {
                setConfirmPurge(false)
                onPurgeStoredSpecimen()
              }}
              style={dangerSolidBtn}
            >
              Confirmer
            </button>
            <button type="button" onClick={() => setConfirmPurge(false)} style={cancelBtn}>
              Annuler
            </button>
          </div>
        </div>
      )}

      {!specimenPreviewUrl ? (
        <div style={{ fontSize: 11.5, color: 'var(--text3)', display: 'flex', alignItems: 'center', gap: 6 }}>
          <ImageIcon size={13} />
          Glissez ici une photo smartphone (JPG/PNG) ou un bulletin PDF numérique : l&apos;IA reproduit automatiquement les colonnes, couleurs, en-tête et pied de page.
        </div>
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', padding: '7px 9px', borderRadius: 8, background: 'var(--bg)', border: '1px solid var(--border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={specimenPreviewUrl}
              alt="Miniature spécimen"
              style={{ width: 38, height: 50, objectFit: 'cover', borderRadius: 4, border: '1px solid var(--border2)', flexShrink: 0 }}
            />
            <div style={{ fontSize: 11, color: 'var(--text2)', minWidth: 0 }}>
              <div style={{ fontWeight: 700, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {preparedSpecimen?.originalFileName ?? 'Spécimen archivé sur le serveur'}
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
                {preparedSpecimen?.isPdf && <span style={pillTag}>PDF → PNG 200 DPI</span>}
                {preparedSpecimen?.extractedPdfText && <span style={pillTag}>Texte vectoriel lu</span>}
                {preparedSpecimen?.dominantColorHex && (
                  <span style={{ ...pillTag, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <span style={{ width: 9, height: 9, borderRadius: 99, background: preparedSpecimen.dominantColorHex, display: 'inline-block' }} />
                    {preparedSpecimen.dominantColorHex}
                  </span>
                )}
              </div>
            </div>
          </div>

          {canEdit && preparedSpecimen && (
            <button
              type="button"
              disabled={extractingAi || preparingFile}
              onClick={onTriggerAiExtraction}
              style={aiBtn}
            >
              {extractingAi ? (
                <>
                  <Loader2 size={13} className="animate-spin" /> Analyse IA en cours…
                </>
              ) : (
                <>
                  <Wand2 size={13} /> Analyser &amp; Reproduire avec l&apos;IA
                </>
              )}
            </button>
          )}
        </div>
      )}

      {aiProposal && (
        <div style={{ padding: '9px 10px', borderRadius: 8, background: 'var(--bg)', border: '1px solid var(--primary)', display: 'flex', flexDirection: 'column', gap: 7 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--text)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <CheckCircle2 size={13} style={{ color: confidenceColor(aiProposal.confidence.overall) }} />
              Proposition IA : {aiProposal.suggestedName}
            </span>
            <span style={{ fontSize: 10.5, fontWeight: 800, color: confidenceColor(aiProposal.confidence.overall) }}>
              Confiance {aiProposal.confidence.overall}% · {aiProposal.source}
            </span>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, fontSize: 10.5 }}>
            <span style={pillTag}>Base : {aiProposal.baseSpecId}</span>
            <span style={pillTag}>Langue : {aiProposal.language}</span>
            <span style={pillTag}>Groupes : {aiProposal.defaultGroupingScheme}</span>
            {aiProposal.columns && <span style={pillTag}>{aiProposal.columns.length} colonnes détectées</span>}
            {aiProposal.footerGridColumns && <span style={pillTag}>Pied {aiProposal.footerGridColumns.length} col.</span>}
            <span style={pillTag}>En-tête {aiProposal.confidence.header}%</span>
            <span style={pillTag}>Tableau {aiProposal.confidence.table}%</span>
            <span style={pillTag}>Pied {aiProposal.confidence.footer}%</span>
          </div>

          {aiProposal.warnings.length > 0 && (
            <div style={{ fontSize: 11, color: 'var(--warning, #b45309)', display: 'flex', flexDirection: 'column', gap: 2 }}>
              {aiProposal.warnings.map((w, idx) => (
                <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: 5 }}>
                  <AlertTriangle size={12} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {canEdit && (
            <button type="button" onClick={() => onApplyAiProposal(aiProposal)} style={applyBtn}>
              <Sparkles size={13} /> Appliquer la proposition IA au brouillon (aperçu en direct)
            </button>
          )}
        </div>
      )}
    </div>
  )
}

const pillTag: React.CSSProperties = {
  padding: '2px 6px',
  borderRadius: 5,
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  color: 'var(--text2)',
  fontWeight: 600,
}
const aiBtn: React.CSSProperties = {
  padding: '7px 11px',
  borderRadius: 8,
  border: 'none',
  background: 'var(--primary)',
  color: '#fff',
  fontSize: 11.5,
  fontWeight: 700,
  cursor: 'pointer',
  fontFamily: 'inherit',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 5,
}
const applyBtn: React.CSSProperties = {
  padding: '7px 12px',
  borderRadius: 8,
  border: 'none',
  background: 'var(--success, #16a34a)',
  color: '#fff',
  fontSize: 12,
  fontWeight: 700,
  cursor: 'pointer',
  fontFamily: 'inherit',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6,
}
const ghostDangerBtn: React.CSSProperties = {
  background: 'transparent',
  border: '1px solid var(--border)',
  borderRadius: 6,
  padding: '3px 7px',
  color: 'var(--danger, #dc2626)',
  fontSize: 11,
  fontWeight: 700,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  fontFamily: 'inherit',
}
const confirmBar: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: 8,
  flexWrap: 'wrap',
  padding: '6px 9px',
  borderRadius: 7,
  border: '1px solid var(--danger, #dc2626)',
  background: 'var(--bg)',
  fontSize: 11,
  color: 'var(--text)',
}
const dangerSolidBtn: React.CSSProperties = {
  padding: '4px 9px',
  borderRadius: 6,
  border: 'none',
  background: 'var(--danger, #dc2626)',
  color: '#fff',
  fontSize: 11,
  fontWeight: 700,
  cursor: 'pointer',
  fontFamily: 'inherit',
}
const cancelBtn: React.CSSProperties = {
  padding: '4px 9px',
  borderRadius: 6,
  border: '1px solid var(--border2)',
  background: 'var(--surface)',
  color: 'var(--text2)',
  fontSize: 11,
  fontWeight: 700,
  cursor: 'pointer',
  fontFamily: 'inherit',
}

