'use client'

import { useCallback, useEffect, useState } from 'react'
import { ArrowRightLeft, Search, WifiOff } from 'lucide-react'
import { getCachedData, putCachedData } from '@/lib/offline/db'
import type { EcoleMembre } from './SectionGroupSchools'

const API_BASE = ''
const TRANSFERS_CACHE_KEY = 'group_portal:transfers'

type Personne = { id: string; name: string }

type Demande = {
  id: string
  type: 'STUDENT' | 'STAFF'
  status: 'PENDING_TARGET_ADMIN' | 'ACCEPTED' | 'REJECTED'
  sourceSchoolName: string
  targetSchoolName: string
  sourceUserName: string
  createdAt: string
}

const STATUS_LABEL: Record<Demande['status'], { label: string; color: string }> = {
  PENDING_TARGET_ADMIN: { label: 'En attente', color: 'var(--amber)' },
  ACCEPTED: { label: 'Acceptée', color: 'var(--primary)' },
  REJECTED: { label: 'Rejetée', color: 'var(--red)' },
}

export default function SectionGroupTransfers({ schools, isOnline = true }: { schools: EcoleMembre[]; isOnline?: boolean }) {
  const [demandes, setDemandes] = useState<Demande[]>([])
  const [type, setType] = useState<'STUDENT' | 'STAFF'>('STUDENT')
  const [sourceSchoolId, setSourceSchoolId] = useState('')
  const [targetSchoolId, setTargetSchoolId] = useState('')
  const [recherche, setRecherche] = useState('')
  const [resultats, setResultats] = useState<Personne[]>([])
  const [selected, setSelected] = useState<Personne | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null)

  const loadDemandes = useCallback(async () => {
    try {
      const r = await fetch(`${API_BASE}/api/v2/group/transfers`, { credentials: 'include' })
      const d = await r.json()
      if (d.success && Array.isArray(d.data)) {
        setDemandes(d.data)
        void putCachedData(TRANSFERS_CACHE_KEY, d.data)
      }
    } catch {
      const cached = await getCachedData<Demande[]>(TRANSFERS_CACHE_KEY)
      if (cached?.data) setDemandes(cached.data)
    }
  }, [])

  useEffect(() => {
    void loadDemandes()
  }, [loadDemandes])

  useEffect(() => {
    setSelected(null)
    setResultats([])
    if (!isOnline || !sourceSchoolId || recherche.trim().length < 2) return
    const timeout = setTimeout(() => {
      const params = new URLSearchParams({ schoolId: sourceSchoolId, role: type === 'STUDENT' ? 'STUDENT' : 'TEACHER', q: recherche })
      fetch(`${API_BASE}/api/v2/group/transfers/search?${params}`, { credentials: 'include' })
        .then((r) => r.json())
        .then((d) => { if (d.success) setResultats(d.data) })
        .catch(() => {})
    }, 300)
    return () => clearTimeout(timeout)
  }, [isOnline, sourceSchoolId, recherche, type])

  const handleSubmit = async () => {
    if (!isOnline) {
      setMessage({ text: 'Les transferts inter-écoles nécessitent une connexion internet active.', type: 'error' })
      return
    }
    if (!sourceSchoolId || !targetSchoolId || !selected) return
    setSubmitting(true)
    setMessage(null)
    try {
      const res = await fetch(`${API_BASE}/api/v2/group/transfers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ type, sourceSchoolId, targetSchoolId, sourceUserId: selected.id }),
      })
      const data = await res.json()
      if (!data.success) throw new Error(data.message)
      setMessage({ text: 'Demande de transfert créée — en attente de validation par l’école cible.', type: 'success' })
      setSelected(null)
      setRecherche('')
      setResultats([])
      void loadDemandes()
    } catch (err: unknown) {
      setMessage({ text: err instanceof Error ? err.message : 'Erreur', type: 'error' })
    } finally {
      setSubmitting(false)
    }
  }

  const selectStyle: React.CSSProperties = {
    width: '100%',
    padding: '10px 12px',
    borderRadius: 10,
    border: '1.5px solid var(--border)',
    fontSize: 14,
    fontFamily: 'inherit',
    background: 'var(--bg)',
    color: 'var(--text)',
  }

  return (
    <div style={{ marginTop: 12 }}>
      <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--text)', marginBottom: 16 }}>Transferts entre établissements</div>

      {!isOnline && (
        <div className="mb-4 px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2" style={{ background: 'var(--amber-light)', border: '1px solid var(--amber)', color: 'var(--amber)' }}>
          <WifiOff size={15} className="shrink-0" />
          Mode hors-ligne : historique consultable en lecture seule. La création d&apos;un transfert inter-écoles nécessite une connexion active.
        </div>
      )}

      <div style={{ background: 'var(--surface)', borderRadius: 14, padding: 20, border: '1px solid var(--border)', marginBottom: 20 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 12 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text2)', display: 'block', marginBottom: 4 }}>Type</label>
            <select disabled={!isOnline} value={type} onChange={(e) => setType(e.target.value as 'STUDENT' | 'STAFF')} style={selectStyle}>
              <option value="STUDENT">Élève</option>
              <option value="STAFF">Enseignant</option>
            </select>
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text2)', display: 'block', marginBottom: 4 }}>École source</label>
            <select disabled={!isOnline} value={sourceSchoolId} onChange={(e) => setSourceSchoolId(e.target.value)} style={selectStyle}>
              <option value="">Sélectionner…</option>
              {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text2)', display: 'block', marginBottom: 4 }}>École cible</label>
            <select disabled={!isOnline} value={targetSchoolId} onChange={(e) => setTargetSchoolId(e.target.value)} style={selectStyle}>
              <option value="">Sélectionner…</option>
              {schools.filter((s) => s.id !== sourceSchoolId).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
        </div>

        {sourceSchoolId && isOnline && (
          <div style={{ marginBottom: 12 }}>
            <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text2)', display: 'block', marginBottom: 4 }}>
              Rechercher {type === 'STUDENT' ? 'un élève' : 'un enseignant'}
            </label>
            <div style={{ position: 'relative' }}>
              <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text3)' }} />
              <input
                value={selected ? selected.name : recherche}
                onChange={(e) => { setRecherche(e.target.value); setSelected(null) }}
                placeholder="Nom ou prénom…"
                style={{ ...selectStyle, paddingLeft: 36 }}
              />
            </div>
            {!selected && resultats.length > 0 && (
              <div style={{ marginTop: 6, border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
                {resultats.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => { setSelected(p); setResultats([]) }}
                    style={{ display: 'block', width: '100%', textAlign: 'left', padding: '10px 12px', background: 'var(--surface)', color: 'var(--text)', border: 'none', borderBottom: '1px solid var(--border)', cursor: 'pointer', fontFamily: 'inherit', fontSize: 14 }}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {message && (
          <div style={{ padding: '10px 14px', borderRadius: 10, marginBottom: 12, fontSize: 13.5, fontWeight: 600, background: message.type === 'error' ? 'var(--red-light)' : 'var(--green-light)', color: message.type === 'error' ? 'var(--red)' : 'var(--green)' }}>
            {message.text}
          </div>
        )}

        <button
          type="button"
          onClick={() => void handleSubmit()}
          disabled={!isOnline || !sourceSchoolId || !targetSchoolId || !selected || submitting}
          style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 18px', background: 'linear-gradient(135deg,var(--primary),var(--primary-hover))', color: 'white', border: 'none', borderRadius: 10, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', opacity: (!isOnline || !sourceSchoolId || !targetSchoolId || !selected || submitting) ? 0.5 : 1 }}
        >
          <ArrowRightLeft size={16} /> Initier le transfert
        </button>
      </div>

      <div style={{ background: 'var(--surface)', borderRadius: 14, border: '1px solid var(--border)', overflow: 'hidden' }}>
        {demandes.length === 0 ? (
          <div style={{ padding: 24, textAlign: 'center', color: 'var(--text3)' }}>Aucune demande de transfert pour le moment.</div>
        ) : (
          demandes.map((d) => (
            <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5" style={{ borderBottom: '1px solid var(--border)' }}>
              <div className="min-w-0">
                <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text)' }}>{d.sourceUserName} ({d.type === 'STUDENT' ? 'Élève' : 'Enseignant'})</div>
                <div style={{ fontSize: 13, color: 'var(--text2)' }}>{d.sourceSchoolName} → {d.targetSchoolName}</div>
              </div>
              <div style={{ fontSize: 13, fontWeight: 700, color: STATUS_LABEL[d.status].color }}>{STATUS_LABEL[d.status].label}</div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
