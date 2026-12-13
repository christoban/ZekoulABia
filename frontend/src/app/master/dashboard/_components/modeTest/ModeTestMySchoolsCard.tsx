'use client'

import { FlaskConical, ShieldCheck } from 'lucide-react'

interface Props {
  mySchoolsModeTestActive: boolean
  mySchoolsCount: number
  busy: boolean
  onToggle: (nextOutboundEnabled: boolean) => void
}

export default function ModeTestMySchoolsCard({
  mySchoolsModeTestActive,
  mySchoolsCount,
  busy,
  onToggle,
}: Props) {
  return (
    <div
      style={{
        background: mySchoolsModeTestActive ? 'var(--amber-light)' : 'var(--surface)',
        border: `1.5px solid ${mySchoolsModeTestActive ? 'var(--amber)' : 'var(--border)'}`,
        borderRadius: 12,
        padding: 'clamp(12px, 3.6vw, 18px)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <FlaskConical size={16} color={mySchoolsModeTestActive ? 'var(--amber)' : 'var(--primary)'} />
            <span>Mode Test Global — Mes écoles uniquement</span>
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: 999,
                background: mySchoolsModeTestActive ? 'var(--surface)' : 'var(--green-light)',
                color: mySchoolsModeTestActive ? 'var(--amber)' : 'var(--green)',
              }}
            >
              {mySchoolsModeTestActive ? 'Mode test actif (mes écoles)' : 'Envois réels actifs'}
            </span>
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--text2)', marginTop: 4, lineHeight: 1.45 }}>
            {mySchoolsModeTestActive
              ? `Toutes vos écoles (${mySchoolsCount} actuelle(s)) ainsi que vos nouvelles invitations sont en mode test (aucun email/SMS réel envoyé, lien d'activation affiché directement). Les écoles des autres administrateurs ne sont pas affectées.`
              : `Activez en 1 clic le mode test sur toutes vos écoles (${mySchoolsCount}) et vos futures invitations sans impacter les autres administrateurs de la plateforme.`}
          </div>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => onToggle(mySchoolsModeTestActive)}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5"
          style={{
            padding: '8px 14px',
            minHeight: 38,
            borderRadius: 9,
            border: mySchoolsModeTestActive ? 'none' : '1px solid var(--amber)',
            background: mySchoolsModeTestActive ? 'var(--green)' : 'var(--surface)',
            color: mySchoolsModeTestActive ? '#fff' : 'var(--amber)',
            fontSize: 12.5,
            fontWeight: 800,
            cursor: busy ? 'wait' : 'pointer',
            fontFamily: 'inherit',
          }}
        >
          {mySchoolsModeTestActive ? (
            <>
              <ShieldCheck size={15} /> Réactiver les envois sur mes écoles
            </>
          ) : (
            <>
              <FlaskConical size={15} /> Passer mes écoles en mode test
            </>
          )}
        </button>
      </div>
    </div>
  )
}

