/**
 * APPLICATION LAYER — Use Case : Compléter l'onboarding d'un Groupe Scolaire (Phase 1 Fondateur)
 * Crée en une transaction atomique :
 * - le compte SchoolGroupOwner
 * - le SchoolGroup (statut PENDING_APPROVAL)
 * - chaque compartiment étanche (School indépendant relié par groupId)
 *   • Option A (SELF_ADMIN) : crée le compte User ADMIN lié (linkedGroupOwnerId)
 *   • Option B (DELEGATED)  : prépare le SchoolInvite (autoApproveOnComplete: true), envoyé dès validation du groupe
 */
import { passwordError } from '@domain/security/PasswordPolicy';
import type {
  CompartmentInput,
  SchoolGroupOnboardingRepository,
} from '@domain/ports/repositories/SchoolGroupOnboardingRepository';
import type { InvitationRepository } from '@domain/ports/repositories/InvitationRepository';
import type { EmailService } from '@domain/ports/services/EmailService';

export interface CompleterOnboardingGroupeCommande {
  token: string;
  groupName: string;
  ownerName: string;
  ownerEmail?: string;
  password: string;
  compartments: CompartmentInput[];
}

const VALID_SUBSYSTEMS = new Set(['FRANCOPHONE', 'ANGLOPHONE', 'BILINGUAL']);
const VALID_EDU = new Set(['GENERAL', 'TECHNICAL']);
const VALID_TYPES = new Set(['NURSERY', 'PRIMARY', 'SECONDARY', 'TECHNICAL']);

export class CompleterOnboardingGroupeUseCase {
  constructor(
    private readonly repo: SchoolGroupOnboardingRepository,
    private readonly hashPassword: (plain: string) => Promise<string>,
    private readonly emailService: Pick<EmailService, 'envoyer'>,
    private readonly schoolInviteRepo?: InvitationRepository,
  ) {}

  async validerToken(token: string) {
    const invite = await this.repo.trouverInvitationParToken(token);
    if (!invite) {
      throw new Error('Invitation de groupe introuvable ou invalide.');
    }
    if (invite.status === 'USED') {
      throw new Error('Cette invitation a déjà été utilisée.');
    }
    if (invite.status === 'EXPIRED' || invite.expiresAt < new Date()) {
      await this.repo.marquerInvitationExpiree(token);
      throw new Error('Cette invitation a expiré. Contactez ZekoulABia pour en obtenir une nouvelle.');
    }
    return invite;
  }

  async execute(cmd: CompleterOnboardingGroupeCommande): Promise<{
    groupId: string;
    ownerId: string;
    createdCompartmentsCount: number;
  }> {
    const invite = await this.validerToken(cmd.token);

    const groupName = cmd.groupName.trim() || invite.groupName;
    const ownerName = cmd.ownerName.trim() || invite.ownerName;
    if (!groupName || !ownerName) {
      throw new Error('Le nom du groupe et le nom du fondateur sont requis.');
    }

    const pwdErr = passwordError(cmd.password);
    if (pwdErr) {
      throw new Error(pwdErr);
    }

    if (!Array.isArray(cmd.compartments) || cmd.compartments.length === 0) {
      throw new Error('Veuillez déclarer au moins un compartiment (établissement) pour votre groupe.');
    }

    const normalizedCompartments: CompartmentInput[] = cmd.compartments.map((c, idx) => {
      const name = String(c.name ?? '').trim();
      if (!name) throw new Error(`Le nom du compartiment #${idx + 1} est obligatoire.`);
      const subsystem = VALID_SUBSYSTEMS.has(c.subsystem) ? c.subsystem : 'FRANCOPHONE';
      const educationType = VALID_EDU.has(c.educationType) ? c.educationType : 'GENERAL';
      const schoolType = VALID_TYPES.has(c.schoolType) ? c.schoolType : 'SECONDARY';
      const governanceMode = c.governanceMode === 'DELEGATED' ? 'DELEGATED' : 'SELF_ADMIN';

      if (governanceMode === 'DELEGATED') {
        const delegatedEmail = String(c.delegatedAdminEmail ?? '').trim().toLowerCase();
        const delegatedName = String(c.delegatedAdminName ?? '').trim();
        if (!delegatedEmail || !delegatedEmail.includes('@')) {
          throw new Error(`Email du directeur requis pour le compartiment délégué « ${name} ».`);
        }
        if (!delegatedName) {
          throw new Error(`Nom du directeur requis pour le compartiment délégué « ${name} ».`);
        }
        return {
          name,
          subsystem,
          educationType,
          schoolType,
          city: c.city?.trim() || null,
          region: c.region?.trim() || null,
          governanceMode,
          delegatedAdminName: delegatedName,
          delegatedAdminEmail: delegatedEmail,
        };
      }

      return {
        name,
        subsystem,
        educationType,
        schoolType,
        city: c.city?.trim() || null,
        region: c.region?.trim() || null,
        governanceMode: 'SELF_ADMIN',
      };
    });

    const emailExiste = await this.repo.ownerEmailExiste(invite.email);
    if (emailExiste) {
      throw new Error('Un compte Fondateur existe déjà avec cette adresse email.');
    }

    const passwordHash = await this.hashPassword(cmd.password);

    const result = await this.repo.completerOnboardingGroupe({
      token: cmd.token,
      groupName,
      ownerName,
      ownerEmail: invite.email.toLowerCase(),
      passwordHash,
      planTier: invite.planTier,
      invitedByMasterId: invite.invitedByMasterId,
      compartments: normalizedCompartments,
    });

    void this.emailService.envoyer({
      destinataire: invite.email,
      sujet: `ZekoulABia — Groupe « ${groupName} » soumis pour validation`,
      contenuHtml: `
        <p>Bonjour ${ownerName},</p>
        <p>Votre dossier pour le groupe scolaire <strong>${groupName}</strong> (${result.createdCompartmentsCount} compartiment(s)) a bien été enregistré.</p>
        <p>Dès validation unique par l'équipe ZekoulABia, votre espace Groupe et vos compartiments seront automatiquement débloqués.</p>
      `,
      contenuTexte: `Votre groupe ${groupName} (${result.createdCompartmentsCount} compartiment(s)) est en attente de validation unique ZekoulABia.`,
    });

    return result;
  }

  /**
   * Variante A (canal unique) : finalise un Groupe Scolaire multi-compartiments directement
   * depuis un jeton d'invitation classique `/onboarding/:token` (SchoolInvite).
   */
  async executeDepuisSchoolInvite(cmd: CompleterOnboardingGroupeCommande): Promise<{
    groupId: string;
    ownerId: string;
    createdCompartmentsCount: number;
  }> {
    if (!this.schoolInviteRepo) {
      throw new Error('Dépôt des invitations indisponible.');
    }
    const invite = await this.schoolInviteRepo.findByToken(cmd.token);
    if (!invite || invite.status !== 'PENDING') {
      throw new Error('Invitation invalide ou déjà utilisée.');
    }
    if (invite.expiresAt < new Date()) {
      await this.schoolInviteRepo.marquerExpiree(cmd.token);
      throw new Error('Cette invitation a expiré.');
    }
    if (!invite.schoolId) {
      throw new Error('Invitation corrompue : aucun établissement associé.');
    }

    const groupName = cmd.groupName.trim() || invite.schoolName;
    const ownerName = cmd.ownerName.trim();
    const ownerEmail = (cmd.ownerEmail?.trim() || invite.email).toLowerCase();
    if (!groupName || !ownerName || !ownerEmail.includes('@')) {
      throw new Error('Nom du groupe, nom complet du fondateur et email valide sont requis.');
    }

    const pwdErr = passwordError(cmd.password);
    if (pwdErr) throw new Error(pwdErr);

    if (!Array.isArray(cmd.compartments) || cmd.compartments.length === 0) {
      throw new Error('Veuillez déclarer au moins un compartiment (établissement) pour votre groupe.');
    }

    const normalizedCompartments: CompartmentInput[] = cmd.compartments.map((c, idx) => {
      const name = String(c.name ?? '').trim();
      if (!name) throw new Error(`Le nom du compartiment #${idx + 1} est obligatoire.`);
      const subsystem = VALID_SUBSYSTEMS.has(c.subsystem) ? c.subsystem : 'FRANCOPHONE';
      const educationType = VALID_EDU.has(c.educationType) ? c.educationType : 'GENERAL';
      const schoolType = VALID_TYPES.has(c.schoolType) ? c.schoolType : 'SECONDARY';
      const governanceMode = c.governanceMode === 'DELEGATED' ? 'DELEGATED' : 'SELF_ADMIN';

      if (governanceMode === 'DELEGATED') {
        const delegatedEmail = String(c.delegatedAdminEmail ?? '').trim().toLowerCase();
        const delegatedName = String(c.delegatedAdminName ?? '').trim();
        if (!delegatedEmail || !delegatedEmail.includes('@')) {
          throw new Error(`Email du directeur requis pour le compartiment délégué « ${name} ».`);
        }
        if (!delegatedName) {
          throw new Error(`Nom du directeur requis pour le compartiment délégué « ${name} ».`);
        }
        return {
          name,
          subsystem,
          educationType,
          schoolType,
          city: c.city?.trim() || null,
          region: c.region?.trim() || null,
          governanceMode,
          delegatedAdminName: delegatedName,
          delegatedAdminEmail: delegatedEmail,
        };
      }
      return {
        name,
        subsystem,
        educationType,
        schoolType,
        city: c.city?.trim() || null,
        region: c.region?.trim() || null,
        governanceMode: 'SELF_ADMIN',
      };
    });

    if (await this.repo.ownerEmailExiste(ownerEmail)) {
      throw new Error('Un compte Fondateur existe déjà avec cette adresse email.');
    }

    const passwordHash = await this.hashPassword(cmd.password);
    const result = await this.repo.completerOnboardingGroupeDepuisSchoolInvite({
      token: cmd.token,
      placeholderSchoolId: invite.schoolId,
      groupName,
      ownerName,
      ownerEmail,
      passwordHash,
      planTier: 'ETABLISSEMENT_PLUS',
      invitedByMasterId: invite.invitedByMasterId ?? null,
      compartments: normalizedCompartments,
    });

    void this.emailService.envoyer({
      destinataire: ownerEmail,
      sujet: `ZekoulABia — Groupe « ${groupName} » soumis pour validation`,
      contenuHtml: `
        <p>Bonjour ${ownerName},</p>
        <p>Votre dossier pour le groupe scolaire <strong>${groupName}</strong> (${result.createdCompartmentsCount} compartiment(s)) a bien été enregistré.</p>
        <p>Dès validation unique par l'équipe ZekoulABia, votre espace Groupe et vos compartiments seront automatiquement débloqués.</p>
      `,
      contenuTexte: `Votre groupe ${groupName} (${result.createdCompartmentsCount} compartiment(s)) est en attente de validation unique ZekoulABia.`,
    });

    return result;
  }
}

