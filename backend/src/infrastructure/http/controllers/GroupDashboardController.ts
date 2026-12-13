import type { Request, Response, NextFunction } from 'express';
import { messageErreur } from '@application/shared/messageErreur';
import { ObtenirKpisGroupeUseCase } from '../../../application/schoolGroup/ObtenirKpisGroupeUseCase';
import { ListerEcolesGroupeUseCase } from '../../../application/schoolGroup/ListerEcolesGroupeUseCase';
import { ObtenirDetailEcoleGroupeUseCase } from '../../../application/schoolGroup/ObtenirDetailEcoleGroupeUseCase';
import type { AjouterCompartimentGroupeUseCase } from '../../../application/schoolGroup/AjouterCompartimentGroupeUseCase';
import type {
  CompartmentInput,
  SchoolGroupOnboardingRepository,
} from '@domain/ports/repositories/SchoolGroupOnboardingRepository';

export class GroupDashboardController {
  constructor(
    private readonly obtenirKpisUseCase: ObtenirKpisGroupeUseCase,
    private readonly listerEcolesUseCase: ListerEcolesGroupeUseCase,
    private readonly obtenirDetailEcoleUseCase: ObtenirDetailEcoleGroupeUseCase,
    private readonly groupOnboardingRepo?: SchoolGroupOnboardingRepository,
    private readonly ajouterCompartimentUseCase?: AjouterCompartimentGroupeUseCase,
  ) {}

  obtenirKpis = async (req: Request, res: Response, _next: NextFunction): Promise<void> => {
    try {
      const { groupId } = req.groupOwner!;
      if (!groupId) {
        res.json({ success: true, data: { parEcole: [], totaux: { effectifsTotal: 0, tauxReussiteGlobal: 0, revenusCumules: 0, tauxAbsenteismeGlobal: 0 } } });
        return;
      }
      const data = await this.obtenirKpisUseCase.execute(groupId);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, message: messageErreur(error) || 'Erreur' });
    }
  };

  listerEcoles = async (req: Request, res: Response, _next: NextFunction): Promise<void> => {
    try {
      const { groupId } = req.groupOwner!;
      if (!groupId) {
        res.json({ success: true, data: [] });
        return;
      }
      const data = await this.listerEcolesUseCase.execute(groupId);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, message: messageErreur(error) || 'Erreur' });
    }
  };

  // Vérification d'appartenance systématique — schoolId dérivé du token (req.groupOwner.schoolIds),
  // jamais fait confiance au paramètre d'URL seul (Section 4 du plan).
  obtenirDetailEcole = async (req: Request, res: Response, _next: NextFunction): Promise<void> => {
    try {
      const { schoolIds } = req.groupOwner!;
      const schoolId = String(req.params.schoolId);
      if (!schoolIds.includes(schoolId)) {
        res.status(403).json({ success: false, message: 'Cette école ne fait pas partie de votre groupe' });
        return;
      }
      const data = await this.obtenirDetailEcoleUseCase.execute(schoolId);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, message: messageErreur(error) || 'Erreur' });
    }
  };

  listerCompartiments = async (req: Request, res: Response, _next: NextFunction): Promise<void> => {
    try {
      const { id: ownerId, groupId } = req.groupOwner!;
      if (!groupId || !this.groupOnboardingRepo) {
        res.json({ success: true, data: { groupName: '', groupStatus: 'ACTIVE', compartments: [] } });
        return;
      }
      const data = await this.groupOnboardingRepo.listerCompartimentsDuGroupe(groupId, ownerId);
      res.json({ success: true, data: data ?? { groupName: '', groupStatus: 'ACTIVE', compartments: [] } });
    } catch (error) {
      res.status(500).json({ success: false, message: messageErreur(error) || 'Erreur' });
    }
  };

  ajouterCompartiment = async (req: Request, res: Response, _next: NextFunction): Promise<void> => {
    try {
      const { id: ownerId, groupId } = req.groupOwner!;
      if (!groupId || !this.ajouterCompartimentUseCase) {
        res.status(400).json({ success: false, message: 'Aucun groupe scolaire associé.' });
        return;
      }
      const body = (req.body ?? {}) as Partial<CompartmentInput>;
      const result = await this.ajouterCompartimentUseCase.execute({
        groupId,
        ownerId,
        compartment: {
          name: String(body.name ?? ''),
          subsystem: (body.subsystem ?? 'FRANCOPHONE') as CompartmentInput['subsystem'],
          educationType: (body.educationType ?? 'GENERAL') as CompartmentInput['educationType'],
          schoolType: (body.schoolType ?? 'SECONDARY') as CompartmentInput['schoolType'],
          city: body.city ?? null,
          region: body.region ?? null,
          governanceMode: body.governanceMode === 'DELEGATED' ? 'DELEGATED' : 'SELF_ADMIN',
          delegatedAdminName: body.delegatedAdminName ?? null,
          delegatedAdminEmail: body.delegatedAdminEmail ?? null,
        },
      });
      res.status(201).json({ success: true, data: result });
    } catch (error) {
      const msg = messageErreur(error) || 'Erreur lors de la création du compartiment.';
      res.status(msg.includes('refusé') ? 403 : 400).json({ success: false, message: msg });
    }
  };
}
