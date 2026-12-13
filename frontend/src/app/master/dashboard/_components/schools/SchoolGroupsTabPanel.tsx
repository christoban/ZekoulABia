'use client'

import { useEffect, useState, useCallback } from 'react'
import {
  Building2,
  CheckCircle2,
  Copy,
  Loader2,
  PauseCircle,
  PlayCircle,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react'
import { confirmAction } from '@/components/shell/ConfirmDialog'

interface CompartmentDto {
  schoolId: string
  name: string
  subdomain: string
  status: string
  subsystem: string
  educationType: string
  type: string
  governanceMode: 'SELF_ADMIN' | 'DELEGATED'
  adminEmail: string | null
  adminName: string | null
}

export interface SchoolGroupListItem {
  id: string
  name: string
  status: string
  planTier: string
  createdAt: string
  approvedAt: string | null
  owner: { id: string; name: string; email: string; isActive: boolean }
  compartments: CompartmentDto[]
}

const STATUS_META: Record<string, { label: string; bg: string; color: string }> = {
  PENDING_APPROVAL: { label: 'À approuver', bg: 'var(--amber-light)', color: 'var(--amber)' },
  ACTIVE: { label: 'Actif', bg: 'var(--green-light)', color: 'var(--green)' },
  SUSPENDED: { label: 'Suspendu', bg: 'var(--red-light)', color: 'var(--red)' },
  APPROVED: { label: 'Approuvé (config)', bg: 'var(--blue-light)', color: 'var(--blue)' },
  PENDING: { label: 'En attente', bg: 'var(--bg2)', color: 'var(--text3)' },
}

interface Props {
  searchTerm: string
  onToast: (msg: string, type?: 'success' | 'error' | 'info') => void
  onRefreshSchools: () => void
  onCountChange?: (count: number) => void
}

export default function SchoolGroupsTabPanel({ searchTerm, onToast, onRefreshSchools, onCountChange }: Props) {
  const [groups, setGroups] = useState<SchoolGroupListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [lastLinks, setLastLinks] = useState<{ label: string; url: string }[]>([])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/v2/master/school-groups', { credentials: 'include' })
      const data = await res.json()
      if (res.ok && data.success) {
        const rows = (data.data?.groups ?? []) as SchoolGroupListItem[]
        setGroups(rows)
        onCountChange?.(rows.length)
      }
    } catch {
      onToast('Impossible de charger les groupes scolaires.', 'error')
    } finally {
      setLoading(false)
    }
  }, [onCountChange, onToast])

  useEffect(() => {
    void load()
  }, [load])

  const handleApprove = async (g: SchoolGroupListItem) => {
    const ok = await confirmAction(
      `Approuver le groupe « ${g.name} » ? Cette validation unique activera automatiquement ses ${g.compartments.length} compartiment(s) initiaux et enverra les invitations aux directeurs délégués.`,
    )
    if (!ok) return
    setBusyId(g.id)
    try {
      const res = await fetch(`/api/v2/master/school-groups/${g.id}/approve`, {
        method: 'POST',
        credentials: 'include',
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.message || 'Échec approbation')
      onToast(`Groupe « ${g.name} » approuvé !`, 'success')
      const links = (data.data?.delegatedActivationLinks ?? []) as { schoolName: string; email: string; activationUrl: string }[]
      if (links.length > 0) {
        setLastLinks(links.map((l) => ({ label: `${l.schoolName} (${l.email})`, url: l.activationUrl })))
      }
      await load()
      onRefreshSchools()
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erreur', 'error')
    } finally {
      setBusyId(null)
    }
  }

  const handleToggleStatus = async (g: SchoolGroupListItem) => {
    const isSusp = g.status === 'SUSPENDED'
    const ok = await confirmAction(
      isSusp ? `Réactiver le groupe « ${g.name} » ?` : `Suspendre l'accès fondateur du groupe « ${g.name} » ?`,
    )
    if (!ok) return
    setBusyId(g.id)
    try {
      const res = await fetch(`/api/v2/master/school-groups/${g.id}/${isSusp ? 'reactivate' : 'suspend'}`, {
        method: 'POST',
        credentials: 'include',
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.message || 'Erreur')
      onToast(isSusp ? 'Groupe réactivé.' : 'Groupe suspendu.', 'success')
      await load()
      onRefreshSchools()
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erreur', 'error')
    } finally {
      setBusyId(null)
    }
  }

  const q = searchTerm.trim().toLowerCase()
  const filtered = q
    ? groups.filter(
        (g) =>
          g.name.toLowerCase().includes(q) ||
          g.owner.name.toLowerCase().includes(q) ||
          g.owner.email.toLowerCase().includes(q) ||
          g.compartments.some((c) => c.name.toLowerCase().includes(q)),
      )
    : groups

  if (loading) {
    return (
      <div className="py-14 flex justify-center">
        <Loader2 size={22} className="animate-spin" style={{ color: 'var(--primary)' }} />
      </div>
    )
  }

  return (
    <div className="p-3.5 md:p-4 flex flex-col gap-3.5">
      {lastLinks.length > 0 && (
        <div className="rounded-xl p-3 flex flex-col gap-2" style={{ background: 'var(--amber-light)', border: '1px solid var(--amber)' }}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold" style={{ color: 'var(--amber)' }}>
              Mode test · Liens d&apos;activation générés pour les directeurs délégués
            </span>
            <button type="button" onClick={() => setLastLinks([])} className="bg-transparent border-none cursor-pointer" style={{ color: 'var(--amber)' }}>
              <X size={14} />
            </button>
          </div>
          {lastLinks.map((l) => (
            <div key={l.url} className="flex flex-wrap items-center justify-between gap-2 text-xs p-2 rounded-lg" style={{ background: 'var(--surface)' }}>
              <span className="font-bold truncate" style={{ color: 'var(--text)' }}>{l.label}</span>
              <button
                type="button"
                onClick={() => { void navigator.clipboard.writeText(l.url); onToast('Lien copié.', 'success') }}
                className="px-2.5 py-1 rounded-md text-xs font-bold flex items-center gap-1 cursor-pointer border-none text-white"
                style={{ background: 'var(--primary)' }}
              >
                <Copy size={12} /> Copier
              </button>
            </div>
          ))}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="py-12 text-center" style={{ color: 'var(--text3)' }}>
          <Building2 size={28} className="mx-auto mb-2" />
          <div className="text-sm font-bold" style={{ color: 'var(--text)' }}>Aucun groupe scolaire multi-compartiments</div>
          <p className="text-xs mt-1 max-w-md mx-auto">
            Invitez simplement un établissement via « + Inviter une école » : dès que le fondateur choisit « Groupe scolaire multi-compartiments étanches » dans son formulaire d&apos;inscription, son dossier apparaît ici pour validation unique.
          </p>
        </div>
      ) : (
        filtered.map((g) => {
          const st = STATUS_META[g.status] ?? { label: g.status, bg: 'var(--bg2)', color: 'var(--text2)' }
          return (
            <div key={g.id} className="rounded-xl p-4 flex flex-col gap-3" style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
              <div className="flex flex-wrap items-start justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm md:text-base font-extrabold" style={{ color: 'var(--text)' }}>{g.name}</span>
                    <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full" style={{ background: st.bg, color: st.color }}>
                      {st.label}
                    </span>
                  </div>
                  <div className="text-xs mt-1" style={{ color: 'var(--text3)' }}>
                    Fondateur : <strong style={{ color: 'var(--text2)' }}>{g.owner.name}</strong> ({g.owner.email}) · {g.compartments.length} compartiment(s)
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {g.status === 'PENDING_APPROVAL' && (
                    <button
                      type="button"
                      disabled={busyId === g.id}
                      onClick={() => void handleApprove(g)}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-extrabold text-white flex items-center gap-1.5 cursor-pointer border-none"
                      style={{ background: 'var(--green)' }}
                    >
                      {busyId === g.id ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                      Approuver le groupe
                    </button>
                  )}
                  {g.status !== 'PENDING_APPROVAL' && (
                    <button
                      type="button"
                      disabled={busyId === g.id}
                      onClick={() => void handleToggleStatus(g)}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      style={{ background: 'var(--surface)', color: g.status === 'SUSPENDED' ? 'var(--green)' : 'var(--red)', border: '1px solid var(--border)' }}
                    >
                      {g.status === 'SUSPENDED' ? <PlayCircle size={14} /> : <PauseCircle size={14} />}
                      {g.status === 'SUSPENDED' ? 'Réactiver' : 'Suspendre'}
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {g.compartments.map((c) => {
                  const cst = STATUS_META[c.status] ?? { label: c.status, bg: 'var(--bg2)', color: 'var(--text2)' }
                  return (
                    <div key={c.schoolId} className="rounded-lg p-2.5 flex flex-col gap-1" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold truncate" style={{ color: 'var(--text)' }}>{c.name}</span>
                        <span className="text-[10.5px] font-extrabold px-2 py-0.5 rounded-full shrink-0" style={{ background: cst.bg, color: cst.color }}>
                          {cst.label}
                        </span>
                      </div>
                      <div className="text-[11px] flex flex-wrap items-center gap-2" style={{ color: 'var(--text3)' }}>
                        <span>{c.subsystem} · {c.type}</span>
                        <span className="inline-flex items-center gap-1 font-bold" style={{ color: c.governanceMode === 'SELF_ADMIN' ? 'var(--primary)' : 'var(--blue)' }}>
                          {c.governanceMode === 'SELF_ADMIN' ? <ShieldCheck size={12} /> : <UserCheck size={12} />}
                          {c.governanceMode === 'SELF_ADMIN' ? 'Auto-administré' : `Délégué (${c.adminName || c.adminEmail})`}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })
      )}
    </div>
  )
}

