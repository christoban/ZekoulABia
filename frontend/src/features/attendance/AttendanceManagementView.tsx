'use client'

import { useState, useEffect, useCallback } from 'react'
import { CheckCircle2, Users, X, AlarmClock, Loader2, Search, AlertTriangle, Package, RefreshCw } from 'lucide-react'
import { fetchApi } from '@/lib/fetchApi'
import { useT } from '@/lib/i18n'
import { useCachedFetch } from '@/hooks/useCachedFetch'
import { getCachedData, putCachedData } from '@/lib/offline/db'
import { syncCollectionWithDelta } from '@/lib/offline/deltaSyncEngine'
import { useSyncQueue } from '@/hooks/useSyncQueue'
import { AttendanceDailyStatusPanel, AttendanceRepeatedAbsencesPanel } from '@/features/attendance/AttendanceSupervisionPanels'
import { AttendanceRecordActions, type SharedAttendanceRecord } from '@/features/attendance/AttendanceRecordActions'

interface Props {
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void
  namespace?: 'admin' | 'staff'
}

interface AttendanceStats {
  total: number
  present: number
  absent: number
  late: number
  attendanceRate: string
}

interface ClassItem {
  id: string
  name: string
}

type AttendanceRecord = SharedAttendanceRecord

const STATUS_STYLE: Record<string, { bg: string; color: string }> = {
  PRESENT: { bg: 'var(--green-light)', color: 'var(--green)' },
  ABSENT: { bg: 'var(--red-light)', color: 'var(--red)' },
  ABSENT_JUSTIFIED: { bg: 'var(--amber-light)', color: 'var(--amber)' },
  LATE: { bg: 'var(--blue-light)', color: 'var(--blue)' },
}

export default function AttendanceManagementView({ onToast, namespace = 'staff' }: Props) {
  const tAdmin = useT('admin')
  const tStaff = useT('staff')
  const isAdmin = namespace === 'admin'
  const { addToQueue } = useSyncQueue()

  const [stats, setStats] = useState<AttendanceStats | null>(null)
  const [classes, setClasses] = useState<ClassItem[]>([])
  const [classId, setClassId] = useState('')
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [loading, setLoading] = useState(true)
  const [justifyingId, setJustifyingId] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<'journal' | 'daily' | 'repeated'>('journal')

  const fetchStats = useCallback(async () => {
    try {
      const cached = await getCachedData<AttendanceStats>(`${namespace}:attendance:stats`)
      if (cached?.data) setStats(cached.data)
    } catch { /* silencieux */ }

    if (navigator.onLine) {
      try {
        const res = await fetchApi('/api/v2/attendance/stats', { credentials: 'include' })
        const data = await res.json() as { stats?: AttendanceStats }
        if (res.ok && data.stats) {
          setStats(data.stats)
          await putCachedData(`${namespace}:attendance:stats`, data.stats).catch(() => {})
        }
      } catch { /* silencieux */ }
    }
  }, [namespace])

  const fetchClasses = useCallback(async () => {
    try {
      const cached = await getCachedData<ClassItem[]>(`${namespace}:classes:list`).catch(() => null)
        ?? (isAdmin ? await getCachedData<ClassItem[]>('admin:classes').catch(() => null) : null)
        ?? (isAdmin ? await getCachedData<ClassItem[]>('staff:classes').catch(() => null) : null)
      if (cached?.data && Array.isArray(cached.data)) setClasses(cached.data)
    } catch { /* silencieux */ }

    if (navigator.onLine) {
      try {
        const res = await fetchApi('/api/v2/classes', { credentials: 'include' })
        const data = await res.json() as { data?: ClassItem[] }
        if (res.ok && Array.isArray(data.data)) {
          setClasses(data.data)
          await putCachedData(`${namespace}:classes:list`, data.data).catch(() => {})
          if (isAdmin) await putCachedData('admin:classes', data.data).catch(() => {})
        }
      } catch { /* silencieux */ }
    }
  }, [isAdmin, namespace])

  useEffect(() => {
    Promise.all([fetchStats(), fetchClasses()]).finally(() => setLoading(false))
  }, [fetchStats, fetchClasses])

  const fetchRecordsFn = useCallback(async (): Promise<AttendanceRecord[]> => {
    const params = new URLSearchParams({ limit: isAdmin ? '100' : '50' })
    if (classId) params.set('classId', classId)
    if (date) params.set('date', date)
    const { data } = await syncCollectionWithDelta<AttendanceRecord>(
      `${namespace}:attendance:delta:${classId}:${date}`,
      `/api/v2/attendance?${params}`,
      (payload) => payload.records ?? payload.data ?? [],
    )
    return data
  }, [classId, date, isAdmin, namespace])

  const { data: recordsData, loading: loadingRecords, error, fromCache, cachedAt, refetch: fetchRecords } = useCachedFetch<AttendanceRecord[]>(`${namespace}:attendance:${classId}:${date}`, fetchRecordsFn)
  const records = recordsData ?? []

  // Rafraîchissement temps réel (assistant IA / actions externes)
  useEffect(() => {
    const onChanged = (e: Event) => {
      if ((e as CustomEvent<{ entity?: string }>).detail?.entity === 'attendance') {
        fetchRecords()
        void fetchStats()
      }
    }
    window.addEventListener('zekoulabia:data-changed', onChanged)
    return () => window.removeEventListener('zekoulabia:data-changed', onChanged)
  }, [fetchRecords, fetchStats])

  const justify = async (recordId: string, approve = true) => {
    setJustifyingId(recordId)
    const payload = {
      justification: approve
        ? (isAdmin ? "Justifiée par l'administration" : 'Justifiée par le personnel')
        : (isAdmin ? "Justificatif refusé par l'administration" : 'Justificatif refusé par la vie scolaire'),
      approve,
    }

    if (!navigator.onLine) {
      try {
        await addToQueue({ type: 'ATTENDANCE', endpoint: `/api/v2/attendance/${recordId}/justify`, method: 'PATCH', payload })
        onToast('Absence justifiée hors-ligne (en attente de synchronisation)', 'info')
      } catch (err: unknown) {
        onToast(err instanceof Error ? err.message : 'Erreur', 'error')
      } finally {
        setJustifyingId(null)
      }
      return
    }

    try {
      const res = await fetchApi(`/api/v2/attendance/${recordId}/justify`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json() as { message?: string }
      if (!res.ok) throw new Error(data.message || 'Erreur')
      onToast(tStaff('attendance.justifySuccess'), 'success')
      fetchRecords()
    } catch {
      try {
        await addToQueue({ type: 'ATTENDANCE', endpoint: `/api/v2/attendance/${recordId}/justify`, method: 'PATCH', payload })
        onToast('Connexion perdue : justification enregistrée hors-ligne', 'info')
      } catch (err: unknown) {
        onToast(err instanceof Error ? err.message : 'Erreur', 'error')
      }
    } finally {
      setJustifyingId(null)
    }
  }

  const presentCount = records.filter(r => r.status === 'PRESENT').length
  const absentCount = records.filter(r => r.status === 'ABSENT').length
  const lateCount = records.filter(r => r.status === 'LATE').length
  const statusLabel = (status: string) => tStaff(`attendance.${status === 'PRESENT' ? 'presentLabel' : status === 'ABSENT' ? 'absentLabel' : status === 'ABSENT_JUSTIFIED' ? 'justifiedLabel' : 'lateLabel'}`)

  return (
    <div className="px-3.5 py-3.5 sm:px-6 sm:py-5 space-y-3.5 sm:space-y-4" style={{ overflowY: 'auto', height: '100%' }}>
      <style>{`@keyframes edu-spin { to { transform: rotate(360deg); } }`}</style>

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <div style={sTitle}>{isAdmin ? tAdmin('attendance.title') : tStaff('attendance.title')}</div>
          <div style={sSub}>{isAdmin ? "Supervision · Toutes les classes de l'établissement" : tStaff('attendance.subtitle')}</div>
          {fromCache && cachedAt && (
            <div style={{ background: 'var(--amber-light)', border: '1px solid var(--amber)', borderRadius: 6, padding: '3.5px 9px', fontSize: 11.5, fontWeight: 600, color: 'var(--amber)', display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 6 }}>
              <Package size={13} strokeWidth={2} /> {tStaff('dashboard.cacheBadge', { date: new Date(cachedAt).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) })}
            </div>
          )}
        </div>
        <button style={{ ...btnSec, display: 'inline-flex', alignItems: 'center', gap: 5 }} onClick={() => { void fetchStats(); fetchRecords() }}>
          <RefreshCw size={13} /> {tStaff('attendance.refresh')}
        </button>
      </div>

      {loading && (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}>
          <div style={{ width: 24, height: 24, border: '2.5px solid var(--border)', borderTopColor: 'var(--green)', borderRadius: '50%', animation: 'edu-spin 0.7s linear infinite' }} />
        </div>
      )}

      {!loading && (
        <>
          {stats && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 md:gap-3">
              {[
                { icon: <CheckCircle2 size={16} strokeWidth={2} color="var(--green)" />, bg: 'var(--green-light)', val: stats.attendanceRate, label: tStaff('attendance.kpiRate'), color: 'var(--green)' },
                { icon: <Users size={16} strokeWidth={2} color="var(--blue)" />, bg: 'var(--blue-light)', val: String(stats.total), label: tStaff('attendance.kpiRecords'), color: 'var(--blue)' },
                { icon: <X size={16} strokeWidth={2} color="var(--red)" />, bg: 'var(--red-light)', val: String(stats.absent), label: tStaff('attendance.kpiAbsences'), color: 'var(--red)' },
                { icon: <AlarmClock size={16} strokeWidth={2} color="var(--amber)" />, bg: 'var(--amber-light)', val: String(stats.late), label: tStaff('attendance.kpiLate'), color: 'var(--amber)' },
              ].map((k, i) => (
                <div key={i} style={{ background: 'var(--surface)', borderRadius: 10, border: '1px solid var(--border)', padding: '10px 14px' }}>
                  <div style={{ width: 30, height: 30, borderRadius: 7, background: k.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 5 }}>{k.icon}</div>
                  <div style={{ fontSize: 18, fontWeight: 900, color: k.color }}>{k.val}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text3)', fontWeight: 600, marginTop: 2 }}>{k.label}</div>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'journal' as const, label: 'Journal & Justificatifs' },
              { id: 'daily' as const, label: 'Appels du jour (Fait / Non fait)' },
              { id: 'repeated' as const, label: 'Absences répétées' },
            ].map((tb) => (
              <button
                key={tb.id}
                type="button"
                onClick={() => setActiveTab(tb.id)}
                className="px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer border"
                style={{
                  background: activeTab === tb.id ? 'var(--primary)' : 'var(--surface)',
                  color: activeTab === tb.id ? 'white' : 'var(--text2)',
                  borderColor: activeTab === tb.id ? 'var(--primary)' : 'var(--border2)',
                }}
              >
                {tb.label}
              </button>
            ))}
          </div>

          {activeTab === 'daily' ? (
            <AttendanceDailyStatusPanel date={date} />
          ) : activeTab === 'repeated' ? (
            <AttendanceRepeatedAbsencesPanel />
          ) : (
            <div style={{ background: 'var(--surface)', borderRadius: 12, border: '1px solid var(--border)', overflow: 'hidden' }}>
              <div className="p-3 sm:px-4 sm:py-2.5 border-b border-[var(--border)] flex flex-col sm:flex-row gap-2.5 sm:items-center">
                <div className="flex flex-1 flex-col sm:flex-row gap-2">
                  <select value={classId} onChange={e => setClassId(e.target.value)} style={{ ...filterSt, minHeight: 38 }} className="flex-1">
                    <option value="">{tStaff('attendance.filterAllClasses')}</option>
                    {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <input type="date" value={date} onChange={e => setDate(e.target.value)} style={{ ...filterSt, minHeight: 38, cursor: 'pointer' }} className="flex-1" />
                </div>
                <button style={{ ...btnPrim, minHeight: 38, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }} onClick={fetchRecords} disabled={loadingRecords}>
                  {loadingRecords ? <Loader2 size={13} strokeWidth={2} className="animate-spin" /> : <Search size={13} strokeWidth={2} />} {tStaff('attendance.filter')}
                </button>
                {records.length > 0 && (
                  <span className="text-xs font-semibold text-[var(--text3)] flex items-center gap-1.5 sm:ml-auto">
                    <CheckCircle2 size={12} className="text-success" /> {presentCount} · <X size={12} className="text-red-500" /> {absentCount} · <AlarmClock size={12} className="text-amber-500" /> {lateCount}
                  </span>
                )}
              </div>

              {loadingRecords && (
                <div style={{ display: 'flex', justifyContent: 'center', padding: 32 }}>
                  <div style={{ width: 24, height: 24, border: '2.5px solid var(--border)', borderTopColor: 'var(--green)', borderRadius: '50%', animation: 'edu-spin 0.7s linear infinite' }} />
                </div>
              )}

              {!loadingRecords && error === 'OFFLINE_NO_CACHE' && (
                <div style={{ padding: '30px 16px', textAlign: 'center', fontSize: 13, color: 'var(--text3)' }}>{tStaff('attendance.noSelection')}</div>
              )}

              {!loadingRecords && error && error !== 'OFFLINE_NO_CACHE' && (
                <div style={{ padding: '12px 16px', fontSize: 13, color: 'var(--red)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <AlertTriangle size={15} strokeWidth={2} /> {error}
                </div>
              )}

              {!loadingRecords && !error && records.length === 0 && (
                <div style={{ padding: '30px 16px', textAlign: 'center', fontSize: 13, color: 'var(--text3)' }}>
                  {classId || date ? tStaff('attendance.noRecords') : tStaff('attendance.noSelection')}
                </div>
              )}

              {!loadingRecords && !error && records.length > 0 && (
                <>
                  <div className="md:hidden divide-y divide-[var(--border)]">
                    {records.map((r) => {
                      const st = STATUS_STYLE[r.status] ?? { bg: 'var(--bg2)', color: 'var(--text2)' }
                      return (
                        <div key={r.id} className="p-3.5 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="font-bold text-sm text-[var(--text)]">
                              {r.student ? `${r.student.firstName} ${r.student.lastName}` : '—'}
                            </div>
                            <span style={{ padding: '2.5px 8px', borderRadius: 14, fontSize: 11.5, fontWeight: 700, background: st.bg, color: st.color }}>
                              {statusLabel(r.status)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-xs text-[var(--text2)]">
                            <span>{r.class?.name ?? '—'} · {r.period}</span>
                            <span>{new Date(r.date).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })}</span>
                          </div>
                          {r.markedBy && (
                            <div className="text-[11px] text-[var(--text3)]">Saisi par {r.markedBy.firstName} {r.markedBy.lastName}</div>
                          )}
                          {r.justification && (
                            <div className="text-[11px] text-[var(--text2)] bg-[var(--bg)] px-2 py-1 rounded">
                              Motif {r.justificationStatus === 'PENDING' ? '(en attente)' : ''} : {r.justification}
                            </div>
                          )}
                          <div className="pt-1">
                            <AttendanceRecordActions record={r} justifyingId={justifyingId} onJustify={justify} onCorrected={() => { fetchRecords(); void fetchStats() }} onToast={onToast} />
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  <div className="hidden md:block overflow-x-auto">
                    <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 640 }}>
                      <thead>
                        <tr>{[
                          tStaff('attendance.tableHeaderStudent'),
                          tStaff('attendance.tableHeaderClass'),
                          tStaff('attendance.tableHeaderDate'),
                          tStaff('attendance.tableHeaderPeriod'),
                          tStaff('attendance.tableHeaderStatus'),
                          tStaff('attendance.tableHeaderMarkedBy'),
                          tStaff('attendance.tableHeaderActions'),
                        ].map(h => <th key={h} style={thSt}>{h}</th>)}</tr>
                      </thead>
                      <tbody>
                        {records.map((r) => {
                          const st = STATUS_STYLE[r.status] ?? { bg: 'var(--bg2)', color: 'var(--text2)' }
                          return (
                            <tr key={r.id}
                              onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'var(--bg)'}
                              onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'var(--surface)'}>
                              <td style={{ ...tdSt, fontWeight: 700, color: 'var(--text)' }}>
                                {r.student ? `${r.student.firstName} ${r.student.lastName}` : '—'}
                                {r.justification && <div className="text-[11px] font-normal text-[var(--text3)]">{r.justification}</div>}
                              </td>
                              <td style={tdSt}>{r.class?.name ?? '—'}</td>
                              <td style={tdSt}>{new Date(r.date).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })}</td>
                              <td style={tdSt}>{r.period}</td>
                              <td style={tdSt}>
                                <span style={{ padding: '2.5px 8px', borderRadius: 14, fontSize: 11.5, fontWeight: 700, background: st.bg, color: st.color }}>
                                  {statusLabel(r.status)}
                                </span>
                                {r.previousStatus && <div className="text-[10px] text-[var(--text3)] mt-0.5">Corrigé ({r.previousStatus})</div>}
                              </td>
                              <td style={tdSt}>{r.markedBy ? `${r.markedBy.firstName} ${r.markedBy.lastName}` : '—'}</td>
                              <td style={tdSt}>
                                <AttendanceRecordActions record={r} justifyingId={justifyingId} onJustify={justify} onCorrected={() => { fetchRecords(); void fetchStats() }} onToast={onToast} />
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}

const sTitle: React.CSSProperties = { fontFamily: 'var(--font-spectral),Spectral,serif', fontSize: 17, fontWeight: 700, color: 'var(--text)' }
const sSub: React.CSSProperties = { fontSize: 12, color: 'var(--text3)', marginTop: 2 }
const btnPrim: React.CSSProperties = { padding: '6px 13px', borderRadius: 7, fontSize: 12.5, fontWeight: 700, background: 'linear-gradient(135deg,var(--primary),var(--primary-hover))', color: 'white', border: 'none', cursor: 'pointer', fontFamily: 'inherit' }
const btnSec: React.CSSProperties = { padding: '6px 12px', borderRadius: 7, fontSize: 12, fontWeight: 700, background: 'var(--surface)', color: 'var(--text2)', border: '1.5px solid var(--border2)', cursor: 'pointer', fontFamily: 'inherit' }
const filterSt: React.CSSProperties = { background: 'var(--surface)', border: '1.5px solid var(--border2)', borderRadius: 7, padding: '6px 10px', fontSize: 12.5, fontWeight: 700, color: 'var(--text2)', outline: 'none', fontFamily: 'inherit' }
const thSt: React.CSSProperties = { padding: '8px 12px', textAlign: 'left', fontSize: 11, fontWeight: 800, color: 'var(--text3)', background: 'var(--bg2)', borderBottom: '1px solid var(--border)', textTransform: 'uppercase', letterSpacing: '0.5px', whiteSpace: 'nowrap' }
const tdSt: React.CSSProperties = { padding: '8.5px 12px', fontSize: 12.5, color: 'var(--text2)', borderBottom: '1px solid var(--bg)', verticalAlign: 'middle' }

