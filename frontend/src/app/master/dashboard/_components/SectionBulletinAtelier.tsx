'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FileText } from 'lucide-react'
import type { SchoolRow, Toast } from '../_types'
import {
  createAtelierSpecVersion,
  deleteAtelierAssignment,
  fetchAtelierPreviewPdfBlob,
  fetchAtelierState,
  saveAtelierAssignment,
  saveAtelierIdentityKit,
  uploadAtelierAsset,
  type AtelierCatalogSpecDto,
  type AtelierIdentityKitDto,
  type AtelierPreviewScenarioDto,
  type AtelierStateDto,
} from '../_api/bulletinAtelier'
import PdfCanvasViewer from '@/features/bulletins/PdfCanvasViewer'
import AtelierIdentityPanel, { type AtelierAssetKind } from './atelier/AtelierIdentityPanel'
import AtelierPreviewToolbar from './atelier/AtelierPreviewToolbar'
import AtelierReferenceSpecimenCard from './atelier/AtelierReferenceSpecimenCard'
import AtelierSpecAndAssignmentsPanel from './atelier/AtelierSpecAndAssignmentsPanel'

interface Props {
  schools: SchoolRow[]
  initialSchoolId?: string | null
  onToast: (msg: string, type?: Toast['type']) => void
}

function specHasCensorSignature(spec: AtelierCatalogSpecDto): boolean {
  const sig = spec.blocks.find((b) => b.type === 'signatures')
  return Array.isArray(sig?.slots) && sig.slots.includes('vicePrincipal')
}

export default function SectionBulletinAtelier({ schools, initialSchoolId, onToast }: Props) {
  const [schoolId, setSchoolId] = useState(initialSchoolId || schools[0]?.id || '')
  const [state, setState] = useState<AtelierStateDto | null>(null)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState<'identity' | 'spec' | 'assignments'>('identity')

  const [kitForm, setKitForm] = useState<Partial<AtelierIdentityKitDto>>({})
  const [localAssetThumbs, setLocalAssetThumbs] = useState<Partial<Record<AtelierAssetKind, string>>>({})
  const [useMeasured, setUseMeasured] = useState(false)
  const [selectedSpecId, setSelectedSpecId] = useState('GENERAL_GROUPED_V1')
  const [selectedSpecVersion, setSelectedSpecVersion] = useState(1)
  const [draftLanguage, setDraftLanguage] = useState<'fr' | 'en' | 'bilingual'>('bilingual')
  const [draftScheme, setDraftScheme] = useState('SCI_LIT_OTHER')
  const [draftPeriodMode, setDraftPeriodMode] = useState('AUTO')
  const [draftScale, setDraftScale] = useState('A+/A/ECA/NA')
  const [draftGroupRank, setDraftGroupRank] = useState(false)
  const [draftInkSaver, setDraftInkSaver] = useState(false)
  const [draftShowCensorSignature, setDraftShowCensorSignature] = useState(false)
  const [draftCouncilItems, setDraftCouncilItems] = useState<string[]>([])
  const [scenario, setScenario] = useState<AtelierPreviewScenarioDto>({ studentProfile: 'standard' })

  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null)
  const [photoZoom, setPhotoZoom] = useState(100)
  const photoPreviewUrlRef = useRef<string | null>(null)

  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null)
  const [pdfDownloadUrl, setPdfDownloadUrl] = useState<string | null>(null)
  const [pdfZoom, setPdfZoom] = useState(100)
  const [pdfPageCount, setPdfPageCount] = useState(0)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewNonce, setPreviewNonce] = useState(0)
  const [lastRenderedKey, setLastRenderedKey] = useState('')
  const pdfDownloadUrlRef = useRef<string | null>(null)
  const isFirstPreviewForSchoolRef = useRef(true)

  useEffect(() => {
    if (initialSchoolId) setSchoolId(initialSchoolId)
  }, [initialSchoolId])

  useEffect(() => {
    if (!schoolId && schools[0]?.id) setSchoolId(schools[0].id)
  }, [schools, schoolId])

  useEffect(() => {
    return () => {
      if (pdfDownloadUrlRef.current) URL.revokeObjectURL(pdfDownloadUrlRef.current)
      if (photoPreviewUrlRef.current) URL.revokeObjectURL(photoPreviewUrlRef.current)
    }
  }, [])

  const applySelectedSpecDefaults = useCallback((spec: AtelierCatalogSpecDto) => {
    setSelectedSpecId(spec.id)
    setSelectedSpecVersion(spec.version)
    setDraftLanguage(spec.language)
    setDraftScheme(spec.defaultGroupingScheme ?? 'FLAT')
    setDraftGroupRank(Boolean(spec.showGroupRankInSubtotal))
    setDraftInkSaver(Boolean(spec.inkSaverMode))
    setDraftShowCensorSignature(specHasCensorSignature(spec))
    const hdr = spec.blocks.find((b) => b.type === 'officialHeader')
    const tbl = spec.blocks.find((b) => b.type === 'subjectTable')
    const ccl = spec.blocks.find((b) => b.type === 'councilDecision')
    setDraftPeriodMode(typeof hdr?.periodLabelMode === 'string' ? hdr.periodLabelMode : 'AUTO')
    setDraftScale(typeof tbl?.appreciationScale === 'string' ? tbl.appreciationScale : 'A+/A/ECA/NA')
    setDraftCouncilItems(Array.isArray(ccl?.items) ? (ccl.items as string[]) : [])
  }, [])

  const loadSchoolState = useCallback(async (sid: string) => {
    if (!sid) return
    setLoading(true)
    setLocalAssetThumbs({})
    isFirstPreviewForSchoolRef.current = true
    try {
      const data = await fetchAtelierState(sid)
      setState(data)
      setUseMeasured(Boolean(data.schoolConfig.useMeasuredBulletinRenderer))
      setKitForm(data.identityKit ?? { useCoatOfArms: false })
      const activeAssign = data.assignments.find((a) => a.isActive)
      const initialSpec =
        (activeAssign
          ? data.catalogSpecs.find((s) => s.id === activeAssign.templateSpecId && s.version === activeAssign.templateVersion)
          : undefined) ?? data.catalogSpecs[0]
      if (initialSpec) {
        applySelectedSpecDefaults(initialSpec)
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Impossible de charger l’atelier', 'error')
    } finally {
      setLoading(false)
    }
  }, [applySelectedSpecDefaults, onToast])

  useEffect(() => {
    if (schoolId) void loadSchoolState(schoolId)
  }, [schoolId, loadSchoolState])

  const currentOverrides = useMemo(
    () => ({
      language: draftLanguage,
      defaultGroupingScheme: draftScheme,
      periodLabelMode: draftPeriodMode,
      appreciationScale: draftScale,
      showGroupRankInSubtotal: draftGroupRank,
      inkSaverMode: draftInkSaver,
      showCensorSignature: draftShowCensorSignature,
      councilItems: draftCouncilItems,
    }),
    [
      draftLanguage,
      draftScheme,
      draftPeriodMode,
      draftScale,
      draftGroupRank,
      draftInkSaver,
      draftShowCensorSignature,
      draftCouncilItems,
    ],
  )

  const previewRequestKey = useMemo(
    () =>
      JSON.stringify({
        schoolId,
        selectedSpecId,
        selectedSpecVersion,
        currentOverrides,
        kitForm,
        scenario,
        previewNonce,
      }),
    [schoolId, selectedSpecId, selectedSpecVersion, currentOverrides, kitForm, scenario, previewNonce],
  )

  // Live auto-refresh debounced (450ms) with AbortController
  useEffect(() => {
    if (!schoolId || loading || !state || state.school.id !== schoolId) return

    const controller = new AbortController()
    const delayMs = isFirstPreviewForSchoolRef.current ? 0 : 450
    isFirstPreviewForSchoolRef.current = false

    const timer = window.setTimeout(async () => {
      setPreviewLoading(true)
      try {
        const blob = await fetchAtelierPreviewPdfBlob(
          schoolId,
          {
            templateSpecId: selectedSpecId,
            templateVersion: selectedSpecVersion,
            draftOverrides: currentOverrides,
            kitOverrides: kitForm as Record<string, unknown>,
            scenario,
          },
          controller.signal,
        )
        if (controller.signal.aborted) return
        setPdfBlob(blob)
        const nextUrl = URL.createObjectURL(blob)
        if (pdfDownloadUrlRef.current) URL.revokeObjectURL(pdfDownloadUrlRef.current)
        pdfDownloadUrlRef.current = nextUrl
        setPdfDownloadUrl(nextUrl)
        setLastRenderedKey(previewRequestKey)
      } catch (err) {
        if (controller.signal.aborted) return
        onToast(err instanceof Error ? err.message : 'Erreur aperçu PDF', 'error')
      } finally {
        if (!controller.signal.aborted) setPreviewLoading(false)
      }
    }, delayMs)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [schoolId, loading, state, selectedSpecId, selectedSpecVersion, currentOverrides, kitForm, scenario, previewRequestKey, onToast])

  const persistIdentity = async (toastLabel: string) => {
    if (!schoolId) return
    setBusy(true)
    try {
      const res = await saveAtelierIdentityKit(schoolId, {
        ...kitForm,
        useMeasuredBulletinRenderer: useMeasured,
      })
      setState((prev) => (prev ? { ...prev, identityKit: res.identityKit, schoolConfig: res.schoolConfig } : prev))
      onToast(toastLabel, 'success')
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erreur enregistrement', 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleAssetFile = (kind: AtelierAssetKind, file: File) => {
    if (!schoolId) return
    const reader = new FileReader()
    reader.onload = async () => {
      const dataUri = typeof reader.result === 'string' ? reader.result : ''
      if (!dataUri) return
      setBusy(true)
      try {
        const res = await uploadAtelierAsset(schoolId, kind, dataUri)
        setState((prev) => (prev ? { ...prev, identityKit: res.identityKit } : prev))
        setKitForm(res.identityKit)
        setLocalAssetThumbs((prev) => ({ ...prev, [kind]: dataUri }))
        setPreviewNonce((n) => n + 1)
        onToast('Média validé et enregistré', 'success')
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Média refusé', 'error')
      } finally {
        setBusy(false)
      }
    }
    reader.readAsDataURL(file)
  }

  const handleCreateVersion = async (publish: boolean, name: string, scope: 'school' | 'global') => {
    if (!schoolId) return
    setBusy(true)
    try {
      const res = await createAtelierSpecVersion(schoolId, {
        baseSpecId: selectedSpecId,
        baseVersion: selectedSpecVersion,
        name: name || undefined,
        ...currentOverrides,
        scope,
        publish,
      })
      setState((prev) => (prev ? { ...prev, catalogSpecs: res.catalogSpecs } : prev))
      applySelectedSpecDefaults(res.spec)
      onToast(publish ? `Version v${res.spec.version} publiée` : `Brouillon v${res.spec.version} enregistré`, 'success')
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Erreur versionnage spec', 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleReferencePhotoChange = (file: File) => {
    const nextUrl = URL.createObjectURL(file)
    if (photoPreviewUrlRef.current) URL.revokeObjectURL(photoPreviewUrlRef.current)
    photoPreviewUrlRef.current = nextUrl
    setPhotoPreviewUrl(nextUrl)
  }

  const isPreviewDirty = Boolean(lastRenderedKey) && lastRenderedKey !== previewRequestKey

  return (
    <div style={{ height: '100%', overflowY: 'auto', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <FileText size={18} /> Atelier Bulletins Officiels (Master)
          </h2>
          <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text3)' }}>
            Calibrage en direct par établissement — chaque réglage met à jour le PDF automatiquement sur élève fictif.
          </p>
        </div>

        <select value={schoolId} onChange={(e) => setSchoolId(e.target.value)} style={selectTopStyle}>
          {schools.map((s) => (
            <option key={s.id} value={s.id}>{s.name} ({s.status})</option>
          ))}
        </select>
      </div>

      {loading && <div style={{ fontSize: 13, color: 'var(--text3)', padding: 20 }}>Chargement de l’atelier…</div>}

      {!loading && state && (
        <div className="grid grid-cols-1 lg:grid-cols-12" style={{ gap: 14, flex: 1, minHeight: 0, alignItems: 'start' }}>
          {/* Colonne gauche : Photo témoin + Réglages */}
          <div className="lg:col-span-6" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <AtelierReferenceSpecimenCard
              photoPreviewUrl={photoPreviewUrl}
              photoZoom={photoZoom}
              onZoomChange={setPhotoZoom}
              onSelectFile={handleReferencePhotoChange}
            />

            <div style={{ display: 'flex', gap: 6 }}>
              {([
                { id: 'identity', label: 'Identité & Médias' },
                { id: 'spec', label: 'Modèle & Versions' },
                { id: 'assignments', label: 'Affectations' },
              ] as const).map((tItem) => (
                <button
                  key={tItem.id}
                  type="button"
                  onClick={() => setTab(tItem.id)}
                  style={{
                    flex: 1,
                    padding: '7px 10px',
                    borderRadius: 8,
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                    border: '1px solid var(--border2)',
                    background: tab === tItem.id ? 'var(--primary)' : 'var(--surface)',
                    color: tab === tItem.id ? '#fff' : 'var(--text2)',
                  }}
                >
                  {tItem.label}
                </button>
              ))}
            </div>

            {tab === 'identity' ? (
              <AtelierIdentityPanel
                canEdit={state.canEdit}
                busy={busy}
                kitForm={kitForm}
                savedKit={state.identityKit}
                localAssetThumbs={localAssetThumbs}
                draftInkSaver={draftInkSaver}
                draftShowCensorSignature={draftShowCensorSignature}
                onChangeKit={(patch) => setKitForm((prev) => ({ ...prev, ...patch }))}
                onUploadAsset={handleAssetFile}
                onSaveIdentity={() => persistIdentity('Kit d’identité enregistré')}
              />
            ) : (
              <AtelierSpecAndAssignmentsPanel
                tab={tab}
                canEdit={state.canEdit}
                busy={busy}
                catalogSpecs={state.catalogSpecs}
                selectedSpecId={selectedSpecId}
                selectedSpecVersion={selectedSpecVersion}
                schoolConfig={state.schoolConfig}
                draftLanguage={draftLanguage}
                draftScheme={draftScheme}
                draftPeriodMode={draftPeriodMode}
                draftScale={draftScale}
                draftGroupRank={draftGroupRank}
                draftInkSaver={draftInkSaver}
                draftShowCensorSignature={draftShowCensorSignature}
                draftCouncilItems={draftCouncilItems}
                useMeasured={useMeasured}
                assignments={state.assignments}
                classes={state.classes}
                knownLevels={state.knownClassLevels}
                onSelectSpec={(id, ver) => {
                  const found = state.catalogSpecs.find((s) => s.id === id && s.version === ver)
                  if (found) applySelectedSpecDefaults(found)
                }}
                onChangeUseMeasured={setUseMeasured}
                onChangeSpecField={(patch) => {
                  if (patch.language !== undefined) setDraftLanguage(patch.language)
                  if (patch.scheme !== undefined) setDraftScheme(patch.scheme)
                  if (patch.periodMode !== undefined) setDraftPeriodMode(patch.periodMode)
                  if (patch.scale !== undefined) setDraftScale(patch.scale)
                  if (patch.groupRank !== undefined) setDraftGroupRank(patch.groupRank)
                  if (patch.inkSaverMode !== undefined) setDraftInkSaver(patch.inkSaverMode)
                  if (patch.showCensorSignature !== undefined) setDraftShowCensorSignature(patch.showCensorSignature)
                  if (patch.councilItems !== undefined) setDraftCouncilItems(patch.councilItems)
                }}
                onSaveMeasuredConfig={() => persistIdentity('Moteur PDF officiel mis à jour')}
                onCreateSpecVersion={handleCreateVersion}
                onCreateAssignment={async (input) => {
                  setBusy(true)
                  try {
                    const res = await saveAtelierAssignment(schoolId, {
                      ...input,
                      templateSpecId: selectedSpecId,
                      templateVersion: selectedSpecVersion,
                    })
                    setState((prev) => (prev ? { ...prev, assignments: [res.assignment, ...prev.assignments] } : prev))
                    onToast('Affectation enregistrée', 'success')
                  } catch (err) {
                    onToast(err instanceof Error ? err.message : 'Erreur affectation', 'error')
                  } finally {
                    setBusy(false)
                  }
                }}
                onDeleteAssignment={async (id) => {
                  setBusy(true)
                  try {
                    await deleteAtelierAssignment(schoolId, id)
                    setState((prev) => (prev ? { ...prev, assignments: prev.assignments.filter((a) => a.id !== id) } : prev))
                    onToast('Affectation supprimée', 'info')
                  } catch (err) {
                    onToast(err instanceof Error ? err.message : 'Erreur suppression', 'error')
                  } finally {
                    setBusy(false)
                  }
                }}
              />
            )}
          </div>

          {/* Colonne droite sticky : Aperçu PDF Canvas en direct */}
          <div
            className="lg:col-span-6 lg:sticky lg:top-2"
            style={{ ...cardBox, height: 'calc(100vh - 120px)', minHeight: 580, display: 'flex', flexDirection: 'column' }}
          >
            <AtelierPreviewToolbar
              selectedSpecId={selectedSpecId}
              selectedSpecVersion={selectedSpecVersion}
              previewLoading={previewLoading}
              isDirty={isPreviewDirty}
              pageCount={pdfPageCount}
              zoom={pdfZoom}
              pdfDownloadUrl={pdfDownloadUrl}
              scenario={scenario}
              onZoomChange={setPdfZoom}
              onScenarioChange={setScenario}
              onManualRefresh={() => setPreviewNonce((n) => n + 1)}
            />
            <PdfCanvasViewer
              pdfBlob={pdfBlob}
              loading={previewLoading}
              zoom={pdfZoom}
              minHeight={460}
              onPageCountChange={setPdfPageCount}
              emptyMessage="L'aperçu PDF se génère automatiquement dès qu'une école est sélectionnée."
            />
          </div>
        </div>
      )}
    </div>
  )
}

const cardBox: React.CSSProperties = {
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 10,
  padding: 12,
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
}
const selectTopStyle: React.CSSProperties = {
  padding: '7px 10px',
  borderRadius: 8,
  border: '1px solid var(--border2)',
  background: 'var(--surface)',
  color: 'var(--text)',
  fontSize: 12.5,
  fontWeight: 700,
  fontFamily: 'inherit',
}
