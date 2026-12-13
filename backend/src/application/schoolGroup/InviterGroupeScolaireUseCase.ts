/**
 * APPLICATION LAYER — Use Case : Inviter un Groupe Scolaire (Master Admin)
 * Crée un jeton d'invitation dédié (/group/onboarding/:token) et envoie l'email au Fondateur.
 */
import type { SchoolGroupOnboardingRepository } from '@domain/ports/repositories/SchoolGroupOnboardingRepository';
import type { EmailService } from '@domain/ports/services/EmailService';
import type { OutboundMessagingPolicy } from '@domain/ports/services/OutboundMessagingPolicy';

export interface InviterGroupeScolaireCommande {
  groupName: string;
  ownerName: string;
  email: string;
  planTier?: string;
  notes?: string;
  masterAdminId: string;
}

export interface InviterGroupeScolaireResultat {
  invitationId: string;
  token: string;
  expiresAt: Date;
  activationUrl?: string;
}

export class InviterGroupeScolaireUseCase {
  constructor(
    private readonly repo: SchoolGroupOnboardingRepository,
    private readonly emailService: Pick<EmailService, 'envoyer'>,
    private readonly politiqueEnvoiSortant?: OutboundMessagingPolicy,
  ) {}

  async execute(cmd: InviterGroupeScolaireCommande): Promise<InviterGroupeScolaireResultat> {
    const groupName = cmd.groupName.trim();
    const ownerName = cmd.ownerName.trim();
    const email = cmd.email.trim().toLowerCase();
    const planTier = (cmd.planTier || 'ETABLISSEMENT_PLUS').trim();

    if (!groupName || !ownerName || !email || !email.includes('@')) {
      throw new Error('Nom du groupe, nom du fondateur et email valide sont requis.');
    }

    const existe = await this.repo.ownerEmailExiste(email);
    if (existe) {
      throw new Error('Un compte Fondateur de Groupe existe déjà avec cette adresse email.');
    }

    const token = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 jours

    const invite = await this.repo.creerInvitationGroupe({
      groupName,
      ownerName,
      email,
      planTier,
      token,
      expiresAt,
      invitedByMasterId: cmd.masterAdminId,
      notes: cmd.notes?.trim() || null,
    });

    const frontendUrl = (
      process.env.FRONTEND_URL ||
      process.env.CLIENT_URL ||
      process.env.APP_URL ||
      'http://localhost:3000'
    )
      .trim()
      .replace(/\/+$/, '');
    const activationUrl = `${frontendUrl}/group/onboarding/${invite.token}`;

    void this.emailService.envoyer({
      destinataire: email,
      sujet: `ZekoulABia — Créez votre Groupe Scolaire « ${groupName} »`,
      contenuHtml: `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;">
          <h2 style="color:#1B4332;">Bienvenue sur ZekoulABia — Espace Groupe Scolaire</h2>
          <p>Bonjour <strong>${ownerName}</strong>,</p>
          <p>Votre invitation pour créer le groupe scolaire <strong>${groupName}</strong> est prête.</p>
          <p>Vous pourrez déclarer chacun de vos compartiments étanches (Maternelle, Primaire, Collège, Lycée, Technique…) et choisir pour chacun si vous l'administrez directement ou si vous le déléguez à un Directeur/Proviseur dédié.</p>
          <p style="margin:24px 0;">
            <a href="${activationUrl}" style="background:#1B4332;color:#fff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:bold;">
              Configurer mon Groupe Scolaire
            </a>
          </p>
          <p style="color:#666;font-size:12px;">Ce lien est valable 7 jours : ${activationUrl}</p>
        </div>
      `,
      contenuTexte: `Bonjour ${ownerName}, configurez votre groupe scolaire ${groupName} via : ${activationUrl}`,
    });

    const envoiSortantActif = this.politiqueEnvoiSortant
      ? await this.politiqueEnvoiSortant.estActive({ recipientEmail: email, masterUserId: cmd.masterAdminId })
      : true;

    return {
      invitationId: invite.id,
      token: invite.token,
      expiresAt: invite.expiresAt,
      ...(envoiSortantActif ? {} : { activationUrl }),
    };
  }
}

