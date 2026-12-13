import type { Prisma, PrismaClient } from '@prisma/client';
import type { BulletinTemplateSpec } from '@domain/types/bulletinTemplateSpec';
import type { BulletinTemplateSpecRepository } from '@domain/ports/repositories/BulletinTemplateSpecRepository';
import { hydrateTemplateSpecsFromStore } from '@domain/templates/bulletinCatalog';

export class PrismaBulletinTemplateSpecRepository implements BulletinTemplateSpecRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findAll(): Promise<BulletinTemplateSpec[]> {
    const rows = await this.prisma.bulletinTemplateSpecRecord.findMany({
      orderBy: [{ specId: 'asc' }, { version: 'asc' }],
    });
    return rows.map((row) => {
      const parsed = structuredClone(row.specJson as unknown as BulletinTemplateSpec);
      if (row.schoolId !== undefined) parsed.schoolId = row.schoolId;
      return parsed;
    });
  }

  async findBySpecAndVersion(specId: string, version: number): Promise<BulletinTemplateSpec | null> {
    const row = await this.prisma.bulletinTemplateSpecRecord.findUnique({
      where: { specId_version: { specId, version } },
    });
    if (!row) return null;
    const parsed = structuredClone(row.specJson as unknown as BulletinTemplateSpec);
    if (row.schoolId !== undefined) parsed.schoolId = row.schoolId;
    return parsed;
  }

  async saveVersion(
    spec: BulletinTemplateSpec,
    createdById?: string | null,
    schoolId?: string | null,
  ): Promise<BulletinTemplateSpec> {
    const existing = await this.prisma.bulletinTemplateSpecRecord.findUnique({
      where: { specId_version: { specId: spec.id, version: spec.version } },
    });
    if (existing) {
      throw new Error(`La spec "${spec.id}" v${spec.version} existe déjà en base et est immuable.`);
    }

    const effectiveSchoolId = schoolId !== undefined ? schoolId : (spec.schoolId ?? null);
    const specToStore: BulletinTemplateSpec = {
      ...structuredClone(spec),
      schoolId: effectiveSchoolId,
    };
    const record = await this.prisma.bulletinTemplateSpecRecord.create({
      data: {
        specId: specToStore.id,
        version: specToStore.version,
        schoolId: effectiveSchoolId,
        status: specToStore.status ?? 'PUBLISHED',
        familyKey: specToStore.familyKey,
        name: specToStore.name,
        language: specToStore.language,
        specJson: specToStore as unknown as Prisma.InputJsonValue,
        createdById: createdById ?? null,
      },
    });
    const hydrated = structuredClone(record.specJson as unknown as BulletinTemplateSpec);
    hydrated.schoolId = record.schoolId;
    hydrateTemplateSpecsFromStore([hydrated]);
    return hydrated;
  }
}

