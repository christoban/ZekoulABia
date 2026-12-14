import type { PrismaClient, Prisma } from '@prisma/client';
import type {
  SubjectAssignmentRepository,
  SubjectCoefficientBatchEntry,
  MatiereReference,
  BacMatiereReference,
} from '@domain/ports/repositories/SubjectAssignmentRepository';

type DbClient = PrismaClient | Prisma.TransactionClient;

export class PrismaSubjectAssignmentRepository implements SubjectAssignmentRepository {
  constructor(private readonly db: DbClient) {}

  async createSubject(schoolId: string, data: {
    name: string; code: string; coefficient: number; hoursPerWeek: number;
  }): Promise<{ id: string }> {
    const created = await this.db.subject.create({
      data: { schoolId, name: data.name, code: data.code, coefficient: data.coefficient, hoursPerWeek: data.hoursPerWeek, subjectType: 'THEORETICAL' },
    });
    return { id: created.id };
  }

  async upsertSubjectCoefficient(
    schoolId: string,
    subjectId: string,
    classLevel: string,
    serieCode: string | null,
    coefficient: number,
    weeklyPeriods?: number | null,
  ): Promise<void> {
    const payload = { coefficient, weeklyPeriods };
    if (serieCode !== null) {
      await this.db.subjectCoefficient.upsert({
        where: { schoolId_subjectId_classLevel_serieCode: { schoolId, subjectId, classLevel, serieCode } },
        update: payload,
        create: { schoolId, subjectId, classLevel, serieCode, ...payload },
      });
      return;
    }
    const existing = await this.db.subjectCoefficient.findFirst({
      where: { schoolId, subjectId, classLevel, serieCode: null },
      select: { id: true },
    });
    if (existing) {
      await this.db.subjectCoefficient.update({ where: { id: existing.id }, data: payload });
    } else {
      await this.db.subjectCoefficient.create({ data: { schoolId, subjectId, classLevel, serieCode: null, ...payload } });
    }
  }

  async upsertSubjectCoefficientsBatch(schoolId: string, entries: SubjectCoefficientBatchEntry[]): Promise<void> {
    if (entries.length === 0) return;

    // Déduplique en mémoire (y compris les entrées avec serieCode === null, non dédupliquées par UNIQUE SQL)
    const dedup = new Map<string, SubjectCoefficientBatchEntry>();
    for (const entry of entries) {
      const key = `${entry.subjectId}|${entry.classLevel}|${entry.serieCode ?? '__NULL__'}`;
      dedup.set(key, entry);
    }
    const uniques = Array.from(dedup.values());
    const classLevels = Array.from(new Set(uniques.map((e) => e.classLevel)));

    const existingRows = await this.db.subjectCoefficient.findMany({
      where: { schoolId, classLevel: { in: classLevels } },
      select: { id: true, subjectId: true, classLevel: true, serieCode: true, coefficient: true, weeklyPeriods: true },
    });
    const existingByKey = new Map(
      existingRows.map((r) => [`${r.subjectId}|${r.classLevel}|${r.serieCode ?? '__NULL__'}`, r]),
    );

    const toCreate: Array<{
      schoolId: string;
      subjectId: string;
      classLevel: string;
      serieCode: string | null;
      coefficient: number;
      weeklyPeriods?: number | null;
    }> = [];
    const toUpdate: Array<{ id: string; coefficient: number; weeklyPeriods?: number | null }> = [];

    for (const entry of uniques) {
      const key = `${entry.subjectId}|${entry.classLevel}|${entry.serieCode ?? '__NULL__'}`;
      const found = existingByKey.get(key);
      if (!found) {
        toCreate.push({
          schoolId,
          subjectId: entry.subjectId,
          classLevel: entry.classLevel,
          serieCode: entry.serieCode,
          coefficient: entry.coefficient,
          weeklyPeriods: entry.weeklyPeriods,
        });
      } else {
        const nextPeriods = entry.weeklyPeriods === undefined ? found.weeklyPeriods : entry.weeklyPeriods;
        if (found.coefficient !== entry.coefficient || found.weeklyPeriods !== nextPeriods) {
          toUpdate.push({ id: found.id, coefficient: entry.coefficient, weeklyPeriods: entry.weeklyPeriods });
        }
      }
    }

    if (toCreate.length > 0) {
      await this.db.subjectCoefficient.createMany({ data: toCreate, skipDuplicates: true });
    }
    for (const upd of toUpdate) {
      await this.db.subjectCoefficient.update({
        where: { id: upd.id },
        data: { coefficient: upd.coefficient, weeklyPeriods: upd.weeklyPeriods },
      });
    }
  }

  async findSubjectCoefficient(schoolId: string, subjectId: string, classLevel: string, serieCode: string | null): Promise<{ id: string } | null> {
    return this.db.subjectCoefficient.findFirst({
      where: { schoolId, subjectId, classLevel, serieCode },
      select: { id: true },
    });
  }

  async findSubjects(schoolId: string): Promise<{ id: string; name: string; coefficient: number }[]> {
    return this.db.subject.findMany({ where: { schoolId } });
  }

  async findAnySubjectCoefficient(schoolId: string, classLevel: string): Promise<{ id: string } | null> {
    return this.db.subjectCoefficient.findFirst({
      where: { schoolId, classLevel },
      select: { id: true },
    });
  }

  async findAnglophoneSubjectLoads(templateCode: string, classLevel: string, filiere: string): Promise<MatiereReference[]> {
    return this.db.anglophoneSubjectLoad.findMany({
      where: { templateCode, classLevel, filiere },
      select: { subjectName: true, coefficient: true, weeklyPeriods: true },
    });
  }

  async findAnglophoneSubjectLoadExists(templateCode: string, classLevel: string): Promise<boolean> {
    const loads = await this.db.anglophoneSubjectLoad.findMany({
      where: { templateCode, classLevel },
      select: { id: true },
      take: 1,
    });
    return loads.length > 0;
  }

  async findCycleCoefficients(templateCode: string, classLevel: string, filiere: string): Promise<MatiereReference[]> {
    return this.db.cycleCoefficient.findMany({
      where: { templateCode, classLevel, filiere },
      select: { subjectName: true, coefficient: true, weeklyPeriods: true },
    });
  }

  async findBacCoefficients(serie: string, niveau: string, templateCode: string): Promise<BacMatiereReference[]> {
    return this.db.bacCoefficient.findMany({
      where: { serie, niveau, templateCode: { in: [templateCode, '__ALL__'] } },
      select: { subjectName: true, coefficient: true },
    });
  }
}
