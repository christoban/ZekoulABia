import { describe, expect, it } from 'bun:test';
import type {
  PlatformSettings,
  PlatformSettingsRepository,
} from '@domain/ports/repositories/PlatformSettingsRepository';
import type { PlatformSettingsCache } from '@domain/ports/cache/PlatformSettingsCache';
import type { PlatformSettingsAuditPort } from '@domain/ports/services/PlatformSettingsAuditPort';
import { UpdatePlatformSettingsUseCase } from '@application/masterAdmin/UpdatePlatformSettingsUseCase';
import { GetPlatformSettingsUseCase } from '@application/masterAdmin/GetPlatformSettingsUseCase';
import { estSuperAdminPrincipalMaster } from '@application/masterAdmin/masterSchoolAccess';

function createFixture() {
  let state: PlatformSettings = {
    id: 'singleton',
    outboundMessagingEnabled: true,
    disabledSchoolIds: [],
    disabledMasterUserIds: [],
    updatedAt: new Date(),
  };
  let cached: PlatformSettings | null = null;
  const audits: { masterUserId: string; avant: boolean; apres: boolean; schoolId?: string | null }[] = [];

  const repo: PlatformSettingsRepository = {
    get: async () => ({ ...state }),
    updateOutboundMessaging: async (enabled) => {
      state = { ...state, outboundMessagingEnabled: enabled, updatedAt: new Date() };
      return { ...state };
    },
    updateDisabledSchools: async (ids) => {
      state = { ...state, disabledSchoolIds: [...ids], updatedAt: new Date() };
      return { ...state };
    },
    updateDisabledMasterUsers: async (ids) => {
      state = { ...state, disabledMasterUserIds: [...ids], updatedAt: new Date() };
      return { ...state };
    },
  };

  const cache: PlatformSettingsCache = {
    get: async () => cached,
    set: async (val) => { cached = { ...val }; },
    invalidate: async () => { cached = null; },
  };

  const audit: PlatformSettingsAuditPort = {
    enregistrerChangement: async (e) => { audits.push(e); },
  };

  return {
    update: new UpdatePlatformSettingsUseCase(repo, cache, audit),
    get: new GetPlatformSettingsUseCase(repo, cache),
    audits,
  };
}

describe('Mode Test scopé par opérateur Master vs Global Plateforme', () => {
  it('distingue strictement le Super Admin principal (isOwner=true) des autres opérateurs Master', () => {
    expect(estSuperAdminPrincipalMaster({ id: 'm1', role: 'super_admin', isOwner: true })).toBe(true);
    expect(estSuperAdminPrincipalMaster({ id: 'm2', role: 'super_admin', isOwner: false })).toBe(false);
    expect(estSuperAdminPrincipalMaster({ id: 'm3', role: 'platform_admin', isOwner: false })).toBe(false);
    expect(estSuperAdminPrincipalMaster({ id: 'm4', role: 'school_manager', isOwner: false })).toBe(false);
  });

  it('permet à un opérateur Master d’activer le mode test uniquement sur ses écoles sans affecter les autres ni le global plateforme', async () => {
    const { update, get, audits } = createFixture();

    // Master A passe SES écoles en mode test (outboundMessagingEnabled=false sur scope='my_schools')
    const afterA = await update.execute({
      outboundMessagingEnabled: false,
      scope: 'my_schools',
      masterUserId: 'master-A',
    });

    expect(afterA.outboundMessagingEnabled).toBe(true); // Global plateforme intact !
    expect(afterA.disabledMasterUserIds).toEqual(['master-A']);

    // Master B passe SES écoles en mode test aussi
    const afterB = await update.execute({
      outboundMessagingEnabled: false,
      scope: 'my_schools',
      masterUserId: 'master-B',
    });
    expect(afterB.disabledMasterUserIds).toEqual(['master-A', 'master-B']);

    // Master A réactive SES écoles : Master B reste en mode test sur les siennes
    const afterAReenable = await update.execute({
      outboundMessagingEnabled: true,
      scope: 'my_schools',
      masterUserId: 'master-A',
    });
    expect(afterAReenable.disabledMasterUserIds).toEqual(['master-B']);
    expect(afterAReenable.outboundMessagingEnabled).toBe(true);

    // Le Super Admin principal peut toujours activer le mode test global plateforme
    const afterPlatform = await update.execute({
      outboundMessagingEnabled: false,
      scope: 'platform',
      masterUserId: 'owner-1',
    });
    expect(afterPlatform.outboundMessagingEnabled).toBe(false);
    expect((await get.execute()).disabledMasterUserIds).toEqual(['master-B']);
    expect(audits).toHaveLength(4);
  });
});

