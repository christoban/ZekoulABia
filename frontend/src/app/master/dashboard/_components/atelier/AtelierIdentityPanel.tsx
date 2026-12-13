'use client'

import { Save, AlertTriangle, CheckCircle2, Upload } from 'lucide-react'
import type { AtelierIdentityKitDto } from '../../_api/bulletinAtelier'

export type AtelierAssetKind =
  | 'logo'
  | 'coatOfArms'
  | 'stamp'
  | 'principalSignature'
  | 'censorSignature'

const ASSET_SLOTS: Array<{
  key: AtelierAssetKind
  label: string
  field: keyof AtelierIdentityKitDto
}> = [
  { key: 'logo', label: 'Logo établissement', field: 'logoAssetKey' },
  { key: 'coatOfArms', label: 'Armoiries (optionnel)', field: 'coatOfArmsAssetKey' },
  { key: 'stamp', label: 'Cachet officiel PNG', field: 'stampAssetKey' },
  { key: 'principalSignature', label: 'Signature Chef étab. PNG', field: 'principalSignatureAssetKey' },
  { key: 'censorSignature', label: 'Signature Censeur PNG', field: 'censorSignatureAssetKey' },
]

const TEXT_FIELDS: ReadonlyArray<readonly [string, keyof AtelierIdentityKitDto]> = [
  ['Délégation Régionale FR', 'regionalDelegationFr'],
  ['Regional Delegation EN', 'regionalDelegationEn'],
  ['Délégation Dép. FR', 'departmentalDelegationFr'],
  ['Departmental Del. EN', 'departmentalDelegationEn'],
  ['Devise FR', 'mottoFr'],
  ['Motto EN', 'mottoEn'],
  ['Ville', 'city'],
  ['Boîte postale (BP)', 'poBox'],
  ['Téléphone', 'phone'],
  ['N° Autorisation', 'authorizationNumber'],
]

interface Props {
  canEdit: boolean
  busy: boolean
  kitForm: Partial<AtelierIdentityKitDto>
  savedKit: AtelierIdentityKitDto | null
  localAssetThumbs: Partial<Record<AtelierAssetKind, string>>
  draftInkSaver: boolean
  draftShowCensorSignature: boolean
  onChangeKit: (patch: Partial<AtelierIdentityKitDto>) => void
  onUploadAsset: (kind: AtelierAssetKind, file: File) => void
  onSaveIdentity: () => Promise<void>
}

function normalizeHexForPicker(raw: string | null | undefined): string {
  if (raw && /^#[0-9a-fA-F]{6}$/.test(raw.trim())) return raw.trim()
  return '#1e3a5f'
}

export default function AtelierIdentityPanel({
  canEdit,
  busy,
  kitForm,
  savedKit,
  localAssetThumbs,
  draftInkSaver,
  draftShowCensorSignature,
  onChangeKit,
  onUploadAsset,
  onSaveIdentity,
}: Props) {
  const hasCoatOfArms = Boolean(savedKit?.coatOfArmsAssetKey || kitForm.coatOfArmsAssetKey)
  const hasCensorSignature = Boolean(savedKit?.censorSignatureAssetKey || kitForm.censorSignatureAssetKey)

  return (
    <div style={cardBox}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        {TEXT_FIELDS.map(([lbl, field]) => (
          <div key={field}>
            <span style={lblSm}>{lbl}</span>
            <input
              type="text"
              disabled={!canEdit}
              value={String(kitForm[field] ?? '')}
              onChange={(e) => onChangeKit({ [field]: e.target.value })}
              style={inpSm}
            />
          </div>
        ))}

        <div>
          <span style={lblSm}>Couleur accent (#hex)</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <input
              type="color"
              aria-label="Choisir la couleur d'accent"
              disabled={!canEdit}
              value={normalizeHexForPicker(kitForm.accentColor)}
              onChange={(e) => onChangeKit({ accentColor: e.target.value })}
              style={{
                width: 34,
                height: 30,
                padding: 2,
                borderRadius: 6,
                border: '1px solid var(--border2)',
                background: 'var(--bg)',
                cursor: canEdit ? 'pointer' : 'not-allowed',
              }}
            />
            <input
              type="text"
              disabled={!canEdit}
              placeholder="#1e3a5f"
              value={String(kitForm.accentColor ?? '')}
              onChange={(e) => onChangeKit({ accentColor: e.target.value })}
              style={{ ...inpSm, flex: 1 }}
            />
          </div>
        </div>

        <div>
          <span style={lblSm}>Année création</span>
          <input
            type="number"
            disabled={!canEdit}
            value={kitForm.foundingYear ?? ''}
            onChange={(e) => onChangeKit({ foundingYear: e.target.value ? Number(e.target.value) : null })}
            style={inpSm}
          />
        </div>
      </div>

      {draftInkSaver && (
        <div style={hintAmber}>
          <AlertTriangle size={13} style={{ flexShrink: 0 }} />
          <span>
            Mode économique actif dans « Modèle &amp; Versions » : les aplats sombres utilisant la couleur d&apos;accent sont remplacés par un fond clair.
          </span>
        </div>
      )}

      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 700, color: 'var(--text)', cursor: 'pointer' }}>
        <input
          type="checkbox"
          disabled={!canEdit}
          checked={Boolean(kitForm.useCoatOfArms)}
          onChange={(e) => onChangeKit({ useCoatOfArms: e.target.checked })}
        />
        Afficher les armoiries officielles sur l&apos;en-tête
      </label>

      {Boolean(kitForm.useCoatOfArms) && !hasCoatOfArms && (
        <div style={hintAmber}>
          <AlertTriangle size={13} style={{ flexShrink: 0 }} />
          <span>Aucune image d&apos;armoiries importée : chargez le fichier « Armoiries » ci-dessous pour les voir apparaître.</span>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
        {ASSET_SLOTS.map((slot) => {
          const hasAsset = Boolean(savedKit?.[slot.field] || kitForm[slot.field])
          const thumb = localAssetThumbs[slot.key]
          return (
            <label
              key={slot.key}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 6,
                padding: '6px 8px',
                borderRadius: 7,
                border: `1px solid ${hasAsset ? 'var(--primary)' : 'var(--border)'}`,
                background: 'var(--bg)',
                fontSize: 11,
                cursor: canEdit ? 'pointer' : 'not-allowed',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                {thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={thumb}
                    alt={slot.label}
                    style={{ width: 20, height: 20, objectFit: 'contain', borderRadius: 3, background: '#fff', flexShrink: 0 }}
                  />
                ) : hasAsset ? (
                  <CheckCircle2 size={13} style={{ color: 'var(--success, #16a34a)', flexShrink: 0 }} />
                ) : null}
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text)' }}>
                  {slot.label}
                </span>
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg"
                disabled={!canEdit || busy}
                style={{ display: 'none' }}
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) onUploadAsset(slot.key, f)
                  e.target.value = ''
                }}
              />
              <span style={{ color: 'var(--primary)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 3, flexShrink: 0 }}>
                <Upload size={11} /> {hasAsset ? 'Changer' : 'Importer'}
              </span>
            </label>
          )
        })}
      </div>

      {hasCensorSignature && !draftShowCensorSignature && (
        <div style={hintInfo}>
          Signature Censeur enregistrée : activez « Inclure le cadre Signature du Censeur » dans « Modèle &amp; Versions » pour l&apos;afficher sur ce modèle.
        </div>
      )}

      {canEdit && (
        <button type="button" disabled={busy} onClick={onSaveIdentity} style={primBtn}>
          <Save size={13} /> Enregistrer le Kit d&apos;identité
        </button>
      )}
    </div>
  )
}

const cardBox: React.CSSProperties = {
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 10,
  padding: 12,
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
}
const lblSm: React.CSSProperties = {
  fontSize: 11,
  fontWeight: 700,
  color: 'var(--text3)',
  display: 'block',
  marginBottom: 2,
}
const inpSm: React.CSSProperties = {
  width: '100%',
  padding: '5.5px 8px',
  borderRadius: 7,
  border: '1px solid var(--border2)',
  background: 'var(--bg)',
  color: 'var(--text)',
  fontSize: 12,
  fontFamily: 'inherit',
  boxSizing: 'border-box',
}
const primBtn: React.CSSProperties = {
  padding: '7px 12px',
  borderRadius: 8,
  border: 'none',
  background: 'var(--primary)',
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
const hintAmber: React.CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: 6,
  padding: '6px 8px',
  borderRadius: 7,
  border: '1px solid var(--warning, #d97706)',
  background: 'var(--bg)',
  color: 'var(--warning, #b45309)',
  fontSize: 11,
  lineHeight: 1.35,
}
const hintInfo: React.CSSProperties = {
  padding: '6px 8px',
  borderRadius: 7,
  border: '1px solid var(--border2)',
  background: 'var(--bg)',
  color: 'var(--text2)',
  fontSize: 11,
  lineHeight: 1.35,
}

