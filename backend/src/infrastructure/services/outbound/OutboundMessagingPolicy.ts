import { GetPlatformSettingsUseCase } from '@application/masterAdmin/GetPlatformSettingsUseCase';
import type {
  OutboundMessagingContext,
  OutboundMessagingPolicy,
} from '@domain/ports/services/OutboundMessagingPolicy';
import { platformSettingsCachePartagee } from '../../cache/PlatformSettingsCache';
import { PrismaPlatformSettingsRepository } from '../../persistence/prisma/PrismaPlatformSettingsRepository';
import { prisma } from '../../../config/prisma';

export class PlatformSettingsOutboundMessagingPolicy implements OutboundMessagingPolicy {
  private readonly obtenir = new GetPlatformSettingsUseCase(
    new PrismaPlatformSettingsRepository(prisma),
    platformSettingsCachePartagee,
  );

  async estActive(contexte?: OutboundMessagingContext): Promise<boolean> {
    const settings = await this.obtenir.execute();
    if (!settings.outboundMessagingEnabled) {
      return false;
    }

    const disabledSchoolIds = settings.disabledSchoolIds ?? [];
    const disabledMasterUserIds = settings.disabledMasterUserIds ?? [];
    if (disabledSchoolIds.length === 0 && disabledMasterUserIds.length === 0) {
      return true;
    }

    if (contexte?.masterUserId && disabledMasterUserIds.includes(contexte.masterUserId.trim())) {
      return false;
    }

    if (contexte?.schoolId && contexte.schoolId.trim().length > 0) {
      const sid = contexte.schoolId.trim();
      if (disabledSchoolIds.includes(sid)) {
        return false;
      }
      if (disabledMasterUserIds.length > 0) {
        try {
          const [school, assignedMaster] = await Promise.all([
            prisma.school.findUnique({ where: { id: sid }, select: { createdByMasterId: true } }),
            prisma.masterUser.findFirst({
              where: { id: { in: disabledMasterUserIds }, assignedSchoolIds: { has: sid } },
              select: { id: true },
            }),
          ]);
          if (assignedMaster) return false;
          if (school?.createdByMasterId && disabledMasterUserIds.includes(school.createdByMasterId)) {
            return false;
          }
        } catch {
          // Ne pas bloquer sur lookup secondaire
        }
      }
      return true;
    }

    const email = contexte?.recipientEmail?.trim().toLowerCase();
    const phone = contexte?.recipientPhone?.trim();
    if (email || phone) {
      try {
        let effectiveDisabledSchoolIds = [...disabledSchoolIds];
        if (disabledMasterUserIds.length > 0) {
          const [masters, createdSchools] = await Promise.all([
            prisma.masterUser.findMany({
              where: { id: { in: disabledMasterUserIds } },
              select: { assignedSchoolIds: true },
            }),
            prisma.school.findMany({
              where: { createdByMasterId: { in: disabledMasterUserIds } },
              select: { id: true },
            }),
          ]);
          for (const m of masters) {
            effectiveDisabledSchoolIds.push(...(m.assignedSchoolIds ?? []));
          }
          for (const s of createdSchools) {
            effectiveDisabledSchoolIds.push(s.id);
          }
          effectiveDisabledSchoolIds = Array.from(new Set(effectiveDisabledSchoolIds));
        }

        if (effectiveDisabledSchoolIds.length > 0) {
          const match = await prisma.user.findFirst({
            where: {
              schoolId: { in: effectiveDisabledSchoolIds },
              OR: [
                ...(email ? [{ email }] : []),
                ...(phone ? [{ phone }] : []),
              ],
            },
            select: { id: true },
          });
          if (match) {
            return false;
          }
        }
      } catch {
        // Ne pas bloquer le flux d'envoi en cas d'erreur de lookup secondaire
      }
    }

    return true;
  }
}

// Seam d'injection minimal : les fonctions d'interception (module-level) appellent
// estEnvoiSortantActif(), les tests remplacent la politique via definirOutboundMessagingPolicy().
const politiqueEnvoiSortantPlateforme: OutboundMessagingPolicy = new PlatformSettingsOutboundMessagingPolicy();
let politiqueActive: OutboundMessagingPolicy = politiqueEnvoiSortantPlateforme;

export function definirOutboundMessagingPolicy(politique: OutboundMessagingPolicy): void {
  politiqueActive = politique;
}

export async function estEnvoiSortantActif(contexte?: OutboundMessagingContext): Promise<boolean> {
  return politiqueActive.estActive(contexte);
}

// Instance par défaut pour le wiring du container (cache partagé → PATCH vu immédiatement).
export { politiqueEnvoiSortantPlateforme };
