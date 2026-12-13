'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { LogOut } from 'lucide-react'
import ZekoulLogo from '@/components/brand/ZekoulLogo'
import ThemeToggle from '@/components/ThemeToggle'
import SectionGroupOverview, { type KpisGroupe } from './_components/SectionGroupOverview'
import SectionGroupSchools, { type EcoleMembre } from './_components/SectionGroupSchools'
import SectionGroupTransfers from './_components/SectionGroupTransfers'
import GroupMfaSettings from './_components/GroupMfaSettings'

const API_BASE = ''

type GroupOwner = {
  id: string
  email: string
  name: string
  groupId: string | null
  schoolIds: string[]
}

export default function GroupDashboardPage() {
  const router = useRouter()
  const [owner, setOwner] = useState<GroupOwner | null>(null)
  const [kpis, setKpis] = useState<KpisGroupe | null>(null)
  const [schools, setSchools] = useState<EcoleMembre[]>([])
  const [loading, setLoading] = useState(true)
  const [offlineError, setOfflineError] = useState(false)
  const [tab, setTab] = useState<'overview' | 'transfers' | 'security'>('overview')

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/api/v2/group/auth/me`, { credentials: 'include' })
        const data = await res.json()
        if (!res.ok || !data.success || !data.data) {
          router.replace('/group/login')
          return
        }
        setOwner(data.data)

        const [kpisRes, schoolsRes] = await Promise.all([
          fetch(`${API_BASE}/api/v2/group/dashboard/kpis`, { credentials: 'include' }),
          fetch(`${API_BASE}/api/v2/group/dashboard/schools`, { credentials: 'include' }),
        ])
        const kpisData = await kpisRes.json()
        const schoolsData = await schoolsRes.json()
        if (kpisData.success) setKpis(kpisData.data)
        if (schoolsData.success) setSchools(schoolsData.data)
      } catch {
        setOfflineError(true)
      } finally {
        setLoading(false)
      }
    })()
  }, [router])

  const handleLogout = async () => {
    await fetch(`${API_BASE}/api/v2/group/auth/logout`, { method: 'POST', credentials: 'include' })
    router.replace('/group/login')
  }

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg)', fontFamily: 'var(--font-nunito),Nunito,sans-serif' }}>
        <div style={{ width: 32, height: 32, border: '3px solid var(--border2)', borderTopColor: 'var(--primary)', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    )
  }

  if (offlineError) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, background: 'var(--bg)', fontFamily: 'var(--font-nunito),Nunito,sans-serif' }}>
        <div style={{ maxWidth: 420, width: '100%', background: 'var(--surface)', border: '1.5px solid var(--border)', borderRadius: 16, padding: 26, textAlign: 'center' }}>
          <h2 style={{ margin: '0 0 8px', fontSize: 19, fontWeight: 800, color: 'var(--text)' }}>Connexion internet requise</h2>
          <p style={{ margin: '0 0 18px', fontSize: 13.5, color: 'var(--text3)', lineHeight: 1.5 }}>
            Le portail Groupe Scolaire nécessite une connexion active pour consulter les établissements consolidés et les transferts inter-écoles.
          </p>
          <button type="button" onClick={() => window.location.reload()} style={{ padding: '10px 18px', borderRadius: 10, border: 'none', background: 'var(--primary)', color: '#fff', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
            Réessayer
          </button>
        </div>
      </div>
    )
  }

  if (!owner) return null

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)', fontFamily: 'var(--font-nunito),Nunito,sans-serif' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 32px', background: 'var(--surface)', borderBottom: '1px solid var(--border)', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <ZekoulLogo variant="horizontal" surface="auto" height={34} priority />
          <div style={{ borderLeft: '1px solid var(--border)', paddingLeft: 14 }}>
            <div style={{ fontWeight: 800, fontSize: 13.5, color: 'var(--text)' }}>Groupe Scolaire</div>
            <div style={{ fontSize: 12.5, color: 'var(--text2)' }}>{owner.name} — {owner.email}</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <ThemeToggle />
          <button onClick={handleLogout} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '9px 15px', background: 'none', border: '1.5px solid var(--border2)', borderRadius: 10, color: 'var(--text2)', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
            <LogOut size={16} /> Déconnexion
          </button>
        </div>
      </div>

      <div style={{ padding: '0 32px', maxWidth: 1100, margin: '0 auto' }}>
        <div style={{ display: 'flex', gap: 4, paddingTop: 20 }}>
          {(['overview', 'transfers', 'security'] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)}
              style={{
                padding: '10px 18px', border: 'none', borderRadius: '10px 10px 0 0', cursor: 'pointer', fontFamily: 'inherit',
                fontWeight: 700, fontSize: 14, background: tab === t ? 'var(--surface)' : 'transparent',
                color: tab === t ? 'var(--primary)' : 'var(--text2)',
              }}>
              {t === 'overview' ? "Vue d'ensemble" : t === 'transfers' ? 'Transferts' : 'Sécurité & 2FA'}
            </button>
          ))}
        </div>
      </div>

      <div style={{ padding: '32px', maxWidth: 1100, margin: '0 auto' }}>
        <div style={{ display: tab === 'overview' ? 'block' : 'none' }}>
          {kpis && <SectionGroupOverview kpis={kpis} />}
          <SectionGroupSchools schools={schools} />
        </div>
        <div style={{ display: tab === 'transfers' ? 'block' : 'none' }}>
          <SectionGroupTransfers schools={schools} />
        </div>
        {tab === 'security' && <GroupMfaSettings />}
      </div>
    </div>
  )
}
