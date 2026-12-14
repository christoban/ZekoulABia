'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FileText } from 'lucide-react'
import { useT } from '@/lib/i18n'
import type { SchoolRow, Toast } from '../_types'
import {
  createAtelierSpecVersion,
  deleteAtelierAssignment,
  fetchAtelierPreviewPdfBlob,
  fetchAtelierState,
  saveAtelierAssignment,
  saveAtelierIdentityKit,
  uploadAtelierAsset,
  type AtelierAiProposalDto,
  type AtelierIdentityKitDto,
  type AtelierPreviewScenarioDto,
  type AtelierStateDto,
} from '../_api/bulletinAtelier'
import AtelierColumnsAndFooterPanel from './atelier/AtelierColumnsAndFooterPanel'
import AtelierComparatorViewport from './atelier/AtelierComparatorViewport'
import AtelierDesignPanel from './atelier/AtelierDesignPanel'
import AtelierIdentityPanel, { type AtelierAssetKind } from './atelier/AtelierIdentityPanel'
import AtelierPreviewToolbar from './atelier/AtelierPreviewToolbar'
import AtelierSpecAndAssignmentsPanel from './atelier/AtelierSpecAndAssignmentsPanel'
import AtelierSpecimenImportPanel from './atelier/AtelierSpecimenImportPanel'
import { useBulletinAtelierDraft } from './atelier/useBulletinAtelierDraft'
import { useBulletinSpecimenAi } from './atelier/useBulletinSpecimenAi'

interface Props {
  schools: SchoolRow[]
  initialSchoolId?: string | null
  onToast: (msg: string, type?: Toast['type']) => void
}

type AtelierTab = 'identity' | 'spec' | 'design' | 'columns' | 'assignments'

export default function SectionBulletinAtelier({ schools, initialSchoolId, onToast }: Props) {
  const t = useT('master')
  const [schoolId, setSchoolId] = useState(initialSchoolId || schools[0]?.id || '')
  const [state, setState] = useState<AtelierStateDto | null>(null)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState<AtelierTab>('identity')

  const [kitForm, setKitForm] = useState<Partial<AtelierIdentityKitDto>>({})
  const [localAssetThumbs, setLocalAssetThumbs] = useState<Partial<Record<AtelierAssetKind, string>>>({})
  const [useMeasured, setUseMeasured] = useState(false)
  const [scenario, setScenario] = useState<AtelierPreviewScenarioDto>({ studentProfile: 'standard' })

  const draft = useBulletinAtelierDraft()
  const { applySelectedSpecDefaults, applyAiProposalToDraft, currentOverrides, selectedSpecId, selectedSpecVersion } = draft

  const specimenAi = useBulletinSpecimenAi({
    schoolId,
    onToast,
    onKitUpdated: (kit) => {
      if (kit) {
        setState((prev) => (prev ? { ...prev, identityKit: kit } : prev))
      }
    },
  })
  const { syncStoredSpecimenForSchool } = specimenAi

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
    }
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
      syncStoredSpecimenForSchool(sid, Boolean(data.identityKit?.referenceSpecimenAssetKey))
      const activeAssign = data.assignments.find((a) => a.isActive)
      const initialSpec =
        (activeAssign
          ? data.catalogSpecs.find((s) => s.id === activeAssign.templateSpecId && s.version === activeAssign.templateVersion)
          : undefined) ?? data.catalogSpecs[0]
      if (initialSpec) applySelectedSpecDefaults(initialSpec)
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Impossible de charger l’atelier', 'error')
    } finally {
      setLoading(false)
    }
  }, [applySelectedSpecDefaults, onToast, syncStoredSpecimenForSchool])

  useEffect(() => {
    if (schoolId) void loadSchoolState(schoolId)
  }, [schoolId, loadSchoolState])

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

  const handleApplyAiProposal = (proposal: AtelierAiProposalDto) => {
    if (!state) return
    applyAiProposalToDraft(proposal, state.catalogSpecs)
    if (proposal.identityKitPatch && Object.keys(proposal.identityKitPatch).length > 0) {
      setKitForm((prev) => ({ ...prev, ...proposal.identityKitPatch }))
    }
    onToast('Proposition IA appliquée au brouillon — ajustez librement puis publiez une version.', 'success')
  }

  const isPreviewDirty = Boolean(lastRenderedKey) && lastRenderedKey !== previewRequestKey

  return (
    <div style={{ height: '100%', overflowY: 'auto', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <FileText size={18} /> {t('atelier.title')}
          </h2>
          <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text3)' }}>
            {t('atelier.subtitle')}
          </p>
        </div>

        <select value={schoolId} onChange={(e) => setSchoolId(e.target.value)} style={selectTopStyle}>
          {schools.map((s) => (
            <option key={s.id} value={s.id}>{s.name} ({s.status})</option>
          ))}
        </select>
      </div>

      {loading && <div style={{ fontSize: 13, color: 'var(--text3)', padding: 20 }}>{t('atelier.loading')}</div>}

      {!loading && state && (
        <div className="grid grid-cols-1 lg:grid-cols-12" style={{ gap: 14, flex: 1, minHeight: 0, alignItems: 'start' }}>
          <div className="lg:col-span-6" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <AtelierSpecimenImportPanel
              canEdit={state.canEdit}
              specimenPreviewUrl={specimenAi.specimenPreviewUrl}
              preparedSpecimen={specimenAi.preparedSpecimen}
              hasStoredSpecimen={Boolean(state.identityKit?.referenceSpecimenAssetKey)}
              preparingFile={specimenAi.preparingFile}
              extractingAi={specimenAi.extractingAi}
              aiProposal={specimenAi.aiProposal}
              onSelectSpecimenFile={(f) => void specimenAi.handleSelectSpecimenFile(f)}
              onTriggerAiExtraction={() => void specimenAi.handleTriggerAiExtraction()}
              onApplyAiProposal={handleApplyAiProposal}
              onPurgeStoredSpecimen={() => void specimenAi.handlePurgeStoredSpecimen()}
            />

            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
              {([
                { id: 'identity', label: t('atelier.tab_identity') },
                { id: 'spec', label: t('atelier.tab_spec') },
                { id: 'design', label: t('atelier.tab_design') },
                { id: 'columns', label: t('atelier.tab_columns') },
                { id: 'assignments', label: t('atelier.tab_assignments') },
              ] as const).map((tItem) => (
                <button
                  key={tItem.id}
                  type="button"
                  onClick={() => setTab(tItem.id)}
                  style={{
                    flex: '1 1 85px',
                    padding: '6.5px 8px',
                    borderRadius: 8,
                    fontSize: 11.5,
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

            {tab === 'identity' && (
              <AtelierIdentityPanel
                canEdit={state.canEdit}
                busy={busy}
                kitForm={kitForm}
                savedKit={state.identityKit}
                localAssetThumbs={localAssetThumbs}
                draftInkSaver={draft.draftInkSaver}
                draftShowCensorSignature={draft.draftShowCensorSignature}
                onChangeKit={(patch) => setKitForm((prev) => ({ ...prev, ...patch }))}
                onUploadAsset={handleAssetFile}
                onSaveIdentity={() => persistIdentity('Kit d’identité enregistré')}
              />
            )}

            {tab === 'design' && (
              <AtelierDesignPanel
                canEdit={state.canEdit}
                draftInkSaver={draft.draftInkSaver}
                theme={draft.draftTheme}
                headerStyle={draft.draftHeaderStyle}
                logoPosition={draft.draftLogoPosition}
                studentCardColumns={draft.draftStudentCardColumns}
                studentPhotoPosition={draft.draftStudentPhotoPosition}
                autoFitOnePage={draft.draftAutoFitOnePage}
                signatureLabels={draft.draftSignatureLabels}
                distinctionThresholds={draft.draftDistinctionThresholds}
                onChangeTheme={(patch) => draft.setDraftTheme((prev) => ({ ...prev, ...patch }))}
                onResetTheme={() => draft.setDraftTheme({})}
                onChangeLayout={(patch) => {
                  if (patch.headerStyle !== undefined) draft.setDraftHeaderStyle(patch.headerStyle)
                  if (patch.logoPosition !== undefined) draft.setDraftLogoPosition(patch.logoPosition)
                  if (patch.studentCardColumns !== undefined) draft.setDraftStudentCardColumns(patch.studentCardColumns)
                  if (patch.studentPhotoPosition !== undefined) draft.setDraftStudentPhotoPosition(patch.studentPhotoPosition)
                  if (patch.autoFitOnePage !== undefined) draft.setDraftAutoFitOnePage(patch.autoFitOnePage)
                }}
                onChangeSignatureLabels={(patch) => draft.setDraftSignatureLabels((prev) => ({ ...prev, ...patch }))}
                onChangeThresholds={(patch) => draft.setDraftDistinctionThresholds((prev) => ({ ...prev, ...patch }))}
              />
            )}

            {tab === 'columns' && (
              <AtelierColumnsAndFooterPanel
                canEdit={state.canEdit}
                columns={draft.draftColumns}
                footerGridColumns={draft.draftFooterGridColumns}
                onChangeColumns={draft.setDraftColumns}
                onResetColumns={() => draft.setDraftColumns(draft.baseSpecColumns.map((c) => ({ ...c })))}
                onChangeFooterGrid={draft.setDraftFooterGridColumns}
              />
            )}

            {(tab === 'spec' || tab === 'assignments') && (
              <AtelierSpecAndAssignmentsPanel
                tab={tab}
                canEdit={state.canEdit}
                busy={busy}
                catalogSpecs={state.catalogSpecs}
                selectedSpecId={selectedSpecId}
                selectedSpecVersion={selectedSpecVersion}
                schoolConfig={state.schoolConfig}
                draftLanguage={draft.draftLanguage}
                draftScheme={draft.draftScheme}
                draftPeriodMode={draft.draftPeriodMode}
                draftScale={draft.draftScale}
                draftGroupRank={draft.draftGroupRank}
                draftInkSaver={draft.draftInkSaver}
                draftShowCensorSignature={draft.draftShowCensorSignature}
                draftCouncilItems={draft.draftCouncilItems}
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
                  if (patch.language !== undefined) draft.setDraftLanguage(patch.language)
                  if (patch.scheme !== undefined) draft.setDraftScheme(patch.scheme)
                  if (patch.periodMode !== undefined) draft.setDraftPeriodMode(patch.periodMode)
                  if (patch.scale !== undefined) draft.setDraftScale(patch.scale)
                  if (patch.groupRank !== undefined) draft.setDraftGroupRank(patch.groupRank)
                  if (patch.inkSaverMode !== undefined) draft.setDraftInkSaver(patch.inkSaverMode)
                  if (patch.showCensorSignature !== undefined) draft.setDraftShowCensorSignature(patch.showCensorSignature)
                  if (patch.councilItems !== undefined) draft.setDraftCouncilItems(patch.councilItems)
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
            <AtelierComparatorViewport
              specimenPreviewUrl={specimenAi.specimenPreviewUrl}
              pdfBlob={pdfBlob}
              loading={previewLoading}
              zoom={pdfZoom}
              onPageCountChange={setPdfPageCount}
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
