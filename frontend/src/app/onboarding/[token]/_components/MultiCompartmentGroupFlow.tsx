'use client'

import { useState } from 'react'
import { AlertCircle, ArrowLeft, Building2, CheckCircle2, Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react'
import CompartmentEditorList, {
  createEmptyCompartment,
  type CompartmentDraft,
} from '@/app/group/onboarding/[token]/_components/CompartmentEditorList'

interface Props {
  token: string
  initialGroupName: string
  initialEmail: string
  onBack: () => void
}

export default function MultiCompartmentGroupFlow({ token, initialGroupName, initialEmail, onBack }: Props) {
  const [step, setStep] = useState<1 | 2>(1)
  const [groupName, setGroupName] = useState(initialGroupName)
  const [ownerName, setOwnerName] = useState('')
  const [ownerEmail, setOwnerEmail] = useState(initialEmail)
  const [password, setPassword] = useState('')
  const [confirmPwd, setConfirmPwd] = useState('')
  const [showPwd, setShowPwd] = useState(false)
  const [compartments, setCompartments] = useState<CompartmentDraft[]>(() => [
    createEmptyCompartment(0),
    createEmptyCompartment(1),
  ])
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [doneMsg, setDoneMsg] = useState<string | null>(null)

  const validateAccount = (): boolean => {
    setError(null)
    if (!groupName.trim() || !ownerName.trim() || !ownerEmail.includes('@')) {
      setError('Nom du groupe, nom complet du fondateur et email valide sont requis.')
      return false
    }
    if (password.length < 8) {
      setError('Le mot de passe doit contenir au moins 8 caractères (majuscule, minuscule, chiffre, spécial).')
      return false
    }
    if (password !== confirmPwd) {
      setError('Les mots de passe ne correspondent pas.')
      return false
    }
    return true
  }

  const handleSubmit = async () => {
    setError(null)
    if (!validateAccount()) return
    for (let i = 0; i < compartments.length; i++) {
      const c = compartments[i]
      if (!c.name.trim()) {
        setError(`Veuillez saisir le nom du compartiment #${i + 1}.`)
        return
      }
      if (c.governanceMode === 'DELEGATED' && (!c.delegatedAdminName.trim() || !c.delegatedAdminEmail.includes('@'))) {
        setError(`Nom et email valide du directeur requis pour « ${c.name} ».`)
        return
      }
    }

    setSubmitting(true)
    try {
      const res = await fetch(`/api/v2/onboarding/invite/${encodeURIComponent(token)}/complete-group`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          groupName: groupName.trim(),
          ownerName: ownerName.trim(),
          ownerEmail: ownerEmail.trim().toLowerCase(),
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
        setError(data.message || 'Erreur lors de la création du groupe scolaire.')
        return
      }
      setDoneMsg(data.data?.message || 'Votre groupe scolaire a été soumis pour validation unique.')
    } catch {
      setError('Erreur réseau. Veuillez réessayer.')
    } finally {
      setSubmitting(false)
    }
  }

  if (doneMsg) {
    return (
      <div className="py-6 text-center flex flex-col items-center gap-3">
        <CheckCircle2 size={44} color="var(--green)" />
        <h2 className="text-xl font-extrabold m-0" style={{ fontFamily: 'var(--font-spectral),Spectral,serif', color: 'var(--text)' }}>
          Groupe Scolaire enregistré !
        </h2>
        <p className="text-sm max-w-md m-0" style={{ color: 'var(--text2)', lineHeight: 1.6 }}>
          {doneMsg} Dès validation unique par ZekoulABia, tous vos compartiments étanches seront débloqués et vous pourrez vous connecter sur l&apos;Espace Groupe.
        </p>
        <a
          href="/group/login"
          className="mt-2 px-5 py-2.5 rounded-xl text-sm font-extrabold text-white no-underline"
          style={{ background: 'var(--primary)' }}
        >
          Aller à l&apos;Espace Groupe Scolaire →
        </a>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-bold bg-transparent border-none cursor-pointer p-0"
          style={{ color: 'var(--text2)' }}
        >
          <ArrowLeft size={14} /> Changer de mode d&apos;organisation
        </button>
        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold px-2.5 py-1 rounded-full" style={{ background: 'var(--primary-subtle)', color: 'var(--primary)' }}>
          <Building2 size={13} /> Groupe multi-compartiments · Étape {step}/2
        </span>
      </div>

      <div>
        <h2 className="text-xl font-bold m-0" style={{ fontFamily: 'var(--font-spectral),Spectral,serif', color: 'var(--text)' }}>
          {step === 1 ? 'Compte Fondateur / Chef de Groupe' : 'Compartiments étanches du Groupe'}
        </h2>
        <p className="text-xs sm:text-sm mt-1 mb-0" style={{ color: 'var(--text3)' }}>
          {step === 1
            ? 'Créez votre compte de supervision consolidée sur tous vos établissements.'
            : 'Chaque compartiment (Maternelle, Primaire, Secondaire, Technique…) est 100 % indépendant. Choisissez pour chacun si vous l’administrez ou le déléguez.'}
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-xl text-xs font-bold flex items-center gap-2" style={{ background: 'var(--red-light)', color: 'var(--red)' }}>
          <AlertCircle size={15} className="shrink-0" /> {error}
        </div>
      )}

      {step === 1 ? (
        <div className="flex flex-col gap-3">
          <label className="text-xs font-bold flex flex-col gap-1" style={{ color: 'var(--text2)' }}>
            Nom du Groupe Scolaire *
            <input value={groupName} onChange={(e) => setGroupName(e.target.value)} className="px-3 py-2.5 rounded-lg text-sm" style={{ background: 'var(--bg)', color: 'var(--text)', border: '1.5px solid var(--border)' }} />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs font-bold flex flex-col gap-1" style={{ color: 'var(--text2)' }}>
              Nom complet du Fondateur *
              <input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="Ex. Dr Paul Mbarga" className="px-3 py-2.5 rounded-lg text-sm" style={{ background: 'var(--bg)', color: 'var(--text)', border: '1.5px solid var(--border)' }} />
            </label>
            <label className="text-xs font-bold flex flex-col gap-1" style={{ color: 'var(--text2)' }}>
              Email du Fondateur *
              <input type="email" value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} className="px-3 py-2.5 rounded-lg text-sm" style={{ background: 'var(--bg)', color: 'var(--text)', border: '1.5px solid var(--border)' }} />
            </label>
          </div>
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
              onClick={() => { if (validateAccount()) setStep(2) }}
              className="px-5 py-2.5 rounded-xl text-sm font-extrabold text-white border-none cursor-pointer"
              style={{ background: 'var(--primary)' }}
            >
              Déclarer les compartiments →
            </button>
          </div>
        </div>
      ) : (
        <>
          <CompartmentEditorList compartments={compartments} onChange={setCompartments} />
          <div className="flex flex-wrap justify-between gap-2 pt-2">
            <button type="button" disabled={submitting} onClick={() => setStep(1)} className="px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer" style={{ background: 'var(--bg2)', color: 'var(--text2)', border: '1px solid var(--border)' }}>
              ← Retour au compte
            </button>
            <button type="button" disabled={submitting} onClick={() => void handleSubmit()} className="px-5 py-2.5 rounded-xl text-sm font-extrabold text-white border-none cursor-pointer inline-flex items-center gap-2" style={{ background: 'var(--green)' }}>
              {submitting ? <Loader2 size={15} className="animate-spin" /> : <ShieldCheck size={15} />}
              Soumettre mon Groupe Scolaire
            </button>
          </div>
        </>
      )}
    </div>
  )
}

