'use client'

import { Plus, ShieldCheck, Trash2, UserCheck } from 'lucide-react'

export interface CompartmentDraft {
  id: string
  name: string
  subsystem: 'FRANCOPHONE' | 'ANGLOPHONE' | 'BILINGUAL'
  educationType: 'GENERAL' | 'TECHNICAL'
  schoolType: 'NURSERY' | 'PRIMARY' | 'SECONDARY' | 'TECHNICAL'
  city: string
  region: string
  governanceMode: 'SELF_ADMIN' | 'DELEGATED'
  delegatedAdminName: string
  delegatedAdminEmail: string
}

interface Props {
  compartments: CompartmentDraft[]
  onChange: (next: CompartmentDraft[]) => void
}

export function createEmptyCompartment(index: number): CompartmentDraft {
  return {
    id: `comp-${Date.now()}-${index}`,
    name: '',
    subsystem: 'FRANCOPHONE',
    educationType: 'GENERAL',
    schoolType: index === 0 ? 'PRIMARY' : 'SECONDARY',
    city: '',
    region: '',
    governanceMode: index === 0 ? 'SELF_ADMIN' : 'DELEGATED',
    delegatedAdminName: '',
    delegatedAdminEmail: '',
  }
}

export default function CompartmentEditorList({ compartments, onChange }: Props) {
  const update = (id: string, patch: Partial<CompartmentDraft>) => {
    onChange(compartments.map((c) => (c.id === id ? { ...c, ...patch } : c)))
  }

  const remove = (id: string) => {
    if (compartments.length <= 1) return
    onChange(compartments.filter((c) => c.id !== id))
  }

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '9px 11px',
    borderRadius: 9,
    border: '1.5px solid var(--border)',
    background: 'var(--surface)',
    color: 'var(--text)',
    fontSize: 13.5,
    fontFamily: 'inherit',
  }

  return (
    <div className="flex flex-col gap-4">
      {compartments.map((comp, idx) => (
        <div
          key={comp.id}
          className="rounded-2xl p-4 flex flex-col gap-3"
          style={{ background: 'var(--bg)', border: '1.5px solid var(--border)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--primary)' }}>
              Compartiment #{idx + 1} (établissement indépendant & étanche)
            </span>
            {compartments.length > 1 && (
              <button
                type="button"
                onClick={() => remove(comp.id)}
                className="p-1.5 rounded-lg bg-transparent border-none cursor-pointer"
                style={{ color: 'var(--red)' }}
                aria-label="Supprimer ce compartiment"
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs font-bold flex flex-col gap-1 sm:col-span-2" style={{ color: 'var(--text2)' }}>
              Nom officiel du compartiment *
              <input
                value={comp.name}
                onChange={(e) => update(comp.id, { name: e.target.value })}
                placeholder="Ex. École Primaire Les Étoiles / Collège Bilingue Les Étoiles"
                style={inputStyle}
              />
            </label>

            <label className="text-xs font-bold flex flex-col gap-1" style={{ color: 'var(--text2)' }}>
              Sous-système
              <select
                value={comp.subsystem}
                onChange={(e) => update(comp.id, { subsystem: e.target.value as CompartmentDraft['subsystem'] })}
                style={inputStyle}
              >
                <option value="FRANCOPHONE">Francophone</option>
                <option value="ANGLOPHONE">Anglophone</option>
                <option value="BILINGUAL">Bilingue</option>
              </select>
            </label>

            <label className="text-xs font-bold flex flex-col gap-1" style={{ color: 'var(--text2)' }}>
              Cycle / Type
              <select
                value={comp.schoolType}
                onChange={(e) => {
                  const st = e.target.value as CompartmentDraft['schoolType']
                  update(comp.id, {
                    schoolType: st,
                    educationType: st === 'TECHNICAL' ? 'TECHNICAL' : 'GENERAL',
                  })
                }}
                style={inputStyle}
              >
                <option value="NURSERY">Maternelle / Nursery</option>
                <option value="PRIMARY">Primaire / Primary</option>
                <option value="SECONDARY">Secondaire Général (Collège / Lycée)</option>
                <option value="TECHNICAL">Enseignement Technique (CETIC / Lycée Tech.)</option>
              </select>
            </label>

            <label className="text-xs font-bold flex flex-col gap-1" style={{ color: 'var(--text2)' }}>
              Ville (optionnel)
              <input
                value={comp.city}
                onChange={(e) => update(comp.id, { city: e.target.value })}
                placeholder="Ex. Douala, Yaoundé…"
                style={inputStyle}
              />
            </label>

            <label className="text-xs font-bold flex flex-col gap-1" style={{ color: 'var(--text2)' }}>
              Région (optionnel)
              <input
                value={comp.region}
                onChange={(e) => update(comp.id, { region: e.target.value })}
                placeholder="Ex. Littoral, Centre…"
                style={inputStyle}
              />
            </label>
          </div>

          <div className="pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
            <div className="text-xs font-extrabold mb-2" style={{ color: 'var(--text)' }}>
              Qui administre ce compartiment ?
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => update(comp.id, { governanceMode: 'SELF_ADMIN' })}
                className="p-3 rounded-xl text-left cursor-pointer flex items-start gap-2.5"
                style={{
                  background: comp.governanceMode === 'SELF_ADMIN' ? 'var(--primary-subtle)' : 'var(--surface)',
                  border: `1.5px solid ${comp.governanceMode === 'SELF_ADMIN' ? 'var(--primary)' : 'var(--border)'}`,
                }}
              >
                <ShieldCheck size={18} className="shrink-0 mt-0.5" color="var(--primary)" />
                <div>
                  <div className="text-xs font-extrabold" style={{ color: 'var(--text)' }}>
                    Je suis moi-même administrateur
                  </div>
                  <div className="text-[11px] mt-0.5" style={{ color: 'var(--text3)' }}>
                    Vous configurez ce compartiment directement avec bascule 1-clic depuis votre Vue Groupe.
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => update(comp.id, { governanceMode: 'DELEGATED' })}
                className="p-3 rounded-xl text-left cursor-pointer flex items-start gap-2.5"
                style={{
                  background: comp.governanceMode === 'DELEGATED' ? 'var(--blue-light)' : 'var(--surface)',
                  border: `1.5px solid ${comp.governanceMode === 'DELEGATED' ? 'var(--blue)' : 'var(--border)'}`,
                }}
              >
                <UserCheck size={18} className="shrink-0 mt-0.5" color="var(--blue)" />
                <div>
                  <div className="text-xs font-extrabold" style={{ color: 'var(--text)' }}>
                    Déléguer à un Directeur / Proviseur
                  </div>
                  <div className="text-[11px] mt-0.5" style={{ color: 'var(--text3)' }}>
                    Un lien d&apos;invitation personnel lui sera envoyé dès validation du groupe.
                  </div>
                </div>
              </button>
            </div>

            {comp.governanceMode === 'DELEGATED' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <label className="text-xs font-bold flex flex-col gap-1" style={{ color: 'var(--text2)' }}>
                  Nom du Directeur / Proviseur *
                  <input
                    value={comp.delegatedAdminName}
                    onChange={(e) => update(comp.id, { delegatedAdminName: e.target.value })}
                    placeholder="Ex. Mme Claire Ndi"
                    style={inputStyle}
                  />
                </label>
                <label className="text-xs font-bold flex flex-col gap-1" style={{ color: 'var(--text2)' }}>
                  Email du Directeur / Proviseur *
                  <input
                    type="email"
                    value={comp.delegatedAdminEmail}
                    onChange={(e) => update(comp.id, { delegatedAdminEmail: e.target.value })}
                    placeholder="directeur@etablissement.cm"
                    style={inputStyle}
                  />
                </label>
              </div>
            )}
          </div>
        </div>
      ))}

      <button
        type="button"
        onClick={() => onChange([...compartments, createEmptyCompartment(compartments.length)])}
        className="w-full py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
        style={{ background: 'var(--surface)', color: 'var(--primary)', border: '1.5px dashed var(--primary)' }}
      >
        <Plus size={15} /> Ajouter un autre compartiment (ex. Primaire, Collège, Lycée, Technique)
      </button>
    </div>
  )
}

