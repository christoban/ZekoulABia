/**
 * Helpers Prisma dédiés à l'onboarding & la bascule de portail des Groupes Scolaires.
 */
import type { PrismaClient } from '@prisma/client';
import type {
  CompartmentSummary,
  GroupInviteRecord,
  LinkedGroupOwnerForAdmin,
  ManagedSchoolForSwitcher,
  MasterSchoolGroupSummary,
} from '@domain/ports/repositories/SchoolGroupOnboardingRepository';

export function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: 'Fondateur', lastName: 'Groupe' };
  if (parts.length === 1) return { firstName: parts[0], lastName: parts[0] };
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
}

export function buildUniqueSubdomain(name: string, index: number): string {
  const base =
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 28) || 'etablissement';
  const suffix = crypto.randomUUID().slice(0, 6);
  return `${base}-${index + 1}-${suffix}`;
}

export function parseDirectorName(notes: string | null): string {
  if (!notes) return 'Directeur';
  try {
    const parsed = JSON.parse(notes) as { directorName?: unknown };
    if (typeof parsed.directorName === 'string' && parsed.directorName.trim()) {
      return parsed.directorName.trim();
    }
  } catch {
    // notes texte libre
  }
  return 'Directeur';
}

interface RawSchoolRow {
  id: string;
  name: string;
  subdomain: string;
  status: string;
  subsystem: string;
  educationType: string;
  type: string;
  city: string | null;
  region: string | null;
  users: {
    id: string;
    email: string | null;
    firstName: string;
    lastName: string;
    linkedGroupOwnerId: string | null;
  }[];
  invites: {
    token: string;
    email: string;
    notes: string | null;
  }[];
}

export function mapSchoolToCompartmentSummary(s: RawSchoolRow, ownerId: string): CompartmentSummary {
  const admin = s.users[0] ?? null;
  const inv = s.invites[0] ?? null;
  const isSelfAdmin = Boolean(admin && admin.linkedGroupOwnerId === ownerId);
  return {
    schoolId: s.id,
    name: s.name,
    subdomain: s.subdomain,
    status: s.status,
    subsystem: s.subsystem,
    educationType: s.educationType,
    type: s.type,
    city: s.city,
    region: s.region,
    governanceMode: isSelfAdmin ? 'SELF_ADMIN' : 'DELEGATED',
    adminEmail: admin?.email ?? inv?.email ?? null,
    adminName: admin
      ? `${admin.firstName} ${admin.lastName}`.trim()
      : inv
        ? parseDirectorName(inv.notes)
        : null,
    pendingInviteToken: inv?.token ?? null,
    pendingInviteEmail: inv?.email ?? null,
  };
}

export async function queryGroupsForMaster(prisma: PrismaClient): Promise<{
  groups: MasterSchoolGroupSummary[];
  pendingInvites: GroupInviteRecord[];
}> {
  const [groupsRaw, pendingInvitesRaw] = await Promise.all([
    prisma.schoolGroup.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        owner: { select: { id: true, name: true, email: true, isActive: true } },
        schools: {
          orderBy: { createdAt: 'asc' },
          include: {
            users: {
              where: { role: 'ADMIN', deletedAt: null },
              select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                linkedGroupOwnerId: true,
              },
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
    }),
    prisma.schoolGroupInvite.findMany({
      where: { status: 'PENDING', groupId: null },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const groups: MasterSchoolGroupSummary[] = groupsRaw.map((g) => ({
    id: g.id,
    name: g.name,
    status: g.status,
    planTier: g.planTier,
    createdAt: g.createdAt,
    approvedAt: g.approvedAt,
    owner: g.owner,
    compartments: g.schools.map((s) => mapSchoolToCompartmentSummary(s, g.owner.id)),
  }));

  return {
    groups,
    pendingInvites: pendingInvitesRaw.map((inv) => ({
      ...inv,
      status: inv.status as 'PENDING' | 'USED' | 'EXPIRED',
    })),
  };
}

export async function queryManagedSchoolsForOwner(
  prisma: PrismaClient,
  ownerId: string,
): Promise<ManagedSchoolForSwitcher[]> {
  const users = await prisma.user.findMany({
    where: {
      linkedGroupOwnerId: ownerId,
      role: 'ADMIN',
      isActive: true,
      deletedAt: null,
      school: { group: { ownerId } },
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      school: { select: { id: true, name: true, subdomain: true, status: true } },
    },
    orderBy: { createdAt: 'asc' },
  });

  return users.map((u) => ({
    schoolId: u.school.id,
    schoolName: u.school.name,
    subdomain: u.school.subdomain,
    status: u.school.status,
    userId: u.id,
    nomComplet: `${u.firstName} ${u.lastName}`.trim(),
  }));
}

export async function queryLinkedGroupOwnerForAdmin(
  prisma: PrismaClient,
  userId: string,
): Promise<LinkedGroupOwnerForAdmin | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, isActive: true, deletedAt: true, linkedGroupOwnerId: true },
  });
  if (!user || user.role !== 'ADMIN' || !user.isActive || user.deletedAt || !user.linkedGroupOwnerId) {
    return null;
  }
  const owner = await prisma.schoolGroupOwner.findUnique({
    where: { id: user.linkedGroupOwnerId },
    include: { group: true },
  });
  if (!owner || !owner.isActive || !owner.group) {
    return null;
  }
  const managedSchools = await queryManagedSchoolsForOwner(prisma, owner.id);
  return {
    ownerId: owner.id,
    ownerEmail: owner.email,
    ownerName: owner.name,
    groupId: owner.group.id,
    groupName: owner.group.name,
    groupStatus: owner.group.status,
    managedSchools,
  };
}

