/**
 * APPLICATION LAYER — Use Case : Configurer un établissement depuis l'onboarding conversationnel (Phase 2)
 *
 * Reçoit l'OnboardingState collecté par le questionnaire IA, le traduit vers le format
 * `onboardingConfig` déjà compris par ActiverEtablissementUseCase, le persiste, puis
 * délègue toute la construction (atomique) au moteur déterministe existant.
 *
 * Choix d'architecture : Groq sert uniquement à la conversation + au récapitulatif côté
 * frontend. La création des classes / matières / coefficients reste 100% déterministe
 * (source de vérité MINESEC : CycleCoefficient / BacCoefficient). Aucun coefficient n'est
 * généré par le LLM.
 */
import type { SchoolActivationRepository } from '@domain/ports/repositories/SchoolActivationRepository';
import type { EleveOnboardingRepository } from '@domain/ports/repositories/EleveOnboardingRepository';
import { ChangerGestionInscriptionsAdminUseCase } from '@application/eleveOnboarding/ChangerGestionInscriptionsAdminUseCase';
import { ActiverEtablissementUseCase } from './ActiverEtablissementUseCase';
import { findTemplateInCatalog } from './templateCatalog';

// ── OnboardingState (miroir du frontend) ─────────────────────────────────────
export interface LV2OrgRule {
  level: string;
  className?: string | null;  // null = règle pour tout le niveau
  organisation: 'UNIFORME' | 'MIXTE' | 'VARIABLE';
  langue?: string | null;     // pour UNIFORME
  langues?: string[];         // pour MIXTE : langues mélangées
  note?: string;
}

export interface PEBSOrgRule {
  className: string;
  level: string;
  statut: 'PEBS_PUR' | 'NON_PEBS' | 'MIXTE';
}

export interface OnboardingState {
  schoolId: string;
  schoolName?: string;
  schoolType?: string;
  subSystem?: 'FRANCOPHONE' | 'ANGLOPHONE' | 'BILINGUAL';
  region?: string;

  cycles?: string[];        // 'MATERNELLE' | 'PRIMAIRE' | 'PREMIER_CYCLE' | 'SECOND_CYCLE' | 'TECHNIQUE'
  template?: string;        // code template MINESEC
  series?: string[];        // séries 2nd cycle francophones (A1..A5, C, D, E, TI, SH, AC, ABI)
  anglophoneStreams?: string[];       // types de stream anglophones : ARTS, SCIENCES, COMMERCIAL
  anglophoneCombinations?: string[];  // codes combinaisons : A1..A5, S1..S4
  technicalFilieres?: string[];
  primaryLevels?: string[];
  maternelleSections?: string[];
  nurseryLevels?: string[];
  niveaux1erCycle?: string[];
  niveaux2eCycle?: string[];
  bilingualEnLevels?: string[];
  classesParFiliere?: string;
  a4Languages?: string[];
  lv2Debut?: string;
  enGradingSystem?: string;
  enStreamStartLevel?: string;
  sarMetiers?: string[];
  cfmFilieres?: string[];

  lv2Active?: boolean;
  lv2Languages?: string[];
  lv2Organisation?: LV2OrgRule[];
  classesPerLevel?: Record<string, number>;
  conventionNommage?: string;
  hasPEBSFrancophone?: boolean;
  hasPEBSAnglophone?: boolean;
  pebsOrganisation?: PEBSOrgRule[];

  academicYearStart?: string;
  academicYearEnd?: string;
  periodsCount?: number;      // 2 (semestres) | 3 (trimestres)
  sequencesPerPeriod?: number;

  directionRoles?: {
    proviseur?: string;
    censeur?: string;
    surveillantGeneral?: string;
    intendant?: string;
  };

  feesTypes?: string[];       // codes FeeType
  paymentTranches?: number;

  hasCanteen?: boolean;
  hasTransport?: boolean;
  hasLibrary?: boolean;
  hasBoarding?: boolean;

  // Admissions & inscriptions (pré-remplissage initial — modifiable ensuite dans SectionAdmissions)
  adminUserId: string;
  adminGereInscriptions?: boolean;
  directAdmissionWithoutExam?: boolean;
  capacityBufferPercent?: number;
  selfServiceEnabled?: boolean;
  defaultRecipient?: 'ELEVE' | 'PARENT' | 'LES_DEUX';
}

export interface ConfigurerEtablissementResultat {
  schoolId: string;
  message: string;
  classCount: number;
  subjectCount: number;
  academicYear: string;
}

// Niveaux standards dérivés d'un cycle (utilisés uniquement en fallback si Phase 1 n'a rien défini)
const NIVEAUX_1ER_FR = ['6e', '5e', '4e', '3e'];
const NIVEAUX_1ER_CAP = ['CAP1', 'CAP2', 'CAP3', 'CAP4'];
const NIVEAUX_1ER_EN = ['Form 1', 'Form 2', 'Form 3', 'Form 4', 'Form 5'];
const NIVEAUX_1ER_EN_TECH = ['Form 1', 'Form 2', 'Form 3', 'Form 4'];
const NIVEAUX_2ND_FR = ['2nde', '1ère', 'Tle'];
const NIVEAUX_2ND_EN = ['LowerSixth', 'UpperSixth'];
const NIVEAUX_PRIMAIRE_FR = ['SIL', 'CP', 'CE1', 'CE2', 'CM1', 'CM2'];
const NIVEAUX_PRIMAIRE_EN = ['Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6'];
const SECTIONS_MATERNELLE_FR = ['Petite section', 'Moyenne section', 'Grande section'];
const NIVEAUX_NURSERY_EN = ['PreNursery', 'Nursery 1', 'Nursery 2'];

const TECH_TEMPLATES = new Set(['LYCEE_TECHNIQUE_FR', 'CETIC', 'GTC_EN', 'GTC_GTHS_EN', 'SAR_SM', 'CFM']);

function asNonEmptyStringArray(v: unknown): string[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const filtered = v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0);
  return filtered.length > 0 ? filtered : undefined;
}

function asNonEmptyString(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim().length > 0 ? v.trim() : undefined;
}

/**
 * Normalise un libellé de série 2nd cycle en conservant son code exact (A1, A2, A3, A4, A5, C, D, E, TI, SH, AC, ABI...).
 * Le repli A1/A2/A3/A5 → A est géré uniquement lors de la recherche dans BacCoefficient si la série spécifique manque.
 */
function normaliserSerie(serie: string): string {
  const s = serie.trim().toUpperCase();
  if (s === 'ABI' || s.startsWith('ABI')) return 'ABI';
  const matchExact = s.match(/^(A[1-5]|TI|SH|AC|C|D|E|F|G|H)\b/);
  if (matchExact) return matchExact[1];
  const m = s.match(/^([A-Z0-9]+)/);
  return m?.[1] ?? s;
}

/** Dérive les codes de combinaisons anglophones (A1..A5 / S1..S4) depuis les réponses. */
function deriveAngloCombos(state: OnboardingState, existing: Record<string, unknown> = {}): string[] {
  if (state.anglophoneCombinations?.length) return [...new Set(state.anglophoneCombinations)];
  const fromExisting = asNonEmptyStringArray(existing.anglophoneStreams);
  if (fromExisting?.length && (!state.anglophoneStreams || state.anglophoneStreams.length === 0)) {
    return [...new Set(fromExisting)];
  }
  const defaults: Record<string, string> = { ARTS: 'A1', SCIENCES: 'S1', COMMERCIAL: 'A4' };
  const codes = (state.anglophoneStreams ?? []).map((s) => defaults[s]).filter((c): c is string => !!c);
  return [...new Set(codes)];
}

export class ConfigurerEtablissementUseCase {
  constructor(
    private readonly schoolActivationRepository: SchoolActivationRepository,
    private readonly activerEtablissement: ActiverEtablissementUseCase,
    private readonly eleveOnboardingRepository: EleveOnboardingRepository,
    private readonly changerGestionAdmin: ChangerGestionInscriptionsAdminUseCase,
  ) {}

  /**
   * Traduit l'OnboardingState vers le format onboardingConfig sans écraser
   * les choix précis collectés en Phase 1 (`existing`).
   */
  static mapStateToConfig(
    state: OnboardingState,
    existing: Record<string, unknown> = {},
  ): Record<string, unknown> {
    const isAnglo = state.subSystem === 'ANGLOPHONE';
    const isBilingual = state.subSystem === 'BILINGUAL';
    const tpl = state.template ?? asNonEmptyString(existing.templateCode);
    const isTechTemplate = !!tpl && TECH_TEMPLATES.has(tpl);
    const cyclesHas = (k: string) => Array.isArray(state.cycles) && state.cycles.includes(k);

    const existingClassesParNiveau =
      existing.classesParNiveau && typeof existing.classesParNiveau === 'object'
        ? (existing.classesParNiveau as Record<string, number>)
        : {};
    const effectiveClassesParNiveau =
      state.classesPerLevel && Object.keys(state.classesPerLevel).length > 0
        ? state.classesPerLevel
        : existingClassesParNiveau;

    const config: Record<string, unknown> = {
      templateCode: tpl,

      // Calendrier
      academicYearStart: state.academicYearStart,
      academicYearEnd: state.academicYearEnd,
      periodsCount: state.periodsCount,
      sequencesPerPeriod: state.sequencesPerPeriod,

      // LV2
      lv2Active: !!state.lv2Active,
      lv2Languages: state.lv2Languages ?? [],
      lv2Organisation: state.lv2Organisation ?? [],

      // PEBS
      hasPEBSFrancophone: !!state.hasPEBSFrancophone,
      hasPEBSAnglophone: !!state.hasPEBSAnglophone,
      pebsOrganisation: state.pebsOrganisation ?? [],

      // Finances / services
      feesTypes: state.feesTypes ?? [],
      paymentTranches: state.paymentTranches ?? 1,
      hasCanteen: !!state.hasCanteen,
      hasTransport: !!state.hasTransport,
      hasLibrary: !!state.hasLibrary,
      hasBoarding: !!state.hasBoarding,

      // Direction
      directionRoles: state.directionRoles ?? {},

      conventionNommage: state.conventionNommage ?? asNonEmptyString(existing.conventionNommage) ?? 'LETTRES',
      classesParNiveau: effectiveClassesParNiveau,
    };

    const effectiveLv2Debut = state.lv2Debut ?? asNonEmptyString(existing.lv2Debut);
    if (effectiveLv2Debut) config['lv2Debut'] = effectiveLv2Debut;

    const effectiveEnGrading = state.enGradingSystem ?? asNonEmptyString(existing.enGradingSystem);
    if (effectiveEnGrading) config['enGradingSystem'] = effectiveEnGrading;

    const effectiveEnStreamStart = state.enStreamStartLevel ?? asNonEmptyString(existing.enStreamStartLevel);
    if (effectiveEnStreamStart) config['enStreamStartLevel'] = effectiveEnStreamStart;

    if (cyclesHas('MATERNELLE')) {
      if (isAnglo || tpl === 'NURSERY_EN') {
        config['nurseryLevels'] =
          asNonEmptyStringArray(state.nurseryLevels) ??
          asNonEmptyStringArray(existing.nurseryLevels) ??
          NIVEAUX_NURSERY_EN;
      } else {
        config['maternelleSections'] =
          asNonEmptyStringArray(state.maternelleSections) ??
          asNonEmptyStringArray(existing.maternelleSections) ??
          SECTIONS_MATERNELLE_FR;
      }
    }

    if (cyclesHas('PRIMAIRE')) {
      config['niveauxPrimaire'] =
        asNonEmptyStringArray(state.primaryLevels) ??
        asNonEmptyStringArray(existing.niveauxPrimaire) ??
        (isAnglo ? NIVEAUX_PRIMAIRE_EN : NIVEAUX_PRIMAIRE_FR);
      if (isBilingual || tpl === 'PRIMARY_BILINGUAL') {
        config['bilingualEnLevels'] =
          asNonEmptyStringArray(state.bilingualEnLevels) ??
          asNonEmptyStringArray(existing.bilingualEnLevels) ??
          NIVEAUX_PRIMAIRE_EN;
      }
    }

    if (cyclesHas('PREMIER_CYCLE')) {
      const default1er = isTechTemplate
        ? (isAnglo ? NIVEAUX_1ER_EN_TECH : NIVEAUX_1ER_CAP)
        : (isAnglo ? NIVEAUX_1ER_EN : NIVEAUX_1ER_FR);
      config['niveaux1erCycle'] =
        asNonEmptyStringArray(state.niveaux1erCycle) ??
        asNonEmptyStringArray(existing.niveaux1erCycle) ??
        default1er;
    }

    if (cyclesHas('SECOND_CYCLE')) {
      const wantFR = state.subSystem === 'FRANCOPHONE' || state.subSystem === 'BILINGUAL' || !state.subSystem;
      const wantEN = state.subSystem === 'ANGLOPHONE' || state.subSystem === 'BILINGUAL';

      if (isTechTemplate) {
        // Second cycle technique : pas de séries générales ni de Sixth Form général
        config['niveaux2eCycle'] =
          asNonEmptyStringArray(state.niveaux2eCycle) ??
          asNonEmptyStringArray(existing.niveaux2eCycle) ??
          (isAnglo ? NIVEAUX_2ND_EN : NIVEAUX_2ND_FR);
      } else {
        // Section francophone : séries → filières (2nde/1ère/Tle), coefficients BacCoefficient
        if (wantFR) {
          config['niveaux2eCycle'] =
            asNonEmptyStringArray(state.niveaux2eCycle) ??
            asNonEmptyStringArray(existing.niveaux2eCycle) ??
            NIVEAUX_2ND_FR;
          const rawSeries =
            asNonEmptyStringArray(state.series) ??
            asNonEmptyStringArray(existing.filieres) ??
            [];
          const filieres = [...new Set(rawSeries.map(normaliserSerie))];
          config['filieres'] = filieres;
          config['classesParFiliere'] =
            asNonEmptyString(state.classesParFiliere) ??
            asNonEmptyString(existing.classesParFiliere) ??
            '1';
          if (filieres.includes('A4')) {
            const explicitA4 =
              asNonEmptyStringArray(state.a4Languages) ??
              asNonEmptyStringArray(existing.a4Languages);
            if (explicitA4?.length) {
              config['a4Languages'] = explicitA4;
            } else if ((state.lv2Languages?.length ?? 0) > 0) {
              config['a4Languages'] = state.lv2Languages;
            }
          }
        }

        // Section anglophone : streams → Sixth Form (Lower/Upper), matières AnglophoneStreamCombination
        if (wantEN) {
          const combos = deriveAngloCombos(state, existing);
          if (combos.length > 0) {
            config['anglophoneStreams'] = combos;
            config['niveauxSixth'] = NIVEAUX_2ND_EN;
          }
          const biLevels =
            asNonEmptyStringArray(state.bilingualEnLevels) ??
            asNonEmptyStringArray(existing.bilingualEnLevels);
          if (biLevels?.length) {
            config['bilingualEnLevels'] = biLevels;
          }
        }
      }
    }

    if (cyclesHas('TECHNIQUE')) {
      const techFils =
        asNonEmptyStringArray(state.technicalFilieres) ??
        asNonEmptyStringArray(existing.filieresTechniques);
      if (techFils?.length) {
        config['filieresTechniques'] = techFils;
      }
      const sar = asNonEmptyStringArray(state.sarMetiers) ?? asNonEmptyStringArray(existing.sarMetiers);
      if (sar?.length) config['sarMetiers'] = sar;
      const cfm = asNonEmptyStringArray(state.cfmFilieres) ?? asNonEmptyStringArray(existing.cfmFilieres);
      if (cfm?.length) config['cfmFilieres'] = cfm;

      // Option A : si TECHNIQUE seul a été coché sans PREMIER_CYCLE/SECOND_CYCLE, assurer les niveaux de base
      if (
        !cyclesHas('PREMIER_CYCLE') &&
        !asNonEmptyStringArray(existing.niveaux1erCycle) &&
        tpl !== 'SAR_SM' &&
        tpl !== 'CFM'
      ) {
        config['niveaux1erCycle'] = isAnglo ? NIVEAUX_1ER_EN_TECH : NIVEAUX_1ER_CAP;
      }
      if (
        !cyclesHas('SECOND_CYCLE') &&
        !asNonEmptyStringArray(existing.niveaux2eCycle) &&
        (tpl === 'LYCEE_TECHNIQUE_FR' || tpl === 'GTC_GTHS_EN')
      ) {
        config['niveaux2eCycle'] = isAnglo ? NIVEAUX_2ND_EN : NIVEAUX_2ND_FR;
      }
    }

    return config;
  }

  async execute(state: OnboardingState): Promise<ConfigurerEtablissementResultat> {
    if (!state.schoolId) throw new Error('schoolId requis');
    if (!state.template || !findTemplateInCatalog(state.template)) {
      throw new Error(
        `Template inconnu ou non supporté : ${state.template ?? '(vide)'}. Utilisez un code du catalogue officiel.`,
      );
    }

    const school = await this.schoolActivationRepository.findSchoolForActivation(state.schoolId);
    if (!school) throw new Error(`École introuvable : ${state.schoolId}`);
    if (school.status === 'ACTIVE') {
      throw new Error('Cet établissement est déjà configuré et actif.');
    }
    if (school.status !== 'APPROVED') {
      throw new Error(`L'établissement doit être approuvé avant configuration (statut : ${school.status}).`);
    }

    // Fusionner avec un éventuel config existant (préserve fidèlement les données de la Phase 1)
    const existing = (school.onboardingConfig as Record<string, unknown> | null) ?? {};
    const config = ConfigurerEtablissementUseCase.mapStateToConfig(state, existing);
    const mergedConfig = { ...existing, ...config };

    // Persister le config + le templateCode avant l'activation (l'activation les lit)
    await this.schoolActivationRepository.mettreAJourOnboardingConfig(state.schoolId, {
      onboardingConfig: mergedConfig,
      ...(state.template ? { templateCode: state.template } : {}),
    });

    // Pré-remplir les paramètres d'admission/inscription dans leurs sources de vérité
    // (modifiables ensuite dans SectionAdmissions sans lien avec l'onboarding)
    await this.changerGestionAdmin.execute({
      schoolId: state.schoolId,
      adminUserId: state.adminUserId,
      actif: state.adminGereInscriptions ?? false,
    });
    await this.eleveOnboardingRepository.upsertSettings(state.schoolId, {
      directAdmissionWithoutExam: state.directAdmissionWithoutExam ?? false,
      capacityBufferPercent: state.capacityBufferPercent ?? 0,
      selfServiceEnabled: state.selfServiceEnabled ?? false,
      defaultRecipient: state.defaultRecipient ?? 'ELEVE',
    });

    // Déléguer la construction atomique au moteur déterministe existant
    const result = await this.activerEtablissement.execute({ schoolId: state.schoolId });

    return {
      schoolId: result.schoolId,
      message: 'Établissement configuré et prêt à être utilisé !',
      classCount: result.classCount,
      subjectCount: result.subjectCount,
      academicYear: result.academicYear,
    };
  }
}
