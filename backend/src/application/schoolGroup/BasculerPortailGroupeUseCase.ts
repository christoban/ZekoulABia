/**
 * APPLICATION LAYER — Use Case : Bascule vérifiée de portail Fondateur <-> Admin compartiment
 * Sécurité : vérifie strictement la liaison explicite (User.linkedGroupOwnerId === ownerId),
 * le rôle ADMIN actif, l'appartenance du schoolId au groupe et le statut autorisé de l'école.
 */
import type {
  LinkedGroupOwnerForAdmin,
  ManagedSchoolForSwitcher,
  SchoolGroupOnboardingRepository,
} from '@domain/ports/repositories/SchoolGroupOnboardingRepository';

export class BasculerPortailGroupeUseCase {
  constructor(private readonly repo: SchoolGroupOnboardingRepository) {}

  async listerCompartimentsGeres(ownerId: string): Promise<ManagedSchoolForSwitcher[]> {
    return this.repo.trouverCompartimentsGeresParOwner(ownerId);
  }

  async preparerBasculeVersEcole(ownerId: string, schoolId: string): Promise<{
    userId: string;
    schoolId: string;
    nomComplet: string;
    redirectTo: string;
  }> {
    if (!schoolId.trim()) {
      throw new Error('Établissement cible requis.');
    }
    const target = await this.repo.trouverAdminLiePourBascule(ownerId, schoolId);
    if (!target) {
      throw new Error("Accès refusé : vous n'êtes pas l'administrateur direct de ce compartiment.");
    }
    if (!['APPROVED', 'ACTIVE'].includes(target.status)) {
      throw new Error("Ce compartiment n'est pas encore approuvé ou est suspendu.");
    }
    return {
      userId: target.userId,
      schoolId: target.schoolId,
      nomComplet: target.nomComplet,
      redirectTo: target.status === 'APPROVED' ? '/admin/configuration' : '/admin/dashboard',
    };
  }

  async obtenirContextePourAdmin(userId: string): Promise<LinkedGroupOwnerForAdmin | null> {
    return this.repo.trouverGroupOwnerPourAdminUser(userId);
  }

  async preparerBasculeVersGroupe(userId: string): Promise<{
    ownerId: string;
    ownerEmail: string;
    redirectTo: string;
  }> {
    const linked = await this.repo.trouverGroupOwnerPourAdminUser(userId);
    if (!linked) {
      throw new Error("Accès refusé : ce compte administrateur n'est lié à aucun espace Groupe Scolaire actif.");
    }
    if (linked.groupStatus === 'SUSPENDED') {
      throw new Error('Votre espace Groupe Scolaire est actuellement suspendu.');
    }
    return {
      ownerId: linked.ownerId,
      ownerEmail: linked.ownerEmail,
      redirectTo: '/group/dashboard',
    };
  }
}

