'use client'

import { useState } from 'react'
import { School, X } from 'lucide-react'
import { getCachedData, putCachedData } from '@/lib/offline/db'

const API_BASE = ''

export type EcoleMembre = {
  id: string
  name: string
  city: string | null
  region: string | null
  type: string
  plan: string
  status: string
}

type DetailEcole = EcoleMembre & {
  effectifs: number
  tauxReussite: number
  revenus: number
  tauxAbsenteisme: number
}

function formatXAF(n: number) {
  return new Intl.NumberFormat('fr-FR').format(Math.round(n)) + ' FCFA'
}

export default function SectionGroupSchools({ schools }: { schools: EcoleMembre[] }) {
  const [detail, setDetail] = useState<DetailEcole | null>(null)
  const [loadingId, setLoadingId] = useState<string | null>(null)

  const openDetail = async (schoolId: string) => {
    setLoadingId(schoolId)
    const cacheKey = `group_portal:school_detail:${schoolId}`
    try {
      const res = await fetch(`${API_BASE}/api/v2/group/dashboard/schools/${schoolId}`, { credentials: 'include' })
      const data = await res.json()
      if (data.success && data.data) {
        setDetail(data.data)
        void putCachedData(cacheKey, data.data)
      }
    } catch {
      const cached = await getCachedData<DetailEcole>(cacheKey)
      if (cached?.data) setDetail(cached.data)
    } finally {
      setLoadingId(null)
    }
  }

  if (schools.length === 0) {
    return (
      <div style={{ background: 'var(--surface)', borderRadius: 14, padding: 32, border: '1px solid var(--border)', textAlign: 'center', color: 'var(--text3)' }}>
        Aucun établissement rattaché à ce groupe pour le moment.
      </div>
    )
  }

  return (
    <div>
      <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--text)', marginBottom: 16 }}>Établissements du groupe</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 14 }}>
        {schools.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => void openDetail(s.id)}
            disabled={loadingId === s.id}
            style={{ textAlign: 'left', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 18, cursor: 'pointer', fontFamily: 'inherit', display: 'flex', flexDirection: 'column', gap: 8 }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: 'var(--bg2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <School size={18} color="var(--primary)" />
              </div>
              <div style={{ fontWeight: 800, color: 'var(--text)', fontSize: 15 }}>{s.name}</div>
            </div>
            <div style={{ fontSize: 13, color: 'var(--text2)' }}>{[s.city, s.region].filter(Boolean).join(', ') || '—'}</div>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '0.4px' }}>{s.plan} · {s.status}</div>
          </button>
        ))}
      </div>

      {detail && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: 12 }} onClick={() => setDetail(null)}>
          <div style={{ background: 'var(--surface)', borderRadius: 16, padding: 24, width: '100%', maxWidth: 'min(480px, 94vw)', maxHeight: '90dvh', overflowY: 'auto', border: '1px solid var(--border)' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--text)' }}>{detail.name}</div>
              <button type="button" onClick={() => setDetail(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text3)' }}><X size={20} /></button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15 }}><span style={{ color: 'var(--text2)' }}>Effectifs</span><strong style={{ color: 'var(--text)' }}>{detail.effectifs}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15 }}><span style={{ color: 'var(--text2)' }}>Taux de réussite</span><strong style={{ color: 'var(--text)' }}>{detail.tauxReussite}%</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15 }}><span style={{ color: 'var(--text2)' }}>Revenus cumulés</span><strong style={{ color: 'var(--text)' }}>{formatXAF(detail.revenus)}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15 }}><span style={{ color: 'var(--text2)' }}>Absentéisme</span><strong style={{ color: 'var(--text)' }}>{detail.tauxAbsenteisme}%</strong></div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
