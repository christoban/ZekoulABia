/**
 * APPLICATION LAYER — Use Case : Validation unique d'un Groupe Scolaire (Master Admin)
 * Décision 1 validée : une seule approbation au niveau du Groupe :
 * - passe le SchoolGroup en ACTIVE
 * - passe tous les compartiments initiaux auto-administrés (Option A) en APPROVED
 * - envoie les invitations aux Directeurs délégués (Option B) avec autoApproveOnComplete = true
 */
import type {
  DelegatedInviteDispatch,
  SchoolGroupOnboardingRepository,
} from '@domain/ports/repositories/SchoolGroupOnboardingRepository';
import type { EmailService } from '@domain/ports/services/EmailService';
import type { OutboundMessagingPolicy } from '@domain/ports/services/OutboundMessagingPolicy';

export interface ApprouverGroupeResultat {
  groupId: string;
  groupName: string;
  approvedSelfAdminSchools: number;
  delegatedInvitesSent: number;
  delegatedActivationLinks?: { schoolName: string; email: string; activationUrl: string }[];
}

export class ApprouverGroupeScolaireUseCase {
  constructor(
    private readonly repo: SchoolGroupOnboardingRepository,
    private readonly emailService: Pick<EmailService, 'envoyer'>,
    private readonly politiqueEnvoiSortant?: OutboundMessagingPolicy,
  ) {}

  async execute(groupId: string, masterAdminId: string): Promise<ApprouverGroupeResultat> {
    if (!groupId.trim()) {
      throw new Error('Identifiant du groupe requis.');
    }

    const res = await this.repo.approuverGroupeEtCompartiments({
      groupId,
      masterAdminId,
    });

    const frontendUrl = (
      process.env.FRONTEND_URL ||
      process.env.CLIENT_URL ||
      process.env.APP_URL ||
      'http://localhost:3000'
    )
      .trim()
      .replace(/\/+$/, '');

    // 1. Notifier le Fondateur que son groupe est validé
    const groupLoginUrl = `${frontendUrl}/group/login`;
    void this.emailService.envoyer({
      destinataire: res.ownerEmail,
      sujet: `ZekoulABia — Votre Groupe Scolaire « ${res.groupName} » est approuvé !`,
      contenuHtml: `
        <p>Bonjour <strong>${res.ownerName}</strong>,</p>
        <p>Votre groupe scolaire <strong>${res.groupName}</strong> a été approuvé.</p>
        <p>Vous pouvez dès maintenant vous connecter sur votre espace Groupe Scolaire et configurer vos compartiments :</p>
        <p><a href="${groupLoginUrl}" style="background:#1B4332;color:#fff;padding:10px 20px;border-radius:8px;text-decoration:none;font-weight:bold;">Accéder à mon Espace Groupe</a></p>
      `,
      contenuTexte: `Votre groupe scolaire ${res.groupName} est approuvé. Connectez-vous : ${groupLoginUrl}`,
    });

    // 2. Envoyer les invitations aux Directeurs délégués (Option B)
    const links: { schoolName: string; email: string; activationUrl: string }[] = [];
    for (const inv of res.delegatedInvites) {
      const activationUrl = `${frontendUrl}/onboarding/${inv.token}`;
      links.push({ schoolName: inv.schoolName, email: inv.email, activationUrl });
      this.envoyerEmailDelegue(inv, res.groupName, activationUrl);
    }

    const envoiSortantActif = this.politiqueEnvoiSortant
      ? await this.politiqueEnvoiSortant.estActive({ masterUserId: masterAdminId })
      : true;

    return {
      groupId: res.groupId,
      groupName: res.groupName,
      approvedSelfAdminSchools: res.approvedSelfAdminSchools,
      delegatedInvitesSent: res.delegatedInvites.length,
      ...(envoiSortantActif ? {} : { delegatedActivationLinks: links }),
    };
  }

  private envoyerEmailDelegue(inv: DelegatedInviteDispatch, groupName: string, activationUrl: string): void {
    void this.emailService.envoyer({
      destinataire: inv.email,
      sujet: `ZekoulABia — Invitation à administrer « ${inv.schoolName} » (${groupName})`,
      contenuHtml: `
        <p>Bonjour <strong>${inv.directorName}</strong>,</p>
        <p>Le fondateur du groupe scolaire <strong>${groupName}</strong> vous a désigné comme administrateur du compartiment <strong>${inv.schoolName}</strong>.</p>
        <p>Votre établissement dispose de son propre espace totalement indépendant. Cliquez ci-dessous pour créer votre compte administrateur et lancer la configuration :</p>
        <p><a href="${activationUrl}" style="background:#1B4332;color:#fff;padding:10px 20px;border-radius:8px;text-decoration:none;font-weight:bold;">Créer mon espace établissement</a></p>
        <p style="color:#666;font-size:12px;">Lien direct : ${activationUrl}</p>
      `,
      contenuTexte: `Bonjour ${inv.directorName}, configurez votre établissement ${inv.schoolName} (${groupName}) : ${activationUrl}`,
    });
  }
}

