'use client'

import { useState } from 'react'
import { Building2, Loader2, ShieldCheck, UserCheck, X } from 'lucide-react'

interface Props {
  onClose: () => void
  onCreated: (msg: string, activationUrl?: string) => void
}

export default function AddCompartmentModal({ onClose, onCreated }: Props) {
  const [name, setName] = useState('')
  const [subsystem, setSubsystem] = useState<'FRANCOPHONE' | 'ANGLOPHONE' | 'BILINGUAL'>('FRANCOPHONE')
  const [schoolType, setSchoolType] = useState<'NURSERY' | 'PRIMARY' | 'SECONDARY' | 'TECHNICAL'>('SECONDARY')
  const [city, setCity] = useState('')
  const [region, setRegion] = useState('')
  const [governanceMode, setGovernanceMode] = useState<'SELF_ADMIN' | 'DELEGATED'>('DELEGATED')
  const [delegatedAdminName, setDelegatedAdminName] = useState('')
  const [delegatedAdminEmail, setDelegatedAdminEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!name.trim()) {
      setError('Le nom du compartiment est obligatoire.')
      return
    }
    if (governanceMode === 'DELEGATED' && (!delegatedAdminName.trim() || !delegatedAdminEmail.includes('@'))) {
      setError('Nom et email valide du directeur délégué requis.')
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/v2/group/dashboard/compartments', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          subsystem,
          schoolType,
          educationType: schoolType === 'TECHNICAL' ? 'TECHNICAL' : 'GENERAL',
          city: city.trim() || null,
          region: region.trim() || null,
          governanceMode,
          delegatedAdminName: governanceMode === 'DELEGATED' ? delegatedAdminName.trim() : null,
          delegatedAdminEmail: governanceMode === 'DELEGATED' ? delegatedAdminEmail.trim().toLowerCase() : null,
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error(data.message || 'Erreur lors de l’ajout.')
      onCreated(
        governanceMode === 'SELF_ADMIN'
          ? `Compartiment « ${name.trim()} » créé et prêt à configurer !`
          : `Compartiment « ${name.trim()} » créé · invitation envoyée à ${delegatedAdminEmail.trim()}.`,
        data.data?.delegatedActivationUrl,
      )
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur réseau')
    } finally {
      setSubmitting(false)
    }
  }

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '9px 11px',
    borderRadius: 9,
    border: '1.5px solid var(--border)',
    background: 'var(--bg)',
    color: 'var(--text)',
    fontSize: 13.5,
    fontFamily: 'inherit',
  }

  return (
    <div
      onClick={() => !submitting && onClose()}
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12 }}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="p-5 sm:p-6 flex flex-col gap-3.5"
        style={{ background: 'var(--surface)', borderRadius: 16, width: '100%', maxWidth: 'min(520px, 94vw)', maxHeight: '90dvh', overflowY: 'auto' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-base font-extrabold" style={{ color: 'var(--text)' }}>
            <Building2 size={18} color="var(--primary)" /> Ajouter un compartiment étanche
          </div>
          <button type="button" onClick={onClose} className="bg-transparent border-none cursor-pointer" style={{ color: 'var(--text3)' }}>
            <X size={18} />
          </button>
        </div>

        {error && (
          <div className="p-2.5 rounded-lg text-xs font-bold" style={{ background: 'var(--red-light)', color: 'var(--red)' }}>
            {error}
          </div>
        )}

        <label className="text-xs font-bold flex flex-col gap-1" style={{ color: 'var(--text2)' }}>
          Nom du compartiment *
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. Lycée Technique Les Étoiles" style={inputStyle} />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="text-xs font-bold flex flex-col gap-1" style={{ color: 'var(--text2)' }}>
            Sous-système
            <select value={subsystem} onChange={(e) => setSubsystem(e.target.value as typeof subsystem)} style={inputStyle}>
              <option value="FRANCOPHONE">Francophone</option>
              <option value="ANGLOPHONE">Anglophone</option>
              <option value="BILINGUAL">Bilingue</option>
            </select>
          </label>
          <label className="text-xs font-bold flex flex-col gap-1" style={{ color: 'var(--text2)' }}>
            Cycle / Type
            <select value={schoolType} onChange={(e) => setSchoolType(e.target.value as typeof schoolType)} style={inputStyle}>
              <option value="NURSERY">Maternelle / Nursery</option>
              <option value="PRIMARY">Primaire / Primary</option>
              <option value="SECONDARY">Secondaire Général</option>
              <option value="TECHNICAL">Enseignement Technique</option>
            </select>
          </label>
          <label className="text-xs font-bold flex flex-col gap-1" style={{ color: 'var(--text2)' }}>
            Ville
            <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Douala, Yaoundé…" style={inputStyle} />
          </label>
          <label className="text-xs font-bold flex flex-col gap-1" style={{ color: 'var(--text2)' }}>
            Région
            <input value={region} onChange={(e) => setRegion(e.target.value)} placeholder="Littoral, Centre…" style={inputStyle} />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setGovernanceMode('SELF_ADMIN')}
            className="p-3 rounded-xl text-left cursor-pointer flex items-start gap-2"
            style={{
              background: governanceMode === 'SELF_ADMIN' ? 'var(--primary-subtle)' : 'var(--bg)',
              border: `1.5px solid ${governanceMode === 'SELF_ADMIN' ? 'var(--primary)' : 'var(--border)'}`,
            }}
          >
            <ShieldCheck size={16} color="var(--primary)" className="shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-extrabold" style={{ color: 'var(--text)' }}>Je l&apos;administre</div>
              <div className="text-[11px]" style={{ color: 'var(--text3)' }}>Prêt immédiatement</div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setGovernanceMode('DELEGATED')}
            className="p-3 rounded-xl text-left cursor-pointer flex items-start gap-2"
            style={{
              background: governanceMode === 'DELEGATED' ? 'var(--blue-light)' : 'var(--bg)',
              border: `1.5px solid ${governanceMode === 'DELEGATED' ? 'var(--blue)' : 'var(--border)'}`,
            }}
          >
            <UserCheck size={16} color="var(--blue)" className="shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-extrabold" style={{ color: 'var(--text)' }}>Déléguer à un Directeur</div>
              <div className="text-[11px]" style={{ color: 'var(--text3)' }}>Envoi d&apos;invitation dédiée</div>
            </div>
          </button>
        </div>

        {governanceMode === 'DELEGATED' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs font-bold flex flex-col gap-1" style={{ color: 'var(--text2)' }}>
              Nom du Directeur *
              <input required value={delegatedAdminName} onChange={(e) => setDelegatedAdminName(e.target.value)} style={inputStyle} />
            </label>
            <label className="text-xs font-bold flex flex-col gap-1" style={{ color: 'var(--text2)' }}>
              Email du Directeur *
              <input required type="email" value={delegatedAdminEmail} onChange={(e) => setDelegatedAdminEmail(e.target.value)} style={inputStyle} />
            </label>
          </div>
        )}

        <div className="flex gap-2 pt-1">
          <button type="button" onClick={onClose} className="flex-1 py-2.5 rounded-xl text-xs font-bold cursor-pointer" style={{ background: 'var(--bg2)', color: 'var(--text2)', border: '1px solid var(--border)' }}>
            Annuler
          </button>
          <button type="submit" disabled={submitting} className="flex-1 py-2.5 rounded-xl text-xs font-extrabold text-white border-none cursor-pointer flex items-center justify-center gap-1.5" style={{ background: 'var(--primary)' }}>
            {submitting && <Loader2 size={14} className="animate-spin" />}
            Créer le compartiment
          </button>
        </div>
      </form>
    </div>
  )
}

