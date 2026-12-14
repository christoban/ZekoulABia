import type { SchoolActivationTx } from '@domain/ports/repositories/SchoolActivationRepository';
import { APC_COMPETENCES } from '../curriculum/primaire-apc';

export interface ApcCreationResult {
  apcSubjectIds: string[];
  subjectCount: number;
}

export async function creerMatieresApc(
  tx: SchoolActivationTx,
  isPrimaire: boolean,
  isComplexe: boolean,
  hasPrimaireContent: boolean,
): Promise<ApcCreationResult> {
  const apcSubjectIds: string[] = [];
  let subjectCount = 0;

  if (isPrimaire || (isComplexe && hasPrimaireContent)) {
    const rows = APC_COMPETENCES.flatMap((comp) =>
      comp.sousCompetences.map((sc) => ({
        name: sc.label,
        code: sc.code,
        coefficient: sc.totalPoints,
        hoursPerWeek: 0,
      })),
    );
    if (tx.creerMatieresEnLot) {
      const created = await tx.creerMatieresEnLot(rows);
      for (const item of created) {
        apcSubjectIds.push(item.id);
      }
      subjectCount += created.length;
    } else {
      for (const row of rows) {
        const created = await tx.creerMatiere(row);
        apcSubjectIds.push(created.id);
        subjectCount++;
      }
    }
  }

  return { apcSubjectIds, subjectCount };
}

export async function creerDepartementsApc(
  tx: SchoolActivationTx,
  isPrimaire: boolean,
  isComplexe: boolean,
  hasPrimaireContent: boolean,
): Promise<void> {
  if (isPrimaire || (isComplexe && hasPrimaireContent)) {
    const APC_DEPT_COLORS = ['#3b82f6', '#ef4444', '#f59e0b', '#8b5cf6', '#10b981', '#f97316'];
    const apcSubjects = await tx.findMatieres();
    const subjectByCode = new Map(apcSubjects.map((s) => [s.code, s.id]));

    const deptDefs = APC_COMPETENCES.map((comp, ci) => ({
      name: `Compétence ${comp.numero}`,
      color: APC_DEPT_COLORS[ci] ?? '#9ca3af',
      subjectIds: comp.sousCompetences
        .map((sc) => subjectByCode.get(sc.code))
        .filter((id): id is string => Boolean(id)),
    }));

    const deptIdByName = new Map<string, string>();
    if (tx.creerDepartementsEnLot) {
      const created = await tx.creerDepartementsEnLot(deptDefs.map((d) => ({ name: d.name, color: d.color })));
      for (const d of created) {
        deptIdByName.set(d.name, d.id);
      }
    } else {
      for (const def of deptDefs) {
        const dept = await tx.creerDepartement({ name: def.name, color: def.color });
        deptIdByName.set(def.name, dept.id);
      }
    }

    for (const def of deptDefs) {
      const deptId = deptIdByName.get(def.name);
      if (!deptId || def.subjectIds.length === 0) continue;
      if (tx.associerMatieresDepartement) {
        await tx.associerMatieresDepartement(deptId, def.subjectIds);
      } else {
        for (const subjectId of def.subjectIds) {
          await tx.mettreAJourMatiere(subjectId, { departmentId: deptId });
        }
      }
    }
  }
}
