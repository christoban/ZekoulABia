import type { PlatformSettingsRepository } from '@domain/ports/repositories/PlatformSettingsRepository';
import type { PlatformSettingsCache } from '@domain/ports/cache/PlatformSettingsCache';
import type { PlatformSettingsAuditPort } from '@domain/ports/services/PlatformSettingsAuditPort';
import type { PlatformSettingsView } from './GetPlatformSettingsUseCase';

export type ModeTestScope = 'platform' | 'my_schools' | 'school';

export interface UpdatePlatformSettingsCommand {
  outboundMessagingEnabled: boolean;
  schoolId?: string | null;
  scope?: ModeTestScope;
  masterUserId: string;
  ipAddress?: string | null;
}

export class UpdatePlatformSettingsUseCase {
  constructor(
    private readonly repository: PlatformSettingsRepository,
    private readonly cache: PlatformSettingsCache,
    private readonly audit: PlatformSettingsAuditPort,
  ) {}

  async execute(command: UpdatePlatformSettingsCommand): Promise<PlatformSettingsView> {
    if (typeof command.outboundMessagingEnabled !== 'boolean') {
      throw new Error('outboundMessagingEnabled doit être un booléen');
    }

    const current = await this.repository.get();
    const currentDisabled = current.disabledSchoolIds ?? [];
    const currentDisabledMasters = current.disabledMasterUserIds ?? [];
    const targetSchoolId = typeof command.schoolId === 'string' && command.schoolId.trim().length > 0
      ? command.schoolId.trim()
      : null;

    // 1. Mode Test scopé "Mes écoles uniquement" (par opérateur Master)
    if (command.scope === 'my_schools') {
      const avant = !currentDisabledMasters.includes(command.masterUserId);
      const apres = command.outboundMessagingEnabled;

      if (avant !== apres) {
        const nextDisabledMasters = apres
          ? currentDisabledMasters.filter((id) => id !== command.masterUserId)
          : Array.from(new Set([...currentDisabledMasters, command.masterUserId]));

        const updated = this.repository.updateDisabledMasterUsers
          ? await this.repository.updateDisabledMasterUsers(nextDisabledMasters)
          : { ...current, disabledMasterUserIds: nextDisabledMasters };

        const normalized = {
          ...updated,
          disabledSchoolIds: updated.disabledSchoolIds ?? currentDisabled,
          disabledMasterUserIds: updated.disabledMasterUserIds ?? nextDisabledMasters,
        };
        await this.cache.invalidate();
        await this.cache.set(normalized);
        await this.audit.enregistrerChangement({
          masterUserId: command.masterUserId,
          ipAddress: command.ipAddress,
          avant,
          apres,
          schoolId: `master:${command.masterUserId}`,
        });
        return {
          outboundMessagingEnabled: normalized.outboundMessagingEnabled,
          disabledSchoolIds: normalized.disabledSchoolIds,
          disabledMasterUserIds: normalized.disabledMasterUserIds,
        };
      }

      const normalized = {
        ...current,
        disabledSchoolIds: currentDisabled,
        disabledMasterUserIds: currentDisabledMasters,
      };
      await this.cache.set(normalized);
      return {
        outboundMessagingEnabled: normalized.outboundMessagingEnabled,
        disabledSchoolIds: normalized.disabledSchoolIds,
        disabledMasterUserIds: normalized.disabledMasterUserIds,
      };
    }

    // 2. Mode Test par établissement individuel
    if (targetSchoolId) {
      const avant = !currentDisabled.includes(targetSchoolId);
      const apres = command.outboundMessagingEnabled;

      if (avant !== apres) {
        const nextDisabled = apres
          ? currentDisabled.filter((id) => id !== targetSchoolId)
          : Array.from(new Set([...currentDisabled, targetSchoolId]));

        const updated = this.repository.updateDisabledSchools
          ? await this.repository.updateDisabledSchools(nextDisabled)
          : { ...current, disabledSchoolIds: nextDisabled };

        const normalized = {
          ...updated,
          disabledSchoolIds: updated.disabledSchoolIds ?? nextDisabled,
          disabledMasterUserIds: updated.disabledMasterUserIds ?? currentDisabledMasters,
        };
        await this.cache.invalidate();
        await this.cache.set(normalized);
        await this.audit.enregistrerChangement({
          masterUserId: command.masterUserId,
          ipAddress: command.ipAddress,
          avant,
          apres,
          schoolId: targetSchoolId,
        });
        return {
          outboundMessagingEnabled: normalized.outboundMessagingEnabled,
          disabledSchoolIds: normalized.disabledSchoolIds,
          disabledMasterUserIds: normalized.disabledMasterUserIds,
        };
      }

      const normalized = {
        ...current,
        disabledSchoolIds: currentDisabled,
        disabledMasterUserIds: currentDisabledMasters,
      };
      await this.cache.set(normalized);
      return {
        outboundMessagingEnabled: normalized.outboundMessagingEnabled,
        disabledSchoolIds: normalized.disabledSchoolIds,
        disabledMasterUserIds: normalized.disabledMasterUserIds,
      };
    }

    // 3. Mode Test Global Plateforme (réservé au Super Admin Principal)
    if (current.outboundMessagingEnabled !== command.outboundMessagingEnabled) {
      const updated = await this.repository.updateOutboundMessaging(command.outboundMessagingEnabled);
      const normalized = {
        ...updated,
        disabledSchoolIds: updated.disabledSchoolIds ?? currentDisabled,
        disabledMasterUserIds: updated.disabledMasterUserIds ?? currentDisabledMasters,
      };
      await this.cache.invalidate();
      await this.cache.set(normalized);
      await this.audit.enregistrerChangement({
        masterUserId: command.masterUserId,
        ipAddress: command.ipAddress,
        avant: current.outboundMessagingEnabled,
        apres: normalized.outboundMessagingEnabled,
      });
      return {
        outboundMessagingEnabled: normalized.outboundMessagingEnabled,
        disabledSchoolIds: normalized.disabledSchoolIds,
        disabledMasterUserIds: normalized.disabledMasterUserIds,
      };
    }

    const normalized = {
      ...current,
      disabledSchoolIds: currentDisabled,
      disabledMasterUserIds: currentDisabledMasters,
    };
    await this.cache.set(normalized);
    return {
      outboundMessagingEnabled: normalized.outboundMessagingEnabled,
      disabledSchoolIds: normalized.disabledSchoolIds,
      disabledMasterUserIds: normalized.disabledMasterUserIds,
    };
  }
}
