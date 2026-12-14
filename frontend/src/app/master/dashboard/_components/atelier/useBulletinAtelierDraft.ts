'use client'

import { useCallback, useMemo, useState } from 'react'
import type {
  AtelierAiProposalDto,
  AtelierCatalogSpecDto,
  AtelierColumnDto,
  AtelierDistinctionThresholdsDto,
  AtelierFooterColumnDto,
  AtelierSignatureLabelsDto,
  AtelierThemeDto,
} from '../../_api/bulletinAtelier'

function extractColumnsFromSpec(spec: AtelierCatalogSpecDto): AtelierColumnDto[] {
  const tbl = spec.blocks.find((b) => b.type === 'subjectTable')
  if (!tbl || !Array.isArray(tbl.columns)) return []
  return (tbl.columns as AtelierColumnDto[]).map((c) => ({ ...c }))
}

function extractFooterGridFromSpec(spec: AtelierCatalogSpecDto): AtelierFooterColumnDto[] | null {
  const fg = spec.blocks.find((b) => b.type === 'footerGrid')
  if (!fg || !Array.isArray(fg.columns) || fg.columns.length === 0) return null
  return (fg.columns as AtelierFooterColumnDto[]).map((c) => ({ ...c }))
}

export function useBulletinAtelierDraft() {
  const [selectedSpecId, setSelectedSpecId] = useState('GENERAL_GROUPED_V1')
  const [selectedSpecVersion, setSelectedSpecVersion] = useState(1)
  const [baseSpecColumns, setBaseSpecColumns] = useState<AtelierColumnDto[]>([])

  const [draftLanguage, setDraftLanguage] = useState<'fr' | 'en' | 'bilingual'>('bilingual')
  const [draftScheme, setDraftScheme] = useState('SCI_LIT_OTHER')
  const [draftPeriodMode, setDraftPeriodMode] = useState('AUTO')
  const [draftScale, setDraftScale] = useState('A+/A/ECA/NA')
  const [draftGroupRank, setDraftGroupRank] = useState(false)
  const [draftInkSaver, setDraftInkSaver] = useState(false)
  const [draftShowCensorSignature, setDraftShowCensorSignature] = useState(false)
  const [draftCouncilItems, setDraftCouncilItems] = useState<string[]>([])

  // Lot 2 declarative visual state
  const [draftTheme, setDraftTheme] = useState<AtelierThemeDto>({})
  const [draftHeaderStyle, setDraftHeaderStyle] = useState<'classic' | 'modern-band' | 'framed'>('classic')
  const [draftLogoPosition, setDraftLogoPosition] = useState<'center' | 'left' | 'sides'>('center')
  const [draftStudentCardColumns, setDraftStudentCardColumns] = useState<1 | 2>(1)
  const [draftStudentPhotoPosition, setDraftStudentPhotoPosition] = useState<'left' | 'right'>('right')
  const [draftAutoFitOnePage, setDraftAutoFitOnePage] = useState(false)
  const [draftColumns, setDraftColumns] = useState<AtelierColumnDto[]>([])
  const [draftSignatureLabels, setDraftSignatureLabels] = useState<AtelierSignatureLabelsDto>({})
  const [draftDistinctionThresholds, setDraftDistinctionThresholds] = useState<AtelierDistinctionThresholdsDto>({})
  const [draftFooterGridColumns, setDraftFooterGridColumns] = useState<AtelierFooterColumnDto[] | null>(null)

  const applySelectedSpecDefaults = useCallback((spec: AtelierCatalogSpecDto) => {
    setSelectedSpecId(spec.id)
    setSelectedSpecVersion(spec.version)
    setDraftLanguage(spec.language)
    setDraftScheme(spec.defaultGroupingScheme ?? 'FLAT')
    setDraftGroupRank(Boolean(spec.showGroupRankInSubtotal))
    setDraftInkSaver(Boolean(spec.inkSaverMode))
    setDraftTheme(spec.theme ? { ...spec.theme } : {})

    const hdr = spec.blocks.find((b) => b.type === 'officialHeader')
    const card = spec.blocks.find((b) => b.type === 'studentCard')
    const tbl = spec.blocks.find((b) => b.type === 'subjectTable')
    const ccl = spec.blocks.find((b) => b.type === 'councilDecision')
    const sig = spec.blocks.find((b) => b.type === 'signatures')

    setDraftPeriodMode(typeof hdr?.periodLabelMode === 'string' ? hdr.periodLabelMode : 'AUTO')
    setDraftHeaderStyle(
      hdr?.headerStyle === 'modern-band' || hdr?.headerStyle === 'framed' ? hdr.headerStyle : 'classic',
    )
    setDraftLogoPosition(
      hdr?.logoPosition === 'left' || hdr?.logoPosition === 'sides' ? hdr.logoPosition : 'center',
    )
    setDraftStudentCardColumns(card?.columns === 2 ? 2 : 1)
    setDraftStudentPhotoPosition(card?.photoPosition === 'left' ? 'left' : 'right')

    setDraftScale(typeof tbl?.appreciationScale === 'string' ? tbl.appreciationScale : 'A+/A/ECA/NA')
    setDraftAutoFitOnePage(Boolean(tbl?.autoFitOnePage))
    const cols = extractColumnsFromSpec(spec)
    setBaseSpecColumns(cols)
    setDraftColumns(cols)

    setDraftCouncilItems(Array.isArray(ccl?.items) ? (ccl.items as string[]) : [])
    setDraftDistinctionThresholds(
      ccl?.distinctionThresholds && typeof ccl.distinctionThresholds === 'object'
        ? { ...(ccl.distinctionThresholds as AtelierDistinctionThresholdsDto) }
        : {},
    )
    setDraftShowCensorSignature(Array.isArray(sig?.slots) && sig.slots.includes('vicePrincipal'))
    setDraftSignatureLabels(
      sig?.customLabels && typeof sig.customLabels === 'object'
        ? { ...(sig.customLabels as AtelierSignatureLabelsDto) }
        : {},
    )
    setDraftFooterGridColumns(extractFooterGridFromSpec(spec))
  }, [])

  const applyAiProposalToDraft = useCallback(
    (proposal: AtelierAiProposalDto, catalogSpecs: AtelierCatalogSpecDto[]) => {
      const matchedSpec =
        catalogSpecs.find((s) => s.id === proposal.baseSpecId && s.version === 1) ??
        catalogSpecs.find((s) => s.id === proposal.baseSpecId)
      if (matchedSpec) {
        applySelectedSpecDefaults(matchedSpec)
      }
      setDraftLanguage(proposal.language)
      if (proposal.defaultGroupingScheme) setDraftScheme(proposal.defaultGroupingScheme)
      if (proposal.periodLabelMode) setDraftPeriodMode(proposal.periodLabelMode)
      if (proposal.appreciationScale) setDraftScale(proposal.appreciationScale)
      if (typeof proposal.showGroupRankInSubtotal === 'boolean') setDraftGroupRank(proposal.showGroupRankInSubtotal)
      if (typeof proposal.inkSaverMode === 'boolean') setDraftInkSaver(proposal.inkSaverMode)
      if (typeof proposal.showCensorSignature === 'boolean') setDraftShowCensorSignature(proposal.showCensorSignature)
      if (proposal.councilItems && proposal.councilItems.length > 0) setDraftCouncilItems(proposal.councilItems)
      if (proposal.theme) setDraftTheme({ ...proposal.theme })
      if (proposal.headerStyle) setDraftHeaderStyle(proposal.headerStyle)
      if (proposal.logoPosition) setDraftLogoPosition(proposal.logoPosition)
      if (proposal.studentCardColumns) setDraftStudentCardColumns(proposal.studentCardColumns)
      if (proposal.studentPhotoPosition) setDraftStudentPhotoPosition(proposal.studentPhotoPosition)
      if (typeof proposal.autoFitOnePage === 'boolean') setDraftAutoFitOnePage(proposal.autoFitOnePage)
      if (proposal.columns && proposal.columns.length >= 2) setDraftColumns(proposal.columns.map((c) => ({ ...c })))
      if (proposal.signatureLabels) setDraftSignatureLabels({ ...proposal.signatureLabels })
      if (proposal.footerGridColumns !== undefined) {
        setDraftFooterGridColumns(proposal.footerGridColumns ? proposal.footerGridColumns.map((c) => ({ ...c })) : null)
      }
    },
    [applySelectedSpecDefaults],
  )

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
      theme: Object.keys(draftTheme).length > 0 ? draftTheme : null,
      headerStyle: draftHeaderStyle,
      logoPosition: draftLogoPosition,
      studentCardColumns: draftStudentCardColumns,
      studentPhotoPosition: draftStudentPhotoPosition,
      autoFitOnePage: draftAutoFitOnePage,
      columns: draftColumns.length > 0 ? draftColumns : undefined,
      signatureLabels: draftSignatureLabels,
      distinctionThresholds: draftDistinctionThresholds,
      footerGridColumns: draftFooterGridColumns,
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
      draftTheme,
      draftHeaderStyle,
      draftLogoPosition,
      draftStudentCardColumns,
      draftStudentPhotoPosition,
      draftAutoFitOnePage,
      draftColumns,
      draftSignatureLabels,
      draftDistinctionThresholds,
      draftFooterGridColumns,
    ],
  )

  return {
    selectedSpecId,
    selectedSpecVersion,
    baseSpecColumns,
    draftLanguage,
    setDraftLanguage,
    draftScheme,
    setDraftScheme,
    draftPeriodMode,
    setDraftPeriodMode,
    draftScale,
    setDraftScale,
    draftGroupRank,
    setDraftGroupRank,
    draftInkSaver,
    setDraftInkSaver,
    draftShowCensorSignature,
    setDraftShowCensorSignature,
    draftCouncilItems,
    setDraftCouncilItems,
    draftTheme,
    setDraftTheme,
    draftHeaderStyle,
    setDraftHeaderStyle,
    draftLogoPosition,
    setDraftLogoPosition,
    draftStudentCardColumns,
    setDraftStudentCardColumns,
    draftStudentPhotoPosition,
    setDraftStudentPhotoPosition,
    draftAutoFitOnePage,
    setDraftAutoFitOnePage,
    draftColumns,
    setDraftColumns,
    draftSignatureLabels,
    setDraftSignatureLabels,
    draftDistinctionThresholds,
    setDraftDistinctionThresholds,
    draftFooterGridColumns,
    setDraftFooterGridColumns,
    applySelectedSpecDefaults,
    applyAiProposalToDraft,
    currentOverrides,
  }
}

