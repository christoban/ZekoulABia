import { describe, expect, it } from 'bun:test'
import {
  extractAngloComboCode,
  formatLv2Label,
  mergeOptionsWithCustom,
  normalizeCustomEntry,
  STANDARD_LV2_OPTIONS,
} from './languages'
import { buildOnboardingConfig, type OnboardingConfigInput } from './buildOnboardingConfig'
import { resolveTemplateCandidates } from './resolveTemplateCandidates'
import type { TemplateCatalogEntry } from './templateCatalogTypes'
import type { Phase1Profile } from './phase1Profile'
import { createInitialOnboardingState, detectTemplate, type OnboardingState } from '@/app/admin/configuration/onboarding/onboardingData'
import {
  canConfigurePeriodsForState,
  computeLv2LevelsForState,
  computeOnboardingSteps,
  computePebsConcernedLevels,
  getTemplateAlternatives,
  mapPhase1ToState,
} from '@/app/admin/configuration/onboarding/onboardingFlowHelpers'

function makeEntry(code: string, overrides: Partial<TemplateCatalogEntry> = {}): TemplateCatalogEntry {
  return {
    code,
    name: code,
    subsystem: 'FRANCOPHONE',
    educationType: 'GENERAL',
    level: 'SECONDARY',
    hasPremierCycle: true,
    hasDeuxiemeCycle: true,
    isTechnique: false,
    isPrimaire: false,
    isComplexe: false,
    langMode: 'francophone',
    ownershipHint: null,
    ...overrides,
  }
}

const fullCatalog: TemplateCatalogEntry[] = [
  makeEntry('PRIMAIRE_FR', { level: 'PRIMARY', isPrimaire: true, hasPremierCycle: false, hasDeuxiemeCycle: false }),
  makeEntry('MATERNELLE_FR', { level: 'PRIMARY', isPrimaire: true, hasPremierCycle: false, hasDeuxiemeCycle: false }),
  makeEntry('LYCEE_FR'),
  makeEntry('CES_FR', { hasDeuxiemeCycle: false }),
  makeEntry('PRIVE_FR', { ownershipHint: ['PRIVATE_SECULAR', 'PRIVATE_FAITH'] }),
  makeEntry('LYCEE_TECHNIQUE_FR', { educationType: 'TECHNICAL', isTechnique: true }),
  makeEntry('CETIC', { educationType: 'TECHNICAL', hasDeuxiemeCycle: false, isTechnique: true }),
  makeEntry('SAR_SM', { educationType: 'PROFESSIONAL', hasPremierCycle: false, hasDeuxiemeCycle: false, isTechnique: true }),
  makeEntry('CFM', { educationType: 'PROFESSIONAL', hasPremierCycle: false, hasDeuxiemeCycle: false, isTechnique: true }),
  makeEntry('GHS_EN', { subsystem: 'ANGLOPHONE', langMode: 'anglophone' }),
  makeEntry('GSS_EN', { subsystem: 'ANGLOPHONE', hasDeuxiemeCycle: false, langMode: 'anglophone' }),
  makeEntry('PRIVE_EN', { subsystem: 'ANGLOPHONE', ownershipHint: ['PRIVATE_SECULAR', 'PRIVATE_FAITH'], langMode: 'anglophone' }),
  makeEntry('PRIMARY_EN', { subsystem: 'ANGLOPHONE', level: 'PRIMARY', isPrimaire: true, hasPremierCycle: false, hasDeuxiemeCycle: false, langMode: 'anglophone' }),
  makeEntry('NURSERY_EN', { subsystem: 'ANGLOPHONE', level: 'PRIMARY', isPrimaire: true, hasPremierCycle: false, hasDeuxiemeCycle: false, langMode: 'anglophone' }),
  makeEntry('GTC_EN', { subsystem: 'ANGLOPHONE', educationType: 'TECHNICAL', hasDeuxiemeCycle: false, isTechnique: true, langMode: 'anglophone' }),
  makeEntry('GTC_GTHS_EN', { subsystem: 'ANGLOPHONE', educationType: 'TECHNICAL', isTechnique: true, langMode: 'anglophone' }),
  makeEntry('LYCEE_BILINGUE', { subsystem: 'BILINGUAL', langMode: 'bilingual' }),
  makeEntry('PRIMARY_BILINGUAL', { subsystem: 'BILINGUAL', level: 'PRIMARY', isPrimaire: true, hasPremierCycle: false, hasDeuxiemeCycle: false, langMode: 'bilingual' }),
  makeEntry('COMPLEXE_SCOLAIRE', { subsystem: 'FRANCOPHONE', educationType: 'MIXED', isComplexe: true }),
]

describe('LV2 & langues personnalisées (non-régression bug Portugais / cases vides)', () => {
  // Simule useT() réel qui retourne "" quand une clé est absente
  const mockUseT = (key: string): string => {
    const dict: Record<string, string> = {
      'phase2.lv2.allemand': 'Allemand',
      'phase2.lv2.espagnol': 'Espagnol',
      'phase2.lv2.latin': 'Latin',
      'phase2.lv2.grec': 'Grec',
    }
    return dict[key] ?? ''
  }

  it('ne retourne jamais une chaîne vide pour Portugais ou toute langue libre', () => {
    expect(formatLv2Label('Portugais', mockUseT)).toBe('Portugais')
    expect(formatLv2Label('Russe', mockUseT)).toBe('Russe')
    expect(formatLv2Label('Latin', mockUseT)).toBe('Latin')
    expect(formatLv2Label('Grec', mockUseT)).toBe('Grec')
    expect(formatLv2Label('Allemand', mockUseT)).toBe('Allemand')
  })

  it('normalise une saisie libre et empêche les doublons insensibles à la casse', () => {
    expect(normalizeCustomEntry('  portugais  ', ['Allemand'])).toBe('Portugais')
    expect(normalizeCustomEntry('portugais', ['Portugais'])).toBeNull()
    expect(normalizeCustomEntry('   ', [])).toBeNull()
  })

  it('fusionne immédiatement les langues personnalisées dans les cases à cocher visibles', () => {
    const standard = STANDARD_LV2_OPTIONS.map((v) => ({ value: v, label: formatLv2Label(v, mockUseT) }))
    const merged = mergeOptionsWithCustom(standard, ['Allemand', 'Portugais'], (v) => formatLv2Label(v, mockUseT))
    expect(merged.some((o) => o.value === 'Portugais' && o.label === 'Portugais')).toBe(true)
    expect(merged.some((o) => o.value === 'Latin' && o.label === 'Latin')).toBe(true)
  })

  it('extrait correctement les codes de combinaisons anglophones Phase 1', () => {
    expect(extractAngloComboCode('A1 — Arts 1 (Lit, Hist, Geo)')).toBe('A1')
    expect(extractAngloComboCode('S3 — Science 3')).toBe('S3')
    expect(extractAngloComboCode('C — Mathématiques')).toBeNull()
  })
})

describe('Phase 1 — resolveTemplateCandidates & buildOnboardingConfig (cohérence 19 templates)', () => {
  const baseProfile: Phase1Profile = {
    subsystem: 'FRANCOPHONE',
    structure: 'MONO',
    levelFamily: 'SECONDARY',
    offers: ['GENERAL'],
    secondarySpan: null,
    ownership: 'PUBLIC',
    selectedTemplateCode: null,
  }

  it('rend PRIVE_FR et PRIVE_EN atteignables même avec secondarySpan défini', () => {
    const fr = resolveTemplateCandidates(fullCatalog, {
      ...baseProfile,
      ownership: 'PRIVATE_SECULAR',
      secondarySpan: 'TO_TLE',
    })
    expect(fr[0]?.code).toBe('PRIVE_FR')

    const en = resolveTemplateCandidates(fullCatalog, {
      ...baseProfile,
      subsystem: 'ANGLOPHONE',
      ownership: 'PRIVATE_FAITH',
      secondarySpan: 'TO_UPPER_SIXTH',
    })
    expect(en[0]?.code).toBe('PRIVE_EN')
  })

  it('résout PRIMAIRE_FR et MATERNELLE_FR même si offers est vide', () => {
    const prim = resolveTemplateCandidates(fullCatalog, {
      ...baseProfile,
      levelFamily: 'PRIMARY',
      offers: [],
    })
    expect(prim.map((t) => t.code)).toEqual(['PRIMAIRE_FR'])

    const mat = resolveTemplateCandidates(fullCatalog, {
      ...baseProfile,
      levelFamily: 'MATERNELLE_NURSERY',
      offers: [],
    })
    expect(mat.map((t) => t.code)).toEqual(['MATERNELLE_FR'])
  })

  it('ne force pas bulletinFrequency sur les lycées, conserve anglophoneStreams pour GHS_EN et bilingualEnLevels pour PRIMARY_BILINGUAL', () => {
    const baseInput: OnboardingConfigInput = {
      niveaux1erCycle: ['Form 1', 'Form 2', 'Form 3'],
      classesParNiveau: { 'Form 1': 2 },
      conventionNommage: 'LETTRES',
      lv2Debut: '4e',
      lv2Disponibles: ['Portugais'],
      niveaux2eCycle: ['Lower Sixth', 'Upper Sixth'],
      filieres: ['A1 — Arts 1 (Lit, Hist, Geo)', 'S1 — Science 1'],
      a4Languages: ['Portugais'],
      classesParFiliere: '2',
      niveauxPrimaire: ['SIL', 'CP'],
      classesParNiveauPrimaire: { SIL: 1, CP: 1 },
      maternelleSections: [],
      nurseryLevels: [],
      filieresTechniques: ['F3'],
      sousTypeTechnique: 'IND',
      cetifMode: false,
      sarMetiers: [],
      cfmFilieres: [],
      enGradingSystem: 'OVER_100',
      enStreamStartLevel: 'FORM4',
      bilingualEnLevels: ['Class 1', 'Class 2'],
      bilingualEnFilieres: ['A2 — Arts 2'],
      hasPEBSFrancophone: false,
      hasPEBSAnglophone: false,
      bulletinFrequency: 'MONTHLY',
      evalSystemPrimaire: 'APC_300',
      appelFrequency: 'TWICE',
    }

    const ghsCfg = buildOnboardingConfig(fullCatalog.find((t) => t.code === 'GHS_EN')!, baseInput)
    expect(ghsCfg.filieres).toBeUndefined()
    expect(ghsCfg.anglophoneStreams).toEqual(['A1', 'S1'])
    expect(ghsCfg.bulletinFrequency).toBeUndefined()

    const primaryBiCfg = buildOnboardingConfig(fullCatalog.find((t) => t.code === 'PRIMARY_BILINGUAL')!, baseInput)
    expect(primaryBiCfg.bilingualEnLevels).toEqual(['Class 1', 'Class 2'])
    expect(primaryBiCfg.bulletinFrequency).toBe('MONTHLY')

    const techFrCfg = buildOnboardingConfig(fullCatalog.find((t) => t.code === 'LYCEE_TECHNIQUE_FR')!, baseInput)
    expect(techFrCfg.filieres).toBeUndefined()
    expect(techFrCfg.filieresTechniques).toEqual(['F3'])
    expect(techFrCfg.lv2Disponibles).toBeUndefined()
  })
})

describe('Phase 2 — Réconciliation, zéro redondance & Groupes Option A', () => {
  it('réconcilie NURSERY_EN, SAR_SM, CFM et PRIMARY_BILINGUAL (cycles non vides)', () => {
    expect(mapPhase1ToState({ templateCode: 'NURSERY_EN', nurseryLevels: ['Nursery 1', 'Nursery 2'] }).cycles).toEqual(['MATERNELLE'])
    expect(mapPhase1ToState({ templateCode: 'SAR_SM', sarMetiers: ['Maçonnerie'] }).cycles).toEqual(['TECHNIQUE'])
    expect(mapPhase1ToState({ templateCode: 'CFM', cfmFilieres: ['Couture'] }).cycles).toEqual(['TECHNIQUE'])
    expect(mapPhase1ToState({ templateCode: 'PRIMARY_BILINGUAL', bilingualEnLevels: ['Class 1'] }).cycles).toEqual(['PRIMAIRE'])
  })

  it('respecte lv2Debut="3e" et ignore les LV2 si seules 6e/5e sont présentes', () => {
    const s3e = createInitialOnboardingState({
      schoolId: 's1',
      schoolName: 'CES Pilote',
      subSystem: 'FRANCOPHONE',
      phase1Config: {
        templateCode: 'CES_FR',
        niveaux1erCycle: ['6e', '5e', '4e', '3e'],
        lv2Debut: '3e',
        lv2Disponibles: ['Portugais'],
      },
      onComplete: () => {},
    })
    expect(computeLv2LevelsForState(s3e, 'CES_FR')).toEqual(['3e'])

    const s6e5e = createInitialOnboardingState({
      schoolId: 's2',
      schoolName: 'Collège Junior',
      subSystem: 'FRANCOPHONE',
      phase1Config: {
        templateCode: 'CES_FR',
        niveaux1erCycle: ['6e', '5e'],
        lv2Debut: '4e',
        lv2Disponibles: ['Allemand'],
      },
      onComplete: () => {},
    })
    expect(computeLv2LevelsForState(s6e5e, 'CES_FR')).toEqual([])
  })

  it('masque periods/sequences et lv2 pour Primaire, Maternelle et Anglophone', () => {
    const primState = createInitialOnboardingState({
      schoolId: 'p1',
      schoolName: 'École Primaire',
      subSystem: 'FRANCOPHONE',
      phase1Config: { templateCode: 'PRIMAIRE_FR', niveauxPrimaire: ['SIL', 'CP'] },
      onComplete: () => {},
    })
    const primSteps = computeOnboardingSteps(primState, true, 'PRIMAIRE_FR')
    expect(canConfigurePeriodsForState(primState, 'PRIMAIRE_FR')).toBe(false)
    expect(primSteps).not.toContain('periods')
    expect(primSteps).not.toContain('sequences')
    expect(primSteps).not.toContain('lv2Active')

    const ghsState = createInitialOnboardingState({
      schoolId: 'g1',
      schoolName: 'GHS Buea',
      subSystem: 'ANGLOPHONE',
      phase1Config: {
        templateCode: 'GHS_EN',
        niveaux1erCycle: ['Form 1', 'Form 2', 'Form 3'],
        niveaux2eCycle: ['Form 4', 'Form 5', 'Lower Sixth', 'Upper Sixth'],
        anglophoneStreams: ['A1', 'S1'],
        hasPEBSAnglophone: true,
      },
      onComplete: () => {},
    })
    const ghsSteps = computeOnboardingSteps(ghsState, true, 'GHS_EN')
    expect(ghsSteps).not.toContain('periods')
    expect(ghsSteps).not.toContain('sequences')
    expect(ghsSteps).not.toContain('lv2Active')
    expect(ghsSteps).not.toContain('enStreams')
    expect(ghsSteps).not.toContain('enCombos')
    expect(computePebsConcernedLevels(ghsState)).toContain('Form 1')
    expect(computePebsConcernedLevels(ghsState)).not.toContain('6e')
  })

  it('pré-remplit les cycles Option A depuis schoolType et affiche les étapes manquantes', () => {
    const nurseryOptA = createInitialOnboardingState({
      schoolId: 'n1',
      schoolName: 'Nursery Group',
      schoolType: 'NURSERY',
      subSystem: 'ANGLOPHONE',
      onComplete: () => {},
    })
    expect(nurseryOptA.cycles).toEqual(['MATERNELLE'])
    const nTpl = detectTemplate(nurseryOptA)
    expect(nTpl).toBe('NURSERY_EN')
    const nSteps = computeOnboardingSteps(nurseryOptA, false, nTpl)
    expect(nSteps).toContain('maternelleSections')
    expect(nSteps).not.toContain('periods')

    const techOptA: OnboardingState = createInitialOnboardingState({
      schoolId: 't1',
      schoolName: 'CETIC Group',
      schoolType: 'TECHNICAL',
      subSystem: 'FRANCOPHONE',
      onComplete: () => {},
    })
    expect(techOptA.cycles).toEqual(['TECHNIQUE'])
    const alts = getTemplateAlternatives(techOptA, detectTemplate(techOptA))
    expect(alts).toContain('CETIC')
    expect(alts).toContain('SAR_SM')
    expect(alts).toContain('CFM')
  })
})

