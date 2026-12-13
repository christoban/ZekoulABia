import { Note } from '@domain/entities/Note';
import type { NoteRepository } from '@domain/ports/repositories/NoteRepository';
import type { MatiereRepository } from '@domain/ports/repositories/MatiereRepository';
import type { HarmonizedAssessmentSessionRepository } from '@domain/ports/repositories/HarmonizedAssessmentSessionRepository';

export interface DraftGradeInput {
  studentId: string;
  value: number;
  observation?: string;
  expectedUpdatedAt?: string | null;
}

export interface DraftGradeConflict {
  studentId: string;
  versionServeur: { updatedAt: string; sequenceScore: number | null };
  versionLocale: { updatedAt: string | null; value: number | null; observation: string | null };
}

export class DraftConflictError extends Error {
  readonly code = 'CONFLICT' as const;
  constructor(readonly conflicts: DraftGradeConflict[]) {
    super('Conflit de version détecté : au moins une note a été modifiée sur le serveur depuis votre chargement.');
    this.name = 'DraftConflictError';
  }
}

export interface DraftEnMasseCommande {
  schoolId: string;
  userId: string;
  userRole: string;
  classId: string;
  subjectId: string;
  sequenceId: string;
  academicYearId: string;
  grades: DraftGradeInput[];
  forcerEcrasement?: boolean;
}

export interface DraftGradeResultat {
  studentId: string;
  noteId: string;
  action: 'created' | 'updated';
}

export interface DraftEnMasseResultat {
  results: DraftGradeResultat[];
}

export class DraftEnMasseUseCase {
  constructor(
    private readonly noteRepository: NoteRepository,
    private readonly matiereRepository: MatiereRepository,
    private readonly sessionRepository?: HarmonizedAssessmentSessionRepository,
  ) {}

  async execute(commande: DraftEnMasseCommande): Promise<DraftEnMasseResultat> {
    if (commande.userRole === 'TEACHER') {
      const estAssigne = await this.matiereRepository.estEnseignantAssigne(
        commande.userId,
        commande.subjectId,
      );
      if (!estAssigne) {
        throw new Error(
          `L'enseignant n'est pas assigné à cette matière`,
        );
      }
    }

    // Check for anonymized session that blocks nominative grading
    if (this.sessionRepository) {
      const sessions = await this.sessionRepository.findBySubjectClassAndYear(
        commande.schoolId,
        commande.subjectId,
        commande.classId,
        commande.academicYearId,
      );
      const blocked = sessions.some(
        (s) =>
          s.isAnonymized &&
          s.anonymatStatus !== 'RECONCILIE' &&
          s.academicSequenceId === commande.sequenceId,
      );
      if (blocked) {
        throw new Error(
          'Cette évaluation est anonymisée : la saisie nominative en masse est interdite. Utilisez la fiche de correction par codes.'
        );
      }
    }

    const matiere = await this.matiereRepository.findById(commande.subjectId);
    if (!matiere) throw new Error(`Matière introuvable : ${commande.subjectId}`);
    const coefficient = matiere.coefficient;

    // Passe 1 : détection de conflits de version (optimistic locking) avant toute écriture
    const existantes = new Map<string, Note | null>();
    const conflicts: DraftGradeConflict[] = [];

    for (const grade of commande.grades) {
      const noteExistante = await this.noteRepository.findByEleveEtMatiere(
        grade.studentId,
        commande.subjectId,
        commande.sequenceId,
      );
      existantes.set(grade.studentId, noteExistante);

      if (noteExistante && !commande.forcerEcrasement && grade.expectedUpdatedAt) {
        const expectedMs = Date.parse(grade.expectedUpdatedAt);
        const serverMs = noteExistante.updatedAt?.getTime() ?? 0;
        if (
          Number.isFinite(expectedMs) &&
          serverMs > expectedMs + 1000 &&
          noteExistante.sequenceScore !== grade.value
        ) {
          conflicts.push({
            studentId: grade.studentId,
            versionServeur: {
              updatedAt: noteExistante.updatedAt!.toISOString(),
              sequenceScore: noteExistante.sequenceScore ?? null,
            },
            versionLocale: {
              updatedAt: grade.expectedUpdatedAt,
              value: grade.value,
              observation: grade.observation ?? null,
            },
          });
        }
      }
    }

    if (conflicts.length > 0) {
      throw new DraftConflictError(conflicts);
    }

    const results: DraftGradeResultat[] = [];

    for (const grade of commande.grades) {
      const noteExistante = existantes.get(grade.studentId) ?? null;

      if (noteExistante) {
        if (!noteExistante.peutEtreModifiee()) {
          throw new Error(
            `La note de l'élève ${grade.studentId} ne peut pas être modifiée (statut : ${noteExistante.validationStatus})`,
          );
        }
        noteExistante.definirScore(grade.value);
        await this.noteRepository.update(noteExistante);
        results.push({
          studentId: grade.studentId,
          noteId: noteExistante.id,
          action: 'updated',
        });
      } else {
        const note = Note.create({
          schoolId: commande.schoolId,
          studentId: grade.studentId,
          subjectId: commande.subjectId,
          classId: commande.classId,
          academicYearId: commande.academicYearId,
          sequenceId: commande.sequenceId,
          recordedById: commande.userId,
          sequenceScore: grade.value,
          coefficient,
        });
        await this.noteRepository.save(note);
        results.push({
          studentId: grade.studentId,
          noteId: note.id,
          action: 'created',
        });
      }
    }

    return { results };
  }
}
