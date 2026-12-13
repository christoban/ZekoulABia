/**
 * INFRASTRUCTURE LAYER — Contrôleur HTTP public : Onboarding d'un Groupe Scolaire via token.
 */
import type { Request, Response } from 'express';
import { messageErreur } from '@application/shared/messageErreur';
import type { CompleterOnboardingGroupeUseCase } from '@application/schoolGroup/CompleterOnboardingGroupeUseCase';
import type { CompartmentInput } from '@domain/ports/repositories/SchoolGroupOnboardingRepository';

export class GroupOnboardingController {
  constructor(private readonly useCase: CompleterOnboardingGroupeUseCase) {}

  validerInvitation = async (req: Request, res: Response): Promise<void> => {
    try {
      const token = String(req.params.token ?? '');
      const invite = await this.useCase.validerToken(token);
      res.json({
        success: true,
        data: {
          groupName: invite.groupName,
          ownerName: invite.ownerName,
          email: invite.email,
          planTier: invite.planTier,
          notes: invite.notes,
        },
      });
    } catch (error) {
      const msg = messageErreur(error) || 'Invitation invalide.';
      const status = msg.includes('expiré') || msg.includes('utilisée') ? 410 : 404;
      res.status(status).json({ success: false, message: msg });
    }
  };

  completer = async (req: Request, res: Response): Promise<void> => {
    try {
      const token = String(req.params.token ?? '');
      const { groupName, ownerName, password, compartments } = req.body ?? {};
      const result = await this.useCase.execute({
        token,
        groupName: String(groupName ?? ''),
        ownerName: String(ownerName ?? ''),
        password: String(password ?? ''),
        compartments: Array.isArray(compartments) ? (compartments as CompartmentInput[]) : [],
      });
      res.status(201).json({
        success: true,
        data: {
          ...result,
          message: 'Votre groupe scolaire a été soumis pour validation unique par ZekoulABia.',
        },
      });
    } catch (error) {
      const msg = messageErreur(error) || 'Erreur lors de la finalisation.';
      const status = msg.includes('existe déjà') ? 409 : msg.includes('expiré') || msg.includes('utilisée') ? 410 : 400;
      res.status(status).json({ success: false, message: msg });
    }
  };

  completerDepuisSchoolInvite = async (req: Request, res: Response): Promise<void> => {
    try {
      const token = String(req.params.token ?? '');
      const { groupName, ownerName, ownerEmail, password, compartments } = req.body ?? {};
      const result = await this.useCase.executeDepuisSchoolInvite({
        token,
        groupName: String(groupName ?? ''),
        ownerName: String(ownerName ?? ''),
        ownerEmail: typeof ownerEmail === 'string' ? ownerEmail : undefined,
        password: String(password ?? ''),
        compartments: Array.isArray(compartments) ? (compartments as CompartmentInput[]) : [],
      });
      res.status(201).json({
        success: true,
        data: {
          ...result,
          message: 'Votre groupe scolaire multi-compartiments a été soumis pour validation unique par ZekoulABia.',
        },
      });
    } catch (error) {
      const msg = messageErreur(error) || 'Erreur lors de la finalisation.';
      const status = msg.includes('existe déjà') ? 409 : msg.includes('expiré') || msg.includes('utilisée') ? 410 : 400;
      res.status(status).json({ success: false, message: msg });
    }
  };
}

