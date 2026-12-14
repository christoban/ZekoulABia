'use client'
import { useState, useEffect, useCallback } from 'react'
import { CheckCircle2, Upload, AlertTriangle, Loader2, Eye } from 'lucide-react'
import { fetchApi } from '@/lib/fetchApi'
import { getCachedData, putCachedData } from '@/lib/offline/db'
import { useT } from '@/lib/i18n'
import BulletinSessionPreviewModal, {
  type BulletinSessionPreviewTarget,
} from '@/features/bulletins/BulletinSessionPreviewModal'

interface Props {
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void
}

interface BulletinSession {
  id: string
  status: 'SUBMITTED' | 'VALIDATED' | 'PUBLISHED'
  submittedAt: string
  class: { id: string; name: string }
  academicPeriod: { id: string; name: string }
  submittedBy?: { id: string; firstName: string; lastName: string } | null
}

const STATUS_STYLE: Record<string, { color: string; bg: string }> = {
  SUBMITTED: { color: 'var(--amber)', bg: 'var(--amber-light)' },
  VALIDATED: { color: 'var(--green)', bg: 'var(--green-light)' },
  PUBLISHED: { color: 'var(--blue)', bg: 'var(--blue-light)' },
}

export default function SectionBulletinValidation({ onToast }: Props) {
  const t = useT('staff')
  const [submitted, setSubmitted] = useState<BulletinSession[]>([])
  const [validated, setValidated] = useState<BulletinSession[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionLoading, setActionLoading] = useState<Set<string>>(new Set())
  const [activeTab, setActiveTab] = useState<'SUBMITTED' | 'VALIDATED'>('SUBMITTED')
  const [previewTarget, setPreviewTarget] = useState<BulletinSessionPreviewTarget | null>(null)

  const fetchSessions = useCallback(async () => {
    // 1. Charger depuis le cache Dexie en premier
    const cached = await getCachedData<{ submitted: BulletinSession[]; validated: BulletinSession[] }>('staff:bulletin-validations')
    if (cached?.data) {
      if (Array.isArray(cached.data.submitted)) setSubmitted(cached.data.submitted)
      if (Array.isArray(cached.data.validated)) setValidated(cached.data.validated)
      setLoading(false)
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setLoading(false)
      return
    }

    try {
      if (!cached) setLoading(true)
      setError(null)
      const [subRes, valRes] = await Promise.all([
        fetchApi('/api/v2/bulletin-validations?status=SUBMITTED', { credentials: 'include' }),
        fetchApi('/api/v2/bulletin-validations?status=VALIDATED', { credentials: 'include' }),
      ])
      const subData = await subRes.json()
      const valData = await valRes.json()
      if (!subRes.ok || !valRes.ok) throw new Error(subData.message || valData.message || 'Erreur serveur')
      const subList = subData.data || []
      const valList = valData.data || []
      setSubmitted(subList)
      setValidated(valList)
      await putCachedData('staff:bulletin-validations', { submitted: subList, validated: valList })
    } catch (err) {
      if (!cached) {
        setError(err instanceof Error ? err.message : 'Erreur de chargement')
      }
    } finally { setLoading(false) }
  }, [])

  useEffect(() => { fetchSessions() }, [fetchSessions])

  const handleValidate = async (sessionId: string) => {
    setActionLoading(prev => new Set(prev).add(sessionId))
    try {
      const res = await fetchApi(`/api/v2/bulletin-validations/${sessionId}/validate`, { method: 'POST', credentials: 'include' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message || 'Erreur')
      onToast('Session validée avec succès', 'success')
      fetchSessions()
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erreur de validation', 'error')
    } finally { setActionLoading(prev => { const s = new Set(prev); s.delete(sessionId); return s }) }
  }

  const handlePublish = async (sessionId: string) => {
    setActionLoading(prev => new Set(prev).add(sessionId))
    try {
      const res = await fetchApi(`/api/v2/bulletin-validations/${sessionId}/publish`, { method: 'POST', credentials: 'include' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message || 'Erreur')
      onToast('Bulletins publiés avec succès', 'success')
      fetchSessions()
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erreur de publication', 'error')
    } finally { setActionLoading(prev => { const s = new Set(prev); s.delete(sessionId); return s }) }
  }

  const currentSessions = activeTab === 'SUBMITTED' ? submitted : validated

  return (
    <div className="px-3.5 py-3.5 sm:px-6 sm:py-5 space-y-3.5 sm:space-y-4" style={{ overflowY: 'auto', height: '100%' }}>
      {/* Header */}
      <div className="flex items-center justify-between gap-2.5">
        <div>
          <div style={sTitle}>{t('bulletinValidation.title') || 'Validation des bulletins'}</div>
          <div style={sSub}>{loading ? '…' : `${submitted.length} en attente · ${validated.length} validé(s)`}</div>
        </div>
        <button style={btnSec} onClick={fetchSessions}>Actualiser</button>
      </div>

      {/* Tabs */}
      <div className="flex gap-2">
        <button onClick={() => setActiveTab('SUBMITTED')}
          style={{ minHeight: 38, padding: '7px 14px', borderRadius: 8, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', border: 'none', fontFamily: 'inherit',
            background: activeTab === 'SUBMITTED' ? 'var(--amber)' : 'var(--surface)', color: activeTab === 'SUBMITTED' ? 'white' : 'var(--text2)' }}>
          En attente ({submitted.length})
        </button>
        <button onClick={() => setActiveTab('VALIDATED')}
          style={{ minHeight: 38, padding: '7px 14px', borderRadius: 8, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', border: 'none', fontFamily: 'inherit',
            background: activeTab === 'VALIDATED' ? 'var(--green)' : 'var(--surface)', color: activeTab === 'VALIDATED' ? 'white' : 'var(--text2)' }}>
          Validés ({validated.length})
        </button>
      </div>

      {loading && (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}>
          <div style={{ width: 28, height: 28, border: '2.5px solid var(--border)', borderTopColor: 'var(--green)', borderRadius: '50%', animation: 'edu-spin 0.7s linear infinite' }} />
        </div>
      )}

      {error && (
        <div style={{ background: 'var(--red-light)', borderRadius: 10, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 10 }}>
          <AlertTriangle size={15} color="var(--red)" /><span style={{ fontWeight: 700, color: 'var(--red)', fontSize: 12.5, flex: 1 }}>{error}</span>
          <button onClick={fetchSessions} style={btnRetry}>Réessayer</button>
        </div>
      )}

      {!loading && !error && currentSessions.length === 0 && (
        <div style={{ background: 'var(--surface)', borderRadius: 12, border: '1px solid var(--border)', padding: '40px 24px', textAlign: 'center' }}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10, color: 'var(--text3)' }}><CheckCircle2 size={38} strokeWidth={1.8} /></div>
          <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text)', marginBottom: 4 }}>
            {activeTab === 'SUBMITTED' ? 'Aucune session en attente' : 'Aucune session validée'}
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--text3)' }}>
            {activeTab === 'SUBMITTED' ? 'Les soumissions apparaîtront ici.' : 'Les sessions validées seront publiées par un admin.'}
          </div>
        </div>
      )}

      {!loading && !error && currentSessions.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {currentSessions.map(s => {
            const st = STATUS_STYLE[s.status] ?? STATUS_STYLE.SUBMITTED
            const isLoading = actionLoading.has(s.id)
            return (
              <div key={s.id} className="rounded-xl p-3.5 space-y-2.5"
                style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text)' }}>{s.class.name}</div>
                  <span style={{ padding: '2px 8px', borderRadius: 12, fontSize: 11, fontWeight: 800, background: st.bg, color: st.color }}>
                    {s.status === 'SUBMITTED' ? 'En attente' : 'Validé'}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--text3)' }}>{s.academicPeriod.name}</div>
                {s.submittedBy && (
                  <div style={{ fontSize: 11.5, color: 'var(--text3)' }}>
                    Soumis par {s.submittedBy.firstName} {s.submittedBy.lastName}
                  </div>
                )}
                <div className="pt-1 flex flex-col gap-1.5">
                  <button
                    type="button"
                    style={{ width: '100%', minHeight: 34, borderRadius: 7, fontSize: 12, fontWeight: 700, background: 'var(--bg)', color: 'var(--text2)', border: '1px solid var(--border2)', cursor: 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                    onClick={() =>
                      setPreviewTarget({
                        classId: s.class.id,
                        className: s.class.name,
                        academicPeriodId: s.academicPeriod.id,
                        periodName: s.academicPeriod.name,
                      })
                    }
                  >
                    <Eye size={13} /> Aperçu PDF
                  </button>
                  {s.status === 'SUBMITTED' && (
                    <button
                      style={{ width: '100%', minHeight: 38, borderRadius: 7, fontSize: 12.5, fontWeight: 700, background: 'var(--green-light)', color: 'var(--green)', border: '1px solid rgba(5, 150, 105,0.25)', cursor: 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                      onClick={() => handleValidate(s.id)}
                      disabled={isLoading}>
                      {isLoading ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={14} />}
                      {isLoading ? '…' : 'Valider'}
                    </button>
                  )}
                  {s.status === 'VALIDATED' && (
                    <button
                      style={{ width: '100%', minHeight: 38, borderRadius: 7, fontSize: 12.5, fontWeight: 700, background: 'linear-gradient(135deg,var(--primary),var(--primary-hover))', color: 'white', border: 'none', cursor: 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                      onClick={() => handlePublish(s.id)}
                      disabled={isLoading}>
                      {isLoading ? <Loader2 size={13} className="animate-spin" /> : <Upload size={14} />}
                      {isLoading ? '…' : 'Publier'}
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <BulletinSessionPreviewModal
        target={previewTarget}
        onClose={() => setPreviewTarget(null)}
        onToast={onToast}
      />
    </div>
  )
}

const sTitle: React.CSSProperties = { fontFamily: 'var(--font-spectral),Spectral,serif', fontSize: 20, fontWeight: 700, color: 'var(--text)' }
const sSub: React.CSSProperties = { fontSize: 12.5, color: 'var(--text3)', marginTop: 2 }
const btnSec: React.CSSProperties = { padding: '6px 12px', borderRadius: 8, fontSize: 12.5, fontWeight: 700, background: 'var(--surface)', color: 'var(--text2)', border: '1px solid var(--border)', cursor: 'pointer', fontFamily: 'inherit' }
const btnRetry: React.CSSProperties = { padding: '5px 12px', borderRadius: 7, fontSize: 12, background: 'var(--surface)', color: 'var(--red)', border: '1px solid rgba(220,38,38,0.3)', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 700 }