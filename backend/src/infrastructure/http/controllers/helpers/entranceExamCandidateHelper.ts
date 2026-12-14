import type { Request, Response, NextFunction } from 'express';
import type { EntranceExamRepository } from '@domain/ports/repositories/EntranceExamRepository';
import type { SchoolRepository } from '@domain/ports/repositories/SchoolRepository';
import type { EntranceExamPdfPort } from '@domain/ports/services/EntranceExamPdfPort';
import type { AjouterCandidatsConcoursUseCase } from '@application/entranceExam/AjouterCandidatsConcoursUseCase';
import type { ScannerListeCandidatsUseCase } from '@application/entranceExam/ScannerListeCandidatsUseCase';
import type { DetecterAnomaliesConcoursUseCase } from '@application/entranceExam/DetecterAnomaliesConcoursUseCase';
import type { InscrireCandidatConcoursUseCase } from '@application/entranceExam/InscrireCandidatConcoursUseCase';
import { EnregistrerPresenceCandidatUseCase } from '@application/entranceExam/EnregistrerPresenceCandidatUseCase';
import { parseDateFR } from '../../../../shared/date/parseDateFR';
import { readExcelSheetRows } from '../../helpers/excelDateReader';

export interface EntranceExamCandidateDeps {
  ajouterCandidats: AjouterCandidatsConcoursUseCase;
  scannerListe: ScannerListeCandidatsUseCase;
  detecterAnomalies: DetecterAnomaliesConcoursUseCase;
  inscrireCandidat: InscrireCandidatConcoursUseCase;
  entranceExamRepository: EntranceExamRepository;
  schoolRepository: SchoolRepository;
  entranceExamPdfPort: EntranceExamPdfPort;
  enregistrerPresence?: EnregistrerPresenceCandidatUseCase;
}

export async function inscrireCandidatGuichetAction(
  deps: EntranceExamCandidateDeps,
  req: Request,
  res: Response,
  _next: NextFunction,
): Promise<void> {
  try {
    const schoolId = req.user!.schoolId;
    const sessionId = String(req.params['id']);
    const { firstName, lastName, dateOfBirth, originSchool, parentPhone } = req.body;

    if (!firstName || !lastName) {
      res.status(400).json({ success: false, message: 'Nom et prénom requis' });
      return;
    }

    const school = await deps.schoolRepository.findById(schoolId);
    const resultat = await deps.inscrireCandidat.execute({
      schoolId,
      sessionId,
      firstName,
      lastName,
      dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : null,
      originSchool,
      parentPhone,
      schoolCodeOrName: school?.subdomain || school?.name,
    });

    res.status(201).json({ success: true, data: resultat });
  } catch (err: unknown) {
    res.status(400).json({
      success: false,
      message: err instanceof Error ? err.message : 'Erreur d\'inscription',
    });
  }
}

export async function genererConvocationPdfAction(
  deps: EntranceExamCandidateDeps,
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const candidateId = String(req.params['id']);
    const cand = await deps.entranceExamRepository.trouverCandidatAvecSession(candidateId);
    if (!cand || cand.session?.schoolId !== req.user!.schoolId) {
      res.status(404).json({ success: false, message: 'Candidat introuvable' });
      return;
    }

    const school = await deps.schoolRepository.findById(req.user!.schoolId);
    const subjects = cand.session?.subjects || [];

    const pdf = await deps.entranceExamPdfPort.genererConvocationPdf({
      schoolName: school?.name || 'Établissement Scolaire',
      sessionName: cand.session?.name || 'Concours d\'entrée',
      examDate: cand.session?.examDate || new Date(),
      candidateNumber: cand.candidateNumber || cand.id.slice(0, 8),
      candidateFullName: `${cand.firstName} ${cand.lastName}`,
      dateOfBirth: cand.dateOfBirth,
      originSchool: cand.originSchool,
      roomName: cand.room?.name,
      deskNumber: cand.deskNumber,
      subjects: subjects.map(s => ({ name: s.name, coefficient: s.coefficient, maxScore: s.maxScore })),
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="convocation_${cand.candidateNumber || cand.id}.pdf"`);
    res.send(pdf);
  } catch (err) {
    next(err);
  }
}

export async function genererEmargementPdfAction(
  deps: EntranceExamCandidateDeps,
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const sessionId = String(req.params['id']);
    const roomId = String(req.params['roomId']);
    const session = await deps.entranceExamRepository.trouverSession(sessionId);
    if (!session || session.schoolId !== req.user!.schoolId) {
      res.status(404).json({ success: false, message: 'Session introuvable' });
      return;
    }

    const candidats = await deps.entranceExamRepository.listerCandidats(sessionId, { roomId, orderBy: 'nom' });
    const school = await deps.schoolRepository.findById(req.user!.schoolId);
    const salle = candidats[0]?.room?.name || 'Salle d\'examen';

    const pdf = await deps.entranceExamPdfPort.genererListeEmargementPdf({
      schoolName: school?.name || 'Établissement Scolaire',
      sessionName: session.name,
      examDate: session.examDate,
      roomName: salle,
      candidates: candidats.map(c => ({
        candidateNumber: c.candidateNumber || c.id.slice(0, 6),
        fullName: `${c.firstName} ${c.lastName}`,
        deskNumber: c.deskNumber,
        dateOfBirth: c.dateOfBirth,
        originSchool: c.originSchool,
      })),
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="emargement_${sessionId}_${roomId}.pdf"`);
    res.send(pdf);
  } catch (err) {
    next(err);
  }
}

export async function enregistrerPresenceAction(
  deps: EntranceExamCandidateDeps,
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const schoolId = req.user!.schoolId;
    const sessionId = String(req.params['id']);
    const { candidateId, presenceStatus } = req.body as {
      candidateId: string;
      presenceStatus: 'PRESENT' | 'ABSENT' | 'ABANDON';
    };

    if (!candidateId || !presenceStatus) {
      res.status(400).json({ success: false, message: 'candidateId et presenceStatus requis' });
      return;
    }

    const useCase = deps.enregistrerPresence ?? new EnregistrerPresenceCandidatUseCase(deps.entranceExamRepository);
    const data = await useCase.execute({
      schoolId,
      sessionId,
      candidateId,
      presenceStatus,
    });

    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function ajouterCandidatsAction(
  deps: EntranceExamCandidateDeps,
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const schoolId = req.user!.schoolId;
    const sessionId = String(req.params['id']);
    const { candidats } = req.body as {
      candidats: Array<{
        firstName: string;
        lastName: string;
        dateOfBirth?: string | Date | null;
        originSchool?: string;
        examScore?: number;
        parentPhone?: string;
      }>;
    };
    if (!candidats || !Array.isArray(candidats)) {
      res.status(400).json({ success: false, message: 'candidats (array) requis' });
      return;
    }
    const candidatsNormalises = candidats.map((c) => {
      const dob =
        c.dateOfBirth instanceof Date
          ? c.dateOfBirth
          : typeof c.dateOfBirth === 'string' && c.dateOfBirth.trim()
            ? (parseDateFR(c.dateOfBirth) ?? undefined)
            : undefined;
      return {
        firstName: String(c.firstName ?? '').trim(),
        lastName: String(c.lastName ?? '').trim(),
        dateOfBirth: dob,
        originSchool: c.originSchool?.trim() || undefined,
        examScore: c.examScore,
        parentPhone: c.parentPhone?.trim() || undefined,
      };
    });
    const result = await deps.ajouterCandidats.execute({ schoolId, sessionId, candidats: candidatsNormalises });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function importCandidatsAction(
  deps: EntranceExamCandidateDeps,
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const schoolId = req.user!.schoolId;
    const sessionId = String(req.params['id']);
    const file = req.file as Express.Multer.File;
    if (!file) {
      res.status(400).json({ success: false, message: 'Fichier requis' });
      return;
    }

    const rows = readExcelSheetRows(file.buffer, { dateFormat: 'FR' });

    const pickField = (row: Record<string, string>, patterns: string[]): string => {
      for (const [k, v] of Object.entries(row)) {
        const norm = k.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
        if (patterns.some((p) => norm === p || norm.includes(p)) && v.trim()) {
          return v.trim();
        }
      }
      return '';
    };

    const candidats = rows.map((r) => {
      const dobRaw = pickField(r, ['datenaissance', 'datedenaissance', 'dateofbirth', 'birthdate', 'dob']);
      const noteRaw = pickField(r, ['examscore', 'note']);
      return {
        firstName: pickField(r, ['prenom', 'firstname']),
        lastName: pickField(r, ['nom', 'lastname']),
        dateOfBirth: parseDateFR(dobRaw) ?? undefined,
        originSchool: pickField(r, ['ecoleorigine', 'originschool', 'ecole']) || undefined,
        examScore: noteRaw ? Number(noteRaw.replace(',', '.')) : undefined,
        parentPhone: pickField(r, ['telephoneparent', 'parentphone', 'telephone', 'tel']) || undefined,
      };
    }).filter((c) => c.firstName && c.lastName);

    const result = await deps.ajouterCandidats.execute({ schoolId, sessionId, candidats });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function scannerAction(
  deps: EntranceExamCandidateDeps,
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const schoolId = req.user!.schoolId;
    const sessionId = String(req.params['id']);
    const { imageBase64, mimeType } = req.body as { imageBase64: string; mimeType?: string };
    if (!imageBase64) {
      res.status(400).json({ success: false, message: 'imageBase64 requis' });
      return;
    }
    const result = await deps.scannerListe.execute(schoolId, sessionId, imageBase64, mimeType);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function detecterAnomaliesAction(
  deps: EntranceExamCandidateDeps,
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const schoolId = req.user!.schoolId;
    const sessionId = String(req.params['id']);
    const result = await deps.detecterAnomalies.execute(schoolId, sessionId);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}
