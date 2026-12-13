'use client'

import { Palette, RotateCcw, Sliders } from 'lucide-react'
import type {
  AtelierDistinctionThresholdsDto,
  AtelierSignatureLabelsDto,
  AtelierThemeDto,
} from '../../_api/bulletinAtelier'

interface Props {
  canEdit: boolean
  draftInkSaver: boolean
  theme: AtelierThemeDto
  headerStyle: 'classic' | 'modern-band' | 'framed'
  logoPosition: 'center' | 'left' | 'sides'
  studentCardColumns: 1 | 2
  studentPhotoPosition: 'left' | 'right'
  autoFitOnePage: boolean
  signatureLabels: AtelierSignatureLabelsDto
  distinctionThresholds: AtelierDistinctionThresholdsDto
  onChangeTheme: (patch: Partial<AtelierThemeDto>) => void
  onResetTheme: () => void
  onChangeLayout: (patch: {
    headerStyle?: 'classic' | 'modern-band' | 'framed'
    logoPosition?: 'center' | 'left' | 'sides'
    studentCardColumns?: 1 | 2
    studentPhotoPosition?: 'left' | 'right'
    autoFitOnePage?: boolean
  }) => void
  onChangeSignatureLabels: (patch: Partial<AtelierSignatureLabelsDto>) => void
  onChangeThresholds: (patch: Partial<AtelierDistinctionThresholdsDto>) => void
}

const COLOR_FIELDS: ReadonlyArray<{
  key: keyof Pick<AtelierThemeDto, 'headerBg' | 'bannerBg' | 'subtotalBg' | 'zebraBg' | 'borderColor'>
  label: string
  fallback: string
}> = [
  { key: 'headerBg', label: 'En-tête tableau', fallback: '#1e293b' },
  { key: 'bannerBg', label: 'Bandeau période', fallback: '#1e3a5f' },
  { key: 'subtotalBg', label: 'Sous-totaux / Titres', fallback: '#e2e8f0' },
  { key: 'zebraBg', label: 'Zébrure lignes', fallback: '#f8fafc' },
  { key: 'borderColor', label: 'Bordures cadres', fallback: '#334155' },
]

function validHex(raw: string | undefined, fallback: string): string {
  return raw && /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : fallback
}

export default function AtelierDesignPanel(props: Props) {
  const failRedEnabled = Boolean(props.theme.failMarkColor)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Bloc 1 : Mise en page En-tête, Fiche élève & Typographie */}
      <div style={cardStyle}>
        <div style={sectionTitle}>
          <Sliders size={13} /> Mise en page, En-tête &amp; Typographie
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <div>
            <span style={labelStyle}>Police du bulletin</span>
            <select
              disabled={!props.canEdit}
              value={props.theme.fontFamily ?? 'sans'}
              onChange={(e) => props.onChangeTheme({ fontFamily: e.target.value as 'sans' | 'serif' })}
              style={inputStyle}
            >
              <option value="sans">Sans-Serif (Liberation Sans)</option>
              <option value="serif">Serif classique (Liberation Serif)</option>
            </select>
          </div>
          <div>
            <span style={labelStyle}>Densité verticale</span>
            <select
              disabled={!props.canEdit}
              value={props.theme.density ?? 'normal'}
              onChange={(e) => props.onChangeTheme({ density: e.target.value as 'normal' | 'compact' })}
              style={inputStyle}
            >
              <option value="normal">Normale</option>
              <option value="compact">Compacte (16–20 matières / 1 page)</option>
            </select>
          </div>
          <div>
            <span style={labelStyle}>Style d&apos;en-tête officiel</span>
            <select
              disabled={!props.canEdit}
              value={props.headerStyle}
              onChange={(e) => props.onChangeLayout({ headerStyle: e.target.value as Props['headerStyle'] })}
              style={inputStyle}
            >
              <option value="classic">Classique MINESEC / MINEDUB</option>
              <option value="modern-band">Bandeau supérieur coloré</option>
              <option value="framed">En-tête encadré</option>
            </select>
          </div>
          <div>
            <span style={labelStyle}>Position du logo</span>
            <select
              disabled={!props.canEdit}
              value={props.logoPosition}
              onChange={(e) => props.onChangeLayout({ logoPosition: e.target.value as Props['logoPosition'] })}
              style={inputStyle}
            >
              <option value="center">Centré entre FR / EN</option>
              <option value="left">Aligné à gauche</option>
              <option value="sides">Bilatéral (gauche &amp; droite)</option>
            </select>
          </div>
          <div>
            <span style={labelStyle}>Fiche élève</span>
            <select
              disabled={!props.canEdit}
              value={props.studentCardColumns}
              onChange={(e) => props.onChangeLayout({ studentCardColumns: Number(e.target.value) as 1 | 2 })}
              style={inputStyle}
            >
              <option value={1}>1 colonne (lignes horizontales)</option>
              <option value={2}>Grille 2 colonnes</option>
            </select>
          </div>
          <div>
            <span style={labelStyle}>Position photo élève</span>
            <select
              disabled={!props.canEdit}
              value={props.studentPhotoPosition}
              onChange={(e) => props.onChangeLayout({ studentPhotoPosition: e.target.value as 'left' | 'right' })}
              style={inputStyle}
            >
              <option value="right">À droite (standard)</option>
              <option value="left">À gauche</option>
            </select>
          </div>
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, color: 'var(--text2)', cursor: 'pointer' }}>
          <input
            type="checkbox"
            disabled={!props.canEdit}
            checked={props.autoFitOnePage}
            onChange={(e) => props.onChangeLayout({ autoFitOnePage: e.target.checked })}
          />
          Auto-ajustement 1 page A4 (réduit automatiquement les marges dès 14 matières)
        </label>
      </div>

      {/* Bloc 2 : Palette de couleurs */}
      <div style={cardStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={sectionTitle}><Palette size={13} /> Palette de couleurs du modèle</span>
          {props.canEdit && (
            <button type="button" onClick={props.onResetTheme} style={resetBtn}>
              <RotateCcw size={11} /> Couleurs par défaut
            </button>
          )}
        </div>
        {props.draftInkSaver && (
          <div style={{ fontSize: 11, color: 'var(--warning, #b45309)', padding: '5px 8px', borderRadius: 6, background: 'var(--bg)', border: '1px solid var(--warning, #d97706)' }}>
            Le mode économique est actif : désactivez-le dans « Modèle &amp; Versions » pour voir les couleurs ci-dessous en aperçu.
          </div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          {COLOR_FIELDS.map((cf) => (
            <div key={cf.key}>
              <span style={labelStyle}>{cf.label}</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <input
                  type="color"
                  aria-label={cf.label}
                  disabled={!props.canEdit}
                  value={validHex(props.theme[cf.key], cf.fallback)}
                  onChange={(e) => props.onChangeTheme({ [cf.key]: e.target.value })}
                  style={colorInputStyle}
                />
                <input
                  type="text"
                  disabled={!props.canEdit}
                  placeholder={cf.fallback}
                  value={props.theme[cf.key] ?? ''}
                  onChange={(e) => props.onChangeTheme({ [cf.key]: e.target.value || undefined })}
                  style={{ ...inputStyle, flex: 1 }}
                />
              </div>
            </div>
          ))}
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, color: 'var(--text2)', cursor: 'pointer' }}>
          <input
            type="checkbox"
            disabled={!props.canEdit}
            checked={failRedEnabled}
            onChange={(e) => props.onChangeTheme({ failMarkColor: e.target.checked ? '#b91c1c' : undefined })}
          />
          Afficher les notes inférieures à la moyenne en rouge (#b91c1c)
        </label>
      </div>

      {/* Bloc 3 : Titres de signatures personnalisés + Seuils du Conseil */}
      <div style={cardStyle}>
        <div style={sectionTitle}>Intitulés personnalisés des signatures</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          {([
            ['principal', "Chef d'établissement (ex. Le Principal / La Directrice)"],
            ['vicePrincipal', 'Censeur / Préfet des études'],
            ['mainTeacher', 'Professeur principal / Titulaire'],
            ['parent', 'Parent / Tuteur'],
          ] as const).map(([slotKey, placeholder]) => (
            <div key={slotKey}>
              <span style={labelStyle}>{slotKey === 'principal' ? 'Direction' : slotKey === 'vicePrincipal' ? 'Censeur' : slotKey === 'mainTeacher' ? 'Titulaire' : 'Parents'}</span>
              <input
                type="text"
                disabled={!props.canEdit}
                placeholder={placeholder}
                value={props.signatureLabels[slotKey] ?? ''}
                onChange={(e) => props.onChangeSignatureLabels({ [slotKey]: e.target.value })}
                style={inputStyle}
              />
            </div>
          ))}
        </div>

        <div style={{ ...sectionTitle, marginTop: 4 }}>Seuils automatiques du Conseil de classe (/20)</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
          {([
            ['honorRollMinAverage', "T.H. (min)", '12'],
            ['encouragementsMinAverage', 'Encourag. (min)', '14'],
            ['congratulationsMinAverage', 'Félicit. (min)', '16'],
            ['workWarningMaxAverage', 'Avert. (<)', '10'],
            ['workBlameMaxAverage', 'Blâme (<)', '8'],
          ] as const).map(([field, lbl, ph]) => (
            <div key={field}>
              <span style={labelStyle}>{lbl}</span>
              <input
                type="number"
                step="0.5"
                min={0}
                max={20}
                disabled={!props.canEdit}
                placeholder={ph}
                value={props.distinctionThresholds[field] ?? ''}
                onChange={(e) =>
                  props.onChangeThresholds({
                    [field]: e.target.value === '' ? undefined : Number(e.target.value),
                  })
                }
                style={inputStyle}
              />
            </div>
          ))}
        </div>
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
const labelStyle: React.CSSProperties = {
  fontSize: 11,
  fontWeight: 700,
  color: 'var(--text3)',
  display: 'block',
  marginBottom: 2,
}
const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '5.5px 8px',
  borderRadius: 7,
  border: '1px solid var(--border2)',
  background: 'var(--bg)',
  color: 'var(--text)',
  fontSize: 11.5,
  fontFamily: 'inherit',
  boxSizing: 'border-box',
}
const colorInputStyle: React.CSSProperties = {
  width: 30,
  height: 28,
  padding: 2,
  borderRadius: 6,
  border: '1px solid var(--border2)',
  background: 'var(--bg)',
  cursor: 'pointer',
}
const resetBtn: React.CSSProperties = {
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

