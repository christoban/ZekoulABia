/**
 * DOMAIN POLICY — Étanchéité fonctionnelle par template d'établissement.
 *
 * Source unique de vérité déterminant quels modules, écrans et types d'événements
 * académiques sont autorisés pour un établissement donné. Garantit qu'une fonctionnalité
 * conçue pour un cycle précis (ex. Carnet de liaison pour le Primaire/Maternelle,
 * Correction anonyme / Matricules MINESEC / Choix LV2 pour le Secondaire) ne fuite
 * jamais dans les autres templates.
 *
 * Politique domaine pure : aucune dépendance infrastructure, Prisma ou HTTP.
 */

export type AcademicEventTypeCode =
  | 'CONCOURS_ENTREE'
  | 'CHOIX_LV2'
  | 'RENTREE_6E_5E'
  | 'MIGRATION_BILINGUE'
  | 'CLOTURE_ANNEE'
  | 'AUTRE';

export interface SchoolTemplateCapabilities {
  /** Présence effective d'un cycle maternelle/primaire. */
  hasPrimaire: boolean;
  /** Présence effective d'un cycle secondaire (général, technique ou professionnel). */
  hasSecondaire: boolean;
  /** Enseignement technique ou professionnel. */
  isTechnique: boolean;
  /** Enseignement professionnel (SAR/SM, CFM). */
  isProfessionnel: boolean;
  /** Carnet de liaison numérique — STRICTEMENT réservé au Primaire/Maternelle (+ Complexe avec primaire). */
  carnetLiaison: boolean;
  /** Anonymat & correction anonyme des copies — Secondaire uniquement. */
  correctionAnonyme: boolean;
  /** Orientation scolaire et professionnelle — Secondaire uniquement. */
  orientation: boolean;
  /** Matricules nationaux MINESEC (cartescolaire.cm) — Secondaire uniquement (masqué au primaire pur). */
  matriculesMinesec: boolean;
  /** Concours d'entrée en 6e / 1re année — Secondaire uniquement. */
  concoursEntree: boolean;
  /** Campagne choix LV2 — Secondaire général (+ Complexe avec secondaire). */
  choixLv2: boolean;
  /** Programme PEBS — Secondaire général avec option PEBS activée. */
  pebs: boolean;
  /** Déclarations statistiques MINEDUB — Primaire/Maternelle (+ Complexe avec primaire). */
  statistiquesMinedub: boolean;
  /** Déclarations statistiques MINESEC — Secondaire/Technique/Pro (+ Complexe avec secondaire). */
  statistiquesMinesec: boolean;
  /** Types d'événements académiques autorisés à la création pour ce template. */
  allowedAcademicEventTypes: AcademicEventTypeCode[];
}

export interface ResolveTemplateCapabilitiesInput {
  templateCode?: string | null;
  schoolType?: string | null;
  subsystem?: string | null;
  hasPEBSFrancophone?: boolean | null;
  hasPEBSAnglophone?: boolean | null;
  /** Pour COMPLEXE_SCOLAIRE (ou école legacy sans templateCode) : détection réelle des classes primaires. */
  hasPrimaryClasses?: boolean;
  /** Pour COMPLEXE_SCOLAIRE (ou école legacy sans templateCode) : détection réelle des classes secondaires. */
  hasSecondaryClasses?: boolean;
  /** Config d'onboarding optionnelle (utile pour un COMPLEXE_SCOLAIRE avant création des classes). */
  onboardingConfig?: unknown;
}

const PRIMARY_TEMPLATES = new Set([
  'PRIMAIRE_FR',
  'MATERNELLE_FR',
  'PRIMARY_EN',
  'NURSERY_EN',
  'PRIMARY_BILINGUAL',
]);

const SECONDARY_GENERAL_TEMPLATES = new Set([
  'LYCEE_FR',
  'CES_FR',
  'PRIVE_FR',
  'LYCEE_BILINGUE',
  'GHS_EN',
  'GSS_EN',
  'PRIVE_EN',
]);

const TECHNICAL_TEMPLATES = new Set([
  'LYCEE_TECHNIQUE_FR',
  'CETIC',
  'GTC_GTHS_EN',
  'GTC_EN',
]);

const PROFESSIONAL_TEMPLATES = new Set([
  'SAR_SM',
  'CFM',
]);

function onboardingDeclaresPrimary(onboardingConfig: unknown): boolean {
  if (!onboardingConfig || typeof onboardingConfig !== 'object') return false;
  const cfg = onboardingConfig as Record<string, unknown>;
  const niveauxPrimaire = cfg['niveauxPrimaire'];
  const maternelleSections = cfg['maternelleSections'];
  return (
    (Array.isArray(niveauxPrimaire) && niveauxPrimaire.length > 0) ||
    (Array.isArray(maternelleSections) && maternelleSections.length > 0)
  );
}

function onboardingDeclaresSecondary(onboardingConfig: unknown): boolean {
  if (!onboardingConfig || typeof onboardingConfig !== 'object') return false;
  const cfg = onboardingConfig as Record<string, unknown>;
  const niveauxSecondaire = cfg['niveauxSecondaire'];
  const niveaux = cfg['niveaux'];
  const series = cfg['series'];
  const filieresTechniques = cfg['filieresTechniques'];
  return (
    (Array.isArray(niveauxSecondaire) && niveauxSecondaire.length > 0) ||
    (Array.isArray(niveaux) && niveaux.length > 0) ||
    (Array.isArray(series) && series.length > 0) ||
    (Array.isArray(filieresTechniques) && filieresTechniques.length > 0)
  );
}

export function resolveTemplateCapabilities(
  input: ResolveTemplateCapabilitiesInput,
): SchoolTemplateCapabilities {
  const code = (input.templateCode ?? '').trim().toUpperCase();
  const schoolType = (input.schoolType ?? '').trim().toUpperCase();
  const subsystem = (input.subsystem ?? '').trim().toUpperCase();
  const pebs = Boolean(input.hasPEBSFrancophone || input.hasPEBSAnglophone);

  let hasPrimaire = false;
  let hasSecondaire = false;
  let isTechnique = false;
  let isProfessionnel = false;
  let isGeneralSecondaire = false;

  if (PRIMARY_TEMPLATES.has(code)) {
    hasPrimaire = true;
  } else if (SECONDARY_GENERAL_TEMPLATES.has(code)) {
    hasSecondaire = true;
    isGeneralSecondaire = true;
  } else if (TECHNICAL_TEMPLATES.has(code)) {
    hasSecondaire = true;
    isTechnique = true;
  } else if (PROFESSIONAL_TEMPLATES.has(code)) {
    hasSecondaire = true;
    isTechnique = true;
    isProfessionnel = true;
  } else if (code === 'COMPLEXE_SCOLAIRE') {
    const primaryFromConfig = onboardingDeclaresPrimary(input.onboardingConfig);
    const secondaryFromConfig = onboardingDeclaresSecondary(input.onboardingConfig);
    hasPrimaire = Boolean(input.hasPrimaryClasses || primaryFromConfig);
    hasSecondaire = Boolean(input.hasSecondaryClasses || secondaryFromConfig || !hasPrimaire);
    isGeneralSecondaire = hasSecondaire;
  } else if (schoolType === 'PRIMARY' || schoolType === 'PRESCHOOL') {
    hasPrimaire = true;
  } else if (schoolType === 'SECONDARY') {
    hasSecondaire = true;
    isGeneralSecondaire = true;
  } else {
    // École legacy sans templateCode ni type reconnu : s'appuyer sur les classes réelles si disponibles
    hasPrimaire = Boolean(input.hasPrimaryClasses);
    hasSecondaire = Boolean(input.hasSecondaryClasses || !hasPrimaire);
    isGeneralSecondaire = hasSecondaire;
  }

  const carnetLiaison = hasPrimaire;
  const correctionAnonyme = hasSecondaire;
  const orientation = hasSecondaire;
  const matriculesMinesec = hasSecondaire;
  const concoursEntree = hasSecondaire;
  const choixLv2 = isGeneralSecondaire;
  const isBilingualOrPebs =
    hasSecondaire && (subsystem === 'BILINGUAL' || code === 'LYCEE_BILINGUE' || pebs);

  const allowedAcademicEventTypes: AcademicEventTypeCode[] = [];
  if (concoursEntree) allowedAcademicEventTypes.push('CONCOURS_ENTREE');
  if (choixLv2) allowedAcademicEventTypes.push('CHOIX_LV2');
  if (hasSecondaire && !isProfessionnel) allowedAcademicEventTypes.push('RENTREE_6E_5E');
  if (isBilingualOrPebs) allowedAcademicEventTypes.push('MIGRATION_BILINGUE');
  allowedAcademicEventTypes.push('CLOTURE_ANNEE', 'AUTRE');

  return {
    hasPrimaire,
    hasSecondaire,
    isTechnique,
    isProfessionnel,
    carnetLiaison,
    correctionAnonyme,
    orientation,
    matriculesMinesec,
    concoursEntree,
    choixLv2,
    pebs: hasSecondaire && pebs,
    statistiquesMinedub: hasPrimaire,
    statistiquesMinesec: hasSecondaire,
    allowedAcademicEventTypes,
  };
}

export function isAcademicEventTypeAllowedForTemplate(
  eventType: string,
  capabilities: SchoolTemplateCapabilities,
): boolean {
  return capabilities.allowedAcademicEventTypes.includes(eventType as AcademicEventTypeCode);
}

