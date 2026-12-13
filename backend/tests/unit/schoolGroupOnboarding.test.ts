import { describe, expect, it } from 'bun:test';
import type {
  CompartmentInput,
  CompartmentSummary,
  DelegatedInviteDispatch,
  GroupInviteRecord,
  LinkedGroupOwnerForAdmin,
  ManagedSchoolForSwitcher,
  MasterSchoolGroupSummary,
  SchoolGroupOnboardingRepository,
} from '@domain/ports/repositories/SchoolGroupOnboardingRepository';
import type { EmailService } from '@domain/ports/services/EmailService';
import { InviterGroupeScolaireUseCase } from '@application/schoolGroup/InviterGroupeScolaireUseCase';
import { CompleterOnboardingGroupeUseCase } from '@application/schoolGroup/CompleterOnboardingGroupeUseCase';
import { ApprouverGroupeScolaireUseCase } from '@application/schoolGroup/ApprouverGroupeScolaireUseCase';
import { AjouterCompartimentGroupeUseCase } from '@application/schoolGroup/AjouterCompartimentGroupeUseCase';
import { BasculerPortailGroupeUseCase } from '@application/schoolGroup/BasculerPortailGroupeUseCase';

class InMemoryGroupOnboardingRepo implements SchoolGroupOnboardingRepository {
  invites: GroupInviteRecord[] = [];
  owners = new Map<string, { id: string; email: string; name: string; isActive: boolean }>();
  groups = new Map<
    string,
    {
      id: string;
      name: string;
      ownerId: string;
      status: string;
      planTier: string;
      createdAt: Date;
      approvedAt: Date | null;
    }
  >();
  schools = new Map<
    string,
    {
      id: string;
      groupId: string;
      name: string;
      subdomain: string;
      status: string;
      subsystem: string;
      educationType: string;
      type: string;
      governanceMode: 'SELF_ADMIN' | 'DELEGATED';
      linkedOwnerId: string | null;
      adminUserId: string | null;
      adminEmail: string | null;
      adminName: string | null;
      pendingInviteToken: string | null;
      pendingInviteEmail: string | null;
    }
  >();

  async creerInvitationGroupe(cmd: {
    groupName: string;
    ownerName: string;
    email: string;
    planTier: string;
    token: string;
    expiresAt: Date;
    invitedByMasterId: string;
    notes?: string | null;
  }): Promise<GroupInviteRecord> {
    const rec: GroupInviteRecord = {
      id: `ginv-${this.invites.length + 1}`,
      groupId: null,
      groupName: cmd.groupName,
      ownerName: cmd.ownerName,
      email: cmd.email,
      planTier: cmd.planTier,
      token: cmd.token,
      status: 'PENDING',
      expiresAt: cmd.expiresAt,
      invitedByMasterId: cmd.invitedByMasterId,
      notes: cmd.notes ?? null,
      createdAt: new Date(),
    };
    this.invites.push(rec);
    return rec;
  }

  async trouverInvitationParToken(token: string): Promise<GroupInviteRecord | null> {
    return this.invites.find((i) => i.token === token) ?? null;
  }

  async marquerInvitationExpiree(token: string): Promise<void> {
    const inv = this.invites.find((i) => i.token === token);
    if (inv) inv.status = 'EXPIRED';
  }

  async ownerEmailExiste(email: string): Promise<boolean> {
    return [...this.owners.values()].some((o) => o.email === email.toLowerCase());
  }

  async completerOnboardingGroupe(cmd: {
    token: string;
    groupName: string;
    ownerName: string;
    ownerEmail: string;
    passwordHash: string;
    planTier: string;
    invitedByMasterId: string | null;
    compartments: CompartmentInput[];
  }) {
    const ownerId = `owner-${this.owners.size + 1}`;
    this.owners.set(ownerId, { id: ownerId, email: cmd.ownerEmail, name: cmd.ownerName, isActive: true });

    const groupId = `group-${this.groups.size + 1}`;
    this.groups.set(groupId, {
      id: groupId,
      name: cmd.groupName,
      ownerId,
      status: 'PENDING_APPROVAL',
      planTier: cmd.planTier,
      createdAt: new Date(),
      approvedAt: null,
    });

    const inv = this.invites.find((i) => i.token === cmd.token);
    if (inv) {
      inv.status = 'USED';
      inv.groupId = groupId;
    }

    cmd.compartments.forEach((c, idx) => {
      const schoolId = `school-${this.schools.size + 1}`;
      const isSelf = c.governanceMode === 'SELF_ADMIN';
      this.schools.set(schoolId, {
        id: schoolId,
        groupId,
        name: c.name,
        subdomain: `sub-${idx + 1}`,
        status: 'PENDING',
        subsystem: c.subsystem,
        educationType: c.educationType,
        type: c.schoolType,
        governanceMode: c.governanceMode,
        linkedOwnerId: isSelf ? ownerId : null,
        adminUserId: isSelf ? `user-admin-${schoolId}` : null,
        adminEmail: isSelf ? cmd.ownerEmail : (c.delegatedAdminEmail ?? null),
        adminName: isSelf ? cmd.ownerName : (c.delegatedAdminName ?? null),
        pendingInviteToken: isSelf ? null : `sinv-tok-${schoolId}`,
        pendingInviteEmail: isSelf ? null : (c.delegatedAdminEmail ?? null),
      });
    });

    return { groupId, ownerId, createdCompartmentsCount: cmd.compartments.length };
  }

  async completerOnboardingGroupeDepuisSchoolInvite(cmd: {
    token: string;
    placeholderSchoolId: string;
    groupName: string;
    ownerName: string;
    ownerEmail: string;
    passwordHash: string;
    planTier: string;
    invitedByMasterId: string | null;
    compartments: CompartmentInput[];
  }) {
    return this.completerOnboardingGroupe(cmd);
  }

  async listerGroupesPourMaster(): Promise<{
    groups: MasterSchoolGroupSummary[];
    pendingInvites: GroupInviteRecord[];
  }> {
    return { groups: [], pendingInvites: this.invites.filter((i) => i.status === 'PENDING') };
  }

  async approuverGroupeEtCompartiments(cmd: { groupId: string; masterAdminId: string }) {
    const group = this.groups.get(cmd.groupId);
    if (!group) throw new Error('Groupe scolaire introuvable.');
    if (group.status === 'ACTIVE') throw new Error('Ce groupe scolaire est déjà approuvé.');
    const owner = this.owners.get(group.ownerId)!;

    group.status = 'ACTIVE';
    group.approvedAt = new Date();

    let approvedSelfAdminSchools = 0;
    const delegatedInvites: DelegatedInviteDispatch[] = [];
    for (const s of this.schools.values()) {
      if (s.groupId !== group.id) continue;
      if (s.governanceMode === 'SELF_ADMIN') {
        s.status = 'APPROVED';
        approvedSelfAdminSchools += 1;
      } else if (s.pendingInviteToken && s.pendingInviteEmail) {
        delegatedInvites.push({
          schoolId: s.id,
          schoolName: s.name,
          token: s.pendingInviteToken,
          email: s.pendingInviteEmail,
          directorName: s.adminName ?? 'Directeur',
        });
      }
    }

    return {
      groupId: group.id,
      groupName: group.name,
      ownerEmail: owner.email,
      ownerName: owner.name,
      approvedSelfAdminSchools,
      delegatedInvites,
    };
  }

  async changerStatutGroupe(groupId: string, status: 'ACTIVE' | 'SUSPENDED'): Promise<void> {
    const g = this.groups.get(groupId);
    if (!g) throw new Error('Groupe scolaire introuvable.');
    g.status = status;
  }

  async ajouterCompartimentAuGroupe(cmd: { groupId: string; ownerId: string; compartment: CompartmentInput }) {
    const g = this.groups.get(cmd.groupId);
    if (!g || g.ownerId !== cmd.ownerId) throw new Error('Accès refusé à ce groupe scolaire.');
    if (g.status !== 'ACTIVE') throw new Error("Votre groupe doit être approuvé avant d'ajouter de nouveaux compartiments.");
    const owner = this.owners.get(cmd.ownerId)!;
    const schoolId = `school-${this.schools.size + 1}`;
    const isSelf = cmd.compartment.governanceMode === 'SELF_ADMIN';
    const token = isSelf ? null : `sinv-tok-${schoolId}`;

    this.schools.set(schoolId, {
      id: schoolId,
      groupId: g.id,
      name: cmd.compartment.name,
      subdomain: `sub-${schoolId}`,
      status: isSelf ? 'APPROVED' : 'PENDING',
      subsystem: cmd.compartment.subsystem,
      educationType: cmd.compartment.educationType,
      type: cmd.compartment.schoolType,
      governanceMode: cmd.compartment.governanceMode,
      linkedOwnerId: isSelf ? owner.id : null,
      adminUserId: isSelf ? `user-admin-${schoolId}` : null,
      adminEmail: isSelf ? owner.email : (cmd.compartment.delegatedAdminEmail ?? null),
      adminName: isSelf ? owner.name : (cmd.compartment.delegatedAdminName ?? null),
      pendingInviteToken: token,
      pendingInviteEmail: isSelf ? null : (cmd.compartment.delegatedAdminEmail ?? null),
    });

    return {
      schoolId,
      schoolName: cmd.compartment.name,
      status: isSelf ? 'APPROVED' : 'PENDING',
      governanceMode: cmd.compartment.governanceMode,
      ...(token
        ? {
            delegatedInvite: {
              schoolId,
              schoolName: cmd.compartment.name,
              token,
              email: cmd.compartment.delegatedAdminEmail!,
              directorName: cmd.compartment.delegatedAdminName ?? 'Directeur',
            },
          }
        : {}),
    };
  }

  async listerCompartimentsDuGroupe(groupId: string, ownerId: string): Promise<{
    groupName: string;
    groupStatus: string;
    compartments: CompartmentSummary[];
  } | null> {
    const g = this.groups.get(groupId);
    if (!g || g.ownerId !== ownerId) return null;
    return {
      groupName: g.name,
      groupStatus: g.status,
      compartments: [...this.schools.values()]
        .filter((s) => s.groupId === groupId)
        .map((s) => ({
          schoolId: s.id,
          name: s.name,
          subdomain: s.subdomain,
          status: s.status,
          subsystem: s.subsystem,
          educationType: s.educationType,
          type: s.type,
          city: null,
          region: null,
          governanceMode: s.governanceMode,
          adminEmail: s.adminEmail,
          adminName: s.adminName,
          pendingInviteToken: s.pendingInviteToken,
          pendingInviteEmail: s.pendingInviteEmail,
        })),
    };
  }

  async trouverCompartimentsGeresParOwner(ownerId: string): Promise<ManagedSchoolForSwitcher[]> {
    return [...this.schools.values()]
      .filter((s) => s.linkedOwnerId === ownerId && s.adminUserId)
      .map((s) => ({
        schoolId: s.id,
        schoolName: s.name,
        subdomain: s.subdomain,
        status: s.status,
        userId: s.adminUserId!,
        nomComplet: s.adminName ?? 'Fondateur',
      }));
  }

  async trouverAdminLiePourBascule(ownerId: string, schoolId: string): Promise<ManagedSchoolForSwitcher | null> {
    const list = await this.trouverCompartimentsGeresParOwner(ownerId);
    return list.find((s) => s.schoolId === schoolId) ?? null;
  }

  async trouverGroupOwnerPourAdminUser(userId: string): Promise<LinkedGroupOwnerForAdmin | null> {
    const s = [...this.schools.values()].find((sc) => sc.adminUserId === userId && sc.linkedOwnerId);
    if (!s || !s.linkedOwnerId) return null;
    const owner = this.owners.get(s.linkedOwnerId);
    const group = this.groups.get(s.groupId);
    if (!owner || !group) return null;
    return {
      ownerId: owner.id,
      ownerEmail: owner.email,
      ownerName: owner.name,
      groupId: group.id,
      groupName: group.name,
      groupStatus: group.status,
      managedSchools: await this.trouverCompartimentsGeresParOwner(owner.id),
    };
  }
}

describe('Onboarding & Gouvernance Groupes Scolaires', () => {
  it('couvre le cycle complet : invitation, onboarding A/B, approbation unique, ajout compartiment et bascule de portail', async () => {
    const repo = new InMemoryGroupOnboardingRepo();
    const sentEmails: { destinataire: string; sujet: string }[] = [];
    const emailService: Pick<EmailService, 'envoyer'> = {
      envoyer: async (cmd) => {
        sentEmails.push({ destinataire: cmd.destinataire, sujet: cmd.sujet });
      },
    };
    const modeTestOff = { estActive: async () => false };

    // 1. Master Admin invite un groupe scolaire
    const inviter = new InviterGroupeScolaireUseCase(repo, emailService, modeTestOff);
    const inv = await inviter.execute({
      groupName: 'Groupe Scolaire Les Étoiles',
      ownerName: 'Paul Mbarga',
      email: 'fondateur@etoiles.cm',
      masterAdminId: 'master-1',
    });
    expect(inv.token).toBeTruthy();
    expect(inv.activationUrl).toContain(`/group/onboarding/${inv.token}`);

    // 2. Fondateur complète l'onboarding avec 1 compartiment Option A (auto-admin) + 1 Option B (délégué)
    const completer = new CompleterOnboardingGroupeUseCase(repo, async (p) => `hash:${p}`, emailService);
    const done = await completer.execute({
      token: inv.token,
      groupName: 'Groupe Scolaire Les Étoiles',
      ownerName: 'Paul Mbarga',
      password: 'Password!2026',
      compartments: [
        {
          name: 'École Primaire Les Étoiles',
          subsystem: 'FRANCOPHONE',
          educationType: 'GENERAL',
          schoolType: 'PRIMARY',
          governanceMode: 'SELF_ADMIN',
        },
        {
          name: 'Collège Bilingue Les Étoiles',
          subsystem: 'BILINGUAL',
          educationType: 'GENERAL',
          schoolType: 'SECONDARY',
          governanceMode: 'DELEGATED',
          delegatedAdminName: 'Claire Ndi',
          delegatedAdminEmail: 'claire.ndi@etoiles.cm',
        },
      ],
    });
    expect(done.createdCompartmentsCount).toBe(2);

    // 3. Approbation unique au niveau du Groupe par Master Admin
    const approuver = new ApprouverGroupeScolaireUseCase(repo, emailService, modeTestOff);
    const approved = await approuver.execute(done.groupId, 'master-1');
    expect(approved.approvedSelfAdminSchools).toBe(1);
    expect(approved.delegatedInvitesSent).toBe(1);
    expect(approved.delegatedActivationLinks?.[0]?.email).toBe('claire.ndi@etoiles.cm');

    // Idempotence : relancer l'approbation renvoie une erreur explicite
    await expect(approuver.execute(done.groupId, 'master-1')).rejects.toThrow('déjà approuvé');

    // 4. Bascule de portail Fondateur <-> Admin (Option A autorisé, Option B refusé)
    const bascule = new BasculerPortailGroupeUseCase(repo);
    const managed = await bascule.listerCompartimentsGeres(done.ownerId);
    expect(managed).toHaveLength(1);
    expect(managed[0].schoolName).toBe('École Primaire Les Étoiles');

    const toSchool = await bascule.preparerBasculeVersEcole(done.ownerId, managed[0].schoolId);
    expect(toSchool.redirectTo).toBe('/admin/configuration');

    // Compartiment délégué (Option B) strictement refusé à la bascule
    const delegatedSchool = [...repo.schools.values()].find((s) => s.governanceMode === 'DELEGATED')!;
    await expect(bascule.preparerBasculeVersEcole(done.ownerId, delegatedSchool.id)).rejects.toThrow('Accès refusé');

    // Retour Admin -> Groupe vérifié
    const toGroup = await bascule.preparerBasculeVersGroupe(toSchool.userId);
    expect(toGroup.ownerId).toBe(done.ownerId);
    expect(toGroup.redirectTo).toBe('/group/dashboard');

    // Admin non lié -> refusé
    await expect(bascule.preparerBasculeVersGroupe('unknown-user')).rejects.toThrow('Accès refusé');

    // 5. Ajout ultérieur d'un 3e compartiment (Technique) depuis /group/dashboard
    const ajouter = new AjouterCompartimentGroupeUseCase(repo, emailService, modeTestOff);
    const added = await ajouter.execute({
      groupId: done.groupId,
      ownerId: done.ownerId,
      compartment: {
        name: 'Lycée Technique Les Étoiles',
        subsystem: 'FRANCOPHONE',
        educationType: 'TECHNICAL',
        schoolType: 'TECHNICAL',
        governanceMode: 'DELEGATED',
        delegatedAdminName: 'Marc Fotso',
        delegatedAdminEmail: 'marc.fotso@etoiles.cm',
      },
    });
    expect(added.governanceMode).toBe('DELEGATED');
    expect(added.delegatedActivationUrl).toContain('/onboarding/');
  });

  it('refuse un compartiment délégué sans email de directeur valide', async () => {
    const repo = new InMemoryGroupOnboardingRepo();
    const emailService: Pick<EmailService, 'envoyer'> = { envoyer: async () => {} };
    const inviter = new InviterGroupeScolaireUseCase(repo, emailService);
    const inv = await inviter.execute({
      groupName: 'Groupe Test',
      ownerName: 'Fondateur Test',
      email: 'f@test.cm',
      masterAdminId: 'm1',
    });

    const completer = new CompleterOnboardingGroupeUseCase(repo, async (p) => `hash:${p}`, emailService);
    await expect(
      completer.execute({
        token: inv.token,
        groupName: 'Groupe Test',
        ownerName: 'Fondateur Test',
        password: 'Password!2026',
        compartments: [
          {
            name: 'Collège Délégué',
            subsystem: 'FRANCOPHONE',
            educationType: 'GENERAL',
            schoolType: 'SECONDARY',
            governanceMode: 'DELEGATED',
            delegatedAdminName: 'Directeur',
            delegatedAdminEmail: '',
          },
        ],
      }),
    ).rejects.toThrow('Email du directeur requis');
  });
});

