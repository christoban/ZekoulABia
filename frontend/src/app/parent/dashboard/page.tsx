'use client'

import { useState, useCallback, useEffect } from 'react'
import { logoutUser } from '@/lib/userAuth'
import ParentSidebar from './_components/ParentSidebar'
import ParentTopbar from './_components/ParentTopbar'
import ParentBottomNav from './_components/ParentBottomNav'
import ParentToast from './_components/ParentToast'
import SoldeAlertBanner from './_components/SoldeAlertBanner'
import SectionParentChildren from './_components/SectionParentChildren'
import SectionParentGrades from './_components/SectionParentGrades'
import SectionParentAttendance from './_components/SectionParentAttendance'
import SectionParentPayments from './_components/SectionParentPayments'
import SectionParentAPEE from './_components/SectionParentAPEE'
import NotificationCenter from '@/components/NotificationCenter'
import SectionParentTimetable from './_components/SectionParentTimetable'
import SectionParentSettings from './_components/SectionParentSettings'
import SectionParentLibrary from './_components/SectionParentLibrary'
import SectionParentHomework from './_components/SectionParentHomework'
import SectionParentDocuments from './_components/SectionParentDocuments'
import SectionParentHealthTracking from './_components/SectionParentHealthTracking'
import SectionParentAcademicProfile from './_components/SectionParentAcademicProfile'
import SectionParentChildProfile from './_components/SectionParentChildProfile'
import type { ParentSection, Toast, UserInfo } from './_types'
import { fetchApi } from '@/lib/fetchApi'
import { resolveSchoolCapabilities, type SchoolCapabilitySource } from '@/lib/schoolCapabilities'
import { OfflineIndicator } from '@/components/OfflineIndicator'
import { putCachedData, getUserSession, putUserSession } from '@/lib/offline/db'
import { useT } from '@/lib/i18n'
import EventCenterWidget from '@/features/communication/EventCenterWidget'
import AssistantWidget from '../../admin/dashboard/_components/AssistantWidget'
import { useRouter } from 'next/navigation'
import Babillard from '@/features/communication/Babillard'
import CarnetLiaisonView from '@/features/carnet-liaison/CarnetLiaisonView'
import Messagerie from '@/features/messagerie'
import ChangePasswordModal from '@/components/ChangePasswordModal'
import ModeTestBanner from '@/components/ModeTestBanner'

interface SessionUser {
  userId: string
  role: string
  nomComplet?: string
  firstName?: string
  permissions?: string[]
}

const PARENT_SECTIONS: ParentSection[] = ['children', 'child-profile', 'grades', 'attendance', 'homework', 'documents', 'health-tracking', 'academic-profile', 'payments', 'timetable', 'settings', 'library', 'apee', 'notifications', 'babillard', 'carnet-liaison', 'messagerie']
const PARENT_ASSISTANT_SUGGESTIONS = [
  'Quelles sont les dernières notes de mon enfant ?',
  'Mon enfant a-t-il des factures impayées ?',
  'Quel est le taux de présence de mon enfant ce mois-ci ?',
]

let toastId = 0

type SchoolInfo = SchoolCapabilitySource & { name: string; logoUrl: string | null }

export default function ParentDashboard() {
  const tnav = useT('navigation')
  const router = useRouter()
  const TITLES: Record<ParentSection, string> = {
    children:   tnav('pageTitle.parent_children'),
    'child-profile': tnav('pageTitle.parent_childProfile'),
    grades:     tnav('pageTitle.parent_grades'),
    attendance: tnav('pageTitle.parent_attendance'),
    homework:   tnav('pageTitle.parent_homework'),
    documents:  tnav('pageTitle.parent_documents'),
    'health-tracking':  tnav('pageTitle.parent_healthTracking'),
    'academic-profile': tnav('pageTitle.parent_academicProfile'),
    payments:   tnav('pageTitle.parent_payments'),
    apee:       tnav('pageTitle.parent_apee'),
    notifications: tnav('pageTitle.parent_notifications'),
    timetable:  tnav('pageTitle.parent_timetable'),
    settings:   tnav('pageTitle.parent_settings'),
    library:    tnav('pageTitle.parent_library'),
    babillard:  tnav('sidebar.babillard'),
    'carnet-liaison': tnav('sidebar.carnetLiaison'),
    messagerie: tnav('sidebar.messagerie'),
  }
  const [section, setSection] = useState<ParentSection>('children')
  const [visitedSections, setVisitedSections] = useState<Set<ParentSection>>(() => new Set(['children']))

  useEffect(() => {
    setVisitedSections(prev => {
      if (prev.has(section)) return prev
      const next = new Set(prev)
      next.add(section)
      return next
    })
  }, [section])

  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [user, setUser] = useState<UserInfo | null>(null)
  const [school, setSchool] = useState<SchoolInfo | null>(null)
  const [changePwdOpen, setChangePwdOpen] = useState(false)

  // Lecture session depuis localStorage (stockée au login) + restauration Dexie offline
  useEffect(() => {
    try {
      const raw = localStorage.getItem('zekoulabia_user')
      if (raw) {
        const sessionUser = JSON.parse(raw) as SessionUser
        setUser({ id: sessionUser.userId, firstName: sessionUser.firstName ?? '', lastName: sessionUser.nomComplet?.split(' ').slice(1).join(' ') ?? '', email: '', role: sessionUser.role })
        getUserSession(sessionUser.userId).then(saved => {
          if (saved) {
            if (saved.schoolInfo) setSchool(saved.schoolInfo as SchoolInfo)
            if (saved.fullProfile) setUser(saved.fullProfile as unknown as UserInfo)
          }
        }).catch(() => {})
      }
      const params = new URLSearchParams(window.location.search)
      const convId = params.get('conversationId')
      const targetSection = params.get('section')
      if (convId) {
        setSection('messagerie')
        setTimeout(() => {
          window.dispatchEvent(new CustomEvent('zekoulabia:open-conversation', { detail: { conversationId: convId } }))
        }, 150)
      } else if (targetSection && PARENT_SECTIONS.includes(targetSection as ParentSection)) {
        setSection(targetSection as ParentSection)
      }
    } catch { /* silencieux — données absentes ou corrompues */ }

    const handleUserUpdated = (e: Event) => {
      const customEvent = e as CustomEvent
      if (customEvent.detail) {
        setUser(prev => prev ? { ...prev, ...customEvent.detail } : customEvent.detail)
      }
    }
    window.addEventListener('zekoulabia:user-updated', handleUserUpdated)
    return () => window.removeEventListener('zekoulabia:user-updated', handleUserUpdated)
  }, [])

  // Infos école + utilisateur — fetch en arrière-plan
  useEffect(() => {
    fetchApi('/api/v2/users/me', { credentials: 'include' })
      .then(r => {
        if (r.status === 401) {
          try { localStorage.removeItem('zekoulabia_user') } catch { /* ignore */ }
          router.replace('/login')
          return Promise.reject('auth')
        }
        return r.json()
      })
      .then(d => {
        if (d.success) {
          setUser(d.data)
          try {
            const raw = localStorage.getItem('zekoulabia_user')
            if (raw) {
              const u = JSON.parse(raw)
              putUserSession({ userId: u.userId, role: u.role, fullProfile: d.data }).catch(() => {})
            }
          } catch { /* ignore */ }
        }
      })
      .catch(err => { if (err !== 'auth') console.warn('[parent-dashboard] Erreur réseau:', err) })

    fetchApi('/api/v2/school/me', { credentials: 'include' })
      .then(r => r.json())
      .then(d => {
        if (d.success) {
          setSchool(d.data)
          try {
            const raw = localStorage.getItem('zekoulabia_user')
            if (raw) {
              const u = JSON.parse(raw)
              putUserSession({ userId: u.userId, role: u.role, schoolInfo: d.data }).catch(() => {})
            }
          } catch { /* ignore */ }
        }
      })
      .catch(() => {})
  }, [router])

  useEffect(() => {
    if (!user || !navigator.onLine) return
    const uid = user.id
    ;(async () => {
      try {
        const childrenRes = await fetchApi('/api/v2/parent/children', { credentials: 'include' }).then(r => r.json()).catch(() => null)
        if (!childrenRes?.success || !Array.isArray(childrenRes.data)) return
        const children = childrenRes.data
        await putCachedData(`parent:children:${uid}`, children)
        await putCachedData(`parent:attendance:${uid}`, children)

        const rcRes = await fetchApi('/api/v2/report-cards', { credentials: 'include' }).then(r => r.json()).catch(() => null)
        await putCachedData(`parent:grades:${uid}`, { children, bulletins: rcRes?.reportCards ?? [] })

        const invRes = await fetchApi('/api/v2/parent/invoices?limit=50', { credentials: 'include' }).then(r => r.json()).catch(() => null)
        if (invRes?.data) {
          await putCachedData(`parent:invoices:${uid}:all`, invRes.data)
        }

        // 1. Précharger les années et séquences académiques
        const ayRes = await fetchApi('/api/v2/academic-years', { credentials: 'include' }).then(r => r.json()).catch(() => null)
        let sequences: { id: string; name: string }[] = []
        if (ayRes?.success && Array.isArray(ayRes.data)) {
          await putCachedData('parent:academic-years', ayRes.data)
          type AyYear = { isCurrent?: boolean; periods?: Array<{ sequences?: Array<{ id: string; name: string }> }> }
          const years = ayRes.data as AyYear[]
          const curYear = years.find((y) => y.isCurrent) ?? years[0]
          if (curYear?.periods) {
            for (const p of curYear.periods) {
              for (const s of p.sequences ?? []) {
                sequences.push({ id: s.id, name: s.name })
              }
            }
          }
        }

        // 2. Précharger la configuration de la grille d'emploi du temps
        const gridRes = await fetchApi('/api/v2/timetable-grid-config', { credentials: 'include' }).then(r => r.json()).catch(() => null)
        if (gridRes?.success && gridRes.data) {
          await putCachedData('parent:timetable-grid-config', gridRes.data)
        }

        // 2bis. Précharger toutes les factures (vue par défaut du parent)
        const allInvRes = await fetchApi('/api/v2/parent/invoices?limit=50', { credentials: 'include' }).then(r => r.json()).catch(() => null)
        if (allInvRes?.data) {
          await putCachedData(`parent:invoices:${uid}:all`, allInvRes.data)
        }

        // 3. Précharger pour chaque enfant : notes séquentielles, assiduité, cahier de texte, emploi du temps, profil académique
        for (const child of children) {
          const sid = child.studentId
          if (!sid) continue

          // Notes par séquence
          for (const seq of sequences) {
            const [gRes, avgRes] = await Promise.all([
              fetchApi(`/api/v2/grades?studentId=${sid}&sequenceId=${seq.id}`, { credentials: 'include' }).then(r => r.json()).catch(() => null),
              child.classeId
                ? fetchApi(`/api/v2/grades/average/${sid}?classId=${child.classeId}&sequenceId=${seq.id}`, { credentials: 'include' }).then(r => r.json()).catch(() => null)
                : Promise.resolve(null),
            ])
            if (gRes?.data || avgRes?.data !== undefined) {
              await putCachedData(`parent:grades:seq:${sid}:${seq.id}`, {
                grades: gRes?.data ?? [],
                avg: avgRes?.data?.average ?? null,
              })
            }
          }

          // Journal d'assiduité
          const attRes = await fetchApi(`/api/v2/attendance?studentId=${sid}&limit=50`, { credentials: 'include' }).then(r => r.json()).catch(() => null)
          if (attRes?.records) {
            await putCachedData(`parent:attendance:journal:${sid}`, attRes.records)
          }

          // Cahier de texte et emploi du temps de la classe
          if (child.classeId) {
            const [cahierRes, ttRes] = await Promise.all([
              fetchApi(`/api/v2/pedagogie/cahier-de-texte?classId=${child.classeId}&limit=100`, { credentials: 'include' }).then(r => r.json()).catch(() => null),
              fetchApi(`/api/v2/timetables?classId=${child.classeId}`, { credentials: 'include' }).then(r => r.json()).catch(() => null),
            ])
            if (cahierRes?.success && Array.isArray(cahierRes.data)) {
              await putCachedData(`parent:cahier:${sid}:${child.classeId}`, cahierRes.data)
            }
            if (ttRes?.success && ttRes.data) {
              await putCachedData(`parent:timetables:class:${child.classeId}`, ttRes.data)
            }
          }

          // Factures filtrées par enfant
          const childInvRes = await fetchApi(`/api/v2/parent/invoices?limit=50&studentId=${sid}`, { credentials: 'include' }).then(r => r.json()).catch(() => null)
          if (childInvRes?.data) {
            await putCachedData(`parent:invoices:${uid}:${sid}`, childInvRes.data)
          }

          // Profil académique
          const acadRes = await fetchApi(`/api/v2/students/${sid}/academic-profile`, { credentials: 'include' }).then(r => r.json()).catch(() => null)
          if (acadRes?.success && acadRes.data) {
            await putCachedData(`student:academic-profile:${sid}`, acadRes.data)
          }

          // Prêts de bibliothèque pour cet enfant
          try {
            const loanRes = await fetchApi(`/api/v2/library/my-loans?studentId=${sid}`, { credentials: 'include' }).then(r => r.json()).catch(() => null)
            const loanList = loanRes?.success && Array.isArray(loanRes.data) ? loanRes.data : []
            await putCachedData(`parent-library-${sid}`, loanList)
          } catch { /* ignore */ }
        }

        // 4. Transparence APEE
        try {
          const [rSolde, rTx] = await Promise.all([
            fetchApi('/api/v2/apee/solde', { credentials: 'include' }).then(r => r.json()).catch(() => null),
            fetchApi('/api/v2/apee/transactions', { credentials: 'include' }).then(r => r.json()).catch(() => null),
          ])
          const dSolde = rSolde?.success ? rSolde.data : null
          const dTx = rTx?.success && Array.isArray(rTx.data) ? rTx.data : []
          await putCachedData('parent-apee', { solde: dSolde, transactions: dTx })
        } catch { /* ignore */ }

        // 5. Messagerie : conversations et messages récents du parent
        try {
          const convRes = await fetchApi('/api/v2/messagerie/conversations', { credentials: 'include' }).then(r => r.json()).catch(() => null)
          if (convRes?.success && Array.isArray(convRes.data)) {
            await putCachedData(`messagerie:conversations:${uid}`, convRes.data)
            await putCachedData('messagerie:conversations', convRes.data)

            for (const c of convRes.data.slice(0, 5)) {
              if (c?.id) {
                try {
                  const msgRes = await fetchApi(`/api/v2/messagerie/conversations/${c.id}/messages`, { credentials: 'include' }).then(r => r.json()).catch(() => null)
                  if (msgRes?.success && Array.isArray(msgRes.data)) {
                    await putCachedData(`messagerie:messages:${c.id}`, msgRes.data)
                  }
                } catch { /* ignore */ }
              }
            }
          }
        } catch { /* ignore */ }

        // 6. Babillard officiel & compteurs
        try {
          const babRes = await fetchApi('/api/v2/babillard?tab=tous', { credentials: 'include' }).then(r => r.json()).catch(() => null)
          const babItems = babRes?.data || babRes?.publications || []
          if (Array.isArray(babItems)) {
            await putCachedData('babillard:publications:all', babItems)
            const counts = babRes?.counts ? {
              all: babRes.counts.tous ?? babItems.length,
              pinned: babRes.counts.une ?? 0,
              for_me: babRes.counts.pourMoi ?? 0,
              unread: babRes.counts.nonLus ?? 0,
              archives: babRes.counts.archives ?? 0,
            } : {
              all: babItems.length,
              pinned: (babItems as Array<{ isPinned?: boolean; pinned?: boolean }>).filter((p) => p.isPinned || p.pinned).length,
              for_me: babItems.length,
              unread: 0,
              archives: 0,
            }
            await putCachedData('babillard:counts', counts)
          }
        } catch { /* ignore */ }
        // 7. Carnet de liaison (uniquement pour les établissements du cycle primaire/maternelle)
        if (resolveSchoolCapabilities(school).carnetLiaison) {
          try {
            const [tplRes, inboxRes] = await Promise.all([
              fetchApi('/api/v2/carnet-liaison/templates', { credentials: 'include' }).then(r => r.json()).catch(() => null),
              fetchApi('/api/v2/carnet-liaison/parent/inbox', { credentials: 'include' }).then(r => r.json()).catch(() => null),
            ])
            if (tplRes?.success && Array.isArray(tplRes.data)) await putCachedData('carnet:templates', tplRes.data)
            if (inboxRes?.success && inboxRes.data) {
              await putCachedData('carnet:parent:inbox:ALL', {
                items: Array.isArray(inboxRes.data.items) ? inboxRes.data.items : [],
                unreadCarnetCount: Number(inboxRes.data.unreadCarnetCount ?? 0),
                pendingConfirmationsCount: Number(inboxRes.data.pendingConfirmationsCount ?? 0),
              })
            }
          } catch { /* ignore */ }
        }
      } catch { /* silent */ }
    })()
  }, [user, school])

  const showToast = useCallback((msg: string, type: Toast['type'] = 'success') => {
    const id = ++toastId
    setToasts(prev => [...prev, { id, msg, type }])
  }, [])

  const removeToast = useCallback((id: number) => {
    setToasts(prev => prev.filter(t => t.id !== id))
  }, [])

  const sProps = { onToast: showToast }

  // Navigation temps réel déclenchée par l'assistant IA (copilot) : quand il répond à
  // une question, on bascule vers l'écran concerné pour que l'information soit visible.
  useEffect(() => {
    const onNavigate = (e: Event) => {
      const navSection = (e as CustomEvent<{ section?: string }>).detail?.section
      if (navSection && PARENT_SECTIONS.includes(navSection as ParentSection)) setSection(navSection as ParentSection)
    }
    window.addEventListener('zekoulabia:navigate', onNavigate)
    return () => window.removeEventListener('zekoulabia:navigate', onNavigate)
  }, [])

  const capabilities = resolveSchoolCapabilities(school)
  useEffect(() => {
    if (section === 'carnet-liaison' && !capabilities.carnetLiaison) setSection('children')
  }, [section, capabilities.carnetLiaison])

  return (
    <div style={{ display: 'flex', height: '100dvh', overflow: 'hidden', background: 'var(--bg)', fontFamily: 'var(--font-nunito),Nunito,sans-serif' }}>
      <ParentSidebar current={section} onChange={setSection} onLogout={logoutUser} user={user} school={school} capabilities={capabilities} mobileOpen={mobileNavOpen} onMobileClose={() => setMobileNavOpen(false)} />

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: 0 }}>
        <ParentTopbar
          title={TITLES[section]}
          onMenuClick={() => setMobileNavOpen(true)}
          onChangePassword={() => setChangePwdOpen(true)}
          onNavigate={s => setSection(s as ParentSection)}
          user={user}
          onLogout={logoutUser}
          onToast={showToast}
        />
        <ModeTestBanner />
        <EventCenterWidget />
        <SoldeAlertBanner onNav={s => setSection(s as ParentSection)} />

        <main className="pb-[calc(68px+env(safe-area-inset-bottom,0px))] md:pb-0" style={{ flex: 1, overflow: 'hidden', background: 'var(--bg)' }}>
          <div style={{ display: section === 'children' ? 'contents' : 'none' }}>
            <SectionParentChildren onNav={s => setSection(s as ParentSection)} {...sProps} userId={user?.id} />
          </div>
          {visitedSections.has('child-profile') && (
            <div style={{ display: section === 'child-profile' ? 'contents' : 'none' }}>
              <SectionParentChildProfile userId={user?.id} onNav={s => setSection(s as ParentSection)} onToast={showToast} />
            </div>
          )}
          {visitedSections.has('grades') && (
            <div style={{ display: section === 'grades' ? 'contents' : 'none' }}>
              <SectionParentGrades {...sProps} userId={user?.id} />
            </div>
          )}
          {visitedSections.has('academic-profile') && (
            <div style={{ display: section === 'academic-profile' ? 'contents' : 'none' }}>
              <SectionParentAcademicProfile userId={user?.id} onNav={s => setSection(s as ParentSection)} />
            </div>
          )}
          {visitedSections.has('health-tracking') && (
            <div style={{ display: section === 'health-tracking' ? 'contents' : 'none' }}>
              <SectionParentHealthTracking userId={user?.id} onNav={s => setSection(s as ParentSection)} />
            </div>
          )}
          {visitedSections.has('attendance') && (
            <div style={{ display: section === 'attendance' ? 'contents' : 'none' }}>
              <SectionParentAttendance {...sProps} userId={user?.id} />
            </div>
          )}
          {visitedSections.has('homework') && (
            <div style={{ display: section === 'homework' ? 'contents' : 'none' }}>
              <SectionParentHomework userId={user?.id} onToast={showToast} />
            </div>
          )}
          {visitedSections.has('documents') && (
            <div style={{ display: section === 'documents' ? 'contents' : 'none' }}>
              <SectionParentDocuments userId={user?.id} onToast={showToast} />
            </div>
          )}
          {visitedSections.has('payments') && (
            <div style={{ display: section === 'payments' ? 'contents' : 'none' }}>
              <SectionParentPayments {...sProps} userId={user?.id} />
            </div>
          )}
          {visitedSections.has('apee') && (
            <div style={{ display: section === 'apee' ? 'contents' : 'none' }}>
              <SectionParentAPEE {...sProps} />
            </div>
          )}
          {visitedSections.has('notifications') && (
            <div style={{ display: section === 'notifications' ? 'contents' : 'none' }}>
              <NotificationCenter onNav={s => setSection(s as ParentSection)} />
            </div>
          )}
          {visitedSections.has('timetable') && (
            <div style={{ display: section === 'timetable' ? 'contents' : 'none' }}>
              <SectionParentTimetable {...sProps} userId={user?.id} />
            </div>
          )}
          {visitedSections.has('settings') && (
            <div style={{ display: section === 'settings' ? 'contents' : 'none' }}>
              <SectionParentSettings user={user} onToast={showToast} onChangePassword={() => setChangePwdOpen(true)} />
            </div>
          )}
          {visitedSections.has('library') && (
            <div style={{ display: section === 'library' ? 'contents' : 'none' }}>
              <SectionParentLibrary userId={user?.id} />
            </div>
          )}
          {visitedSections.has('babillard') && (
            <div style={{ display: section === 'babillard' ? 'contents' : 'none' }}>
              <Babillard role={user?.role ?? 'PARENT'} title={tnav('sidebar.babillard')} subtitle={tnav('group.communication')} currentUserId={user?.id} />
            </div>
          )}
          {visitedSections.has('carnet-liaison') && capabilities.carnetLiaison && (
            <div style={{ display: section === 'carnet-liaison' ? 'contents' : 'none' }}>
              <CarnetLiaisonView role="PARENT" onToast={showToast} />
            </div>
          )}
          {visitedSections.has('messagerie') && (
            <div style={{ display: section === 'messagerie' ? 'contents' : 'none' }}>
              <Messagerie />
            </div>
          )}
        </main>
      </div>

      {changePwdOpen && <ChangePasswordModal onClose={() => setChangePwdOpen(false)} onToast={showToast} />}
      <ParentToast toasts={toasts} onRemove={removeToast} />
      <OfflineIndicator />
      <AssistantWidget section={section} rolePrefix="parent" suggestions={PARENT_ASSISTANT_SUGGESTIONS} />
      <ParentBottomNav current={section} onChange={setSection} onOpenMenu={() => setMobileNavOpen(true)} />
    </div>
  )
}
