/**
 * DOMAIN LAYER — Port Repository pour l'onboarding et la gouvernance des Groupes Scolaires.
 * Aucune dépendance technique (Prisma / Express / SDK).
 */

export type GroupGovernanceMode = 'SELF_ADMIN' | 'DELEGATED';
export type SchoolGroupStatus = 'PENDING_ONBOARDING' | 'PENDING_APPROVAL' | 'ACTIVE' | 'SUSPENDED';

export interface GroupInviteRecord {
  id: string;
  groupId: string | null;
  groupName: string;
  ownerName: string;
  email: string;
  planTier: string;
  token: string;
  status: 'PENDING' | 'USED' | 'EXPIRED';
  expiresAt: Date;
  invitedByMasterId: string | null;
  notes: string | null;
  createdAt: Date;
}

export interface CompartmentInput {
  name: string;
  subsystem: 'FRANCOPHONE' | 'ANGLOPHONE' | 'BILINGUAL';
  educationType: 'GENERAL' | 'TECHNICAL';
  schoolType: 'NURSERY' | 'PRIMARY' | 'SECONDARY' | 'TECHNICAL';
  city?: string | null;
  region?: string | null;
  governanceMode: GroupGovernanceMode;
  delegatedAdminName?: string | null;
  delegatedAdminEmail?: string | null;
}

export interface DelegatedInviteDispatch {
  schoolId: string;
  schoolName: string;
  token: string;
  email: string;
  directorName: string;
}

export interface CompartmentSummary {
  schoolId: string;
  name: string;
  subdomain: string;
  status: string;
  subsystem: string;
  educationType: string;
  type: string;
  city: string | null;
  region: string | null;
  governanceMode: GroupGovernanceMode;
  adminEmail: string | null;
  adminName: string | null;
  pendingInviteToken: string | null;
  pendingInviteEmail: string | null;
}

export interface MasterSchoolGroupSummary {
  id: string;
  name: string;
  status: string;
  planTier: string;
  createdAt: Date;
  approvedAt: Date | null;
  owner: {
    id: string;
    name: string;
    email: string;
    isActive: boolean;
  };
  compartments: CompartmentSummary[];
}

export interface ManagedSchoolForSwitcher {
  schoolId: string;
  schoolName: string;
  subdomain: string;
  status: string;
  userId: string;
  nomComplet: string;
}

export interface LinkedGroupOwnerForAdmin {
  ownerId: string;
  ownerEmail: string;
  ownerName: string;
  groupId: string;
  groupName: string;
  groupStatus: string;
  managedSchools: ManagedSchoolForSwitcher[];
}

export interface SchoolGroupOnboardingRepository {
  creerInvitationGroupe(cmd: {
    groupName: string;
    ownerName: string;
    email: string;
    planTier: string;
    token: string;
    expiresAt: Date;
    invitedByMasterId: string;
    notes?: string | null;
  }): Promise<GroupInviteRecord>;

  trouverInvitationParToken(token: string): Promise<GroupInviteRecord | null>;
  marquerInvitationExpiree(token: string): Promise<void>;
  ownerEmailExiste(email: string): Promise<boolean>;

  completerOnboardingGroupe(cmd: {
    token: string;
    groupName: string;
    ownerName: string;
    ownerEmail: string;
    passwordHash: string;
    planTier: string;
    invitedByMasterId: string | null;
    compartments: CompartmentInput[];
  }): Promise<{
    groupId: string;
    ownerId: string;
    createdCompartmentsCount: number;
  }>;

  completerOnboardingGroupeDepuisSchoolInvite(cmd: {
    token: string;
    placeholderSchoolId: string;
    groupName: string;
    ownerName: string;
    ownerEmail: string;
    passwordHash: string;
    planTier: string;
    invitedByMasterId: string | null;
    compartments: CompartmentInput[];
  }): Promise<{
    groupId: string;
    ownerId: string;
    createdCompartmentsCount: number;
  }>;

  listerGroupesPourMaster(): Promise<{
    groups: MasterSchoolGroupSummary[];
    pendingInvites: GroupInviteRecord[];
  }>;

  approuverGroupeEtCompartiments(cmd: {
    groupId: string;
    masterAdminId: string;
  }): Promise<{
    groupId: string;
    groupName: string;
    ownerEmail: string;
    ownerName: string;
    approvedSelfAdminSchools: number;
    delegatedInvites: DelegatedInviteDispatch[];
  }>;

  changerStatutGroupe(groupId: string, status: 'ACTIVE' | 'SUSPENDED'): Promise<void>;

  ajouterCompartimentAuGroupe(cmd: {
    groupId: string;
    ownerId: string;
    compartment: CompartmentInput;
  }): Promise<{
    schoolId: string;
    schoolName: string;
    status: string;
    governanceMode: GroupGovernanceMode;
    delegatedInvite?: DelegatedInviteDispatch;
  }>;

  listerCompartimentsDuGroupe(groupId: string, ownerId: string): Promise<{
    groupName: string;
    groupStatus: string;
    compartments: CompartmentSummary[];
  } | null>;

  trouverCompartimentsGeresParOwner(ownerId: string): Promise<ManagedSchoolForSwitcher[]>;
  trouverAdminLiePourBascule(ownerId: string, schoolId: string): Promise<ManagedSchoolForSwitcher | null>;
  trouverGroupOwnerPourAdminUser(userId: string): Promise<LinkedGroupOwnerForAdmin | null>;
}

