/**
 * Source unique frontend d'étanchéité fonctionnelle par template d'établissement.
 *
 * Lit `schoolInfo.capabilities` renvoyé par GET /api/v2/school/me, et fournit un repli
 * déterministe à partir de `templateCode` / `type` / `isPrimaire` lorsque le cache offline
 * IndexedDB provient d'une version antérieure de l'application.
 *
 * Par sécurité visuelle (anti-fuite avant chargement), tant que `schoolInfo` est null/absent,
 * les fonctionnalités strictement réservées au primaire (comme le Carnet de liaison) restent
 * masquées par défaut plutôt que de clignoter dans un lycée secondaire.
 */

export type AcademicEventTypeCode =
  | 'CONCOURS_ENTREE'
  | 'CHOIX_LV2'
  | 'RENTREE_6E_5E'
  | 'MIGRATION_BILINGUE'
  | 'CLOTURE_ANNEE'
  | 'AUTRE'

export interface SchoolCapabilities {
  hasPrimaire: boolean
  hasSecondaire: boolean
  isTechnique: boolean
  isProfessionnel: boolean
  carnetLiaison: boolean
  correctionAnonyme: boolean
  orientation: boolean
  matriculesMinesec: boolean
  concoursEntree: boolean
  choixLv2: boolean
  pebs: boolean
  statistiquesMinedub: boolean
  statistiquesMinesec: boolean
  allowedAcademicEventTypes: AcademicEventTypeCode[]
}

export interface SchoolCapabilitySource {
  templateCode?: string | null
  type?: string | null
  subsystem?: string | null
  isPrimaire?: boolean | null
  hasPEBSFrancophone?: boolean | null
  hasPEBSAnglophone?: boolean | null
  onboardingConfig?: unknown
  capabilities?: Partial<SchoolCapabilities> | null
}

const PRIMARY_TEMPLATES = new Set([
  'PRIMAIRE_FR',
  'MATERNELLE_FR',
  'PRIMARY_EN',
  'NURSERY_EN',
  'PRIMARY_BILINGUAL',
])

const SECONDARY_GENERAL_TEMPLATES = new Set([
  'LYCEE_FR',
  'CES_FR',
  'PRIVE_FR',
  'LYCEE_BILINGUE',
  'GHS_EN',
  'GSS_EN',
  'PRIVE_EN',
])

const TECHNICAL_TEMPLATES = new Set([
  'LYCEE_TECHNIQUE_FR',
  'CETIC',
  'GTC_GTHS_EN',
  'GTC_EN',
])

const PROFESSIONAL_TEMPLATES = new Set([
  'SAR_SM',
  'CFM',
])

function onboardingDeclaresPrimary(onboardingConfig: unknown): boolean {
  if (!onboardingConfig || typeof onboardingConfig !== 'object') return false
  const cfg = onboardingConfig as Record<string, unknown>
  const niveauxPrimaire = cfg['niveauxPrimaire']
  const maternelleSections = cfg['maternelleSections']
  return (
    (Array.isArray(niveauxPrimaire) && niveauxPrimaire.length > 0) ||
    (Array.isArray(maternelleSections) && maternelleSections.length > 0)
  )
}

function onboardingDeclaresSecondary(onboardingConfig: unknown): boolean {
  if (!onboardingConfig || typeof onboardingConfig !== 'object') return false
  const cfg = onboardingConfig as Record<string, unknown>
  const niveauxSecondaire = cfg['niveauxSecondaire']
  const niveaux = cfg['niveaux']
  const series = cfg['series']
  const filieresTechniques = cfg['filieresTechniques']
  return (
    (Array.isArray(niveauxSecondaire) && niveauxSecondaire.length > 0) ||
    (Array.isArray(niveaux) && niveaux.length > 0) ||
    (Array.isArray(series) && series.length > 0) ||
    (Array.isArray(filieresTechniques) && filieresTechniques.length > 0)
  )
}

export function resolveSchoolCapabilities(
  school: SchoolCapabilitySource | null | undefined,
): SchoolCapabilities {
  if (school?.capabilities && typeof school.capabilities.carnetLiaison === 'boolean') {
    const c = school.capabilities
    return {
      hasPrimaire: Boolean(c.hasPrimaire),
      hasSecondaire: Boolean(c.hasSecondaire),
      isTechnique: Boolean(c.isTechnique),
      isProfessionnel: Boolean(c.isProfessionnel),
      carnetLiaison: Boolean(c.carnetLiaison),
      correctionAnonyme: Boolean(c.correctionAnonyme),
      orientation: Boolean(c.orientation),
      matriculesMinesec: Boolean(c.matriculesMinesec),
      concoursEntree: Boolean(c.concoursEntree),
      choixLv2: Boolean(c.choixLv2),
      pebs: Boolean(c.pebs),
      statistiquesMinedub: Boolean(c.statistiquesMinedub),
      statistiquesMinesec: Boolean(c.statistiquesMinesec),
      allowedAcademicEventTypes: Array.isArray(c.allowedAcademicEventTypes)
        ? (c.allowedAcademicEventTypes as AcademicEventTypeCode[])
        : ['CLOTURE_ANNEE', 'AUTRE'],
    }
  }

  const code = (school?.templateCode ?? '').trim().toUpperCase()
  const schoolType = (school?.type ?? '').trim().toUpperCase()
  const subsystem = (school?.subsystem ?? '').trim().toUpperCase()
  const pebs = Boolean(school?.hasPEBSFrancophone || school?.hasPEBSAnglophone)

  let hasPrimaire = false
  let hasSecondaire = false
  let isTechnique = false
  let isProfessionnel = false
  let isGeneralSecondaire = false

  if (PRIMARY_TEMPLATES.has(code)) {
    hasPrimaire = true
  } else if (SECONDARY_GENERAL_TEMPLATES.has(code)) {
    hasSecondaire = true
    isGeneralSecondaire = true
  } else if (TECHNICAL_TEMPLATES.has(code)) {
    hasSecondaire = true
    isTechnique = true
  } else if (PROFESSIONAL_TEMPLATES.has(code)) {
    hasSecondaire = true
    isTechnique = true
    isProfessionnel = true
  } else if (code === 'COMPLEXE_SCOLAIRE') {
    hasPrimaire = onboardingDeclaresPrimary(school?.onboardingConfig)
    hasSecondaire = onboardingDeclaresSecondary(school?.onboardingConfig) || !hasPrimaire
    isGeneralSecondaire = hasSecondaire
  } else if (school?.isPrimaire === true || schoolType === 'PRIMARY' || schoolType === 'PRESCHOOL') {
    hasPrimaire = true
  } else if (school?.isPrimaire === false || schoolType === 'SECONDARY') {
    hasSecondaire = true
    isGeneralSecondaire = true
  } else {
    // Avant réponse API : ne pas exposer le carnet de liaison par défaut sur un lycée
    hasPrimaire = false
    hasSecondaire = true
    isGeneralSecondaire = true
  }

  const isBilingualOrPebs =
    hasSecondaire && (subsystem === 'BILINGUAL' || code === 'LYCEE_BILINGUE' || pebs)

  const allowedAcademicEventTypes: AcademicEventTypeCode[] = []
  if (hasSecondaire) allowedAcademicEventTypes.push('CONCOURS_ENTREE')
  if (isGeneralSecondaire) allowedAcademicEventTypes.push('CHOIX_LV2')
  if (hasSecondaire && !isProfessionnel) allowedAcademicEventTypes.push('RENTREE_6E_5E')
  if (isBilingualOrPebs) allowedAcademicEventTypes.push('MIGRATION_BILINGUE')
  allowedAcademicEventTypes.push('CLOTURE_ANNEE', 'AUTRE')

  return {
    hasPrimaire,
    hasSecondaire,
    isTechnique,
    isProfessionnel,
    carnetLiaison: hasPrimaire,
    correctionAnonyme: hasSecondaire,
    orientation: hasSecondaire,
    matriculesMinesec: hasSecondaire,
    concoursEntree: hasSecondaire,
    choixLv2: isGeneralSecondaire,
    pebs: hasSecondaire && pebs,
    statistiquesMinedub: hasPrimaire,
    statistiquesMinesec: hasSecondaire,
    allowedAcademicEventTypes,
  }
}

