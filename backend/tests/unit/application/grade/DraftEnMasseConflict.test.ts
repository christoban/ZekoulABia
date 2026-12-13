import { describe, it, expect } from 'bun:test';
import { Note } from '@domain/entities/Note';
import { DraftConflictError, DraftEnMasseUseCase } from '@application/grade/DraftEnMasseUseCase';
import type { NoteRepository } from '@domain/ports/repositories/NoteRepository';
import type { MatiereRepository } from '@domain/ports/repositories/MatiereRepository';

describe('DraftEnMasseUseCase — détection de conflits 409 hors-ligne', () => {
  function createUseCase(noteExistante: Note) {
    let updatedScore: number | undefined;

    const noteRepo = {
      findByEleveEtMatiere: async () => noteExistante,
      update: async (n: Note) => {
        updatedScore = n.sequenceScore;
        return n;
      },
      save: async (n: Note) => n,
    } as unknown as NoteRepository;

    const matiereRepo = {
      estEnseignantAssigne: async () => true,
      findById: async () => ({ id: 'sub-1', coefficient: 4 }),
    } as unknown as MatiereRepository;

    return {
      useCase: new DraftEnMasseUseCase(noteRepo, matiereRepo),
      getUpdatedScore: () => updatedScore,
    };
  }

  it('lève DraftConflictError (409) quand le serveur a une version plus récente avec une note différente', async () => {
    const noteServeur = Note.reconstituer({
      id: 'note-1',
      schoolId: 'school-1',
      studentId: 'stu-1',
      subjectId: 'sub-1',
      classId: 'cls-1',
      academicYearId: 'ay-1',
      sequenceId: 'seq-1',
      sequenceScore: 14,
      coefficient: 4,
      maxValue: 20,
      validationStatus: 'DRAFT',
      isAbsentGrade: false,
      isOfflineSync: false,
      createdAt: new Date('2026-12-10T08:00:00.000Z'),
      updatedAt: new Date('2026-12-13T10:00:00.000Z'),
    });

    const { useCase, getUpdatedScore } = createUseCase(noteServeur);

    let caught: unknown = null;
    try {
      await useCase.execute({
        schoolId: 'school-1',
        userId: 'teacher-1',
        userRole: 'TEACHER',
        classId: 'cls-1',
        subjectId: 'sub-1',
        sequenceId: 'seq-1',
        academicYearId: 'ay-1',
        grades: [
          {
            studentId: 'stu-1',
            value: 16,
            expectedUpdatedAt: '2026-12-13T08:00:00.000Z',
          },
        ],
      });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(DraftConflictError);
    const conflictErr = caught as DraftConflictError;
    expect(conflictErr.conflicts).toHaveLength(1);
    expect(conflictErr.conflicts[0].versionServeur.sequenceScore).toBe(14);
    expect(conflictErr.conflicts[0].versionLocale.value).toBe(16);
    expect(getUpdatedScore()).toBeUndefined();
  });

  it('applique la version locale quand forcerEcrasement est true', async () => {
    const noteServeur = Note.reconstituer({
      id: 'note-1',
      schoolId: 'school-1',
      studentId: 'stu-1',
      subjectId: 'sub-1',
      classId: 'cls-1',
      academicYearId: 'ay-1',
      sequenceId: 'seq-1',
      sequenceScore: 14,
      coefficient: 4,
      maxValue: 20,
      validationStatus: 'DRAFT',
      isAbsentGrade: false,
      isOfflineSync: false,
      createdAt: new Date('2026-12-10T08:00:00.000Z'),
      updatedAt: new Date('2026-12-13T10:00:00.000Z'),
    });

    const { useCase, getUpdatedScore } = createUseCase(noteServeur);

    const res = await useCase.execute({
      schoolId: 'school-1',
      userId: 'teacher-1',
      userRole: 'TEACHER',
      classId: 'cls-1',
      subjectId: 'sub-1',
      sequenceId: 'seq-1',
      academicYearId: 'ay-1',
      forcerEcrasement: true,
      grades: [
        {
          studentId: 'stu-1',
          value: 16,
          expectedUpdatedAt: '2026-12-13T08:00:00.000Z',
        },
      ],
    });

    expect(res.results).toHaveLength(1);
    expect(getUpdatedScore()).toBe(16);
  });
});

