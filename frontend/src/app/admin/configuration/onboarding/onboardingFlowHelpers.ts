/**
 * Logique pure et testable du flux adaptatif Phase 2 (/admin/configuration).
 * Détermine les étapes pertinentes, les niveaux LV2/PEBS, la configurabilité des périodes
 * et les alternatives de templates sans jamais re-poser de questions redondantes.
 */

import { extractAngloComboCode } from '@/lib/onboarding/languages'
import type { OnboardingState } from './onboardingData'

function asStringArray(v: unknown): string[] {
  return Array.isArray(v) && v.every((x) => typeof x === 'string') ? (v as string[]) : []
}

function asString(v: unknown): string | undefined {
  return typeof v === 'string' ? v : undefined
}

function asBool(v: unknown): boolean {
  return v === true
}

function asNumberRecord(v: unknown): Record<string, number> | undefined {
  if (!v || typeof v !== 'object') return undefined
  const out: Record<string, number> = {}
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
    if (typeof val === 'number') out[k] = val
  }
  return Object.keys(out).length ? out : undefined
}

/**
 * Traduit l'onboardingConfig de la Phase 1 (formulaire d'inscription) vers l'état de la Phase 2.
 * Couvre les 19 templates (y compris NURSERY_EN, SAR_SM, CFM, PRIMARY_BILINGUAL et les streams EN)
 * sans perdre aucune granularité saisie en Phase 1.
 */
export function mapPhase1ToState(cfg: Record<string, unknown> | null | undefined): Partial<OnboardingState> {
  if (!cfg || typeof cfg !== 'object') return {}

  const templateCode = asString(cfg.templateCode)
  const maternelleSections = asStringArray(cfg.maternelleSections)
  const nurseryLevels = asStringArray(cfg.nurseryLevels)
  const niveauxPrimaire = asStringArray(cfg.niveauxPrimaire)
  const bilingualEnLevels = asStringArray(cfg.bilingualEnLevels)
  const niveaux1erCycle = asStringArray(cfg.niveaux1erCycle)
  const niveaux2eCycle = asStringArray(cfg.niveaux2eCycle)
  const filieresTechniques = asStringArray(cfg.filieresTechniques)
  const sarMetiers = asStringArray(cfg.sarMetiers)
  const cfmFilieres = asStringArray(cfg.cfmFilieres)

  const cycles: string[] = []
  if (maternelleSections.length || nurseryLevels.length || templateCode === 'MATERNELLE_FR' || templateCode === 'NURSERY_EN') {
    cycles.push('MATERNELLE')
  }
  if (niveauxPrimaire.length || (templateCode === 'PRIMARY_BILINGUAL' && bilingualEnLevels.length)) {
    cycles.push('PRIMAIRE')
  }
  if (niveaux1erCycle.length) cycles.push('PREMIER_CYCLE')
  if (niveaux2eCycle.length) cycles.push('SECOND_CYCLE')
  if (filieresTechniques.length || sarMetiers.length || cfmFilieres.length || templateCode === 'SAR_SM' || templateCode === 'CFM') {
    cycles.push('TECHNIQUE')
  }

  const lv2Languages = asStringArray(cfg.lv2Disponibles)
  const lv2Debut = asString(cfg.lv2Debut)
  const lv2Active =
    (lv2Debut !== undefined && lv2Debut !== '' && lv2Debut !== 'NON_APPLICABLE') || lv2Languages.length > 0

  const out: Partial<OnboardingState> = {}
  if (templateCode) out.template = templateCode
  if (cycles.length) out.cycles = cycles
  const filieres = asStringArray(cfg.filieres)
  if (filieres.length) out.series = filieres
  if (filieresTechniques.length) out.technicalFilieres = filieresTechniques
  if (niveauxPrimaire.length) out.primaryLevels = niveauxPrimaire
  if (maternelleSections.length) out.maternelleSections = maternelleSections
  if (nurseryLevels.length) out.nurseryLevels = nurseryLevels
  if (niveaux1erCycle.length) out.niveaux1erCycle = niveaux1erCycle
  if (niveaux2eCycle.length) out.niveaux2eCycle = niveaux2eCycle
  if (bilingualEnLevels.length) out.bilingualEnLevels = bilingualEnLevels
  if (sarMetiers.length) out.sarMetiers = sarMetiers
  if (cfmFilieres.length) out.cfmFilieres = cfmFilieres

  const a4Languages = asStringArray(cfg.a4Languages)
  if (a4Languages.length) out.a4Languages = a4Languages
  const classesParFiliere = asString(cfg.classesParFiliere)
  if (classesParFiliere) out.classesParFiliere = classesParFiliere
  if (lv2Debut) out.lv2Debut = lv2Debut
  const enGradingSystem = asString(cfg.enGradingSystem)
  if (enGradingSystem) out.enGradingSystem = enGradingSystem
  const enStreamStartLevel = asString(cfg.enStreamStartLevel)
  if (enStreamStartLevel) out.enStreamStartLevel = enStreamStartLevel

  const rawAngloCombos = asStringArray(cfg.anglophoneStreams)
  const fromBilingualFilieres = asStringArray(cfg.bilingualEnFilieres)
    .map(extractAngloComboCode)
    .filter((c): c is string => c !== null)
  const angloCombos = [...new Set([...rawAngloCombos, ...fromBilingualFilieres])]
  if (angloCombos.length > 0) {
    out.anglophoneCombinations = angloCombos
    const derivedStreams: string[] = []
    if (angloCombos.some((c) => c.startsWith('A'))) derivedStreams.push('ARTS')
    if (angloCombos.some((c) => c.startsWith('S'))) derivedStreams.push('SCIENCES')
    if (derivedStreams.length > 0) out.anglophoneStreams = derivedStreams
  }

  if (lv2Languages.length) out.lv2Languages = lv2Languages
  if (cycles.length) out.lv2Active = lv2Active
  const classesParNiveau = asNumberRecord(cfg.classesParNiveau)
  if (classesParNiveau) out.classesPerLevel = classesParNiveau
  const conventionNommage = asString(cfg.conventionNommage)
  if (conventionNommage) out.conventionNommage = conventionNommage
  if (asBool(cfg.hasPEBSFrancophone)) out.hasPEBSFrancophone = true
  if (asBool(cfg.hasPEBSAnglophone)) out.hasPEBSAnglophone = true
  return out
}

const PRIMARY_OR_NURSERY_TEMPLATES = new Set([
  'PRIMAIRE_FR',
  'PRIMARY_EN',
  'PRIMARY_BILINGUAL',
  'MATERNELLE_FR',
  'NURSERY_EN',
])

const TECHNICAL_TEMPLATES = new Set([
  'LYCEE_TECHNIQUE_FR',
  'CETIC',
  'GTC_EN',
  'GTC_GTHS_EN',
  'SAR_SM',
  'CFM',
])

export function isTechnicalTemplate(template?: string): boolean {
  return !!template && TECHNICAL_TEMPLATES.has(template)
}

export function isPrimaryOrNurseryOnly(state: OnboardingState, template?: string): boolean {
  if (template && PRIMARY_OR_NURSERY_TEMPLATES.has(template)) return true
  const hasSecondary = state.cycles.includes('PREMIER_CYCLE') || state.cycles.includes('SECOND_CYCLE') || state.cycles.includes('TECHNIQUE')
  return !hasSecondary && (state.cycles.includes('PRIMAIRE') || state.cycles.includes('MATERNELLE'))
}

/**
 * Aligné sur `activationCalendar.ts:35` : seules les écoles francophones/bilingues
 * secondaires ou techniques (sans contenu primaire) configurent Trimestres/Semestres & Séquences.
 */
export function canConfigurePeriodsForState(state: OnboardingState, template?: string): boolean {
  if (state.subSystem === 'ANGLOPHONE') return false
  if (template && PRIMARY_OR_NURSERY_TEMPLATES.has(template)) return false
  const hasPrimaire =
    state.cycles.includes('PRIMAIRE') ||
    state.cycles.includes('MATERNELLE') ||
    (state.primaryLevels?.length ?? 0) > 0 ||
    (state.maternelleSections?.length ?? 0) > 0 ||
    (state.nurseryLevels?.length ?? 0) > 0
  if (hasPrimaire) return false
  return true
}

/**
 * Calcule les niveaux LV2 pertinents en Phase 2 en respectant :
 * - le sous-système (jamais d'étape LV2 4e/3e pour les Anglophones),
 * - le type technique (pas de LV2 générale en CETIC/Lycée Technique),
 * - `lv2Debut` ('3e' → uniquement ['3e'] ; 'NON_APPLICABLE' → []),
 * - les niveaux réellement sélectionnés en Phase 1 (`niveaux1erCycle`).
 */
export function computeLv2LevelsForState(state: OnboardingState, template?: string): string[] {
  if (state.subSystem === 'ANGLOPHONE') return []
  if (isTechnicalTemplate(template)) return []
  if (!state.cycles.includes('PREMIER_CYCLE')) return []
  if (state.lv2Debut === 'NON_APPLICABLE') return []

  const base = state.lv2Debut === '3e' ? ['3e'] : ['4e', '3e']
  if (state.niveaux1erCycle && state.niveaux1erCycle.length > 0) {
    return base.filter((lvl) => state.niveaux1erCycle!.includes(lvl))
  }
  return base
}

/**
 * Calcule les niveaux concernés par l'organisation PEBS selon le sous-système réel.
 */
export function computePebsConcernedLevels(state: OnboardingState): string[] {
  const isEnOnly = state.subSystem === 'ANGLOPHONE'
  const lv: string[] = []
  if (state.cycles.includes('PREMIER_CYCLE')) {
    if (state.niveaux1erCycle?.length) {
      lv.push(...state.niveaux1erCycle)
    } else if (isEnOnly) {
      lv.push('Form 1', 'Form 2', 'Form 3', 'Form 4', 'Form 5')
    } else {
      lv.push('6e', '5e', '4e', '3e')
    }
  }
  if (state.cycles.includes('SECOND_CYCLE')) {
    if (state.niveaux2eCycle?.length) {
      lv.push(...state.niveaux2eCycle)
    } else if (isEnOnly) {
      lv.push('Lower Sixth', 'Upper Sixth')
    } else {
      lv.push('2nde', '1ère', 'Tle')
    }
  }
  return lv
}

/**
 * Calcule dynamiquement la liste des étapes Phase 2 à afficher.
 * Zéro question redondante quand `reconciled === true`, zéro question hors-sujet.
 */
export function computeOnboardingSteps(
  state: OnboardingState,
  reconciled: boolean,
  effectiveTemplate: string,
): string[] {
  const list: string[] = ['intro']
  const isTech = isTechnicalTemplate(effectiveTemplate)
  const isAnglo = state.subSystem === 'ANGLOPHONE'
  const isBilingual = state.subSystem === 'BILINGUAL'

  if (!reconciled) {
    list.push('cycles')
    if (!state.subSystem) list.push('subsystem')
    list.push('templateConfirm')
  }

  if (state.cycles.includes('MATERNELLE') && !reconciled) {
    list.push('maternelleSections')
  }

  if (state.cycles.includes('SECOND_CYCLE') && !isTech) {
    const sys = state.subSystem
    if ((sys === 'FRANCOPHONE' || sys === 'BILINGUAL' || !sys) && !reconciled) {
      list.push('series')
    }
    if (sys === 'ANGLOPHONE' || sys === 'BILINGUAL') {
      const alreadyHasAngloCombos = reconciled && state.anglophoneCombinations.length > 0
      if (!alreadyHasAngloCombos) {
        list.push('enStreams')
        if (state.anglophoneStreams.length > 0) list.push('enCombos')
      }
    }
  }

  if (!reconciled && (isAnglo || isBilingual) && (state.cycles.includes('PREMIER_CYCLE') || state.cycles.includes('SECOND_CYCLE') || state.cycles.includes('TECHNIQUE'))) {
    list.push('enGrading')
  }

  if (state.cycles.includes('TECHNIQUE') && !reconciled) {
    list.push('technical')
  }

  if (state.cycles.includes('PRIMAIRE') && !reconciled) {
    list.push('primaryLevels')
  }

  const lv2Levels = computeLv2LevelsForState(state, effectiveTemplate)
  if (lv2Levels.length > 0) {
    if (!reconciled) list.push('lv2Active')
    if (state.lv2Active) {
      if (!reconciled || state.lv2Languages.length === 0) list.push('lv2Languages')
      list.push('lv2PerLevel')
    }
  }

  const hasSecondary = state.cycles.includes('PREMIER_CYCLE') || state.cycles.includes('SECOND_CYCLE')
  if (hasSecondary && (state.hasPEBSFrancophone || state.hasPEBSAnglophone)) {
    list.push('pebsOrg')
  }

  list.push('calYear', 'grid')
  if (canConfigurePeriodsForState(state, effectiveTemplate)) {
    list.push('periods', 'sequences')
  }
  list.push('fees')
  if (state.feesTypes.length > 0) {
    list.push('tranches')
  }
  list.push('services', 'direction', 'admissions', 'recap')
  return list
}

/**
 * Retourne les templates pertinents à proposer sur l'étape `templateConfirm` (mode non-réconcilié / Option A)
 * pour permettre à l'admin de choisir CETIC, SAR_SM, CFM, PRIVE_FR, etc. si la détection auto diffère.
 */
export function getTemplateAlternatives(state: OnboardingState, detectedTemplate: string): string[] {
  const c = state.cycles
  const isEN = state.subSystem === 'ANGLOPHONE'
  const isBil = state.subSystem === 'BILINGUAL'
  const has = (k: string) => c.includes(k)
  const alts: string[] = [detectedTemplate]

  if (has('TECHNIQUE')) {
    if (isEN) alts.push('GTC_EN', 'GTC_GTHS_EN')
    else alts.push('LYCEE_TECHNIQUE_FR', 'CETIC', 'SAR_SM', 'CFM')
  } else if (has('MATERNELLE') && !has('PRIMAIRE') && !has('PREMIER_CYCLE') && !has('SECOND_CYCLE')) {
    alts.push(isEN ? 'NURSERY_EN' : 'MATERNELLE_FR')
  } else if (has('PRIMAIRE') && !has('PREMIER_CYCLE') && !has('SECOND_CYCLE')) {
    alts.push(isBil ? 'PRIMARY_BILINGUAL' : isEN ? 'PRIMARY_EN' : 'PRIMAIRE_FR')
  } else if ((has('PRIMAIRE') || has('MATERNELLE')) && (has('PREMIER_CYCLE') || has('SECOND_CYCLE'))) {
    alts.push('COMPLEXE_SCOLAIRE')
  } else if (isBil) {
    alts.push('LYCEE_BILINGUE', 'COMPLEXE_SCOLAIRE')
  } else if (isEN) {
    alts.push('GHS_EN', 'GSS_EN', 'PRIVE_EN')
  } else {
    alts.push('LYCEE_FR', 'CES_FR', 'PRIVE_FR')
  }

  return [...new Set(alts)]
}
