/**
 * INFRASTRUCTURE HTTP — Controller MasterBulletinSpecimenController (Lot 3)
 *
 * Expose les endpoints d'extraction IA Vision, lecture et purge du spécimen témoin
 * d'un établissement dans l'Atelier des Bulletins Master.
 */
import type { NextFunction, Request, Response } from 'express';
import {
  peutVoirEcoleMaster,
  verifierAccesGestionEcoleMaster,
  type MasterOperatorContext,
} from '@application/masterAdmin/masterSchoolAccess';
import type { MasterAdminQueryRepository } from '@domain/ports/repositories/MasterAdminQueryRepository';
import {
  BulletinSpecimenError,
  ExtraireModeleBulletinUseCase,
} from '@application/reportCard/ExtraireModeleBulletinUseCase';

function toMasterContext(req: Request): MasterOperatorContext {
  return {
    id: req.masterUser?.id ?? '',
    role: req.masterUser?.role ?? 'support',
  };
}

export class MasterBulletinSpecimenController {
  constructor(
    private readonly masterAdminQueryRepository: MasterAdminQueryRepository,
    private readonly extraireModeleBulletin: ExtraireModeleBulletinUseCase,
  ) {}

  private async ensureViewAccess(req: Request, res: Response, schoolId: string): Promise<boolean> {
    const basic = await this.masterAdminQueryRepository.findSchoolBasic(schoolId);
    if (!basic) {
      res.status(404).json({ success: false, message: 'Établissement introuvable.' });
      return false;
    }
    if (!peutVoirEcoleMaster(toMasterContext(req), basic.id, basic.createdByMasterId)) {
      res.status(403).json({ success: false, message: "Accès refusé à l'atelier de cet établissement." });
      return false;
    }
    return true;
  }

  private async ensureManageAccess(req: Request, res: Response, schoolId: string): Promise<boolean> {
    const access = await verifierAccesGestionEcoleMaster(
      this.masterAdminQueryRepository,
      toMasterContext(req),
      schoolId,
    );
    if (access.introuvable) {
      res.status(404).json({ success: false, message: 'Établissement introuvable.' });
      return false;
    }
    if (!access.autorise) {
      res.status(403).json({
        success: false,
        message: 'Seul le périmètre autorisé (super_admin, platform_admin ou school_manager assigné) peut modifier ce modèle.',
      });
      return false;
    }
    return true;
  }

  // POST /api/v2/master/bulletin-atelier/schools/:schoolId/specimen/extract
  extractFromSpecimen = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const schoolId = req.params.schoolId as string;
      if (!(await this.ensureManageAccess(req, res, schoolId))) return;

      const body = (req.body ?? {}) as Record<string, unknown>;
      const imageDataUri =
        typeof body.imageDataUri === 'string'
          ? body.imageDataUri
          : typeof body.imageBase64 === 'string'
            ? body.imageBase64
            : '';
      if (!imageDataUri.trim()) {
        res.status(400).json({ success: false, message: 'Image du spécimen requise (imageDataUri).' });
        return;
      }

      const result = await this.extraireModeleBulletin.execute({
        schoolId,
        imageDataUriOrBase64: imageDataUri,
        extractedPdfText: typeof body.extractedPdfText === 'string' ? body.extractedPdfText : undefined,
        dominantColorHex: typeof body.dominantColorHex === 'string' ? body.dominantColorHex : undefined,
        persistSpecimen: body.persistSpecimen !== false,
        updatedById: req.masterUser?.id ?? null,
      });

      res.json({ success: true, data: result });
    } catch (error) {
      if (error instanceof BulletinSpecimenError) {
        res.status(error.statusCode).json({ success: false, code: error.code, message: error.message });
        return;
      }
      if (error instanceof Error && /Groq|IA|OCR|JSON|spécimen/i.test(error.message)) {
        res.status(422).json({ success: false, code: 'AI_EXTRACTION_FAILED', message: error.message });
        return;
      }
      next(error);
    }
  };

  // GET /api/v2/master/bulletin-atelier/schools/:schoolId/specimen
  getStoredSpecimen = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const schoolId = req.params.schoolId as string;
      if (!(await this.ensureViewAccess(req, res, schoolId))) return;

      const specimen = await this.extraireModeleBulletin.getStoredSpecimen(schoolId);
      if (!specimen) {
        res.status(404).json({ success: false, message: 'Aucun spécimen témoin enregistré pour cette école.' });
        return;
      }
      res.setHeader('Content-Type', specimen.mimeType);
      res.setHeader('Cache-Control', 'private, no-store');
      res.send(specimen.buffer);
    } catch (error) {
      next(error);
    }
  };

  // DELETE /api/v2/master/bulletin-atelier/schools/:schoolId/specimen
  deleteStoredSpecimen = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const schoolId = req.params.schoolId as string;
      if (!(await this.ensureManageAccess(req, res, schoolId))) return;

      const identityKit = await this.extraireModeleBulletin.purgeStoredSpecimen(
        schoolId,
        req.masterUser?.id ?? null,
      );
      res.json({ success: true, data: { identityKit } });
    } catch (error) {
      next(error);
    }
  };
}
