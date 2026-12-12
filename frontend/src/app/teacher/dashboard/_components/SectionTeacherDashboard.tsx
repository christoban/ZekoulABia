'use client'
import { useCallback } from 'react'
import { School, GraduationCap, FileText, CheckCircle2, Award, Target, MapPin, Siren, Hand, RefreshCw, Calendar, Bell, AlertTriangle, PenLine, ClipboardList, Package, NotebookPen } from 'lucide-react'
import type { UserInfo } from '../_types'
import { fetchApi } from '@/lib/fetchApi'
import { useT } from '@/lib/i18n'
import { useCachedFetch } from '@/hooks/useCachedFetch'

interface Props {
  onNav: (s: string) => void
  onToast: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void
  user?: UserInfo | null
}

interface TodaySlotItem {
  time: string
  classe: string
  classId: string
  subject: string
  subjectId: string
  salle: string
  eleves: number
}

interface TeacherDashData {
  classCount: number | null
  studentCount: number | null
  pendingGrades: number | null
  attendanceRate: string | null
  todaySlots: TodaySlotItem[]
  rejectedGrades: number
}

interface TimetableRaw {
  class?: { id?: string; name?: string | null } | null
  slots?: Array<{
    dayOfWeek: number
    startTime: string
    endTime: string
    room?: string | null
    teacher?: { id?: string } | null
    subject?: { id?: string; name?: string | null } | null
  }>
}

export default function SectionTeacherDashboard({ onNav, onToast, user }: Props) {
  const t = useT('teacher')
  const tcommon = useT('common')

  const fetchDataFn = useCallback(async (): Promise<TeacherDashData> => {
    const [classesRes, gradesPendingRes, statsRes, timetableRes, gradesRejectedRes] = await Promise.all([
      fetchApi('/api/v2/classes', { credentials: 'include' }).then(r => r.json()),
      fetchApi(`/api/v2/grades?validationStatus=SUBMITTED`, { credentials: 'include' }).then(r => r.json()),
      fetchApi(`/api/v2/attendance/stats`, { credentials: 'include' }).then(r => r.json()),
      fetchApi(`/api/v2/timetables`, { credentials: 'include' }).then(r => r.json()),
      fetchApi(`/api/v2/grades?validationStatus=REJECTED`, { credentials: 'include' }).then(r => r.json()),
    ])

    const result: TeacherDashData = {
      classCount: null, studentCount: null, pendingGrades: null, attendanceRate: null, todaySlots: [], rejectedGrades: 0,
    }

    if (classesRes.success) {
      result.classCount = classesRes.data.length
      result.studentCount = (classesRes.data as Array<{ _count?: { students?: number } }>).reduce((sum: number, c) => sum + (c._count?.students || 0), 0)
    }
    if (gradesPendingRes.grades) {
      result.pendingGrades = gradesPendingRes.pagination?.total || gradesPendingRes.grades.length
    }
    if (statsRes.stats) {
      result.attendanceRate = statsRes.stats.attendanceRate
    }
    if (timetableRes.success) {
      // getDay() : 0=Dimanche, 1=Lundi … 6=Samedi → converti en 0=Lundi … 5=Samedi, la
      // convention unique de TimetableSlot.dayOfWeek. Dimanche devient 6 et ne matche donc
      // aucun créneau, ce qui est le comportement voulu.
      const todayIdx = (new Date().getDay() + 6) % 7
      const teacherId = user?.id
      result.todaySlots = (timetableRes.data as TimetableRaw[]).flatMap((tt) =>
        (tt.slots || [])
          .filter((s) => s.dayOfWeek === todayIdx && Boolean(teacherId) && s.teacher?.id === teacherId)
          .map((s) => ({
            time: `${s.startTime}–${s.endTime}`,
            classe: tt.class?.name || '',
            classId: tt.class?.id || '',
            subject: s.subject?.name || '',
            subjectId: s.subject?.id || '',
            salle: s.room || '',
            eleves: 0,
          }))
      )
    }
    if (gradesRejectedRes.grades) {
      result.rejectedGrades = gradesRejectedRes.grades.length
    }
    return result
  }, [user])

  const { data, loading, error, fromCache, cachedAt, refetch: fetchData } = useCachedFetch<TeacherDashData>(user ? `teacher:dashboard:${user.id}` : '', fetchDataFn)
  const classCount = data?.classCount ?? null
  const studentCount = data?.studentCount ?? null
  const pendingGrades = data?.pendingGrades ?? null
  const attendanceRate = data?.attendanceRate ?? null
  const todaySlots = data?.todaySlots ?? []
  const rejectedGrades = data?.rejectedGrades ?? 0

  const now = new Date()
  const dateStr = now.toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })

  const KPI_ITEMS: Array<{
    Icon: typeof School
    bg: string
    val: string
    label: string
    trend: string
    tBg: string
    tC: string
    nav?: string
    urgent?: boolean
  }> = [
    { Icon: School, bg: 'var(--green-light)', val: classCount !== null ? String(classCount) : '...', label: t('dashboard.kpi_assigned_classes'), trend: t('dashboard.trend_2025_2026'), tBg: 'var(--green-light)', tC: 'var(--green)' },
    { Icon: GraduationCap, bg: 'var(--blue-light)', val: studentCount !== null ? String(studentCount) : '...', label: t('dashboard.kpi_total_students'), trend: t('dashboard.trend_year'), tBg: 'var(--green-light)', tC: 'var(--green)' },
    { Icon: FileText, bg: 'var(--amber-light)', val: pendingGrades !== null ? String(pendingGrades) : '...', label: t('dashboard.kpi_pending_grades'), trend: t('dashboard.trend_urgent'), tBg: 'var(--amber-light)', tC: 'var(--amber)', nav: 'grades', urgent: true },
    { Icon: CheckCircle2, bg: 'var(--green-light)', val: attendanceRate || '...', label: t('dashboard.kpi_attendance_rate'), trend: t('dashboard.trend_global'), tBg: 'var(--green-light)', tC: 'var(--green)', nav: 'attendance' },
  ]

  if (loading) {
    return (
      <div style={{ padding: '28px 32px', height: '100%', overflowY: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ fontSize: 13, color: 'var(--text3)', fontWeight: 600 }}>{tcommon('status.loading')}</div>
      </div>
    )
  }

  if (error && error !== 'OFFLINE_NO_CACHE') {
    return (
      <div style={{ padding: '28px 32px', height: '100%', overflowY: 'auto' }}>
        <div style={{ padding: 24, textAlign: 'center' }}>
          <div style={{ color: 'var(--red)', fontSize: 13, fontWeight: 700, marginBottom: 12 }}>{error}</div>
          <button onClick={fetchData}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 16px', borderRadius: 8, fontSize: 12, fontWeight: 800, background: 'var(--surface)', color: 'var(--text2)', border: '1.5px solid var(--border2)', cursor: 'pointer', fontFamily: 'inherit' }}>
            <RefreshCw size={14} strokeWidth={2} />{t('dashboard.retry')}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="px-3.5 py-3.5 sm:px-6 sm:py-5 space-y-3.5 sm:space-y-4" style={{ height: '100%', overflowY: 'auto' }}>
      <div className="flex items-center justify-between gap-2.5 mb-2 sm:mb-4">
        <div>
          <div style={{ ...sTitle, display: 'flex', alignItems: 'center', gap: 8 }}>{t('dashboard.greeting').replace('{name}', user?.firstName || tcommon('user.teacherFallback'))}<Hand size={18} strokeWidth={2} /></div>
          <div style={sSub}>{dateStr}</div>
          {fromCache && cachedAt && (
            <div style={{ background: 'var(--amber-light)', border: '1px solid var(--amber)', borderRadius: 7, padding: '3px 9px', fontSize: 11.5, fontWeight: 600, color: 'var(--amber)', display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 6 }}>
              <Package size={12} strokeWidth={2} /> {tcommon('cacheBadge', { date: new Date(cachedAt).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) })}
            </div>
          )}
        </div>
        <button
          className="h-9 px-3 shrink-0"
          style={{ ...btnSec, display: 'flex', alignItems: 'center', gap: 5 }}
          onClick={() => { onToast(t('dashboard.refresh'), 'info'); fetchData() }}
        >
          <RefreshCw size={12} strokeWidth={2} />
          <span className="hidden sm:inline">{t('dashboard.refresh')}</span>
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5 mb-3.5 sm:mb-4">
        {KPI_ITEMS.map((k, i) => (
          <div key={i}
            onClick={() => k.nav && onNav(k.nav)}
            style={{ background: 'var(--surface)', borderRadius: 12, border: '1.5px solid var(--border)', padding: '12px 14px', cursor: k.nav ? 'pointer' : 'default', transition: 'all 0.15s' }}
            onMouseEnter={e => k.nav && Object.assign((e.currentTarget as HTMLElement).style, { transform: 'translateY(-2px)', boxShadow: '0 4px 14px rgba(0,0,0,0.06)' })}
            onMouseLeave={e => Object.assign((e.currentTarget as HTMLElement).style, { transform: 'none', boxShadow: 'none' })}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 8 }}>
              <div style={{ width: 34, height: 34, borderRadius: 8, background: k.bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><k.Icon size={17} strokeWidth={2} /></div>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 10.5, fontWeight: 800, padding: '2px 7px', borderRadius: 20, background: k.tBg, color: k.tC }}>
                {k.urgent && <AlertTriangle size={11} strokeWidth={2} />}{k.trend}
              </span>
            </div>
            <div style={{ fontSize: 22, fontWeight: 900, color: 'var(--text)', lineHeight: 1.1 }}>{k.val}</div>
            <div style={{ fontSize: 11.5, color: 'var(--text3)', marginTop: 4, fontWeight: 600 }} className="truncate">{k.label}</div>
          </div>
        ))}
      </div>

      {/* ── Rôles spéciaux : Professeur Principal + Animateur Pédagogique ── */}
      {((user?.classesProfessorPrincipal?.length ?? 0) > 0 || (user?.headedDepartments?.length ?? 0) > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3 mb-3.5 sm:mb-4">

          {user?.classesProfessorPrincipal?.map(cls => (
            <div key={cls.id} style={{ background: 'linear-gradient(135deg,var(--green-light),var(--green-light))', borderRadius: 12, border: '1.5px solid rgba(5,150,105,0.35)', padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 38, height: 38, borderRadius: 9, background: 'rgba(5, 150, 105,0.18)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Award size={18} strokeWidth={2} /></div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 9.5, fontWeight: 800, color: 'var(--green)', textTransform: 'uppercase', letterSpacing: '0.6px', marginBottom: 1 }}>{t('dashboard.pp_badge')}</div>
                <div style={{ fontSize: 16, fontWeight: 900, color: 'var(--green)', lineHeight: 1.1 }}>{cls.name}</div>
                {cls._count && (
                  <div style={{ fontSize: 11, color: 'var(--green2)', fontWeight: 700, marginTop: 2 }}>{t('dashboard.pp_students').replace('{count}', String(cls._count.students))}</div>
                )}
              </div>
              <div className="flex flex-col gap-1.5 shrink-0">
                <button onClick={() => onNav('pp-appreciations')}
                  className="h-8 px-2.5"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4, borderRadius: 7, fontSize: 11, fontWeight: 800, background: 'rgba(5,150,105,0.15)', color: 'var(--green)', border: '1px solid rgba(5, 150, 105,0.3)', cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}>
                  <PenLine size={11} strokeWidth={2} />{t('dashboard.pp_appreciations_btn')}
                </button>
                <button onClick={() => onNav('pp-classe')}
                  className="h-8 px-2.5"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4, borderRadius: 7, fontSize: 11, fontWeight: 800, background: 'var(--surface)', color: 'var(--green)', border: '1px solid rgba(5, 150, 105,0.3)', cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}>
                  <ClipboardList size={11} strokeWidth={2} />{t('dashboard.pp_class_btn')}
                </button>
              </div>
            </div>
          ))}

          {user?.headedDepartments?.map(dept => (
            <div key={dept.id} style={{ background: `linear-gradient(135deg,${dept.color}20,${dept.color}08)`, borderRadius: 12, border: `1.5px solid ${dept.color}55`, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 38, height: 38, borderRadius: 9, background: `${dept.color}25`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Target size={18} strokeWidth={2} /></div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 9.5, fontWeight: 800, color: dept.color, textTransform: 'uppercase', letterSpacing: '0.6px', marginBottom: 1 }}>{t('dashboard.ap_badge')}</div>
                <div style={{ fontSize: 16, fontWeight: 900, color: 'var(--text)', lineHeight: 1.1 }}>{t('dashboard.ap_dept_prefix').replace('{name}', dept.name)}</div>
                {dept.subjects && dept.subjects.length > 0 && (
                  <div style={{ fontSize: 11, color: 'var(--text2)', fontWeight: 600, marginTop: 2 }}>
                    {dept.subjects.slice(0, 3).map(s => s.name).join(' · ')}{dept.subjects.length > 3 ? t('dashboard.more_subjects').replace('{count}', String(dept.subjects.length - 3)) : ''}
                  </div>
                )}
              </div>
              <div className="shrink-0">
                <button onClick={() => onNav('ap-departement')}
                  className="h-8 px-2.5"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4, borderRadius: 7, fontSize: 11, fontWeight: 800, background: `${dept.color}18`, color: dept.color, border: `1px solid ${dept.color}40`, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }}>
                  <Target size={11} strokeWidth={2} />{t('dashboard.ap_dept_btn')}
                </button>
              </div>
            </div>
          ))}

        </div>
      )}

      {/* 2 colonnes adaptatives : 1 colonne sur mobile, 2 sur écran large */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 sm:gap-4">
        {/* Cours aujourd'hui */}
        <div style={{ background: 'var(--surface)', borderRadius: 14, border: '1.5px solid var(--border)', overflow: 'hidden' }}>
          <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 14, fontWeight: 800, color: 'var(--text)' }}><Calendar size={15} strokeWidth={2} />{t('dashboard.today_courses')}</span>
            <button style={btnSecSm} onClick={() => onNav('timetable')} className="h-8 px-2.5">{t('dashboard.view_full_timetable')}</button>
          </div>
          <div style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {todaySlots.length === 0 ? (
              <div style={{ padding: 16, textAlign: 'center', color: 'var(--text3)', fontSize: 13, fontWeight: 600 }}>{t('dashboard.no_today_courses')}</div>
            ) : todaySlots.map((c, i) => (
              <div key={i}
                style={{ background: 'var(--bg)', borderRadius: 10, border: '1px solid var(--border)', padding: '10px 12px', transition: 'all 0.12s' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5 }}>
                  <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--text3)' }}>{c.time}</span>
                  <span style={{ fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 20, background: 'var(--blue-light)', color: 'var(--blue)' }}>{c.classe}</span>
                </div>
                <div style={{ fontSize: 13.5, fontWeight: 800, color: 'var(--text)', marginBottom: 4 }}>{c.subject}</div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, paddingTop: 6, borderTop: '1px solid var(--border)' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11.5, color: 'var(--text3)', fontWeight: 600 }}>
                    <MapPin size={12} strokeWidth={2} /> {c.salle || t('dashboard.room_undefined')}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => {
                        if (c.classId) sessionStorage.setItem('zekoulabia_prefill_class', c.classId)
                        if (c.subjectId) sessionStorage.setItem('zekoulabia_prefill_subject', c.subjectId)
                        onNav('attendance')
                      }}
                      title="Faire l'appel pour ce cours"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-bold bg-[var(--green-light)] text-[var(--green)] border border-[var(--green)]/30 hover:bg-[var(--green)]/20 cursor-pointer"
                    >
                      <CheckCircle2 size={11} strokeWidth={2.5} />
                      <span>Appel</span>
                    </button>
                    <button
                      onClick={() => {
                        if (c.classId) sessionStorage.setItem('zekoulabia_prefill_class', c.classId)
                        if (c.subjectId) sessionStorage.setItem('zekoulabia_prefill_subject', c.subjectId)
                        onNav('cahier-de-texte')
                      }}
                      title="Remplir le cahier de texte"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-bold bg-[var(--blue-light)] text-[var(--blue)] border border-[var(--blue)]/30 hover:bg-[var(--blue)]/20 cursor-pointer"
                    >
                      <NotebookPen size={11} strokeWidth={2.5} />
                      <span>Cahier</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Alertes & Actions rapides */}
        <div style={{ background: 'var(--surface)', borderRadius: 14, border: '1.5px solid var(--border)', overflow: 'hidden' }}>
          <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--border)' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 14, fontWeight: 800, color: 'var(--text)' }}><Bell size={15} strokeWidth={2} />{t('dashboard.alerts_title')}</span>
          </div>
          <div style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {rejectedGrades > 0 && (
              <div
                onClick={() => onNav('grades')}
                style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '10px 12px', borderRadius: 10, border: '1px solid', cursor: 'pointer', background: 'var(--red-light)', borderColor: 'rgba(220,38,38,0.2)' }}>
                <span style={{ display: 'flex', alignItems: 'center' }}><Siren size={17} strokeWidth={2} /></span>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--red)' }}>{t('dashboard.rejected_note').replace('{count}', String(rejectedGrades))}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--red)', fontWeight: 500, marginTop: 2 }}>{t('dashboard.rejected_action')}</div>
                </div>
              </div>
            )}

            {/* Actions rapides tactiles */}
            <div className="mt-1 flex flex-col gap-2">
              <button
                className="w-full h-11 sm:h-9 rounded-lg px-3 flex items-center justify-center sm:justify-start gap-2 text-xs font-bold transition-all cursor-pointer"
                style={{ background: 'var(--surface)', color: 'var(--text2)', border: '1.5px solid var(--border2)', fontFamily: 'inherit' }}
                onMouseEnter={e => Object.assign((e.currentTarget as HTMLElement).style, { borderColor: 'var(--primary)', color: 'var(--primary)' })}
                onMouseLeave={e => Object.assign((e.currentTarget as HTMLElement).style, { borderColor: 'var(--border2)', color: 'var(--text2)' })}
                onClick={() => onNav('attendance')}>
                <CheckCircle2 size={15} strokeWidth={2} />
                <span>{t('dashboard.take_attendance')}</span>
              </button>
              <button
                className="w-full h-11 sm:h-9 rounded-lg px-3 flex items-center justify-center sm:justify-start gap-2 text-xs font-bold transition-all cursor-pointer"
                style={{ background: 'var(--surface)', color: 'var(--text2)', border: '1.5px solid var(--border2)', fontFamily: 'inherit' }}
                onMouseEnter={e => Object.assign((e.currentTarget as HTMLElement).style, { borderColor: 'var(--primary)', color: 'var(--primary)' })}
                onMouseLeave={e => Object.assign((e.currentTarget as HTMLElement).style, { borderColor: 'var(--border2)', color: 'var(--text2)' })}
                onClick={() => onNav('grades')}>
                <FileText size={15} strokeWidth={2} />
                <span>{t('dashboard.enter_grades')}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

const sTitle: React.CSSProperties = { fontFamily: 'var(--font-spectral),Spectral,serif', fontSize: 18, fontWeight: 700, color: 'var(--text)' }
const sSub: React.CSSProperties = { fontSize: 12.5, color: 'var(--text3)', marginTop: 2 }
const btnSec: React.CSSProperties = { padding: '5px 11px', borderRadius: 8, fontSize: 12, fontWeight: 700, background: 'var(--surface)', color: 'var(--text2)', border: '1.5px solid var(--border2)', cursor: 'pointer', fontFamily: 'inherit' }
const btnSecSm: React.CSSProperties = { padding: '4px 9px', borderRadius: 7, fontSize: 11.5, fontWeight: 700, background: 'var(--surface)', color: 'var(--text2)', border: '1.5px solid var(--border2)', cursor: 'pointer', fontFamily: 'inherit' }
