/**
 * APPLICATION LAYER — Use Case : Modifier un utilisateur
 * Logique extraite de controllers/user.ts → updateUser handler
 *
 * Règles :
 * - Admin peut tout modifier (email, isActive, role, password)
 * - L'utilisateur lui-même ne peut modifier que ses infos de base
 * - Seul l'Admin peut désactiver ou changer l'email
 */
import type { UserRepository } from '@domain/ports/repositories/UserRepository';

export interface ModifierUtilisateurCommande {
  cibleUserId: string;
  demandeurId: string;
  demandeurRole: string;
  schoolId: string;

  // Champs modifiables par tous
  firstName?: string;
  lastName?: string;
  phone?: string;
  avatarUrl?: string;

  // Champs réservés à l'Admin
  email?: string;
  isActive?: boolean;
  passwordHash?: string;

  // TEACHER : sync matières
  subjectIds?: string[];

  // STUDENT : sync classe
  classeId?: string;
  dateOfBirth?: Date;
  gender?: string;
}

export class ModifierUtilisateurUseCase {
  constructor(private readonly userRepository: UserRepository) {}

  async execute(commande: ModifierUtilisateurCommande): Promise<void> {
    const estAdmin = commande.demandeurRole === 'ADMIN';
    const estSoi = commande.demandeurId === commande.cibleUserId;

    if (!estAdmin && !estSoi) {
      throw new Error('Permission refusée : vous ne pouvez modifier que votre propre profil');
    }

    // Champs réservés à l'Admin
    if (!estAdmin) {
      if (commande.email !== undefined) {
        throw new Error("Accès refusé : seul un Admin peut modifier l'email");
      }
      if (commande.isActive !== undefined) {
        throw new Error('Accès refusé : seul un Admin peut activer/désactiver un compte');
      }
      if (commande.passwordHash !== undefined) {
        throw new Error('Utilisez la route dédiée pour changer votre mot de passe');
      }
    }

    const user = await this.userRepository.findById(commande.cibleUserId);
    if (!user) throw new Error('Utilisateur introuvable');

    // Vérifier isolation multi-tenant
    if (user.schoolId !== commande.schoolId) {
      throw new Error('Accès refusé : utilisateur hors de votre établissement');
    }

    const emailNormalise = estAdmin && commande.email !== undefined
      ? (commande.email.trim().toLowerCase() || undefined)
      : undefined;
    const phoneNormalise = commande.phone !== undefined
      ? commande.phone.trim()
      : undefined;

    if (emailNormalise) {
      const conflitEmail = this.userRepository.trouverConflitEmail
        ? await this.userRepository.trouverConflitEmail(emailNormalise, commande.schoolId, commande.cibleUserId)
        : await this.userRepository.findByEmail(emailNormalise, commande.schoolId).then((u) =>
            u && u.id !== commande.cibleUserId ? { userId: u.id, enCorbeille: false } : null,
          );
      if (conflitEmail) {
        if (conflitEmail.enCorbeille) {
          throw new Error(
            `Un utilisateur avec l'email "${emailNormalise}" existe déjà dans la corbeille de cet établissement. Restaurez-le ou purgez-le depuis la Corbeille.`,
          );
        }
        throw new Error(
          `Un utilisateur avec l'email "${emailNormalise}" existe déjà dans cet établissement`,
        );
      }
    }

    if (phoneNormalise) {
      const conflitPhone = this.userRepository.trouverConflitPhone
        ? await this.userRepository.trouverConflitPhone(phoneNormalise, commande.schoolId, commande.cibleUserId)
        : await this.userRepository.findByPhone(phoneNormalise, commande.schoolId).then((u) =>
            u && u.id !== commande.cibleUserId ? { userId: u.id, enCorbeille: false } : null,
          );
      if (conflitPhone) {
        if (conflitPhone.enCorbeille) {
          throw new Error(
            `Un utilisateur avec le numéro "${phoneNormalise}" existe déjà dans la corbeille de cet établissement. Restaurez-le ou purgez-le depuis la Corbeille.`,
          );
        }
        throw new Error(
          `Un utilisateur avec le numéro "${phoneNormalise}" existe déjà dans cet établissement`,
        );
      }
    }

    await this.userRepository.mettreAJourAvecProfil(commande.cibleUserId, {
      firstName: commande.firstName,
      lastName: commande.lastName,
      phone: phoneNormalise,
      avatarUrl: commande.avatarUrl,
      email: emailNormalise,
      isActive: estAdmin ? commande.isActive : undefined,
      passwordHash: estAdmin ? commande.passwordHash : undefined,
      subjectIds: commande.subjectIds,
      classeId: commande.classeId,
      dateOfBirth: commande.dateOfBirth,
      gender: commande.gender,
    });
  }
}
