/**
 * APPLICATION LAYER — Helpers de surcharge brouillon (Atelier des Bulletins)
 *
 * Centralise la traduction des réglages UI vers `BulletinTemplateSpec`, la fusion
 * sans résidu du `SchoolIdentityKit` en aperçu, et le parsing du scénario de test.
 */
import type { SchoolIdentityKitRecord } from '@domain/ports/repositories/SchoolIdentityKitRepository';
import {
  deepFreezeSpec,
  type BulletinTemplateBlock,
  type BulletinTemplateSpec,
  type CouncilDecisionSpecItem,
  type PeriodLabelMode,
  type SubjectTableBlockSpec,
} from '@domain/types/bulletinTemplateSpec';
import type { BulletinGroupingScheme } from '@domain/types/enums';
import type { AtelierPreviewScenario } from './bulletinAtelierPreview';

export function cleanOptionalStr(val: unknown): string | null | undefined {
  if (val === undefined) return undefined;
  if (val === null) return null;
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function overrideStr(
  overrides: Record<string, unknown>,
  key: string,
  stored: string | null | undefined,
): string | null {
  if (key in overrides) return cleanOptionalStr(overrides[key]) ?? null;
  return stored ?? null;
}

export function applyAtelierSpecOverrides(
  base: Readonly<BulletinTemplateSpec>,
  overrides?: Record<string, unknown>,
): Readonly<BulletinTemplateSpec> {
  if (!overrides) return base;
  const clone = structuredClone(base) as BulletinTemplateSpec;
  if (overrides.language === 'fr' || overrides.language === 'en' || overrides.language === 'bilingual') {
    clone.language = overrides.language;
  }
  const overriddenScheme =
    typeof overrides.defaultGroupingScheme === 'string'
      ? (overrides.defaultGroupingScheme as BulletinGroupingScheme)
      : undefined;
  if (overriddenScheme) {
    clone.defaultGroupingScheme = overriddenScheme;
  }
  if (typeof overrides.showGroupRankInSubtotal === 'boolean') {
    clone.showGroupRankInSubtotal = overrides.showGroupRankInSubtotal;
  }
  if (typeof overrides.inkSaverMode === 'boolean') {
    clone.inkSaverMode = overrides.inkSaverMode;
  }
  const blocks: BulletinTemplateBlock[] = clone.blocks.map((block) => {
    if (block.type === 'officialHeader' && typeof overrides.periodLabelMode === 'string') {
      return { ...block, periodLabelMode: overrides.periodLabelMode as PeriodLabelMode };
    }
    if (block.type === 'subjectTable') {
      const nextScale =
        typeof overrides.appreciationScale === 'string'
          ? (overrides.appreciationScale as SubjectTableBlockSpec['appreciationScale'])
          : block.appreciationScale;
      const nextGrouping =
        overriddenScheme !== undefined
          ? (overriddenScheme === 'FLAT' ? 'flat' : 'byGroup')
          : block.grouping;
      return {
        ...block,
        appreciationScale: nextScale,
        grouping: nextGrouping,
        showGroupSubtotals: overriddenScheme === 'FLAT' ? false : block.showGroupSubtotals || overriddenScheme !== undefined,
      };
    }
    if (block.type === 'councilDecision' && Array.isArray(overrides.councilItems)) {
      return { ...block, items: overrides.councilItems as CouncilDecisionSpecItem[] };
    }
    if (block.type === 'signatures' && typeof overrides.showCensorSignature === 'boolean') {
      const hasVp = block.slots.includes('vicePrincipal');
      let slots = [...block.slots];
      if (overrides.showCensorSignature && !hasVp) {
        const idx = slots.indexOf('principal');
        if (idx >= 0) slots.splice(idx, 0, 'vicePrincipal');
        else slots.push('vicePrincipal');
      } else if (!overrides.showCensorSignature && hasVp) {
        slots = slots.filter((s) => s !== 'vicePrincipal');
      }
      return { ...block, slots };
    }
    return block;
  });
  clone.blocks = blocks;
  return deepFreezeSpec(clone);
}

export function mergePreviewIdentityKit(
  schoolId: string,
  storedKit: SchoolIdentityKitRecord | null,
  kitKo: Record<string, unknown> | null,
): SchoolIdentityKitRecord | null {
  if (!kitKo) return storedKit;
  return {
    id: storedKit?.id ?? 'preview-kit',
    schoolId,
    regionalDelegationFr: overrideStr(kitKo, 'regionalDelegationFr', storedKit?.regionalDelegationFr),
    regionalDelegationEn: overrideStr(kitKo, 'regionalDelegationEn', storedKit?.regionalDelegationEn),
    departmentalDelegationFr: overrideStr(kitKo, 'departmentalDelegationFr', storedKit?.departmentalDelegationFr),
    departmentalDelegationEn: overrideStr(kitKo, 'departmentalDelegationEn', storedKit?.departmentalDelegationEn),
    mottoFr: overrideStr(kitKo, 'mottoFr', storedKit?.mottoFr),
    mottoEn: overrideStr(kitKo, 'mottoEn', storedKit?.mottoEn),
    poBox: overrideStr(kitKo, 'poBox', storedKit?.poBox),
    city: overrideStr(kitKo, 'city', storedKit?.city),
    phone: overrideStr(kitKo, 'phone', storedKit?.phone),
    foundingYear:
      'foundingYear' in kitKo
        ? (typeof kitKo.foundingYear === 'number' ? kitKo.foundingYear : null)
        : storedKit?.foundingYear ?? null,
    authorizationNumber: overrideStr(kitKo, 'authorizationNumber', storedKit?.authorizationNumber),
    accentColor: overrideStr(kitKo, 'accentColor', storedKit?.accentColor),
    useCoatOfArms: typeof kitKo.useCoatOfArms === 'boolean' ? kitKo.useCoatOfArms : storedKit?.useCoatOfArms ?? false,
    logoAssetKey: storedKit?.logoAssetKey ?? null,
    coatOfArmsAssetKey: storedKit?.coatOfArmsAssetKey ?? null,
    stampAssetKey: storedKit?.stampAssetKey ?? null,
    principalSignatureAssetKey: storedKit?.principalSignatureAssetKey ?? null,
    censorSignatureAssetKey: storedKit?.censorSignatureAssetKey ?? null,
    referenceSpecimenAssetKey: storedKit?.referenceSpecimenAssetKey ?? null,
    referenceSpecimenMimeType: storedKit?.referenceSpecimenMimeType ?? null,
    updatedById: storedKit?.updatedById ?? null,
    createdAt: storedKit?.createdAt ?? new Date(),
    updatedAt: new Date(),
  };
}

export function parsePreviewScenario(raw: unknown): AtelierPreviewScenario | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  return {
    previewLanguage: r.previewLanguage === 'fr' || r.previewLanguage === 'en' ? r.previewLanguage : undefined,
    periodKind:
      r.periodKind === 'SEQUENCE' ||
      r.periodKind === 'TRIMESTER' ||
      r.periodKind === 'ANNUAL' ||
      r.periodKind === 'MONTHLY'
        ? r.periodKind
        : undefined,
    studentProfile: r.studentProfile === 'standard' || r.studentProfile === 'struggling' ? r.studentProfile : undefined,
  };
}

