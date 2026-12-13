import { describe, expect, it } from 'bun:test';
import { ConfigurerEtablissementUseCase, type OnboardingState } from '@application/school/ConfigurerEtablissementUseCase';
import { genererEtSauvegarderClasses } from '@application/school/activation/activationClasses';
import { creerCalendrierInitial } from '@application/school/activation/activationCalendar';
import { appliquerReconciliationEtFinalisation } from '@application/school/activation/activationReconciliation';
import type { SchoolActivationTx, SubjectRecord } from '@domain/ports/repositories/SchoolActivationRepository';

function createFakeTx() {
  const createdClasses: Array<{ name: string; level: string; serie: string | null; filiere: string | null; pebsMixte: boolean }> = [];
  const createdYears: Array<{ name: string; startDate: Date; endDate: Date }> = [];
  const createdPeriods: Array<{ name: string; startDate: Date; endDate: Date }> = [];
  const createdSubjects: SubjectRecord[] = [];
  const createdOverrides: Array<{ classId: string; subjectId: string; coefficient: number }> = [];
  const createdSettings: Array<{ timezone: string; locale: string; currency: string }> = [];
  let idCounter = 1;

  const tx: SchoolActivationTx = {
    async creerAnnee(data) {
      createdYears.push(data);
      return { id: `year-${idCounter++}` };
    },
    async creerPeriode(data) {
      createdPeriods.push({ name: data.name, startDate: data.startDate, endDate: data.endDate });
      return { id: `period-${idCounter++}` };
    },
    async creerSequence() {},
    async findBacCombos() {
      return [
        { serie: 'A', niveau: 'SECONDE' },
        { serie: 'A4', niveau: 'SECONDE' },
        { serie: 'C', niveau: 'SECONDE' },
      ];
    },
    async findSchoolTemplate() { return null; },
    async findAnglophoneStreamCombinations() { return []; },
    async findAnglophoneSubjectLoads() { return []; },
    async creerClasse(data) {
      createdClasses.push({
        name: data.name,
        level: data.level,
        serie: data.serie,
        filiere: data.filiere,
        pebsMixte: data.pebsMixte,
      });
    },
    async findClasses(levels) {
      return createdClasses
        .map((c, idx) => ({ id: `cls-${idx + 1}`, name: c.name, level: c.level, serie: c.serie }))
        .filter((c) => !levels || levels.includes(c.level));
    },
    async creerMatiere(data) {
      const rec: SubjectRecord = {
        id: `subj-${idCounter++}`,
        name: data.name,
        code: data.code,
        coefficient: data.coefficient,
        hoursPerWeek: data.hoursPerWeek,
        isLV2: data.isLV2 ?? false,
      };
      createdSubjects.push(rec);
      return { id: rec.id };
    },
    async findMatieres(options) {
      return createdSubjects.filter((s) => (!options?.onlyLV2 || s.isLV2));
    },
    async findMatiereParNom(name, isLV2) {
      return createdSubjects.find((s) => s.name === name && (isLV2 === undefined || s.isLV2 === isLV2)) ?? null;
    },
    async mettreAJourMatiere() {},
    async supprimerMatiere() {},
    async findCoefficient() { return null; },
    async creerCoefficient() {},
    async findSubjectsCoefficient() { return []; },
    async findCoefficientsMatiere() { return []; },
    async supprimerCoefficientsMatiere() {},
    async compterCoefficientsMatiere() { return 0; },
    async creerDepartement() { return { id: `dept-${idCounter++}` }; },
    async findDepartementParNom() { return null; },
    async findClassSubjectOverride(classId, subjectId) {
      const found = createdOverrides.find((o) => o.classId === classId && o.subjectId === subjectId);
      return found ? { id: 'ovr-1' } : null;
    },
    async creerClassSubjectOverride(data) {
      createdOverrides.push(data);
    },
    async findGradeFormula() { return null; },
    async creerGradeFormula() {},
    async findMentionRule() { return null; },
    async creerMentionRule() {},
    async creerSchoolConfig() {},
    async creerSchoolSettings(data) {
      createdSettings.push(data);
    },
    async findFeePlan() { return null; },
    async creerFeePlan() {},
    async mettreAJourEcole() {},
    async marquerFormulaireComplet() {},
    subjectAssignment() {
      throw new Error('not used in this unit test');
    },
  };

  return { tx, createdClasses, createdYears, createdPeriods, createdSubjects, createdOverrides, createdSettings };
}

describe('ConfigurerEtablissementUseCase — Zéro écrasement Phase 1 → Phase 2', () => {
  it('préserve niveaux1erCycle partiel, classesParFiliere, a4Languages et séries A1/A2/A3', () => {
    const existingPhase1: Record<string, unknown> = {
      templateCode: 'LYCEE_FR',
      niveaux1erCycle: ['6e', '5e', '3e'],
      niveaux2eCycle: ['2nde', '1ère'],
      filieres: ['A1 — Littéraire LV1 renforcée', 'A4 — Littéraire LV2', 'C — Mathématiques'],
      classesParFiliere: '2',
      a4Languages: ['Portugais', 'Latin'],
      lv2Debut: '3e',
      lv2Disponibles: ['Allemand', 'Espagnol'],
    };

    const state: OnboardingState = {
      schoolId: 'school-1',
      adminUserId: 'admin-1',
      subSystem: 'FRANCOPHONE',
      template: 'LYCEE_FR',
      cycles: ['PREMIER_CYCLE', 'SECOND_CYCLE'],
      series: ['A1 — Littéraire LV1 renforcée', 'A4 — Littéraire LV2', 'C — Mathématiques'],
      lv2Active: true,
      lv2Languages: ['Allemand', 'Espagnol'],
      lv2Organisation: [],
    };

    const mapped = ConfigurerEtablissementUseCase.mapStateToConfig(state, existingPhase1);
    expect(mapped.niveaux1erCycle).toEqual(['6e', '5e', '3e']);
    expect(mapped.niveaux2eCycle).toEqual(['2nde', '1ère']);
    expect(mapped.classesParFiliere).toBe('2');
    expect(mapped.a4Languages).toEqual(['Portugais', 'Latin']);
    expect(mapped.filieres).toEqual(['A1', 'A4', 'C']);
    expect(mapped.lv2Debut).toBe('3e');
  });

  it('préserve CAP1..CAP4 sur CETIC et génère les niveaux par défaut pour Option A Maternelle / Nursery / Technique', () => {
    const ceticMapped = ConfigurerEtablissementUseCase.mapStateToConfig(
      {
        schoolId: 's-cetic',
        adminUserId: 'a-1',
        subSystem: 'FRANCOPHONE',
        template: 'CETIC',
        cycles: ['PREMIER_CYCLE', 'TECHNIQUE'],
        technicalFilieres: ['F3', 'G1'],
      },
      { niveaux1erCycle: ['CAP1', 'CAP2', 'CAP3', 'CAP4'] },
    );
    expect(ceticMapped.niveaux1erCycle).toEqual(['CAP1', 'CAP2', 'CAP3', 'CAP4']);

    const nurseryOptA = ConfigurerEtablissementUseCase.mapStateToConfig({
      schoolId: 's-nur',
      adminUserId: 'a-1',
      subSystem: 'ANGLOPHONE',
      template: 'NURSERY_EN',
      cycles: ['MATERNELLE'],
    });
    expect(nurseryOptA.nurseryLevels).toEqual(['PreNursery', 'Nursery 1', 'Nursery 2']);

    const techOptA = ConfigurerEtablissementUseCase.mapStateToConfig({
      schoolId: 's-tech',
      adminUserId: 'a-1',
      subSystem: 'FRANCOPHONE',
      template: 'LYCEE_TECHNIQUE_FR',
      cycles: ['TECHNIQUE'],
      technicalFilieres: ['F3'],
    });
    expect(techOptA.niveaux1erCycle).toEqual(['CAP1', 'CAP2', 'CAP3', 'CAP4']);
    expect(techOptA.niveaux2eCycle).toEqual(['2nde', '1ère', 'Tle']);
  });
});

describe('Activation — classes, calendrier, langues custom & locale', () => {
  it('ne crée aucun doublon LowerSixth/UpperSixth sur LYCEE_BILINGUE et crée 2nde A1 + 2nde A4-Portugais', async () => {
    const { tx, createdClasses } = createFakeTx();
    await genererEtSauvegarderClasses({
      tx,
      config: {
        niveaux2eCycle: ['2nde'],
        filieres: ['A1', 'A4'],
        a4Languages: ['Portugais'],
        classesParFiliere: '1',
        bilingualEnLevels: ['Form 1', 'Lower Sixth', 'Upper Sixth'],
        bilingualEnFilieres: ['A1 — Arts 1'],
        anglophoneStreams: ['A1'],
        niveauxSixth: ['LowerSixth', 'UpperSixth'],
      },
      schoolId: 'school-bi',
      academicYearId: 'year-1',
      templateCode: 'LYCEE_BILINGUE',
      isTechnique: false,
      isAnglophone: false,
      isComplexe: false,
      hasPEBSFrancophone: false,
      hasPEBSAnglophone: false,
    });

    const names = createdClasses.map((c) => c.name);
    expect(names).toContain('2nde A1');
    expect(names).toContain('2nde A4-Portugais');
    const lowerSixthClasses = createdClasses.filter((c) => c.level === 'LowerSixth');
    expect(lowerSixthClasses).toHaveLength(1);
  });

  it('dérive academicYearName et yEnd dynamiquement de academicYearStart (jamais de dates inversées en 2028+)', async () => {
    const { tx, createdYears, createdPeriods } = createFakeTx();
    const res = await creerCalendrierInitial({
      tx,
      config: { academicYearStart: '2028-09-04', periodsCount: 3, sequencesPerPeriod: 2 },
      isPrimaire: false,
      isAnglophone: false,
      hasPrimaireContent: false,
      hasSecondaireContent: false,
      isComplexe: false,
    });

    expect(res.academicYearName).toBe('2028-2029');
    expect(createdYears[0].endDate.getTime()).toBeGreaterThan(createdYears[0].startDate.getTime());
    for (const p of createdPeriods) {
      expect(p.endDate.getTime()).toBeGreaterThan(p.startDate.getTime());
    }
  });

  it('crée la matière Portugais (isLV2=true), respecte lv2Debut="3e" et applique locale en-CM en Anglophone', async () => {
    const { tx, createdSubjects, createdOverrides, createdSettings } = createFakeTx();
    await tx.creerClasse({ name: '4e A', level: '4e', academicYearId: 'y1', serie: null, filiere: 'FR_GENERAL', pebsMixte: false });
    await tx.creerClasse({ name: '3e A', level: '3e', academicYearId: 'y1', serie: null, filiere: 'FR_GENERAL', pebsMixte: false });

    await appliquerReconciliationEtFinalisation({
      tx,
      school: {
        id: 's-1',
        name: 'Collège Pilote',
        status: 'APPROVED',
        onboardingConfig: {},
        templateCode: 'CES_FR',
        template: null,
        configurationForm: null,
        features: null,
      },
      config: {
        niveaux1erCycle: ['6e', '5e', '4e', '3e'],
        lv2Active: true,
        lv2Debut: '3e',
        lv2Languages: ['Portugais'],
        lv2Organisation: [
          { level: '3e', className: '3e A', organisation: 'UNIFORME', langue: 'Portugais' },
        ],
      },
      templateCode: 'CES_FR',
      hasPEBSFrancophone: false,
      hasPEBSAnglophone: false,
      periodsCount: 3,
      finalPassMark: 10,
      langMode: 'francophone',
      bulletinTemplate: 'FR_SECONDARY',
      gradesPerTerm: 2,
      isTechnique: false,
      isAnglophone: false,
      isPrimaire: false,
    });

    const portugais = createdSubjects.find((s) => s.name === 'Portugais');
    expect(portugais).toBeDefined();
    expect(portugais?.isLV2).toBe(true);
    // Uniquement assigné à la classe de 3e (cls-2), pas à la 4e (cls-1)
    expect(createdOverrides).toHaveLength(1);
    expect(createdOverrides[0].classId).toBe('cls-2');
    expect(createdSettings[0].locale).toBe('fr-CM');

    // Vérifier locale en-CM pour un établissement Anglophone
    const enMock = createFakeTx();
    await appliquerReconciliationEtFinalisation({
      tx: enMock.tx,
      school: {
        id: 's-en',
        name: 'GHS Buea',
        status: 'APPROVED',
        onboardingConfig: {},
        templateCode: 'GHS_EN',
        template: null,
        configurationForm: null,
        features: null,
      },
      config: {},
      templateCode: 'GHS_EN',
      hasPEBSFrancophone: false,
      hasPEBSAnglophone: false,
      periodsCount: 3,
      finalPassMark: 50,
      langMode: 'anglophone',
      bulletinTemplate: 'EN_SECONDARY',
      gradesPerTerm: 2,
      isTechnique: false,
      isAnglophone: true,
      isPrimaire: false,
    });
    expect(enMock.createdSettings[0].locale).toBe('en-CM');
  });
});

