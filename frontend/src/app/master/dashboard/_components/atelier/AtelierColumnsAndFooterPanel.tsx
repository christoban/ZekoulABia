'use client'

import { useState } from 'react'
import { ArrowDown, ArrowUp, Columns3, LayoutGrid, Plus, RotateCcw, Trash2 } from 'lucide-react'
import type {
  AtelierColumnDto,
  AtelierFooterColumnDto,
  AtelierFooterContentKey,
} from '../../_api/bulletinAtelier'

const AVAILABLE_COLUMN_CATALOG: ReadonlyArray<{
  key: string
  labelFr: string
  labelEn: string
  defaultRatio: number
  defaultAlign?: 'left' | 'center' | 'right'
}> = [
  { key: 'subjectName', labelFr: 'Matières', labelEn: 'Subjects', defaultRatio: 24, defaultAlign: 'left' },
  { key: 'competenceLabel', labelFr: 'Compétences visées', labelEn: 'Target Competences', defaultRatio: 18, defaultAlign: 'left' },
  { key: 'seq1Score', labelFr: 'Seq 1', labelEn: 'Seq 1', defaultRatio: 7 },
  { key: 'seq2Score', labelFr: 'Seq 2', labelEn: 'Seq 2', defaultRatio: 7 },
  { key: 'seq3Score', labelFr: 'Seq 3', labelEn: 'Seq 3', defaultRatio: 7 },
  { key: 'seq4Score', labelFr: 'Seq 4', labelEn: 'Seq 4', defaultRatio: 7 },
  { key: 'seq5Score', labelFr: 'Seq 5', labelEn: 'Seq 5', defaultRatio: 7 },
  { key: 'seq6Score', labelFr: 'Seq 6', labelEn: 'Seq 6', defaultRatio: 7 },
  { key: 'trim1Average', labelFr: 'Trim 1', labelEn: 'Term 1', defaultRatio: 8 },
  { key: 'trim2Average', labelFr: 'Trim 2', labelEn: 'Term 2', defaultRatio: 8 },
  { key: 'trim3Average', labelFr: 'Trim 3', labelEn: 'Term 3', defaultRatio: 8 },
  { key: 'classTestScore', labelFr: 'Devoir', labelEn: 'Class Test', defaultRatio: 8 },
  { key: 'terminalExamScore', labelFr: 'Composition', labelEn: 'Exam', defaultRatio: 8 },
  { key: 'rawMark', labelFr: 'Note brute', labelEn: 'Mark', defaultRatio: 8 },
  { key: 'maxMark', labelFr: 'Sur', labelEn: 'On', defaultRatio: 6 },
  { key: 'subjectAverage', labelFr: 'Moy /20', labelEn: 'Avg /20', defaultRatio: 8 },
  { key: 'coefficient', labelFr: 'Coef', labelEn: 'Coef', defaultRatio: 6 },
  { key: 'weightedScore', labelFr: 'N × C', labelEn: 'Total', defaultRatio: 9 },
  { key: 'subjectRank', labelFr: 'Rang', labelEn: 'Rank', defaultRatio: 7 },
  { key: 'cote', labelFr: 'Cote', labelEn: 'Grade', defaultRatio: 7 },
  { key: 'classSubjectAverage', labelFr: 'Moy. Cl.', labelEn: 'Class Avg', defaultRatio: 8 },
  { key: 'competenceLevel', labelFr: 'Niveau APC', labelEn: 'Level', defaultRatio: 11, defaultAlign: 'left' },
  { key: 'teacherComment', labelFr: 'Appréciations', labelEn: 'Remarks', defaultRatio: 16, defaultAlign: 'left' },
  { key: 'teacherName', labelFr: 'Enseignant', labelEn: 'Teacher', defaultRatio: 12, defaultAlign: 'left' },
  { key: 'teacherVisa', labelFr: 'Visa', labelEn: 'Sign.', defaultRatio: 7 },
  { key: 'learningUnit', labelFr: 'Unité', labelEn: 'Unit', defaultRatio: 12, defaultAlign: 'left' },
  { key: 'theoreticalScore', labelFr: 'Théorie', labelEn: 'Theory', defaultRatio: 7 },
  { key: 'practicalScore', labelFr: 'Pratique', labelEn: 'Practice', defaultRatio: 7 },
  { key: 'oralScore', labelFr: 'Oral', labelEn: 'Oral', defaultRatio: 7 },
  { key: 'selfDevelopmentScore', labelFr: 'Savoir-être', labelEn: 'Attitude', defaultRatio: 7 },
]

const FOOTER_CONTENT_OPTIONS: ReadonlyArray<{ key: AtelierFooterContentKey; label: string; titleFr: string; titleEn: string }> = [
  { key: 'conduct', label: 'Assiduité & Conduite', titleFr: 'CONDUITE & ASSIDUITÉ', titleEn: 'CONDUCT & ATTENDANCE' },
  { key: 'studentSummary', label: 'Bilan de l’élève', titleFr: 'RÉSULTATS DE L’ÉLÈVE', titleEn: 'STUDENT SUMMARY' },
  { key: 'classProfile', label: 'Profil de la classe', titleFr: 'PROFIL DE LA CLASSE', titleEn: 'CLASS PROFILE' },
  { key: 'councilDecision', label: 'Décisions du Conseil', titleFr: 'DÉCISIONS DU CONSEIL', titleEn: 'COUNCIL DECISIONS' },
  { key: 'observations', label: 'Observations', titleFr: 'OBSERVATIONS', titleEn: 'REMARKS' },
  { key: 'signatures', label: 'Cachet & Chef d’établissement', titleFr: 'VISA DU CHEF D’ÉTABLISSEMENT', titleEn: 'PRINCIPAL SIGNATURE' },
]

interface Props {
  canEdit: boolean
  columns: AtelierColumnDto[]
  footerGridColumns: AtelierFooterColumnDto[] | null
  onChangeColumns: (next: AtelierColumnDto[]) => void
  onResetColumns: () => void
  onChangeFooterGrid: (next: AtelierFooterColumnDto[] | null) => void
}

export default function AtelierColumnsAndFooterPanel({
  canEdit,
  columns,
  footerGridColumns,
  onChangeColumns,
  onResetColumns,
  onChangeFooterGrid,
}: Props) {
  const [addKey, setAddKey] = useState('classSubjectAverage')

  const moveColumn = (idx: number, dir: -1 | 1) => {
    const target = idx + dir
    if (target < 0 || target >= columns.length) return
    const next = [...columns]
    const [item] = next.splice(idx, 1)
    next.splice(target, 0, item!)
    onChangeColumns(next)
  }

  const updateColumn = (idx: number, patch: Partial<AtelierColumnDto>) => {
    onChangeColumns(columns.map((c, i) => (i === idx ? { ...c, ...patch } : c)))
  }

  const removeColumn = (idx: number) => {
    if (columns.length <= 2) return
    onChangeColumns(columns.filter((_, i) => i !== idx))
  }

  const handleAddColumn = () => {
    const meta = AVAILABLE_COLUMN_CATALOG.find((c) => c.key === addKey)
    if (!meta) return
    onChangeColumns([
      ...columns,
      {
        key: meta.key,
        labelFr: meta.labelFr,
        labelEn: meta.labelEn,
        ratio: meta.defaultRatio,
        align: meta.defaultAlign ?? 'center',
      },
    ])
  }

  const footerMode = footerGridColumns ? (footerGridColumns.length === 2 ? '2col' : '3col') : 'default'

  const handleFooterModeChange = (mode: 'default' | '2col' | '3col') => {
    if (mode === 'default') {
      onChangeFooterGrid(null)
      return
    }
    if (mode === '2col') {
      onChangeFooterGrid([
        { content: 'conduct', titleFr: 'CONDUITE & ASSIDUITÉ', titleEn: 'CONDUCT & ATTENDANCE', widthRatio: 1 },
        { content: 'councilDecision', titleFr: 'RÉSULTATS & CONSEIL', titleEn: 'RESULTS & COUNCIL', widthRatio: 1 },
      ])
      return
    }
    onChangeFooterGrid([
      { content: 'conduct', titleFr: 'CONDUITE & ASSIDUITÉ', titleEn: 'CONDUCT & ATTENDANCE', widthRatio: 1 },
      { content: 'studentSummary', titleFr: 'BILAN & PROFIL CLASSE', titleEn: 'SUMMARY & CLASS', widthRatio: 1 },
      { content: 'signatures', titleFr: 'VISA DIRECTION', titleEn: 'PRINCIPAL SIGNATURE', widthRatio: 1 },
    ])
  }

  const updateFooterCol = (idx: number, patch: Partial<AtelierFooterColumnDto>) => {
    if (!footerGridColumns) return
    onChangeFooterGrid(footerGridColumns.map((c, i) => (i === idx ? { ...c, ...patch } : c)))
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Éditeur de colonnes du tableau */}
      <div style={cardStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span style={sectionTitle}>
            <Columns3 size={13} /> Colonnes du tableau ({columns.length})
          </span>
          {canEdit && (
            <button type="button" onClick={onResetColumns} style={miniBtn}>
              <RotateCcw size={11} /> Réinitialiser
            </button>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 5, maxHeight: 290, overflowY: 'auto', paddingRight: 2 }}>
          {columns.map((col, idx) => (
            <div
              key={`${col.key}-${idx}`}
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr 56px 1fr auto',
                gap: 5,
                alignItems: 'center',
                padding: '5px 7px',
                borderRadius: 7,
                border: '1px solid var(--border)',
                background: 'var(--bg)',
              }}
            >
              <input
                type="text"
                aria-label={`Libellé FR colonne ${col.key}`}
                disabled={!canEdit}
                value={col.labelFr}
                onChange={(e) => updateColumn(idx, { labelFr: e.target.value })}
                placeholder="Libellé FR"
                style={cellInput}
              />
              <input
                type="text"
                aria-label={`Libellé EN colonne ${col.key}`}
                disabled={!canEdit}
                value={col.labelEn}
                onChange={(e) => updateColumn(idx, { labelEn: e.target.value })}
                placeholder="Label EN"
                style={cellInput}
              />
              <input
                type="number"
                aria-label={`Largeur colonne ${col.key}`}
                disabled={!canEdit}
                min={3}
                max={60}
                value={col.ratio}
                onChange={(e) => updateColumn(idx, { ratio: Math.max(3, Number(e.target.value) || 8) })}
                title="Largeur relative (%)"
                style={cellInput}
              />
              <input
                type="text"
                aria-label={`Sur-en-tête colonne ${col.key}`}
                disabled={!canEdit}
                value={col.superGroup ?? ''}
                onChange={(e) => updateColumn(idx, { superGroup: e.target.value || undefined })}
                placeholder="Sur-en-tête (niv. 2)"
                title="Grouper plusieurs colonnes adjacentes sous un même sur-en-tête"
                style={cellInput}
              />
              {canEdit && (
                <div style={{ display: 'inline-flex', gap: 2 }}>
                  <button type="button" onClick={() => moveColumn(idx, -1)} disabled={idx === 0} style={iconBtn} title="Monter">
                    <ArrowUp size={11} />
                  </button>
                  <button type="button" onClick={() => moveColumn(idx, 1)} disabled={idx === columns.length - 1} style={iconBtn} title="Descendre">
                    <ArrowDown size={11} />
                  </button>
                  <button type="button" onClick={() => removeColumn(idx)} disabled={columns.length <= 2} style={{ ...iconBtn, color: '#dc2626' }} title="Retirer">
                    <Trash2 size={11} />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        {canEdit && (
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <select value={addKey} onChange={(e) => setAddKey(e.target.value)} style={{ ...cellInput, flex: 1 }}>
              {AVAILABLE_COLUMN_CATALOG.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.labelFr} ({c.key})
                </option>
              ))}
            </select>
            <button type="button" onClick={handleAddColumn} style={addBtn}>
              <Plus size={12} /> Ajouter colonne
            </button>
          </div>
        )}
      </div>

      {/* Grille de pied de page configurable (2 ou 3 colonnes) */}
      <div style={cardStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span style={sectionTitle}>
            <LayoutGrid size={13} /> Pied de page déclaratif (Grille 2 ou 3 colonnes)
          </span>
          <select
            aria-label="Mode pied de page"
            disabled={!canEdit}
            value={footerMode}
            onChange={(e) => handleFooterModeChange(e.target.value as 'default' | '2col' | '3col')}
            style={{ ...cellInput, width: 'auto' }}
          >
            <option value="default">Par défaut de la famille (v1)</option>
            <option value="2col">Grille 2 colonnes (v2)</option>
            <option value="3col">Grille 3 colonnes (v2)</option>
          </select>
        </div>

        {footerGridColumns && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {footerGridColumns.map((fc, idx) => (
              <div
                key={idx}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr 1fr',
                  gap: 6,
                  padding: '6px 8px',
                  borderRadius: 7,
                  border: '1px solid var(--border)',
                  background: 'var(--bg)',
                }}
              >
                <select
                  disabled={!canEdit}
                  value={fc.content}
                  onChange={(e) => {
                    const nextKey = e.target.value as AtelierFooterContentKey
                    const meta = FOOTER_CONTENT_OPTIONS.find((o) => o.key === nextKey)
                    updateFooterCol(idx, {
                      content: nextKey,
                      titleFr: meta?.titleFr ?? fc.titleFr,
                      titleEn: meta?.titleEn ?? fc.titleEn,
                    })
                  }}
                  style={cellInput}
                >
                  {FOOTER_CONTENT_OPTIONS.map((o) => (
                    <option key={o.key} value={o.key}>{o.label}</option>
                  ))}
                </select>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={fc.titleFr}
                  onChange={(e) => updateFooterCol(idx, { titleFr: e.target.value })}
                  placeholder="Titre FR"
                  style={cellInput}
                />
                <input
                  type="text"
                  disabled={!canEdit}
                  value={fc.titleEn}
                  onChange={(e) => updateFooterCol(idx, { titleEn: e.target.value })}
                  placeholder="Title EN"
                  style={cellInput}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

const cardStyle: React.CSSProperties = {
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 10,
  padding: 12,
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
}
const sectionTitle: React.CSSProperties = {
  fontSize: 12.5,
  fontWeight: 800,
  color: 'var(--text)',
  display: 'flex',
  alignItems: 'center',
  gap: 6,
}
const cellInput: React.CSSProperties = {
  width: '100%',
  padding: '4.5px 6px',
  borderRadius: 6,
  border: '1px solid var(--border2)',
  background: 'var(--surface)',
  color: 'var(--text)',
  fontSize: 11,
  fontFamily: 'inherit',
  boxSizing: 'border-box',
}
const iconBtn: React.CSSProperties = {
  padding: 3,
  borderRadius: 5,
  border: '1px solid var(--border)',
  background: 'var(--surface)',
  color: 'var(--text2)',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
}
const miniBtn: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  padding: '3px 7px',
  borderRadius: 6,
  border: '1px solid var(--border2)',
  background: 'var(--bg)',
  color: 'var(--text2)',
  fontSize: 11,
  fontWeight: 700,
  cursor: 'pointer',
  fontFamily: 'inherit',
}
const addBtn: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  padding: '5px 9px',
  borderRadius: 7,
  border: 'none',
  background: 'var(--primary)',
  color: '#fff',
  fontSize: 11.5,
  fontWeight: 700,
  cursor: 'pointer',
  fontFamily: 'inherit',
  whiteSpace: 'nowrap',
}

