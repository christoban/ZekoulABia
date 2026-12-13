'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { AlertCircle, Building2, CheckCircle2, Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react'
import ZekoulLogo from '@/components/brand/ZekoulLogo'
import ThemeToggle from '@/components/ThemeToggle'
import CompartmentEditorList, {
  createEmptyCompartment,
  type CompartmentDraft,
} from './_components/CompartmentEditorList'

interface InviteInfo {
  groupName: string
  ownerName: string
  email: string
  planTier: string
}

export default function GroupOnboardingPage() {
  const params = useParams<{ token: string }>()
  const token = String(params?.token ?? '')

  const [invite, setInvite] = useState<InviteInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [groupName, setGroupName] = useState('')
  const [ownerName, setOwnerName] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPwd, setConfirmPwd] = useState('')
  const [showPwd, setShowPwd] = useState(false)
  const [compartments, setCompartments] = useState<CompartmentDraft[]>(() => [
    createEmptyCompartment(0),
    createEmptyCompartment(1),
  ])
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [doneMessage, setDoneMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!token) return
    ;(async () => {
      try {
        const res = await fetch(`/api/v2/group/onboarding/invite/${encodeURIComponent(token)}`)
        const data = await res.json()
        if (!res.ok || !data.success) {
          setLoadError(data.message || 'Invitation invalide ou expirée.')
          return
        }
        const info = data.data as InviteInfo
        setInvite(info)
        setGroupName(info.groupName)
        setOwnerName(info.ownerName)
      } catch {
        setLoadError('Erreur réseau lors de la vérification de votre invitation.')
      } finally {
        setLoading(false)
      }
    })()
  }, [token])

  const validateStep1 = (): boolean => {
    setFormError(null)
    if (!groupName.trim() || !ownerName.trim()) {
      setFormError('Le nom du groupe et votre nom complet sont requis.')
      return false
    }
    if (password.length < 8) {
      setFormError('Le mot de passe doit contenir au moins 8 caractères (majuscule, minuscule, chiffre, caractère spécial).')
      return false
    }
    if (password !== confirmPwd) {
      setFormError('Les mots de passe ne correspondent pas.')
      return false
    }
    return true
  }

  const validateStep2 = (): boolean => {
    setFormError(null)
    if (compartments.length === 0) {
      setFormError('Ajoutez au moins un compartiment.')
      return false
    }
    for (let i = 0; i < compartments.length; i++) {
      const c = compartments[i]
      if (!c.name.trim()) {
        setFormError(`Veuillez saisir le nom du compartiment #${i + 1}.`)
        return false
      }
      if (c.governanceMode === 'DELEGATED') {
        if (!c.delegatedAdminName.trim() || !c.delegatedAdminEmail.includes('@')) {
          setFormError(`Nom et email valide du directeur requis pour « ${c.name} ».`)
          return false
        }
      }
    }
    return true
  }

  const handleSubmit = async () => {
    if (!validateStep1() || !validateStep2()) return
    setSubmitting(true)
    setFormError(null)
    try {
      const res = await fetch(`/api/v2/group/onboarding/invite/${encodeURIComponent(token)}/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          groupName: groupName.trim(),
          ownerName: ownerName.trim(),
          password,
          compartments: compartments.map((c) => ({
            name: c.name.trim(),
            subsystem: c.subsystem,
            educationType: c.educationType,
            schoolType: c.schoolType,
            city: c.city.trim() || null,
            region: c.region.trim() || null,
            governanceMode: c.governanceMode,
            delegatedAdminName: c.governanceMode === 'DELEGATED' ? c.delegatedAdminName.trim() : null,
            delegatedAdminEmail: c.governanceMode === 'DELEGATED' ? c.delegatedAdminEmail.trim().toLowerCase() : null,
          })),
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        setFormError(data.message || 'Erreur lors de la création du groupe.')
        return
      }
      setDoneMessage(data.data?.message || 'Votre groupe scolaire a été enregistré avec succès.')
    } catch {
      setFormError('Erreur réseau. Veuillez réessayer.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--bg)', fontFamily: 'var(--font-nunito),Nunito,sans-serif' }}>
      <header className="px-4 py-3 sm:px-8 flex items-center justify-between border-b" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
        <ZekoulLogo variant="horizontal" surface="auto" height={32} priority />
        <ThemeToggle />
      </header>

      <main className="max-w-[780px] mx-auto px-4 py-6 sm:py-10">
        {loading ? (
          <div className="py-20 flex justify-center">
            <Loader2 size={28} className="animate-spin" style={{ color: 'var(--primary)' }} />
          </div>
        ) : loadError ? (
          <div className="rounded-2xl p-6 text-center" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
            <AlertCircle size={36} className="mx-auto mb-3" color="var(--red)" />
            <h1 className="text-lg font-extrabold m-0" style={{ color: 'var(--text)' }}>Invitation indisponible</h1>
            <p className="text-sm mt-2" style={{ color: 'var(--text3)' }}>{loadError}</p>
          </div>
        ) : doneMessage ? (
          <div className="rounded-2xl p-6 sm:p-8 text-center flex flex-col items-center gap-3" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
            <CheckCircle2 size={44} color="var(--green)" />
            <h1 className="text-xl font-extrabold m-0" style={{ fontFamily: 'var(--font-spectral),Spectral,serif', color: 'var(--text)' }}>
              Groupe Scolaire enregistré !
            </h1>
            <p className="text-sm max-w-md m-0" style={{ color: 'var(--text2)', lineHeight: 1.6 }}>
              {doneMessage} Une fois votre groupe approuvé par ZekoulABia, vous pourrez vous connecter sur l&apos;Espace Groupe et tous vos compartiments seront débloqués automatiquement.
            </p>
            <a
              href="/group/login"
              className="mt-2 px-5 py-2.5 rounded-xl text-sm font-extrabold text-white no-underline"
              style={{ background: 'var(--primary)' }}
            >
              Aller à la connexion Groupe Scolaire →
            </a>
          </div>
        ) : (
          <div className="rounded-2xl p-5 sm:p-7 flex flex-col gap-5" style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}>
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold px-2.5 py-1 rounded-full mb-2" style={{ background: 'var(--primary-subtle)', color: 'var(--primary)' }}>
                <Building2 size={13} /> Onboarding Groupe Scolaire · Étape {step}/3
              </div>
              <h1 className="text-xl sm:text-2xl font-bold m-0" style={{ fontFamily: 'var(--font-spectral),Spectral,serif', color: 'var(--text)' }}>
                {step === 1 ? 'Votre compte Fondateur / Chef de Groupe' : step === 2 ? 'Déclarez vos compartiments étanches' : 'Récapitulatif avant envoi'}
              </h1>
              <p className="text-xs sm:text-sm mt-1 mb-0" style={{ color: 'var(--text3)' }}>
                {step === 1
                  ? 'Ce compte vous donne une supervision consolidée sur tous vos établissements.'
                  : step === 2
                    ? 'Chaque compartiment dispose de ses propres élèves, notes, classes et finances totalement séparés.'
                    : 'Vérifiez vos compartiments avant de soumettre le dossier pour validation unique.'}
              </p>
            </div>

            {formError && (
              <div className="p-3 rounded-xl text-xs font-bold flex items-center gap-2" style={{ background: 'var(--red-light)', color: 'var(--red)' }}>
                <AlertCircle size={16} className="shrink-0" /> {formError}
              </div>
            )}

            {step === 1 && (
              <div className="flex flex-col gap-3.5">
                <label className="text-xs font-bold flex flex-col gap-1" style={{ color: 'var(--text2)' }}>
                  Nom du Groupe Scolaire *
                  <input value={groupName} onChange={(e) => setGroupName(e.target.value)} className="px-3 py-2.5 rounded-lg text-sm" style={{ background: 'var(--bg)', color: 'var(--text)', border: '1.5px solid var(--border)' }} />
                </label>
                <label className="text-xs font-bold flex flex-col gap-1" style={{ color: 'var(--text2)' }}>
                  Nom complet du Fondateur *
                  <input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className="px-3 py-2.5 rounded-lg text-sm" style={{ background: 'var(--bg)', color: 'var(--text)', border: '1.5px solid var(--border)' }} />
                </label>
                <label className="text-xs font-bold flex flex-col gap-1" style={{ color: 'var(--text2)' }}>
                  Email du compte Fondateur (lié à l&apos;invitation)
                  <input disabled value={invite?.email ?? ''} className="px-3 py-2.5 rounded-lg text-sm opacity-75" style={{ background: 'var(--bg2)', color: 'var(--text2)', border: '1.5px solid var(--border)' }} />
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="text-xs font-bold flex flex-col gap-1" style={{ color: 'var(--text2)' }}>
                    Mot de passe *
                    <div className="relative">
                      <input type={showPwd ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Min. 8 car., Maj, min, chiffre, spécial" className="w-full px-3 py-2.5 pr-10 rounded-lg text-sm" style={{ background: 'var(--bg)', color: 'var(--text)', border: '1.5px solid var(--border)' }} />
                      <button type="button" onClick={() => setShowPwd((v) => !v)} className="absolute right-2.5 top-1/2 -translate-y-1/2 bg-transparent border-none cursor-pointer" style={{ color: 'var(--text3)' }}>
                        {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </label>
                  <label className="text-xs font-bold flex flex-col gap-1" style={{ color: 'var(--text2)' }}>
                    Confirmer le mot de passe *
                    <input type={showPwd ? 'text' : 'password'} value={confirmPwd} onChange={(e) => setConfirmPwd(e.target.value)} placeholder="Répétez le mot de passe" className="w-full px-3 py-2.5 rounded-lg text-sm" style={{ background: 'var(--bg)', color: 'var(--text)', border: '1.5px solid var(--border)' }} />
                  </label>
                </div>
                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => { if (validateStep1()) setStep(2) }}
                    className="px-5 py-2.5 rounded-xl text-sm font-extrabold text-white border-none cursor-pointer"
                    style={{ background: 'var(--primary)' }}
                  >
                    Continuer vers les compartiments →
                  </button>
                </div>
              </div>
            )}

            {step === 2 && (
              <>
                <CompartmentEditorList compartments={compartments} onChange={setCompartments} />
                <div className="flex flex-wrap justify-between gap-2 pt-2">
                  <button type="button" onClick={() => setStep(1)} className="px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer" style={{ background: 'var(--bg2)', color: 'var(--text2)', border: '1px solid var(--border)' }}>
                    ← Retour
                  </button>
                  <button type="button" onClick={() => { if (validateStep2()) setStep(3) }} className="px-5 py-2.5 rounded-xl text-sm font-extrabold text-white border-none cursor-pointer" style={{ background: 'var(--primary)' }}>
                    Vérifier le récapitulatif →
                  </button>
                </div>
              </>
            )}

            {step === 3 && (
              <div className="flex flex-col gap-4">
                <div className="p-4 rounded-xl flex flex-col gap-1" style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
                  <div className="text-sm font-extrabold" style={{ color: 'var(--text)' }}>{groupName}</div>
                  <div className="text-xs" style={{ color: 'var(--text3)' }}>Fondateur : {ownerName} ({invite?.email})</div>
                </div>
                <div className="flex flex-col gap-2">
                  {compartments.map((c, idx) => (
                    <div key={c.id} className="p-3.5 rounded-xl flex flex-wrap items-center justify-between gap-2" style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
                      <div>
                        <div className="text-sm font-bold" style={{ color: 'var(--text)' }}>{idx + 1}. {c.name}</div>
                        <div className="text-xs" style={{ color: 'var(--text3)' }}>{c.subsystem} · {c.schoolType}{c.city ? ` · ${c.city}` : ''}</div>
                      </div>
                      <span className="text-xs font-bold px-2.5 py-1 rounded-full inline-flex items-center gap-1" style={{ background: c.governanceMode === 'SELF_ADMIN' ? 'var(--primary-subtle)' : 'var(--blue-light)', color: c.governanceMode === 'SELF_ADMIN' ? 'var(--primary)' : 'var(--blue)' }}>
                        <ShieldCheck size={13} />
                        {c.governanceMode === 'SELF_ADMIN' ? 'Administré par vous' : `Délégué à ${c.delegatedAdminName} (${c.delegatedAdminEmail})`}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap justify-between gap-2 pt-2">
                  <button type="button" disabled={submitting} onClick={() => setStep(2)} className="px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer" style={{ background: 'var(--bg2)', color: 'var(--text2)', border: '1px solid var(--border)' }}>
                    ← Modifier
                  </button>
                  <button type="button" disabled={submitting} onClick={() => void handleSubmit()} className="px-5 py-2.5 rounded-xl text-sm font-extrabold text-white border-none cursor-pointer flex items-center gap-2" style={{ background: 'var(--green)' }}>
                    {submitting && <Loader2 size={15} className="animate-spin" />}
                    Soumettre mon Groupe Scolaire
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  )
}

