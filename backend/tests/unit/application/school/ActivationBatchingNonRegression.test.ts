import { describe, expect, it } from 'bun:test';
import type { PrismaClient } from '@prisma/client';
import { ActiverEtablissementUseCase } from '@application/school/ActiverEtablissementUseCase';
import type {
  SchoolActivationData,
  SchoolActivationRepository,
  SchoolActivationTx,
  SubjectRecord,
} from '@domain/ports/repositories/SchoolActivationRepository';
import type {
  SubjectAssignmentRepository,
  SubjectCoefficientBatchEntry,
} from '@domain/ports/repositories/SubjectAssignmentRepository';
import { PrismaSchoolActivationRepository } from '@infrastructure/persistence/prisma/PrismaSchoolActivationRepository';
import { PrismaSubjectAssignmentRepository } from '@infrastructure/persistence/prisma/PrismaSubjectAssignmentRepository';

function createBatchTrackingTx() {
  let idSeq = 1;
  const nextId = (prefix: string) => `${prefix}_${idSeq++}`;

  const counters = {
    totalCalls: 0,
    creerClasseSingle: 0,
    creerClassesEnLot: 0,
    creerSequenceSingle: 0,
    creerSequencesEnLot: 0,
    creerMatiereApcEnLot: 0,
    creerCoefficientSingle: 0,
    creerCoefficientsEnLot: 0,
    upsertCoeffSingle: 0,
    upsertCoeffBatch: 0,
    creerDepartementSingle: 0,
    creerDepartementsEnLot: 0,
    associerMatieresDepartement: 0,
    mettreAJourMatiere: 0,
  };

  const classes: Array<{ id: string; name: string; level: string; serie: string | null; filiere: string | null }> = [];
  const subjects: SubjectRecord[] = [];
  const coeffs: Array<{ subjectId: string; classLevel: string; serieCode: string | null; coefficient: number }> = [];
  const depts: Array<{ id: string; name: string }> = [];

  const subjectAssignmentRepo: SubjectAssignmentRepository = {
    async createSubject(_schoolId, data) {
      counters.totalCalls++;
      const rec: SubjectRecord = {
        id: nextId('subj'),
        name: data.name,
        code: data.code,
        coefficient: data.coefficient,
        hoursPerWeek: data.hoursPerWeek,
        isLV2: false,
      };
      subjects.push(rec);
      return { id: rec.id };
    },
    async upsertSubjectCoefficient(_schoolId, subjectId, classLevel, serieCode, coefficient) {
      counters.totalCalls++;
      counters.upsertCoeffSingle++;
      coeffs.push({ subjectId, classLevel, serieCode, coefficient });
    },
    async upsertSubjectCoefficientsBatch(_schoolId, entries: SubjectCoefficientBatchEntry[]) {
      counters.totalCalls += 2; // 1 findMany + 1 createMany côté Prisma
      counters.upsertCoeffBatch++;
      for (const e of entries) {
        coeffs.push({ subjectId: e.subjectId, classLevel: e.classLevel, serieCode: e.serieCode, coefficient: e.coefficient });
      }
    },
    async findSubjectCoefficient(_schoolId, subjectId, classLevel, serieCode) {
      counters.totalCalls++;
      return coeffs.some((c) => c.subjectId === subjectId && c.classLevel === classLevel && c.serieCode === serieCode)
        ? { id: 'c1' }
        : null;
    },
    async findSubjects() {
      counters.totalCalls++;
      return subjects.map((s) => ({ id: s.id, name: s.name, coefficient: s.coefficient }));
    },
    async findAnySubjectCoefficient(_schoolId, classLevel) {
      counters.totalCalls++;
      return coeffs.some((c) => c.classLevel === classLevel) ? { id: 'c1' } : null;
    },
    async findAnglophoneSubjectLoads(_templateCode, classLevel) {
      counters.totalCalls++;
      if (!/^Form\d|LowerSixth|UpperSixth$/.test(classLevel)) return [];
      return [
        { subjectName: 'English Language', coefficient: 4, weeklyPeriods: 5 },
        { subjectName: 'Mathematics', coefficient: 4, weeklyPeriods: 5 },
        { subjectName: 'Physics', coefficient: 3, weeklyPeriods: 4 },
        { subjectName: 'History', coefficient: 2, weeklyPeriods: 3 },
      ];
    },
    async findAnglophoneSubjectLoadExists(_templateCode, classLevel) {
      counters.totalCalls++;
      return /^Form\d$/.test(classLevel);
    },
    async findCycleCoefficients() {
      counters.totalCalls++;
      return [
        { subjectName: 'Mathématiques', coefficient: 4, weeklyPeriods: 5 },
        { subjectName: 'Français', coefficient: 4, weeklyPeriods: 5 },
        { subjectName: 'Anglais', coefficient: 3, weeklyPeriods: 3 },
        { subjectName: 'LV2', coefficient: 2, weeklyPeriods: 2 },
      ];
    },
    async findBacCoefficients() {
      counters.totalCalls++;
      return [
        { subjectName: 'Mathématiques', coefficient: 5 },
        { subjectName: 'Français', coefficient: 3 },
        { subjectName: 'Philosophie', coefficient: 2 },
        { subjectName: 'LV2', coefficient: 2 },
      ];
    },
  };

  const tx: SchoolActivationTx = {
    subjectAssignment: () => subjectAssignmentRepo,
    async creerAnnee() {
      counters.totalCalls++;
      return { id: nextId('yr') };
    },
    async creerPeriode() {
      counters.totalCalls++;
      return { id: nextId('per') };
    },
    async creerSequence() {
      counters.totalCalls++;
      counters.creerSequenceSingle++;
    },
    async creerSequencesEnLot() {
      counters.totalCalls++;
      counters.creerSequencesEnLot++;
    },
    async findBacCombos() {
      counters.totalCalls++;
      const niveaux = ['SECONDE', 'PREMIERE', 'TERMINALE'];
      const series = ['A', 'A4', 'C', 'D', 'TI', 'SH', 'E', 'F'];
      return niveaux.flatMap((niveau) => series.map((serie) => ({ niveau, serie })));
    },
    async findSchoolTemplate() {
      counters.totalCalls++;
      return null;
    },
    async findAnglophoneStreamCombinations(filieres) {
      counters.totalCalls++;
      return filieres.map((filiere) => ({
        filiere,
        coreSubjects: ['English Language', 'Mathematics', 'Physics'],
        electiveGroup: [['History', 'Geography']],
      }));
    },
    async findAnglophoneSubjectLoads() {
      counters.totalCalls++;
      return [
        { subjectName: 'English Language', coefficient: 4, weeklyPeriods: 5 },
        { subjectName: 'Mathematics', coefficient: 4, weeklyPeriods: 5 },
        { subjectName: 'Physics', coefficient: 3, weeklyPeriods: 4 },
        { subjectName: 'History', coefficient: 2, weeklyPeriods: 3 },
      ];
    },
    async creerClasse(data) {
      counters.totalCalls++;
      counters.creerClasseSingle++;
      classes.push({ id: nextId('cls'), name: data.name, level: data.level, serie: data.serie, filiere: data.filiere });
    },
    async creerClassesEnLot(rows) {
      counters.totalCalls++;
      counters.creerClassesEnLot++;
      for (const data of rows) {
        classes.push({ id: nextId('cls'), name: data.name, level: data.level, serie: data.serie, filiere: data.filiere });
      }
    },
    async findClasses(levels) {
      counters.totalCalls++;
      return levels ? classes.filter((c) => levels.includes(c.level)) : classes;
    },
    async creerMatiere(data) {
      counters.totalCalls++;
      const rec: SubjectRecord = {
        id: nextId('subj'),
        name: data.name,
        code: data.code,
        coefficient: data.coefficient,
        hoursPerWeek: data.hoursPerWeek,
        isLV2: data.isLV2 ?? false,
      };
      subjects.push(rec);
      return { id: rec.id };
    },
    async creerMatieresEnLot(rows) {
      counters.totalCalls++;
      counters.creerMatiereApcEnLot++;
      return rows.map((data) => {
        const rec: SubjectRecord = {
          id: nextId('subj'),
          name: data.name,
          code: data.code,
          coefficient: data.coefficient,
          hoursPerWeek: data.hoursPerWeek,
          isLV2: data.isLV2 ?? false,
        };
        subjects.push(rec);
        return { id: rec.id, name: rec.name, code: rec.code };
      });
    },
    async findMatieres(options) {
      counters.totalCalls++;
      return subjects.filter(
        (s) =>
          (!options?.excludeIds?.length || !options.excludeIds.includes(s.id)) &&
          (!options?.onlyLV2 || s.isLV2),
      );
    },
    async findMatiereParNom(name, isLV2) {
      counters.totalCalls++;
      return subjects.find((s) => s.name === name && (isLV2 === undefined || s.isLV2 === isLV2)) ?? null;
    },
    async mettreAJourMatiere(id, data) {
      counters.totalCalls++;
      counters.mettreAJourMatiere++;
      const found = subjects.find((s) => s.id === id);
      if (found && data.isLV2 !== undefined) found.isLV2 = data.isLV2;
    },
    async associerMatieresDepartement() {
      counters.totalCalls++;
      counters.associerMatieresDepartement++;
    },
    async supprimerMatiere(id) {
      counters.totalCalls++;
      const idx = subjects.findIndex((s) => s.id === id);
      if (idx >= 0) subjects.splice(idx, 1);
    },
    async findCoefficient(subjectId, classLevel, serieCode) {
      counters.totalCalls++;
      return coeffs.some((c) => c.subjectId === subjectId && c.classLevel === classLevel && c.serieCode === serieCode)
        ? { id: 'c1' }
        : null;
    },
    async creerCoefficient(data) {
      counters.totalCalls++;
      counters.creerCoefficientSingle++;
      coeffs.push(data);
    },
    async creerCoefficientsEnLot(rows) {
      counters.totalCalls++;
      counters.creerCoefficientsEnLot++;
      for (const r of rows) coeffs.push(r);
    },
    async findSubjectsCoefficient() {
      counters.totalCalls++;
      return [];
    },
    async findCoefficientsMatiere(subjectId, classLevels) {
      counters.totalCalls++;
      return coeffs.filter((c) => c.subjectId === subjectId && classLevels.includes(c.classLevel));
    },
    async supprimerCoefficientsMatiere() {
      counters.totalCalls++;
    },
    async compterCoefficientsMatiere(subjectId) {
      counters.totalCalls++;
      return coeffs.filter((c) => c.subjectId === subjectId).length;
    },
    async creerDepartement(data) {
      counters.totalCalls++;
      counters.creerDepartementSingle++;
      const rec = { id: nextId('dept'), name: data.name };
      depts.push(rec);
      return { id: rec.id };
    },
    async creerDepartementsEnLot(rows) {
      counters.totalCalls++;
      counters.creerDepartementsEnLot++;
      return rows.map((data) => {
        const rec = { id: nextId('dept'), name: data.name };
        depts.push(rec);
        return rec;
      });
    },
    async findDepartementParNom(names) {
      counters.totalCalls++;
      return depts.find((d) => names.includes(d.name)) ?? null;
    },
    async findClassSubjectOverride() {
      counters.totalCalls++;
      return null;
    },
    async creerClassSubjectOverride() {
      counters.totalCalls++;
    },
    async findGradeFormula() {
      counters.totalCalls++;
      return null;
    },
    async creerGradeFormula() {
      counters.totalCalls++;
    },
    async findMentionRule() {
      counters.totalCalls++;
      return null;
    },
    async creerMentionRule() {
      counters.totalCalls++;
    },
    async creerSchoolConfig() {
      counters.totalCalls++;
    },
    async creerSchoolSettings() {
      counters.totalCalls++;
    },
    async findFeePlan() {
      counters.totalCalls++;
      return null;
    },
    async creerFeePlan() {
      counters.totalCalls++;
    },
    async mettreAJourEcole() {
      counters.totalCalls++;
    },
    async marquerFormulaireComplet() {
      counters.totalCalls++;
    },
  };

  return { tx, counters, classes, coeffs };
}

describe('Non-régression activation établissement — timeout transaction et batching', () => {
  it('PrismaSchoolActivationRepository configure un timeout >= 60s sur $transaction', async () => {
    let capturedOptions: { timeout?: number; maxWait?: number } | undefined;

    const fakePrisma = {
      $transaction: async <T>(
        fn: (tx: unknown) => Promise<T>,
        options?: { timeout?: number; maxWait?: number },
      ): Promise<T> => {
        capturedOptions = options;
        return fn({});
      },
    } as unknown as PrismaClient;

    const repo = new PrismaSchoolActivationRepository(fakePrisma);
    const out = await repo.activerEtablissement('school-1', async () => 'ok');

    expect(out).toBe('ok');
    expect(capturedOptions).toBeDefined();
    expect(capturedOptions?.timeout).toBeGreaterThanOrEqual(60_000);
    expect(capturedOptions?.maxWait).toBeGreaterThanOrEqual(15_000);
  });

  it('LYCEE_BILINGUE (128 classes) utilise les écritures en lot et zéro insertion unitaire de classe/séquence/coeff', async () => {
    const { tx, counters, classes, coeffs } = createBatchTrackingTx();
    const school: SchoolActivationData = {
      id: 'school-bilingue',
      name: 'Lycée bilingue de beka',
      status: 'APPROVED',
      templateCode: 'LYCEE_BILINGUE',
      template: null,
      configurationForm: null,
      features: null,
      onboardingConfig: {
        templateCode: 'LYCEE_BILINGUE',
        niveaux1erCycle: ['6e', '5e', '4e', '3e'],
        classesParNiveau: { '6e': 4, '5e': 4, '4e': 4, '3e': 4 },
        niveaux2eCycle: ['2nde', '1ère', 'Tle'],
        filieres: ['A4', 'A1', 'A2', 'A3', 'A5', 'SH', 'C', 'D', 'TI'],
        a4Languages: ['Espagnol', 'Allemand', 'Chinois', 'Arabe'],
        classesParFiliere: '2',
        bilingualEnLevels: ['Form 1', 'Form 2', 'Form 3', 'Form 4', 'Form 5', 'Lower Sixth', 'Upper Sixth'],
        bilingualEnFilieres: ['A1 — Lit', 'A2 — Hist', 'A3 — Geo', 'A4 — Lang', 'S1 — Maths', 'S2 — Phys', 'S3 — Bio', 'S4 — Chem'],
        anglophoneStreams: ['A1', 'A2', 'A3', 'A4', 'S1', 'S2', 'S3', 'S4'],
        niveauxSixth: ['LowerSixth', 'UpperSixth'],
        periodsCount: 3,
        sequencesPerPeriod: 3,
        lv2Active: true,
        lv2Languages: ['Espagnol', 'Allemand', 'Chinois', 'Arabe'],
        lv2Organisation: [{ level: '4e', className: '4e A', langue: 'Espagnol', organisation: 'UNIFORME' }],
      },
    };

    const repo: SchoolActivationRepository = {
      findSchoolForActivation: async () => school,
      mettreAJourOnboardingConfig: async () => {},
      activerEtablissement: async (_sid, op) => op(tx),
    };

    const uc = new ActiverEtablissementUseCase(repo);
    const result = await uc.execute({ schoolId: school.id });

    expect(result.classCount).toBe(classes.length);
    expect(result.classCount).toBeGreaterThanOrEqual(128);
    expect(coeffs.length).toBeGreaterThan(100);
    // Vérification stricte du batching
    expect(counters.creerClassesEnLot).toBe(1);
    expect(counters.creerClasseSingle).toBe(0);
    expect(counters.creerSequencesEnLot).toBe(3);
    expect(counters.creerSequenceSingle).toBe(0);
    expect(counters.creerCoefficientsEnLot).toBe(1);
    expect(counters.creerCoefficientSingle).toBe(0);
    expect(counters.upsertCoeffBatch).toBeGreaterThan(0);
    expect(counters.upsertCoeffSingle).toBe(0);
    expect(counters.creerDepartementsEnLot).toBe(1);
    expect(counters.creerDepartementSingle).toBe(0);
    // Doit rester très largement en dessous des 1 348 requêtes de l'ancienne implémentation
    expect(counters.totalCalls).toBeLessThan(250);
  });

  it('COMPLEXE_SCOLAIRE (maternelle + primaire + secondaire) utilise le batching APC + classes + coefficients', async () => {
    const { tx, counters, classes } = createBatchTrackingTx();
    const school: SchoolActivationData = {
      id: 'school-complexe',
      name: 'Lycée de bertoua',
      status: 'APPROVED',
      templateCode: 'COMPLEXE_SCOLAIRE',
      template: null,
      configurationForm: null,
      features: null,
      onboardingConfig: {
        templateCode: 'COMPLEXE_SCOLAIRE',
        maternelleSections: ['Petite section', 'Moyenne section', 'Grande section'],
        niveauxPrimaire: ['SIL', 'CP', 'CE1', 'CE2', 'CM1', 'CM2'],
        classesParNiveauPrimaire: { SIL: 4, CP: 4, CE1: 4, CE2: 4, CM1: 4, CM2: 4 },
        niveaux1erCycle: ['6e', '5e', '4e', '3e'],
        classesParNiveau: { '6e': 6, '5e': 6, '4e': 6, '3e': 6 },
        niveaux2eCycle: ['2nde', '1ère', 'Tle'],
        filieres: ['A4', 'A1', 'A2', 'A3', 'A5', 'SH', 'C', 'D', 'TI', 'E', 'F'],
        a4Languages: ['Espagnol', 'Allemand'],
        classesParFiliere: '2',
        periodsCount: 3,
        sequencesPerPeriod: 2,
      },
    };

    const repo: SchoolActivationRepository = {
      findSchoolForActivation: async () => school,
      mettreAJourOnboardingConfig: async () => {},
      activerEtablissement: async (_sid, op) => op(tx),
    };

    const uc = new ActiverEtablissementUseCase(repo);
    const result = await uc.execute({ schoolId: school.id });

    expect(result.classCount).toBe(classes.length);
    expect(result.classCount).toBeGreaterThan(100);
    expect(counters.creerClassesEnLot).toBe(1);
    expect(counters.creerClasseSingle).toBe(0);
    expect(counters.creerMatiereApcEnLot).toBe(1);
    expect(counters.creerDepartementsEnLot).toBe(2); // secondaire + APC
    expect(counters.upsertCoeffSingle).toBe(0);
    // Doit rester très largement en dessous des 1 928 requêtes de l'ancienne implémentation
    expect(counters.totalCalls).toBeLessThan(260);
  });

  it('PrismaSubjectAssignmentRepository.upsertSubjectCoefficientsBatch déduplique serieCode null et reste idempotent', async () => {
    const createdPayloads: unknown[][] = [];
    const updatedCalls: Array<{ id: string; coefficient: number }> = [];

    const existing = [
      { id: 'row-existing-same', subjectId: 's1', classLevel: 'Form1', serieCode: null, coefficient: 4, weeklyPeriods: 5 },
      { id: 'row-existing-diff', subjectId: 's2', classLevel: 'Form1', serieCode: null, coefficient: 2, weeklyPeriods: 3 },
    ];

    const fakeDb = {
      subjectCoefficient: {
        findMany: async () => existing,
        createMany: async (args: { data: unknown[] }) => {
          createdPayloads.push(args.data);
          return { count: args.data.length };
        },
        update: async (args: { where: { id: string }; data: { coefficient: number } }) => {
          updatedCalls.push({ id: args.where.id, coefficient: args.data.coefficient });
        },
      },
    } as unknown as PrismaClient;

    const repo = new PrismaSubjectAssignmentRepository(fakeDb);
    await repo.upsertSubjectCoefficientsBatch('school-1', [
      // Doublon avec serieCode: null → doit être dédupliqué en mémoire (dernière valeur retenue)
      { subjectId: 's3', classLevel: 'Form1', serieCode: null, coefficient: 1, weeklyPeriods: 2 },
      { subjectId: 's3', classLevel: 'Form1', serieCode: null, coefficient: 3, weeklyPeriods: 4 },
      // Déjà présent et identique → aucune requête update
      { subjectId: 's1', classLevel: 'Form1', serieCode: null, coefficient: 4, weeklyPeriods: 5 },
      // Déjà présent et modifié → 1 requête update
      { subjectId: 's2', classLevel: 'Form1', serieCode: null, coefficient: 5, weeklyPeriods: 3 },
      // Nouveau avec serieCode non null
      { subjectId: 's4', classLevel: '2nde', serieCode: 'C', coefficient: 6, weeklyPeriods: null },
    ]);

    expect(createdPayloads).toHaveLength(1);
    expect(createdPayloads[0]).toHaveLength(2);
    expect(updatedCalls).toEqual([{ id: 'row-existing-diff', coefficient: 5 }]);
  });
});
