'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowLeftRight, Building2, ChevronDown, Loader2, School } from 'lucide-react'

export interface ManagedCompartmentOption {
  schoolId: string
  schoolName: string
  subdomain: string
  status: string
}

interface Props {
  mode: 'from-group' | 'from-admin'
  managedSchools?: ManagedCompartmentOption[]
  onError?: (msg: string) => void
}

const ADMIN_SWITCHER_CACHE_KEY = 'zekoulabia_admin_group_switcher'

export default function GroupPortalSwitcher({ mode, managedSchools = [], onError }: Props) {
  const [open, setOpen] = useState(false)
  const [switching, setSwitching] = useState(false)
  const [adminCtx, setAdminCtx] = useState<{
    hasGroupPortal: boolean
    groupName?: string
  }>({ hasGroupPortal: false })
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [])

  useEffect(() => {
    if (mode !== 'from-admin') return
    try {
      const cached = localStorage.getItem(ADMIN_SWITCHER_CACHE_KEY)
      if (cached) {
        const parsed = JSON.parse(cached) as { hasGroupPortal?: boolean; groupName?: string }
        if (parsed.hasGroupPortal) {
          setAdminCtx({ hasGroupPortal: true, groupName: parsed.groupName })
        }
      }
    } catch {
      // ignorer cache corrompu
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) return

    let active = true
    fetch('/api/v2/group/auth/switcher-context', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d?.success) return
        const next = {
          hasGroupPortal: Boolean(d.data?.hasGroupPortal),
          groupName: d.data?.groupName as string | undefined,
        }
        setAdminCtx(next)
        try {
          if (next.hasGroupPortal) {
            localStorage.setItem(ADMIN_SWITCHER_CACHE_KEY, JSON.stringify(next))
          } else {
            localStorage.removeItem(ADMIN_SWITCHER_CACHE_KEY)
          }
        } catch {
          // quota
        }
      })
      .catch(() => {
        // hors-ligne : on garde l'état en cache
      })
    return () => {
      active = false
    }
  }, [mode])

  const switchToSchool = async (schoolId: string) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      onError?.('Connexion internet requise pour basculer vers un compartiment.')
      return
    }
    setSwitching(true)
    try {
      const res = await fetch('/api/v2/group/auth/switch-to-school', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schoolId }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.message || 'Bascule impossible')
      const dest = data.data?.redirectTo || '/admin/dashboard'
      window.location.href = dest
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Erreur lors de la bascule')
      setSwitching(false)
    }
  }

  const switchToGroup = async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      window.location.href = '/group/dashboard'
      return
    }
    setSwitching(true)
    try {
      const res = await fetch('/api/v2/group/auth/switch-to-group', {
        method: 'POST',
        credentials: 'include',
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.message || 'Bascule impossible')
      window.location.href = data.data?.redirectTo || '/group/dashboard'
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Erreur lors de la bascule')
      setSwitching(false)
    }
  }

  if (mode === 'from-admin') {
    if (!adminCtx.hasGroupPortal) return null
    return (
      <button
        type="button"
        disabled={switching}
        onClick={() => void switchToGroup()}
        title={adminCtx.groupName ? `Revenir à la Vue Groupe (${adminCtx.groupName})` : 'Revenir à la Vue Groupe'}
        className="h-[34px] md:h-9 px-2.5 rounded-[9px] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
        style={{
          background: 'var(--primary-subtle)',
          color: 'var(--primary)',
          border: '1px solid var(--primary)',
          fontFamily: 'inherit',
        }}
      >
        {switching ? <Loader2 size={14} className="animate-spin" /> : <Building2 size={14} />}
        <span className="hidden sm:inline">Vue Groupe</span>
      </button>
    )
  }

  const eligible = managedSchools.filter((s) => ['APPROVED', 'ACTIVE'].includes(s.status))
  if (eligible.length === 0) return null

  if (eligible.length === 1) {
    const only = eligible[0]
    return (
      <button
        type="button"
        disabled={switching}
        onClick={() => void switchToSchool(only.schoolId)}
        className="px-3 py-2 rounded-[10px] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
        style={{
          background: 'var(--primary-subtle)',
          color: 'var(--primary)',
          border: '1.5px solid var(--primary)',
          fontFamily: 'inherit',
        }}
      >
        {switching ? <Loader2 size={14} className="animate-spin" /> : <ArrowLeftRight size={14} />}
        <span>{only.status === 'APPROVED' ? `Configurer ${only.schoolName}` : `Administrer ${only.schoolName}`}</span>
      </button>
    )
  }

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        type="button"
        disabled={switching}
        onClick={() => setOpen((o) => !o)}
        className="px-3 py-2 rounded-[10px] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
        style={{
          background: 'var(--primary-subtle)',
          color: 'var(--primary)',
          border: '1.5px solid var(--primary)',
          fontFamily: 'inherit',
        }}
      >
        {switching ? <Loader2 size={14} className="animate-spin" /> : <ArrowLeftRight size={14} />}
        <span>Administrer un compartiment</span>
        <ChevronDown size={14} />
      </button>
      {open && (
        <div
          className="fixed inset-x-3 top-[60px] mx-auto max-w-[320px] sm:absolute sm:inset-x-auto sm:top-[calc(100%+6px)] sm:right-0 sm:w-[270px]"
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 12,
            boxShadow: '0 12px 28px rgba(0,0,0,0.18)',
            padding: 6,
            zIndex: 70,
          }}
        >
          {eligible.map((s) => (
            <button
              key={s.schoolId}
              type="button"
              onClick={() => {
                setOpen(false)
                void switchToSchool(s.schoolId)
              }}
              className="w-full text-left px-3 py-2.5 rounded-lg flex items-center gap-2.5 cursor-pointer bg-transparent border-none hover:bg-[var(--bg2)]"
              style={{ color: 'var(--text)', fontFamily: 'inherit' }}
            >
              <School size={15} color="var(--primary)" className="shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">{s.schoolName}</div>
                <div className="text-[11px]" style={{ color: 'var(--text3)' }}>
                  {s.status === 'APPROVED' ? 'À configurer (Phase 2)' : 'Espace Admin actif'}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

