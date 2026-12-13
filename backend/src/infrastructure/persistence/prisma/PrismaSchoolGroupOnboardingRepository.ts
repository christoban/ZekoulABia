/**
 * INFRASTRUCTURE LAYER — Adapter Prisma pour l'onboarding et la gouvernance des Groupes Scolaires.
 */
import type {
  EducationType,
  PlanType,
  PrismaClient,
  SchoolSubsystem,
  SchoolType,
} from '@prisma/client';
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
import {
  buildUniqueSubdomain,
  mapSchoolToCompartmentSummary,
  parseDirectorName,
  queryGroupsForMaster,
  queryLinkedGroupOwnerForAdmin,
  queryManagedSchoolsForOwner,
  splitFullName,
} from './helpers/schoolGroupOnboardingHelpers';

export class PrismaSchoolGroupOnboardingRepository implements SchoolGroupOnboardingRepository {
  constructor(private readonly prisma: PrismaClient) {}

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
    await this.prisma.schoolGroupInvite.updateMany({
      where: { email: cmd.email, status: 'PENDING' },
      data: { status: 'EXPIRED' },
    });

    const created = await this.prisma.schoolGroupInvite.create({
      data: {
        groupName: cmd.groupName,
        ownerName: cmd.ownerName,
        email: cmd.email,
        planTier: cmd.planTier,
        token: cmd.token,
        status: 'PENDING',
        expiresAt: cmd.expiresAt,
        invitedByMasterId: cmd.invitedByMasterId,
        notes: cmd.notes ?? null,
      },
    });

    return { ...created, status: created.status as 'PENDING' | 'USED' | 'EXPIRED' };
  }

  async trouverInvitationParToken(token: string): Promise<GroupInviteRecord | null> {
    const inv = await this.prisma.schoolGroupInvite.findUnique({ where: { token } });
    if (!inv) return null;
    return { ...inv, status: inv.status as 'PENDING' | 'USED' | 'EXPIRED' };
  }

  async marquerInvitationExpiree(token: string): Promise<void> {
    await this.prisma.schoolGroupInvite.update({
      where: { token },
      data: { status: 'EXPIRED' },
    });
  }

  async ownerEmailExiste(email: string): Promise<boolean> {
    const found = await this.prisma.schoolGroupOwner.findUnique({
      where: { email: email.toLowerCase() },
      select: { id: true },
    });
    return Boolean(found);
  }

  private async creerCompartimentsTx(
    tx: Parameters<Parameters<PrismaClient['$transaction']>[0]>[0],
    opts: {
      groupId: string;
      ownerId: string;
      ownerEmail: string;
      firstName: string;
      lastName: string;
      passwordHash: string;
      invitedByMasterId: string | null;
      placeholderSchoolId?: string;
      compartments: CompartmentInput[];
    },
  ): Promise<void> {
    const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
    for (let i = 0; i < opts.compartments.length; i++) {
      const comp = opts.compartments[i];
      const schoolData = {
        name: comp.name,
        subdomain: buildUniqueSubdomain(comp.name, i),
        type: comp.schoolType as SchoolType,
        plan: 'ETABLISSEMENT_PLUS' as PlanType,
        status: 'PENDING' as const,
        subsystem: comp.subsystem as SchoolSubsystem,
        educationType: comp.educationType as EducationType,
        city: comp.city ?? null,
        region: comp.region ?? null,
        groupId: opts.groupId,
        createdByMasterId: opts.invitedByMasterId,
      };

      const school = i === 0 && opts.placeholderSchoolId
        ? await tx.school.update({ where: { id: opts.placeholderSchoolId }, data: schoolData })
        : await tx.school.create({ data: schoolData });

      if (comp.governanceMode === 'SELF_ADMIN') {
        await tx.user.create({
          data: {
            schoolId: school.id,
            role: 'ADMIN',
            email: opts.ownerEmail,
            firstName: opts.firstName,
            lastName: opts.lastName,
            passwordHash: opts.passwordHash,
            linkedGroupOwnerId: opts.ownerId,
            isActive: true,
          },
        });
      } else {
        await tx.schoolInvite.create({
          data: {
            email: comp.delegatedAdminEmail!,
            schoolName: comp.name,
            token: crypto.randomUUID(),
            plan: 'ETABLISSEMENT_PLUS' as PlanType,
            status: 'PENDING',
            expiresAt,
            schoolId: school.id,
            invitedByMasterId: opts.invitedByMasterId,
            autoApproveOnComplete: true,
            notes: JSON.stringify({
              delegatedByGroup: true,
              directorName: comp.delegatedAdminName ?? 'Directeur',
            }),
          },
        });
      }
    }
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
  }): Promise<{ groupId: string; ownerId: string; createdCompartmentsCount: number }> {
    const { firstName, lastName } = splitFullName(cmd.ownerName);

    return this.prisma.$transaction(async (tx) => {
      const owner = await tx.schoolGroupOwner.create({
        data: { email: cmd.ownerEmail, name: cmd.ownerName, passwordHash: cmd.passwordHash, isActive: true },
      });
      const group = await tx.schoolGroup.create({
        data: {
          name: cmd.groupName,
          ownerId: owner.id,
          planTier: cmd.planTier,
          status: 'PENDING_APPROVAL',
          createdByMasterId: cmd.invitedByMasterId,
        },
      });
      await tx.schoolGroupInvite.update({ where: { token: cmd.token }, data: { status: 'USED', groupId: group.id } });
      await this.creerCompartimentsTx(tx, {
        groupId: group.id,
        ownerId: owner.id,
        ownerEmail: cmd.ownerEmail,
        firstName,
        lastName,
        passwordHash: cmd.passwordHash,
        invitedByMasterId: cmd.invitedByMasterId,
        compartments: cmd.compartments,
      });
      return { groupId: group.id, ownerId: owner.id, createdCompartmentsCount: cmd.compartments.length };
    });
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
  }): Promise<{ groupId: string; ownerId: string; createdCompartmentsCount: number }> {
    const { firstName, lastName } = splitFullName(cmd.ownerName);

    return this.prisma.$transaction(async (tx) => {
      const owner = await tx.schoolGroupOwner.create({
        data: { email: cmd.ownerEmail, name: cmd.ownerName, passwordHash: cmd.passwordHash, isActive: true },
      });
      const group = await tx.schoolGroup.create({
        data: {
          name: cmd.groupName,
          ownerId: owner.id,
          planTier: cmd.planTier,
          status: 'PENDING_APPROVAL',
          createdByMasterId: cmd.invitedByMasterId,
        },
      });
      await tx.schoolInvite.update({ where: { token: cmd.token }, data: { status: 'USED' } });
      await this.creerCompartimentsTx(tx, {
        groupId: group.id,
        ownerId: owner.id,
        ownerEmail: cmd.ownerEmail,
        firstName,
        lastName,
        passwordHash: cmd.passwordHash,
        invitedByMasterId: cmd.invitedByMasterId,
        placeholderSchoolId: cmd.placeholderSchoolId,
        compartments: cmd.compartments,
      });
      return { groupId: group.id, ownerId: owner.id, createdCompartmentsCount: cmd.compartments.length };
    });
  }

  async listerGroupesPourMaster(): Promise<{
    groups: MasterSchoolGroupSummary[];
    pendingInvites: GroupInviteRecord[];
  }> {
    return queryGroupsForMaster(this.prisma);
  }

  async approuverGroupeEtCompartiments(cmd: {
    groupId: string;
    masterAdminId: string;
  }): Promise<{
    groupId: string;
    groupName: string;
    ownerEmail: string;
    ownerName: string;
    approvedSelfAdminSchools: number;
    delegatedInvites: DelegatedInviteDispatch[];
  }> {
    return this.prisma.$transaction(async (tx) => {
      const group = await tx.schoolGroup.findUnique({
        where: { id: cmd.groupId },
        include: {
          owner: true,
          schools: {
            include: {
              users: { where: { role: 'ADMIN', deletedAt: null }, select: { id: true } },
              invites: { where: { status: 'PENDING' }, orderBy: { createdAt: 'desc' }, take: 1 },
            },
          },
        },
      });

      if (!group) throw new Error('Groupe scolaire introuvable.');
      if (group.status === 'ACTIVE') throw new Error('Ce groupe scolaire est déjà approuvé.');

      await tx.schoolGroup.update({
        where: { id: group.id },
        data: { status: 'ACTIVE', approvedAt: new Date(), approvedByMasterId: cmd.masterAdminId },
      });

      if (!group.owner.isActive) {
        await tx.schoolGroupOwner.update({ where: { id: group.ownerId }, data: { isActive: true } });
      }

      let approvedSelfAdminSchools = 0;
      const delegatedInvites: DelegatedInviteDispatch[] = [];
      const freshExpiry = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

      for (const school of group.schools) {
        const pendingInvite = school.invites[0] ?? null;
        if (school.users.length > 0 && school.status === 'PENDING') {
          await tx.school.update({ where: { id: school.id }, data: { status: 'APPROVED' } });
          approvedSelfAdminSchools += 1;
        } else if (pendingInvite) {
          await tx.schoolInvite.update({
            where: { id: pendingInvite.id },
            data: { autoApproveOnComplete: true, expiresAt: freshExpiry },
          });
          delegatedInvites.push({
            schoolId: school.id,
            schoolName: school.name,
            token: pendingInvite.token,
            email: pendingInvite.email,
            directorName: parseDirectorName(pendingInvite.notes),
          });
        }
      }

      const firstSchool = group.schools[0];
      if (firstSchool) {
        await tx.activitiesLog.create({
          data: {
            schoolId: firstSchool.id,
            action: 'GROUP_APPROVED',
            description: `Groupe scolaire "${group.name}" approuvé (${approvedSelfAdminSchools} auto-administré(s), ${delegatedInvites.length} délégué(s))`,
            metadata: {
              groupId: group.id,
              groupName: group.name,
              masterAdminId: cmd.masterAdminId,
              approvedSelfAdminSchools,
              delegatedInvitesCount: delegatedInvites.length,
            },
          },
        });
      }

      return {
        groupId: group.id,
        groupName: group.name,
        ownerEmail: group.owner.email,
        ownerName: group.owner.name,
        approvedSelfAdminSchools,
        delegatedInvites,
      };
    });
  }

  async changerStatutGroupe(groupId: string, status: 'ACTIVE' | 'SUSPENDED'): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const group = await tx.schoolGroup.findUnique({ where: { id: groupId } });
      if (!group) throw new Error('Groupe scolaire introuvable.');
      await tx.schoolGroup.update({ where: { id: groupId }, data: { status } });
      await tx.schoolGroupOwner.update({
        where: { id: group.ownerId },
        data: { isActive: status === 'ACTIVE' },
      });
    });
  }

  async ajouterCompartimentAuGroupe(cmd: {
    groupId: string;
    ownerId: string;
    compartment: CompartmentInput;
  }): Promise<{
    schoolId: string;
    schoolName: string;
    status: string;
    governanceMode: 'SELF_ADMIN' | 'DELEGATED';
    delegatedInvite?: DelegatedInviteDispatch;
  }> {
    return this.prisma.$transaction(async (tx) => {
      const group = await tx.schoolGroup.findUnique({
        where: { id: cmd.groupId },
        include: { owner: true, _count: { select: { schools: true } } },
      });
      if (!group || group.ownerId !== cmd.ownerId) {
        throw new Error('Accès refusé à ce groupe scolaire.');
      }
      if (group.status !== 'ACTIVE') {
        throw new Error("Votre groupe doit être approuvé avant d'ajouter de nouveaux compartiments.");
      }

      const comp = cmd.compartment;
      const isSelfAdmin = comp.governanceMode === 'SELF_ADMIN';
      const school = await tx.school.create({
        data: {
          name: comp.name,
          subdomain: buildUniqueSubdomain(comp.name, group._count.schools),
          type: comp.schoolType as SchoolType,
          plan: 'ETABLISSEMENT_PLUS' as PlanType,
          status: isSelfAdmin ? 'APPROVED' : 'PENDING',
          subsystem: comp.subsystem as SchoolSubsystem,
          educationType: comp.educationType as EducationType,
          city: comp.city ?? null,
          region: comp.region ?? null,
          groupId: group.id,
          createdByMasterId: group.createdByMasterId,
        },
      });

      if (isSelfAdmin) {
        const { firstName, lastName } = splitFullName(group.owner.name);
        await tx.user.create({
          data: {
            schoolId: school.id,
            role: 'ADMIN',
            email: group.owner.email,
            firstName,
            lastName,
            passwordHash: group.owner.passwordHash,
            linkedGroupOwnerId: group.owner.id,
            isActive: true,
          },
        });
        return { schoolId: school.id, schoolName: school.name, status: school.status, governanceMode: 'SELF_ADMIN' };
      }

      const token = crypto.randomUUID();
      const directorName = comp.delegatedAdminName ?? 'Directeur';
      await tx.schoolInvite.create({
        data: {
          email: comp.delegatedAdminEmail!,
          schoolName: comp.name,
          token,
          plan: 'ETABLISSEMENT_PLUS' as PlanType,
          status: 'PENDING',
          expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
          schoolId: school.id,
          invitedByMasterId: group.createdByMasterId,
          autoApproveOnComplete: true,
          notes: JSON.stringify({ delegatedByGroup: true, directorName }),
        },
      });

      return {
        schoolId: school.id,
        schoolName: school.name,
        status: school.status,
        governanceMode: 'DELEGATED',
        delegatedInvite: {
          schoolId: school.id,
          schoolName: school.name,
          token,
          email: comp.delegatedAdminEmail!,
          directorName,
        },
      };
    });
  }

  async listerCompartimentsDuGroupe(groupId: string, ownerId: string): Promise<{
    groupName: string;
    groupStatus: string;
    compartments: CompartmentSummary[];
  } | null> {
    const group = await this.prisma.schoolGroup.findFirst({
      where: { id: groupId, ownerId },
      include: {
        schools: {
          orderBy: { createdAt: 'asc' },
          include: {
            users: {
              where: { role: 'ADMIN', deletedAt: null },
              select: { id: true, email: true, firstName: true, lastName: true, linkedGroupOwnerId: true },
              take: 1,
            },
            invites: {
              where: { status: 'PENDING' },
              orderBy: { createdAt: 'desc' },
              select: { token: true, email: true, notes: true },
              take: 1,
            },
          },
        },
      },
    });
    if (!group) return null;
    return {
      groupName: group.name,
      groupStatus: group.status,
      compartments: group.schools.map((s) => mapSchoolToCompartmentSummary(s, ownerId)),
    };
  }

  async trouverCompartimentsGeresParOwner(ownerId: string): Promise<ManagedSchoolForSwitcher[]> {
    return queryManagedSchoolsForOwner(this.prisma, ownerId);
  }

  async trouverAdminLiePourBascule(ownerId: string, schoolId: string): Promise<ManagedSchoolForSwitcher | null> {
    const list = await queryManagedSchoolsForOwner(this.prisma, ownerId);
    return list.find((s) => s.schoolId === schoolId) ?? null;
  }

  async trouverGroupOwnerPourAdminUser(userId: string): Promise<LinkedGroupOwnerForAdmin | null> {
    return queryLinkedGroupOwnerForAdmin(this.prisma, userId);
  }
}
