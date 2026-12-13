/**
 * APPLICATION LAYER — Helpers de surcharge brouillon (Atelier des Bulletins v2)
 *
 * Centralise la traduction sécurisée des réglages UI (Lot 1 + Lot 2 déclaratif) vers
 * `BulletinTemplateSpec`, la fusion sans résidu du `SchoolIdentityKit`, et le scénario d'aperçu.
 */
import type { SchoolIdentityKitRecord } from '@domain/ports/repositories/SchoolIdentityKitRepository';
import {
  deepFreezeSpec,
  SUBJECT_TABLE_COLUMN_KEYS,
  type BulletinTemplateBlock,
  type BulletinTemplateSpec,
  type BulletinThemeSpec,
  type CouncilDecisionSpecItem,
  type CouncilDistinctionThresholds,
  type FooterGridBlockSpec,
  type FooterGridColumnSpec,
  type FooterGridContentKey,
  type HeaderLogoPosition,
  type OfficialHeaderStyle,
  type PeriodLabelMode,
  type SignatureSlotKey,
  type SubjectTableBlockSpec,
  type SubjectTableColumnKey,
  type SubjectTableColumnSpec,
} from '@domain/types/bulletinTemplateSpec';
import type { BulletinGroupingScheme } from '@domain/types/enums';
import type { AtelierPreviewScenario } from './bulletinAtelierPreview';

const VALID_COLUMN_KEY_SET = new Set<string>(SUBJECT_TABLE_COLUMN_KEYS);
const VALID_FOOTER_CONTENTS = new Set<FooterGridContentKey>([
  'conduct',
  'classProfile',
  'councilDecision',
  'studentSummary',
  'signatures',
  'observations',
]);
const VALID_SIGNATURE_SLOTS: ReadonlyArray<SignatureSlotKey> = [
  'parent',
  'mainTeacher',
  'vicePrincipal',
  'principal',
];

export function cleanOptionalStr(val: unknown): string | null | undefined {
  if (val === undefined) return undefined;
  if (val === null) return null;
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function cleanOptionalHex(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (/^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/.test(trimmed)) return trimmed.toLowerCase();
  return undefined;
}

function overrideStr(
  overrides: Record<string, unknown>,
  key: string,
  stored: string | null | undefined,
): string | null {
  if (key in overrides) return cleanOptionalStr(overrides[key]) ?? null;
  return stored ?? null;
}

function parseThemeOverride(
  baseTheme: BulletinThemeSpec | undefined,
  raw: unknown,
): BulletinThemeSpec | undefined {
  if (raw === null) return undefined;
  if (!raw || typeof raw !== 'object') return baseTheme;
  const src = raw as Record<string, unknown>;
  const next: BulletinThemeSpec = { ...(baseTheme ?? {}) };

  const hexFields = [
    'headerBg',
    'headerText',
    'bannerBg',
    'bannerText',
    'subtotalBg',
    'zebraBg',
    'borderColor',
    'failMarkColor',
  ] as const;

  for (const field of hexFields) {
    if (field in src) {
      const cleaned = cleanOptionalHex(src[field]);
      if (cleaned) next[field] = cleaned;
      else delete next[field];
    }
  }

  if ('fontFamily' in src) {
    if (src.fontFamily === 'serif' || src.fontFamily === 'sans') next.fontFamily = src.fontFamily;
    else delete next.fontFamily;
  }
  if ('density' in src) {
    if (src.density === 'compact' || src.density === 'normal') next.density = src.density;
    else delete next.density;
  }

  return Object.keys(next).length > 0 ? next : undefined;
}

export function sanitizeColumnsOverride(raw: unknown): SubjectTableColumnSpec[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const sanitized: SubjectTableColumnSpec[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.key !== 'string' || !VALID_COLUMN_KEY_SET.has(rec.key)) continue;
    const ratio = typeof rec.ratio === 'number' && Number.isFinite(rec.ratio) && rec.ratio > 0 ? rec.ratio : 8;
    const labelFr = typeof rec.labelFr === 'string' && rec.labelFr.trim() ? rec.labelFr.trim() : rec.key;
    const labelEn = typeof rec.labelEn === 'string' && rec.labelEn.trim() ? rec.labelEn.trim() : labelFr;
    const align = rec.align === 'left' || rec.align === 'center' || rec.align === 'right' ? rec.align : undefined;
    const superGroup = typeof rec.superGroup === 'string' && rec.superGroup.trim() ? rec.superGroup.trim() : undefined;
    sanitized.push({
      key: rec.key as SubjectTableColumnKey,
      labelFr,
      labelEn,
      ratio: Math.min(60, Math.max(3, Math.round(ratio))),
      ...(align ? { align } : {}),
      ...(superGroup ? { superGroup } : {}),
    });
  }
  return sanitized.length > 0 ? sanitized : undefined;
}

function sanitizeFooterGridColumns(raw: unknown): FooterGridColumnSpec[] | null | undefined {
  if (raw === null) return null;
  if (!Array.isArray(raw)) return undefined;
  if (raw.length === 0) return null;
  const out: FooterGridColumnSpec[] = [];
  for (const item of raw.slice(0, 3)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.content !== 'string' || !VALID_FOOTER_CONTENTS.has(rec.content as FooterGridContentKey)) {
      continue;
    }
    const titleFr = typeof rec.titleFr === 'string' && rec.titleFr.trim() ? rec.titleFr.trim() : rec.content;
    const titleEn = typeof rec.titleEn === 'string' && rec.titleEn.trim() ? rec.titleEn.trim() : titleFr;
    const widthRatio =
      typeof rec.widthRatio === 'number' && Number.isFinite(rec.widthRatio) && rec.widthRatio > 0
        ? rec.widthRatio
        : 1;
    out.push({
      content: rec.content as FooterGridContentKey,
      titleFr,
      titleEn,
      widthRatio,
    });
  }
  return out.length > 0 ? out : null;
}

function sanitizeDistinctionThresholds(raw: unknown): Partial<CouncilDistinctionThresholds> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const rec = raw as Record<string, unknown>;
  const out: Partial<CouncilDistinctionThresholds> = {};
  const numericFields = [
    'honorRollMinAverage',
    'honorRollMaxRank',
    'encouragementsMinAverage',
    'encouragementsMaxRank',
    'congratulationsMinAverage',
    'congratulationsMaxRank',
    'workWarningMaxAverage',
    'workBlameMaxAverage',
  ] as const;
  for (const f of numericFields) {
    const val = rec[f];
    if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
      out[f] = val;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeSignatureLabels(
  existing: Partial<Record<SignatureSlotKey, string>> | undefined,
  raw: unknown,
): Partial<Record<SignatureSlotKey, string>> | undefined {
  if (!raw || typeof raw !== 'object') return existing;
  const rec = raw as Record<string, unknown>;
  const next: Partial<Record<SignatureSlotKey, string>> = { ...(existing ?? {}) };
  for (const slot of VALID_SIGNATURE_SLOTS) {
    if (slot in rec) {
      const cleaned = cleanOptionalStr(rec[slot]);
      if (cleaned) next[slot] = cleaned;
      else delete next[slot];
    }
  }
  return Object.keys(next).length > 0 ? next : undefined;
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
  if ('theme' in overrides) {
    clone.theme = parseThemeOverride(clone.theme, overrides.theme);
  }

  const sanitizedCols = sanitizeColumnsOverride(overrides.columns);
  const sanitizedThresholds = sanitizeDistinctionThresholds(overrides.distinctionThresholds);
  const headerStyle: OfficialHeaderStyle | undefined =
    overrides.headerStyle === 'classic' ||
    overrides.headerStyle === 'modern-band' ||
    overrides.headerStyle === 'framed'
      ? overrides.headerStyle
      : undefined;
  const logoPosition: HeaderLogoPosition | undefined =
    overrides.logoPosition === 'center' ||
    overrides.logoPosition === 'left' ||
    overrides.logoPosition === 'sides'
      ? overrides.logoPosition
      : undefined;

  let blocks: BulletinTemplateBlock[] = clone.blocks.map((block) => {
    if (block.type === 'officialHeader') {
      return {
        ...block,
        ...(typeof overrides.periodLabelMode === 'string'
          ? { periodLabelMode: overrides.periodLabelMode as PeriodLabelMode }
          : {}),
        ...(headerStyle ? { headerStyle } : {}),
        ...(logoPosition ? { logoPosition } : {}),
      };
    }
    if (block.type === 'studentCard') {
      return {
        ...block,
        ...(overrides.studentCardColumns === 1 || overrides.studentCardColumns === 2
          ? { columns: overrides.studentCardColumns }
          : {}),
        ...(overrides.studentPhotoPosition === 'left' || overrides.studentPhotoPosition === 'right'
          ? { photoPosition: overrides.studentPhotoPosition }
          : {}),
      };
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
        showGroupSubtotals:
          overriddenScheme === 'FLAT' ? false : block.showGroupSubtotals || overriddenScheme !== undefined,
        ...(typeof overrides.autoFitOnePage === 'boolean' ? { autoFitOnePage: overrides.autoFitOnePage } : {}),
        ...(sanitizedCols ? { columns: sanitizedCols } : {}),
      };
    }
    if (block.type === 'councilDecision') {
      return {
        ...block,
        ...(Array.isArray(overrides.councilItems)
          ? { items: overrides.councilItems as CouncilDecisionSpecItem[] }
          : {}),
        ...(sanitizedThresholds
          ? { distinctionThresholds: { ...(block.distinctionThresholds ?? {}), ...sanitizedThresholds } }
          : {}),
      };
    }
    if (block.type === 'signatures') {
      let slots = [...block.slots];
      if (typeof overrides.showCensorSignature === 'boolean') {
        const hasVp = slots.includes('vicePrincipal');
        if (overrides.showCensorSignature && !hasVp) {
          const idx = slots.indexOf('principal');
          if (idx >= 0) slots.splice(idx, 0, 'vicePrincipal');
          else slots.push('vicePrincipal');
        } else if (!overrides.showCensorSignature && hasVp) {
          slots = slots.filter((s) => s !== 'vicePrincipal');
        }
      }
      const customLabels = sanitizeSignatureLabels(block.customLabels, overrides.signatureLabels);
      return {
        ...block,
        slots,
        ...(customLabels ? { customLabels } : {}),
      };
    }
    return block;
  });

  if ('footerGridColumns' in overrides) {
    const parsedFooterCols = sanitizeFooterGridColumns(overrides.footerGridColumns);
    blocks = blocks.filter((b) => b.type !== 'footerGrid');
    if (parsedFooterCols && parsedFooterCols.length > 0) {
      const footerBlock: FooterGridBlockSpec = { type: 'footerGrid', columns: parsedFooterCols };
      const qrIdx = blocks.findIndex((b) => b.type === 'verifyQr');
      if (qrIdx >= 0) blocks.splice(qrIdx, 0, footerBlock);
      else blocks.push(footerBlock);
    }
  }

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
