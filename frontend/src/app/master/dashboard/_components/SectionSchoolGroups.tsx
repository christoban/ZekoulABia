'use client'

import { useEffect, useState, useCallback } from 'react'
import {
  Building2,
  CheckCircle2,
  Copy,
  Loader2,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  Users,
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
  pendingInviteEmail: string | null
}

interface SchoolGroupDto {
  id: string
  name: string
  status: string
  planTier: string
  createdAt: string
  approvedAt: string | null
  owner: { id: string; name: string; email: string; isActive: boolean }
  compartments: CompartmentDto[]
}

interface PendingGroupInviteDto {
  id: string
  groupName: string
  ownerName: string
  email: string
  planTier: string
  token: string
  expiresAt: string
  createdAt: string
}

interface Props {
  onToast: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void
}

const STATUS_META: Record<string, { label: string; bg: string; color: string }> = {
  PENDING_APPROVAL: { label: 'À approuver', bg: 'var(--amber-light)', color: 'var(--amber)' },
  ACTIVE: { label: 'Actif', bg: 'var(--green-light)', color: 'var(--green)' },
  SUSPENDED: { label: 'Suspendu', bg: 'var(--red-light)', color: 'var(--red)' },
  APPROVED: { label: 'Approuvé (config)', bg: 'var(--blue-light)', color: 'var(--blue)' },
  PENDING: { label: 'En attente', bg: 'var(--bg2)', color: 'var(--text3)' },
}

export default function SectionSchoolGroups({ onToast }: Props) {
  const [groups, setGroups] = useState<SchoolGroupDto[]>([])
  const [pendingInvites, setPendingInvites] = useState<PendingGroupInviteDto[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [groupName, setGroupName] = useState('')
  const [ownerName, setOwnerName] = useState('')
  const [email, setEmail] = useState('')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [lastLinks, setLastLinks] = useState<{ label: string; url: string }[]>([])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/v2/master/school-groups', { credentials: 'include' })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.message || 'Erreur de chargement')
      setGroups(data.data?.groups ?? [])
      setPendingInvites(data.data?.pendingInvites ?? [])
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erreur réseau', 'error')
    } finally {
      setLoading(false)
    }
  }, [onToast])

  useEffect(() => {
    void load()
  }, [load])

  const copyLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url)
      onToast('Lien copié dans le presse-papiers.', 'success')
    } catch {
      onToast('Impossible de copier automatiquement.', 'warning')
    }
  }

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      const res = await fetch('/api/v2/master/school-groups/invite', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ groupName, ownerName, email, notes }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.message || 'Erreur lors de l’invitation')
      onToast(`Invitation envoyée à ${email}`, 'success')
      if (data.data?.activationUrl) {
        setLastLinks([{ label: `Onboarding Groupe « ${groupName} »`, url: data.data.activationUrl }])
      }
      setInviteOpen(false)
      setGroupName('')
      setOwnerName('')
      setEmail('')
      setNotes('')
      await load()
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erreur', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const handleApprove = async (g: SchoolGroupDto) => {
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
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erreur', 'error')
    } finally {
      setBusyId(null)
    }
  }

  const handleToggleStatus = async (g: SchoolGroupDto) => {
    const isSusp = g.status === 'SUSPENDED'
    const ok = await confirmAction(
      isSusp ? `Réactiver le groupe « ${g.name} » ?` : `Suspendre l'accès fondateur du groupe « ${g.name} » ?`,
    )
    if (!ok) return
    setBusyId(g.id)
    try {
      const endpoint = isSusp ? 'reactivate' : 'suspend'
      const res = await fetch(`/api/v2/master/school-groups/${g.id}/${endpoint}`, {
        method: 'POST',
        credentials: 'include',
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.message || 'Erreur')
      onToast(isSusp ? 'Groupe réactivé.' : 'Groupe suspendu.', 'success')
      await load()
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erreur', 'error')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="h-full overflow-y-auto px-4 py-5 md:px-7 md:py-6" style={{ background: 'var(--bg)' }}>
      <div className="max-w-[1160px] mx-auto flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl md:text-2xl font-bold" style={{ fontFamily: 'var(--font-spectral),Spectral,serif', color: 'var(--text)' }}>
              Groupes Scolaires
            </h1>
            <p className="text-xs md:text-sm mt-0.5" style={{ color: 'var(--text3)' }}>
              Gouvernance multi-compartiments étanches · validation unique par groupe
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void load()}
              className="px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              style={{ background: 'var(--surface)', color: 'var(--text2)', border: '1px solid var(--border)' }}
            >
              <RefreshCw size={14} /> Actualiser
            </button>
            <button
              type="button"
              onClick={() => setInviteOpen(true)}
              className="px-3.5 py-2 rounded-lg text-xs md:text-sm font-extrabold text-white flex items-center gap-1.5 cursor-pointer border-none"
              style={{ background: 'linear-gradient(135deg,var(--primary),var(--primary-hover))' }}
            >
              <Plus size={15} /> Inviter un groupe
            </button>
          </div>
        </div>

        {lastLinks.length > 0 && (
          <div className="rounded-xl p-3.5 flex flex-col gap-2" style={{ background: 'var(--amber-light)', border: '1px solid var(--amber)' }}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold" style={{ color: 'var(--amber)' }}>
                Mode test · Liens d&apos;activation directs générés
              </span>
              <button type="button" onClick={() => setLastLinks([])} className="bg-transparent border-none cursor-pointer" style={{ color: 'var(--amber)' }}>
                <X size={15} />
              </button>
            </div>
            {lastLinks.map((l) => (
              <div key={l.url} className="flex flex-wrap items-center justify-between gap-2 text-xs p-2 rounded-lg" style={{ background: 'var(--surface)' }}>
                <span className="font-bold truncate" style={{ color: 'var(--text)' }}>{l.label}</span>
                <button
                  type="button"
                  onClick={() => void copyLink(l.url)}
                  className="px-2.5 py-1 rounded-md text-xs font-bold flex items-center gap-1 cursor-pointer border-none text-white"
                  style={{ background: 'var(--primary)' }}
                >
                  <Copy size={12} /> Copier le lien
                </button>
              </div>
            ))}
          </div>
        )}

        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader2 size={24} className="animate-spin" style={{ color: 'var(--primary)' }} />
          </div>
        ) : (
          <>
            {pendingInvites.length > 0 && (
              <div className="rounded-xl p-4" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                <div className="text-xs font-extrabold uppercase tracking-wider mb-3" style={{ color: 'var(--text3)' }}>
                  Invitations en attente d&apos;onboarding ({pendingInvites.length})
                </div>
                <div className="flex flex-col gap-2">
                  {pendingInvites.map((inv) => {
                    const url = typeof window !== 'undefined' ? `${window.location.origin}/group/onboarding/${inv.token}` : `/group/onboarding/${inv.token}`
                    return (
                      <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg" style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
                        <div className="min-w-0">
                          <div className="text-sm font-bold" style={{ color: 'var(--text)' }}>{inv.groupName}</div>
                          <div className="text-xs" style={{ color: 'var(--text3)' }}>
                            Fondateur : {inv.ownerName} ({inv.email}) · Expire le {new Date(inv.expiresAt).toLocaleDateString('fr-CM')}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void copyLink(url)}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          style={{ background: 'var(--surface)', color: 'var(--primary)', border: '1px solid var(--border)' }}
                        >
                          <Copy size={13} /> Copier lien onboarding
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {groups.length === 0 ? (
              <div className="rounded-xl p-10 text-center" style={{ background: 'var(--surface)', border: '1px dashed var(--border)' }}>
                <Building2 size={32} className="mx-auto mb-2" style={{ color: 'var(--text3)' }} />
                <div className="text-sm font-bold" style={{ color: 'var(--text)' }}>Aucun groupe scolaire enregistré</div>
                <p className="text-xs mt-1" style={{ color: 'var(--text3)' }}>
                  Cliquez sur « Inviter un groupe » pour créer un espace multi-compartiments étanche.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {groups.map((g) => {
                  const st = STATUS_META[g.status] ?? { label: g.status, bg: 'var(--bg2)', color: 'var(--text2)' }
                  return (
                    <div key={g.id} className="rounded-2xl p-4 md:p-5 flex flex-col gap-3" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-base md:text-lg font-extrabold" style={{ color: 'var(--text)' }}>{g.name}</span>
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
                              className="px-3.5 py-2 rounded-lg text-xs font-extrabold text-white flex items-center gap-1.5 cursor-pointer border-none"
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
                              style={{ background: 'var(--bg2)', color: g.status === 'SUSPENDED' ? 'var(--green)' : 'var(--red)', border: '1px solid var(--border)' }}
                            >
                              {g.status === 'SUSPENDED' ? <PlayCircle size={14} /> : <PauseCircle size={14} />}
                              {g.status === 'SUSPENDED' ? 'Réactiver' : 'Suspendre'}
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {g.compartments.map((c) => {
                          const cst = STATUS_META[c.status] ?? { label: c.status, bg: 'var(--bg2)', color: 'var(--text2)' }
                          return (
                            <div key={c.schoolId} className="rounded-xl p-3 flex flex-col gap-1.5" style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-bold truncate" style={{ color: 'var(--text)' }}>{c.name}</span>
                                <span className="text-[10.5px] font-extrabold px-2 py-0.5 rounded-full shrink-0" style={{ background: cst.bg, color: cst.color }}>
                                  {cst.label}
                                </span>
                              </div>
                              <div className="text-[11.5px] flex flex-wrap items-center gap-2" style={{ color: 'var(--text3)' }}>
                                <span>{c.subsystem} · {c.type}</span>
                                <span className="inline-flex items-center gap-1 font-bold" style={{ color: c.governanceMode === 'SELF_ADMIN' ? 'var(--primary)' : 'var(--blue)' }}>
                                  {c.governanceMode === 'SELF_ADMIN' ? <ShieldCheck size={12} /> : <UserCheck size={12} />}
                                  {c.governanceMode === 'SELF_ADMIN' ? 'Auto-administré (Fondateur)' : `Délégué (${c.adminName || c.adminEmail})`}
                                </span>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </>
        )}
      </div>

      {inviteOpen && (
        <div
          onClick={() => !submitting && setInviteOpen(false)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12 }}
        >
          <form
            onSubmit={handleInviteSubmit}
            onClick={(e) => e.stopPropagation()}
            className="p-5 md:p-6 flex flex-col gap-3"
            style={{ background: 'var(--surface)', borderRadius: 16, width: '100%', maxWidth: 'min(460px, 94vw)', maxHeight: '90dvh', overflowY: 'auto' }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-base font-extrabold" style={{ color: 'var(--text)' }}>
                <Users size={18} color="var(--primary)" /> Inviter un Groupe Scolaire
              </div>
              <button type="button" onClick={() => setInviteOpen(false)} className="bg-transparent border-none cursor-pointer" style={{ color: 'var(--text3)' }}>
                <X size={18} />
              </button>
            </div>
            <p className="text-xs m-0" style={{ color: 'var(--text3)' }}>
              Le fondateur recevra un lien dédié pour créer son espace Groupe et déclarer ses compartiments étanches (Option A ou Option B).
            </p>
            <label className="text-xs font-bold flex flex-col gap-1" style={{ color: 'var(--text2)' }}>
              Nom du Groupe Scolaire *
              <input required value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="Ex. Groupe Scolaire Les Étoiles" className="px-3 py-2 rounded-lg text-sm" style={{ background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)' }} />
            </label>
            <label className="text-xs font-bold flex flex-col gap-1" style={{ color: 'var(--text2)' }}>
              Nom complet du Fondateur *
              <input required value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="Ex. Dr Paul Mbarga" className="px-3 py-2 rounded-lg text-sm" style={{ background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)' }} />
            </label>
            <label className="text-xs font-bold flex flex-col gap-1" style={{ color: 'var(--text2)' }}>
              Email du Fondateur *
              <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="fondateur@groupe.cm" className="px-3 py-2 rounded-lg text-sm" style={{ background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)' }} />
            </label>
            <label className="text-xs font-bold flex flex-col gap-1" style={{ color: 'var(--text2)' }}>
              Notes internes (optionnel)
              <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Tarif négocié, nombre de sites…" className="px-3 py-2 rounded-lg text-sm" style={{ background: 'var(--bg)', color: 'var(--text)', border: '1px solid var(--border)' }} />
            </label>
            <div className="flex gap-2 mt-2">
              <button type="button" onClick={() => setInviteOpen(false)} className="flex-1 py-2.5 rounded-lg text-xs font-bold cursor-pointer" style={{ background: 'var(--bg2)', color: 'var(--text2)', border: '1px solid var(--border)' }}>
                Annuler
              </button>
              <button type="submit" disabled={submitting} className="flex-1 py-2.5 rounded-lg text-xs font-extrabold text-white border-none cursor-pointer" style={{ background: 'var(--primary)' }}>
                {submitting ? 'Envoi…' : 'Envoyer l’invitation'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

