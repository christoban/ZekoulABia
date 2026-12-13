/**
 * INFRASTRUCTURE LAYER — Contrôleur HTTP Master Admin : gestion des Groupes Scolaires.
 * Délègue toute la logique métier aux Use Cases (Inviter, Approuver, Lister, Suspendre/Réactiver).
 */
import type { Request, Response } from 'express';
import { messageErreur } from '@application/shared/messageErreur';
import type { SchoolGroupOnboardingRepository } from '@domain/ports/repositories/SchoolGroupOnboardingRepository';
import type { InviterGroupeScolaireUseCase } from '@application/schoolGroup/InviterGroupeScolaireUseCase';
import type { ApprouverGroupeScolaireUseCase } from '@application/schoolGroup/ApprouverGroupeScolaireUseCase';

export class MasterSchoolGroupController {
  constructor(
    private readonly repo: SchoolGroupOnboardingRepository,
    private readonly inviterGroupeUseCase: InviterGroupeScolaireUseCase,
    private readonly approuverGroupeUseCase: ApprouverGroupeScolaireUseCase,
  ) {}

  lister = async (_req: Request, res: Response): Promise<void> => {
    try {
      const data = await this.repo.listerGroupesPourMaster();
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, message: messageErreur(error) || 'Erreur' });
    }
  };

  inviter = async (req: Request, res: Response): Promise<void> => {
    try {
      const { groupName, ownerName, email, planTier, notes } = req.body ?? {};
      const result = await this.inviterGroupeUseCase.execute({
        groupName: String(groupName ?? ''),
        ownerName: String(ownerName ?? ''),
        email: String(email ?? ''),
        planTier: typeof planTier === 'string' ? planTier : undefined,
        notes: typeof notes === 'string' ? notes : undefined,
        masterAdminId: req.masterUser!.id,
      });
      res.status(201).json({ success: true, data: result });
    } catch (error) {
      const msg = messageErreur(error) || 'Erreur lors de la création de l’invitation.';
      const status = msg.includes('existe déjà') ? 409 : 400;
      res.status(status).json({ success: false, message: msg });
    }
  };

  approuver = async (req: Request, res: Response): Promise<void> => {
    try {
      const groupId = String(req.params.groupId ?? '');
      const result = await this.approuverGroupeUseCase.execute(groupId, req.masterUser!.id);
      res.json({ success: true, data: result });
    } catch (error) {
      const msg = messageErreur(error) || 'Erreur lors de l’approbation.';
      const status = msg.includes('déjà approuvé') ? 409 : msg.includes('introuvable') ? 404 : 400;
      res.status(status).json({ success: false, message: msg });
    }
  };

  suspendre = async (req: Request, res: Response): Promise<void> => {
    try {
      const groupId = String(req.params.groupId ?? '');
      await this.repo.changerStatutGroupe(groupId, 'SUSPENDED');
      res.json({ success: true, message: 'Groupe scolaire suspendu.' });
    } catch (error) {
      const msg = messageErreur(error) || 'Erreur';
      res.status(msg.includes('introuvable') ? 404 : 400).json({ success: false, message: msg });
    }
  };

  reactiver = async (req: Request, res: Response): Promise<void> => {
    try {
      const groupId = String(req.params.groupId ?? '');
      await this.repo.changerStatutGroupe(groupId, 'ACTIVE');
      res.json({ success: true, message: 'Groupe scolaire réactivé.' });
    } catch (error) {
      const msg = messageErreur(error) || 'Erreur';
      res.status(msg.includes('introuvable') ? 404 : 400).json({ success: false, message: msg });
    }
  };
}

