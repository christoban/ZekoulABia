/**
 * APPLICATION LAYER — Use Case : Ajouter un compartiment à un Groupe Scolaire actif (Fondateur)
 * Permet au Fondateur d'ouvrir plus tard un nouveau compartiment étanche (Option A ou Option B).
 */
import type {
  CompartmentInput,
  SchoolGroupOnboardingRepository,
} from '@domain/ports/repositories/SchoolGroupOnboardingRepository';
import type { EmailService } from '@domain/ports/services/EmailService';
import type { OutboundMessagingPolicy } from '@domain/ports/services/OutboundMessagingPolicy';

export interface AjouterCompartimentResultat {
  schoolId: string;
  schoolName: string;
  status: string;
  governanceMode: 'SELF_ADMIN' | 'DELEGATED';
  delegatedActivationUrl?: string;
}

export class AjouterCompartimentGroupeUseCase {
  constructor(
    private readonly repo: SchoolGroupOnboardingRepository,
    private readonly emailService: Pick<EmailService, 'envoyer'>,
    private readonly politiqueEnvoiSortant?: OutboundMessagingPolicy,
  ) {}

  async execute(cmd: {
    groupId: string;
    ownerId: string;
    compartment: CompartmentInput;
  }): Promise<AjouterCompartimentResultat> {
    const name = String(cmd.compartment.name ?? '').trim();
    if (!name) {
      throw new Error('Le nom du compartiment est obligatoire.');
    }

    const governanceMode = cmd.compartment.governanceMode === 'DELEGATED' ? 'DELEGATED' : 'SELF_ADMIN';
    if (governanceMode === 'DELEGATED') {
      const email = String(cmd.compartment.delegatedAdminEmail ?? '').trim().toLowerCase();
      const directorName = String(cmd.compartment.delegatedAdminName ?? '').trim();
      if (!email || !email.includes('@')) {
        throw new Error('Une adresse email valide est requise pour le directeur délégué.');
      }
      if (!directorName) {
        throw new Error('Le nom du directeur délégué est requis.');
      }
    }

    const res = await this.repo.ajouterCompartimentAuGroupe({
      groupId: cmd.groupId,
      ownerId: cmd.ownerId,
      compartment: {
        ...cmd.compartment,
        name,
        governanceMode,
        delegatedAdminEmail: cmd.compartment.delegatedAdminEmail?.trim().toLowerCase() || null,
        delegatedAdminName: cmd.compartment.delegatedAdminName?.trim() || null,
      },
    });

    let delegatedActivationUrl: string | undefined;
    if (res.delegatedInvite) {
      const frontendUrl = (
        process.env.FRONTEND_URL ||
        process.env.CLIENT_URL ||
        process.env.APP_URL ||
        'http://localhost:3000'
      )
        .trim()
        .replace(/\/+$/, '');
      const url = `${frontendUrl}/onboarding/${res.delegatedInvite.token}`;
      void this.emailService.envoyer({
        destinataire: res.delegatedInvite.email,
        sujet: `ZekoulABia — Invitation à administrer « ${res.delegatedInvite.schoolName} »`,
        contenuHtml: `
          <p>Bonjour <strong>${res.delegatedInvite.directorName}</strong>,</p>
          <p>Vous avez été invité à administrer l'établissement <strong>${res.delegatedInvite.schoolName}</strong>.</p>
          <p><a href="${url}" style="background:#1B4332;color:#fff;padding:10px 20px;border-radius:8px;text-decoration:none;font-weight:bold;">Activer et configurer mon espace</a></p>
        `,
        contenuTexte: `Activez votre espace établissement ${res.delegatedInvite.schoolName} : ${url}`,
      });

      const envoiSortantActif = this.politiqueEnvoiSortant
        ? await this.politiqueEnvoiSortant.estActive()
        : true;
      if (!envoiSortantActif) {
        delegatedActivationUrl = url;
      }
    }

    return {
      schoolId: res.schoolId,
      schoolName: res.schoolName,
      status: res.status,
      governanceMode: res.governanceMode,
      ...(delegatedActivationUrl ? { delegatedActivationUrl } : {}),
    };
  }
}

