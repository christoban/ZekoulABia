import type { Application } from 'express';
import { prisma } from '@infrastructure/persistence/prisma/prisma.client';
import { creerContainer } from '@infrastructure/config/container';
import { UserController } from '@infrastructure/http/controllers/UserController';
import { MasterAdminHexController } from '@infrastructure/http/controllers/MasterAdminHexController';
import { MasterAuthController } from '@infrastructure/http/controllers/MasterAuthController';
import { GroupAuthController } from '@infrastructure/http/controllers/GroupAuthController';
import { GroupDashboardController } from '@infrastructure/http/controllers/GroupDashboardController';
import { GroupTransferController } from '@infrastructure/http/controllers/GroupTransferController';
import { AdminGroupTransferController } from '@infrastructure/http/controllers/AdminGroupTransferController';
import { creerUserRoutes } from '@infrastructure/http/routes/user.routes';
import { creerMasterAdminHexRoutes } from '@infrastructure/http/routes/masterAdminHex.routes';
import { creerMasterAuthRoutes } from '@infrastructure/http/routes/masterAuth.routes';
import { creerGroupAuthRoutes } from '@infrastructure/http/routes/groupAuth.routes';
import { creerGroupDashboardRoutes } from '@infrastructure/http/routes/groupDashboard.routes';
import { creerGroupTransferRoutes } from '@infrastructure/http/routes/groupTransfer.routes';
import { creerAdminGroupTransferRoutes } from '@infrastructure/http/routes/adminGroupTransfer.routes';
import { SchoolTemplateAdminController } from '@infrastructure/http/controllers/SchoolTemplateAdminController';
import { MasterReferentielsController } from '@infrastructure/http/controllers/MasterReferentielsController';
import { MasterProgressionsImportController } from '@infrastructure/http/controllers/MasterProgressionsImportController';
import { PrismaMasterReferentielsRepository } from '@infrastructure/persistence/prisma/PrismaMasterReferentielsRepository';
import { PrismaOfficialProgressionImportRepository } from '@infrastructure/persistence/prisma/PrismaOfficialProgressionImportRepository';
import { ImporterProgressionsOfficiellesUseCase } from '@application/masterAdmin/progressions';
import { creerSchoolTemplateAdminRoutes } from '@infrastructure/http/routes/schoolTemplateAdmin.routes';
import { creerMasterReferentielsRoutes } from '@infrastructure/http/routes/masterReferentiels.routes';
import { PublierVersionTemplateUseCase } from '@application/schoolSettings/PublierVersionTemplateUseCase';
import { ProposerReapplicationToutesEcolesUseCase } from '@application/schoolSettings/ProposerReapplicationToutesEcolesUseCase';
import { AppliquerReapplicationToutesEcolesUseCase } from '@application/schoolSettings/AppliquerReapplicationToutesEcolesUseCase';
import { PrismaSchoolTemplateVersionRepository } from '@infrastructure/persistence/prisma/PrismaSchoolTemplateVersionRepository';
import { PrismaSchoolSettingsRepository } from '@infrastructure/persistence/prisma/PrismaSchoolSettingsRepository';
import { PrismaTemplateReapplicationQueryRepository } from '@infrastructure/persistence/prisma/PrismaTemplateReapplicationQueryRepository';
import { PrismaUserRepository } from '@infrastructure/persistence/prisma/PrismaUserRepository';
import { PrismaClasseRepository } from '@infrastructure/persistence/prisma/PrismaClasseRepository';
import { PrismaEnrollmentRepository } from '@infrastructure/persistence/prisma/PrismaEnrollmentRepository';
import { PrismaMasterUserAuthRepository } from '@infrastructure/persistence/prisma/PrismaMasterUserAuthRepository';
import bcrypt from 'bcryptjs';
import { PrismaSchoolGroupOwnerAuthRepository } from '@infrastructure/persistence/prisma/PrismaSchoolGroupOwnerAuthRepository';
import { PrismaSchoolGroupOnboardingRepository } from '@infrastructure/persistence/prisma/PrismaSchoolGroupOnboardingRepository';
import { PrismaGroupTransferRepository } from '@infrastructure/persistence/prisma/PrismaGroupTransferRepository';
import { PrismaGroupeScolaireQueryRepository } from '@infrastructure/persistence/prisma/PrismaGroupeScolaireQueryRepository';
import { InviterGroupeScolaireUseCase } from '@application/schoolGroup/InviterGroupeScolaireUseCase';
import { CompleterOnboardingGroupeUseCase } from '@application/schoolGroup/CompleterOnboardingGroupeUseCase';
import { ApprouverGroupeScolaireUseCase } from '@application/schoolGroup/ApprouverGroupeScolaireUseCase';
import { AjouterCompartimentGroupeUseCase } from '@application/schoolGroup/AjouterCompartimentGroupeUseCase';
import { BasculerPortailGroupeUseCase } from '@application/schoolGroup/BasculerPortailGroupeUseCase';
import { MasterSchoolGroupController } from '@infrastructure/http/controllers/MasterSchoolGroupController';
import { creerMasterSchoolGroupsRoutes } from '@infrastructure/http/routes/masterSchoolGroups.routes';
import { GroupOnboardingController } from '@infrastructure/http/controllers/GroupOnboardingController';
import {
  creerGroupOnboardingRoutes,
  creerUnifiedSchoolGroupOnboardingRoutes,
} from '@infrastructure/http/routes/groupOnboarding.routes';
import { PrismaInvitationRepository } from '@infrastructure/persistence/prisma/PrismaInvitationRepository';
import type { EmailService } from '@domain/ports/services/EmailService';
import { PrismaStaffProfileRepository } from '@infrastructure/persistence/prisma/PrismaStaffProfileRepository';
import { politiqueEnvoiSortantPlateforme } from '@infrastructure/services/outbound/OutboundMessagingPolicy';
import { DesignerAPUseCase } from '@application/user/DesignerAPUseCase';
import { ActivityLogAdapter } from '@infrastructure/services/audit/ActivityLogAdapter';
import { AIActionAuditAdapter } from '@infrastructure/services/ai/AIActionAuditAdapter';
import { MfaServiceAdapter } from '@infrastructure/services/auth/MfaServiceAdapter';
import { LoginMasterUseCase } from '@application/masterAdmin/LoginMasterUseCase';
import { VerifyMfaUseCase } from '@application/masterAdmin/VerifyMfaUseCase';
import { LoginGroupOwnerUseCase } from '@application/schoolGroup/LoginGroupOwnerUseCase';
import { VerifyGroupOwnerMfaUseCase } from '@application/schoolGroup/VerifyGroupOwnerMfaUseCase';
import { ObtenirKpisGroupeUseCase } from '@application/schoolGroup/ObtenirKpisGroupeUseCase';
import { ListerEcolesGroupeUseCase } from '@application/schoolGroup/ListerEcolesGroupeUseCase';
import { ObtenirDetailEcoleGroupeUseCase } from '@application/schoolGroup/ObtenirDetailEcoleGroupeUseCase';
import { CreerDemandeTransfertGroupeUseCase } from '@application/schoolGroup/CreerDemandeTransfertGroupeUseCase';
import { ListerDemandesTransfertGroupeUseCase } from '@application/schoolGroup/ListerDemandesTransfertGroupeUseCase';
import { RechercherPersonneEcoleGroupeUseCase } from '@application/schoolGroup/RechercherPersonneEcoleGroupeUseCase';
import { ListerDemandesTransfertEntrantesUseCase } from '@application/schoolGroup/ListerDemandesTransfertEntrantesUseCase';
import { AccepterTransfertEleveUseCase } from '@application/schoolGroup/AccepterTransfertEleveUseCase';
import { AccepterTransfertEnseignantUseCase } from '@application/schoolGroup/AccepterTransfertEnseignantUseCase';
import { RejeterTransfertGroupeUseCase } from '@application/schoolGroup/RejeterTransfertGroupeUseCase';
import { LoginEmailOtpUseCase } from '@application/user/LoginEmailOtpUseCase';
import { VerifierMfaConnexionUseCase } from '@application/user/VerifierMfaConnexionUseCase';
import { MfaUseCase } from '@application/user/MfaUseCase';
import { sendTransactionalEmail } from '../../services/email/EmailService';
import { resolveMasterLoginUrl } from '../EnvAppConfig';
import { PlatformSettingsController } from '@infrastructure/http/controllers/PlatformSettingsController';
import { creerPlatformSettingsRoutes, creerPublicPlatformSettingsRoutes } from '@infrastructure/http/routes/platformSettings.routes';
import { GetPlatformSettingsUseCase } from '@application/masterAdmin/GetPlatformSettingsUseCase';
import { UpdatePlatformSettingsUseCase } from '@application/masterAdmin/UpdatePlatformSettingsUseCase';
import { ListerMessagesSupprimesUseCase } from '@application/masterAdmin/ListerMessagesSupprimesUseCase';
import { PrismaPlatformSettingsRepository } from '@infrastructure/persistence/prisma/PrismaPlatformSettingsRepository';
import { PrismaSuppressedOutboundMessageRepository } from '@infrastructure/persistence/prisma/PrismaSuppressedOutboundMessageRepository';
import { platformSettingsCachePartagee } from '@infrastructure/cache/PlatformSettingsCache';
import { PlatformSettingsAuditAdapter } from '@infrastructure/services/audit/PlatformSettingsAuditAdapter';
import { PrismaMasterTeamRepository } from '@infrastructure/persistence/prisma/PrismaMasterTeamRepository';
import {
  ListerEquipeMasterUseCase,
  CreerMembreEquipeMasterUseCase,
  ModifierMembreEquipeMasterUseCase,
  ReinitialiserMotDePasseMembreMasterUseCase,
  SupprimerMembreEquipeMasterUseCase,
} from '@application/masterAdmin/team/GererEquipeMasterUseCases';
import { MasterTeamController } from '@infrastructure/http/controllers/MasterTeamController';
import { creerMasterTeamRoutes } from '@infrastructure/http/routes/masterTeam.routes';

type Container = ReturnType<typeof creerContainer>;

export function registerUser(app: Application, _prisma: typeof prisma = prisma, container: Container = creerContainer() as Container): void {
  registerUserRoutes(app, _prisma, container);
}

export function registerUserRoutes(app: Application, prismaParam: typeof prisma = prisma, container: Container = creerContainer() as Container): void {
  const p = prismaParam ?? prisma;
  const c = container;

  const designerAPUseCase = new DesignerAPUseCase(new PrismaStaffProfileRepository(p), new ActivityLogAdapter());

  const userRepository = new PrismaUserRepository(p);
  const loginEmailOtpUseCase = new LoginEmailOtpUseCase(
    userRepository,
    async ({ recipientEmail, otp }: { recipientEmail: string; otp: string }) => {
      const result = await sendTransactionalEmail({
        recipientEmail,
        subject: 'ZekoulABia — Code de vérification connexion',
        html: `<p>Votre code de vérification est : <strong>${otp}</strong></p><p>Ce code expire dans 10 minutes.</p>`,
        template: 'user-login-otp',
        eventType: 'user_login_otp',
      });
      if (result.status === 'failed') {
        throw new Error(result.error || "Échec d'envoi de l'email");
      }
    },
    async ({ recipientPhone, otp }: { recipientPhone: string; otp: string }) => {
      const { sendSMS } = await import('../../services/sms/SmsService.ts');
      const result = await sendSMS(
        recipientPhone,
        `ZekoulABia : Votre code de vérification est ${otp}. Valide 10 minutes. Ne le partagez pas.`
      );
      if (!result.success) {
        throw new Error(result.error || "Échec d'envoi du SMS");
      }
    },
  );
  const verifierMfaConnexionUseCase = new VerifierMfaConnexionUseCase(userRepository);
  const mfaService = new MfaServiceAdapter();
  const mfaUseCase = new MfaUseCase(userRepository, mfaService);
  const classeRepositoryForUser = new PrismaClasseRepository(p);
  const enrollmentRepositoryForUser = new PrismaEnrollmentRepository(p);
  const auditForUser = new AIActionAuditAdapter(p);

  const userController = new UserController(
    c.user.connecter,
    c.user.inscrire,
    c.user.rafraichir,
    c.user.deconnecter,
    c.user.modifier,
    c.user.supprimer,
    c.user.transferer,
    c.user.tokenService,
    c.user.schoolRepository,
    designerAPUseCase,
    c.user.importer,
    loginEmailOtpUseCase,
    c.user.importUtilisateursRepository,
    verifierMfaConnexionUseCase,
    auditForUser,
    userRepository,
    mfaUseCase,
    politiqueEnvoiSortantPlateforme,
    classeRepositoryForUser,
    enrollmentRepositoryForUser,
    c.activityLog,
  );

  const masterAdminHexController = new MasterAdminHexController(
    c.masterAdmin.inviter,
    c.masterAdmin.suspendre,
    c.masterAdmin.reactiver,
    c.masterAdmin.rejeter,
    c.masterAdmin.changerPlan,
    c.masterAdmin.queryRepository,
    c.masterAdmin.supprimerEcole,
    c.masterAdmin.renvoyerInvitation,
    c.masterAdmin.changerStatut,
    c.masterAdmin.synchroniserMatieres,
    c.masterAdmin.reinitialiserMfa,
    c.events.publisher,
    c.fileStorage,
  );

  app.use('/api/v2/users', creerUserRoutes(userController));

  const masterUserAuthRepository = new PrismaMasterUserAuthRepository(p);
  const loginMasterUseCase = new LoginMasterUseCase(
    masterUserAuthRepository,
    async ({ recipientEmail, otp }: { recipientEmail: string; otp: string }) => {
      const result = await sendTransactionalEmail({
        recipientEmail,
        subject: 'ZekoulABia — Code de vérification connexion administrateur',
        html: `<p>Votre code de vérification est : <strong>${otp}</strong></p><p>Ce code expire dans 10 minutes.</p>`,
        template: 'master-login-otp',
        eventType: 'master_login_otp',
      });
      if (result.status === 'failed') {
        throw new Error(result.error || "Échec d'envoi de l'email");
      }
    },
  );
  const verifyMfaUseCase = new VerifyMfaUseCase(masterUserAuthRepository);
  const masterAuthController = new MasterAuthController(loginMasterUseCase, verifyMfaUseCase, masterUserAuthRepository);
  app.use('/api/v2/master/auth', creerMasterAuthRoutes(masterAuthController));

  const masterTeamRepository = new PrismaMasterTeamRepository(p);
  const envoyerEmailMembreMaster = async ({
    recipientEmail,
    recipientName,
    role,
    temporaryPassword,
    isReset,
  }: {
    recipientEmail: string;
    recipientName: string;
    role: string;
    temporaryPassword: string;
    isReset?: boolean;
  }) => {
    const loginUrl = resolveMasterLoginUrl();
    const subject = isReset
      ? 'ZekoulABia Master — Réinitialisation de votre mot de passe temporaire'
      : 'ZekoulABia Master — Invitation à rejoindre le Hub de Contrôle';
    const html = `
      <div style="font-family: sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #DDD7C7; border-radius: 12px; overflow: hidden; background: #F6F3EC; color: #142419;">
        <div style="background: #1A2D1F; border-bottom: 3px solid #059669; padding: 18px 24px;">
          <div style="font-size: 20px; font-weight: 800; color: #F6F3EC; letter-spacing: -0.01em;">Zekoul<span style="color: #34D399;">ABia</span> <span style="font-size: 12px; font-weight: 600; color: #F4C475; margin-left: 6px;">Master</span></div>
        </div>
        <div style="padding: 24px;">
          <h2 style="margin-top: 0; color: #1A2D1F;">${isReset ? 'Nouveau mot de passe temporaire Master' : 'Bienvenue dans l’équipe Master ZekoulABia'}</h2>
          <p>Bonjour <strong>${recipientName}</strong>,</p>
          <p>${
            isReset
              ? 'Votre mot de passe d’accès au Hub de Contrôle Master ZekoulABia a été réinitialisé par le Super Administrateur.'
              : `Un compte opérateur Master (rôle : <strong>${role}</strong>) vient d’être créé pour vous sur ZekoulABia.`
          }</p>
          <div style="background: #FFFFFF; border: 1px solid #DDD7C7; border-radius: 8px; padding: 16px; margin: 16px 0;">
            <p style="margin: 0 0 8px 0;"><strong>Identifiant (Email) :</strong> ${recipientEmail}</p>
            <p style="margin: 0;"><strong>Mot de passe temporaire :</strong> <code style="font-size: 15px; font-weight: bold; background: #ECE7DA; color: #142419; padding: 3px 8px; border-radius: 4px;">${temporaryPassword}</code></p>
          </div>
          <p style="margin: 20px 0;">
            <a href="${loginUrl}" style="display: inline-block; background: #059669; color: #FFFFFF; text-decoration: none; font-weight: bold; padding: 11px 20px; border-radius: 8px;">Se connecter au portail Master</a>
          </p>
          <p style="font-size: 12px; color: #4A5F51;">Lien direct : <a href="${loginUrl}" style="color: #059669;">${loginUrl}</a><br/>Lors de votre connexion, un code de sécurité (OTP) vous sera envoyé sur cette adresse email.</p>
        </div>
      </div>
    `;
    const result = await sendTransactionalEmail({
      recipientEmail,
      subject,
      html,
      template: isReset ? 'master-team-password-reset' : 'master-team-invite',
      eventType: isReset ? 'master_team_password_reset' : 'master_team_invite',
    });
    return { sent: result.status === 'sent', error: result.error };
  };

  const masterTeamController = new MasterTeamController(
    new ListerEquipeMasterUseCase(masterTeamRepository),
    new CreerMembreEquipeMasterUseCase(masterTeamRepository, envoyerEmailMembreMaster),
    new ModifierMembreEquipeMasterUseCase(masterTeamRepository),
    new ReinitialiserMotDePasseMembreMasterUseCase(masterTeamRepository, envoyerEmailMembreMaster),
    new SupprimerMembreEquipeMasterUseCase(masterTeamRepository),
  );
  app.use('/api/v2/master/team', creerMasterTeamRoutes(masterTeamController));

  app.use('/api/v2/master', creerMasterAdminHexRoutes(masterAdminHexController));

  const platformSettingsRepository = new PrismaPlatformSettingsRepository(p);
  const platformSettingsCache = platformSettingsCachePartagee;
  const platformSettingsController = new PlatformSettingsController(
    new GetPlatformSettingsUseCase(platformSettingsRepository, platformSettingsCache),
    new UpdatePlatformSettingsUseCase(
      platformSettingsRepository,
      platformSettingsCache,
      new PlatformSettingsAuditAdapter(p),
    ),
    new ListerMessagesSupprimesUseCase(new PrismaSuppressedOutboundMessageRepository(p)),
    c.masterAdmin.queryRepository,
  );
  app.use('/api/v2/master/platform-settings', creerPlatformSettingsRoutes(platformSettingsController));
  app.use('/api/v2/platform-settings/public', creerPublicPlatformSettingsRoutes(platformSettingsController));

  const masterReferentielsController = new MasterReferentielsController(new PrismaMasterReferentielsRepository(p));
  const officialProgressionImportRepo = new PrismaOfficialProgressionImportRepository(p);
  const importerProgressionsUseCase = new ImporterProgressionsOfficiellesUseCase(officialProgressionImportRepo);
  const masterProgressionsImportController = new MasterProgressionsImportController(importerProgressionsUseCase);
  app.use(
    '/api/v2/master/referentiels',
    creerMasterReferentielsRoutes(masterReferentielsController, masterProgressionsImportController),
  );

  // V0.4 — Publication de versions + ré-application en masse (master-admin)
  const templateVersionRepo = new PrismaSchoolTemplateVersionRepository(prisma);
  const schoolSettingsRepoMaster = new PrismaSchoolSettingsRepository(prisma);
  const templateReapplicationQueryRepo = new PrismaTemplateReapplicationQueryRepository(prisma);
  const publierVersionUseCase = new PublierVersionTemplateUseCase(templateVersionRepo);
  const proposerToutesUseCase = new ProposerReapplicationToutesEcolesUseCase(
    templateReapplicationQueryRepo, schoolSettingsRepoMaster, templateVersionRepo,
  );
  const appliquerToutesUseCase = new AppliquerReapplicationToutesEcolesUseCase(
    templateReapplicationQueryRepo, templateVersionRepo, c.schoolSettings.appliquerReapplication,
  );
  const schoolTemplateAdminController = new SchoolTemplateAdminController(
    publierVersionUseCase, templateVersionRepo, proposerToutesUseCase, appliquerToutesUseCase,
  );
  app.use('/api/v2/master', creerSchoolTemplateAdminRoutes(schoolTemplateAdminController));

  const schoolGroupOwnerAuthRepository = new PrismaSchoolGroupOwnerAuthRepository(p);
  const schoolGroupOnboardingRepository = new PrismaSchoolGroupOnboardingRepository(p);
  const groupTransferRepository = new PrismaGroupTransferRepository(p);
  const groupeScolaireQueryRepository = new PrismaGroupeScolaireQueryRepository(p);

  const groupEmailService: Pick<EmailService, 'envoyer'> = {
    envoyer: async (cmd) => {
      await sendTransactionalEmail({
        recipientEmail: cmd.destinataire,
        subject: cmd.sujet,
        html: cmd.contenuHtml,
        template: 'school_group_onboarding',
        eventType: 'school_invite',
      });
    },
  };

  const basculerPortailGroupeUseCase = new BasculerPortailGroupeUseCase(schoolGroupOnboardingRepository);
  const inviterGroupeUseCase = new InviterGroupeScolaireUseCase(
    schoolGroupOnboardingRepository,
    groupEmailService,
    politiqueEnvoiSortantPlateforme,
  );
  const approuverGroupeUseCase = new ApprouverGroupeScolaireUseCase(
    schoolGroupOnboardingRepository,
    groupEmailService,
    politiqueEnvoiSortantPlateforme,
  );
  const completerOnboardingGroupeUseCase = new CompleterOnboardingGroupeUseCase(
    schoolGroupOnboardingRepository,
    (plain: string) => bcrypt.hash(plain, 10),
    groupEmailService,
    new PrismaInvitationRepository(p),
  );
  const ajouterCompartimentUseCase = new AjouterCompartimentGroupeUseCase(
    schoolGroupOnboardingRepository,
    groupEmailService,
    politiqueEnvoiSortantPlateforme,
  );

  const masterSchoolGroupController = new MasterSchoolGroupController(
    schoolGroupOnboardingRepository,
    inviterGroupeUseCase,
    approuverGroupeUseCase,
  );
  app.use('/api/v2/master/school-groups', creerMasterSchoolGroupsRoutes(masterSchoolGroupController));

  const groupOnboardingController = new GroupOnboardingController(completerOnboardingGroupeUseCase);
  app.use('/api/v2/group/onboarding', creerGroupOnboardingRoutes(groupOnboardingController));
  app.use('/api/v2/onboarding', creerUnifiedSchoolGroupOnboardingRoutes(groupOnboardingController));

  const loginGroupOwnerUseCase = new LoginGroupOwnerUseCase(
    schoolGroupOwnerAuthRepository,
    async ({ recipientEmail, otp }: { recipientEmail: string; otp: string }) => {
      const result = await sendTransactionalEmail({
        recipientEmail,
        subject: 'ZekoulABia — Code de vérification connexion (Groupe Scolaire)',
        html: `<p>Votre code de vérification est : <strong>${otp}</strong></p><p>Ce code expire dans 10 minutes.</p>`,
        template: 'group-owner-login-otp',
        eventType: 'group_login_otp',
      });
      if (result.status === 'failed') {
        throw new Error(result.error || "Échec d'envoi de l'email");
      }
    },
  );
  const verifyGroupOwnerMfaUseCase = new VerifyGroupOwnerMfaUseCase(schoolGroupOwnerAuthRepository);
  const groupAuthController = new GroupAuthController(
    loginGroupOwnerUseCase,
    verifyGroupOwnerMfaUseCase,
    schoolGroupOwnerAuthRepository,
    basculerPortailGroupeUseCase,
    c.user.tokenService,
  );
  app.use('/api/v2/group/auth', creerGroupAuthRoutes(groupAuthController));

  const groupDashboardController = new GroupDashboardController(
    new ObtenirKpisGroupeUseCase(groupeScolaireQueryRepository),
    new ListerEcolesGroupeUseCase(groupeScolaireQueryRepository),
    new ObtenirDetailEcoleGroupeUseCase(groupeScolaireQueryRepository),
    schoolGroupOnboardingRepository,
    ajouterCompartimentUseCase,
  );
  app.use('/api/v2/group/dashboard', creerGroupDashboardRoutes(groupDashboardController));

  const groupTransferController = new GroupTransferController(
    new CreerDemandeTransfertGroupeUseCase(groupTransferRepository, groupeScolaireQueryRepository),
    new ListerDemandesTransfertGroupeUseCase(groupTransferRepository, groupeScolaireQueryRepository),
    new RechercherPersonneEcoleGroupeUseCase(groupeScolaireQueryRepository),
  );
  app.use('/api/v2/group/transfers', creerGroupTransferRoutes(groupTransferController));

  const adminGroupTransferController = new AdminGroupTransferController(
    groupTransferRepository,
    groupeScolaireQueryRepository,
    new ListerDemandesTransfertEntrantesUseCase(groupTransferRepository, groupeScolaireQueryRepository),
    new AccepterTransfertEleveUseCase(groupTransferRepository, groupeScolaireQueryRepository, c.eleveOnboarding.creerSquelette),
    new AccepterTransfertEnseignantUseCase(groupTransferRepository, groupeScolaireQueryRepository, c.user.inscrire),
    new RejeterTransfertGroupeUseCase(groupTransferRepository),
  );
  app.use('/api/v2/group-transfers', creerAdminGroupTransferRoutes(adminGroupTransferController));
}
