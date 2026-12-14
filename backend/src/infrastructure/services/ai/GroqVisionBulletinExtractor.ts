/**
 * INFRASTRUCTURE LAYER — Adaptateur GroqVisionBulletinExtractor
 *
 * Analyse une photo smartphone ou la page 1 rendue d'un bulletin PDF d'établissement
 * pour produire un brouillon `BulletinTemplateSpec v2` + `SchoolIdentityKit` strictement validé.
 *
 * Pipeline résilient :
 *  1. Vision IA Groq (`qwen/qwen3.6-27b`) sur l'image (+ texte vectoriel PDF si présent)
 *  2. Fallback OCR (`ml-service` PaddleOCR) ou texte PDF + Groq texte (`openai/gpt-oss-120b`)
 *  3. Validation stricte Zod + liste blanche des clés métier (zéro hallucination exécutable)
 */
import { z } from 'zod';
import type {
  BulletinExtractionSource,
  BulletinModelExtractorPort,
  BulletinSpecimenExtractionInput,
  ExtractedBulletinModelProposal,
  ExtractedIdentityKitPatch,
} from '@domain/ports/services/BulletinModelExtractorPort';
import type { BulletinGroupingScheme } from '@domain/services/bulletin/bulletinGroupingSchemes';
import {
  SUBJECT_TABLE_COLUMN_KEYS,
  type BulletinThemeSpec,
  type CouncilDecisionSpecItem,
  type FooterGridColumnSpec,
  type FooterGridContentKey,
  type PeriodLabelMode,
  type SignatureSlotKey,
  type SubjectTableColumnKey,
  type SubjectTableColumnSpec,
} from '@domain/types/bulletinTemplateSpec';
import {
  ANNUAL_BILINGUAL_SPEC_ID,
  BILINGUAL_APC_SPEC_ID,
  EN_SECONDARY_SPEC_ID,
  GENERAL_GROUPED_SPEC_ID,
  PRIMARY_POINTS_RATIO_EN_SPEC_ID,
  PRIMARY_POINTS_RATIO_FR_LABELS_SPEC_ID,
  TECH_GROUPED_SPEC_ID,
} from '@domain/templates/bulletinCatalog';

const ML_SERVICE_URL = process.env.ML_SERVICE_URL ?? process.env.TABPFN_SERVICE_URL ?? 'http://localhost:8001';
const GROQ_VISION_MODEL = process.env.GROQ_BULLETIN_VISION_MODEL || 'qwen/qwen3.6-27b';
const GROQ_TEXT_MODEL = process.env.GROQ_BULLETIN_TEXT_MODEL || 'openai/gpt-oss-120b';
const GROQ_TIMEOUT_MS = 45000;
const OCR_TIMEOUT_MS = 15000;

const VALID_BASE_SPECS = new Set<string>([
  GENERAL_GROUPED_SPEC_ID,
  TECH_GROUPED_SPEC_ID,
  BILINGUAL_APC_SPEC_ID,
  ANNUAL_BILINGUAL_SPEC_ID,
  EN_SECONDARY_SPEC_ID,
  PRIMARY_POINTS_RATIO_EN_SPEC_ID,
  PRIMARY_POINTS_RATIO_FR_LABELS_SPEC_ID,
]);
const VALID_COL_KEYS = new Set<string>(SUBJECT_TABLE_COLUMN_KEYS);
const VALID_SCHEMES = new Set<string>(['FLAT', 'GROUP_1_2_3', 'SCI_LIT_OTHER', 'TECH_GEN_PRO_DIV']);
const VALID_PERIOD_MODES = new Set<string>(['AUTO', 'EVALUATION', 'SEQUENCE', 'TRIMESTER', 'TERM', 'ANNUAL', 'MONTHLY']);
const VALID_COUNCIL_ITEMS = new Set<string>([
  'honorRoll', 'encouragements', 'congratulations', 'decision', 'observations',
  'warning', 'workWarning', 'conductWarning', 'blame', 'disciplinaryCouncil', 'exclusion',
]);
const VALID_FOOTER_CONTENTS = new Set<string>([
  'conduct', 'classProfile', 'councilDecision', 'studentSummary', 'signatures', 'observations',
]);

const RawAiResponseSchema = z.object({
  baseSpecId: z.string().optional(),
  suggestedName: z.string().optional(),
  language: z.enum(['fr', 'en', 'bilingual']).optional(),
  defaultGroupingScheme: z.string().optional(),
  periodLabelMode: z.string().optional(),
  appreciationScale: z.enum(['A+/A/ECA/NA', 'APC_TEXT', 'FREE_TEXT']).optional(),
  showGroupRankInSubtotal: z.boolean().optional(),
  inkSaverMode: z.boolean().optional(),
  showCensorSignature: z.boolean().optional(),
  councilItems: z.array(z.string()).optional(),
  headerStyle: z.enum(['classic', 'modern-band', 'framed']).optional(),
  logoPosition: z.enum(['center', 'left', 'sides']).optional(),
  studentCardColumns: z.union([z.literal(1), z.literal(2)]).optional(),
  studentPhotoPosition: z.enum(['left', 'right']).optional(),
  autoFitOnePage: z.boolean().optional(),
  theme: z.object({
    headerBg: z.string().optional().nullable(),
    bannerBg: z.string().optional().nullable(),
    subtotalBg: z.string().optional().nullable(),
    zebraBg: z.string().optional().nullable(),
    borderColor: z.string().optional().nullable(),
    failMarkColor: z.string().optional().nullable(),
    fontFamily: z.enum(['sans', 'serif']).optional(),
    density: z.enum(['normal', 'compact']).optional(),
  }).optional(),
  columns: z.array(z.object({
    key: z.string(),
    labelFr: z.string().optional(),
    labelEn: z.string().optional(),
    ratio: z.number().optional(),
    align: z.enum(['left', 'center', 'right']).optional(),
    superGroup: z.string().optional().nullable(),
  })).optional(),
  signatureLabels: z.object({
    parent: z.string().optional().nullable(),
    mainTeacher: z.string().optional().nullable(),
    vicePrincipal: z.string().optional().nullable(),
    principal: z.string().optional().nullable(),
  }).optional(),
  footerGridColumns: z.array(z.object({
    content: z.string(),
    titleFr: z.string().optional(),
    titleEn: z.string().optional(),
    widthRatio: z.number().optional(),
  })).optional().nullable(),
  identityKitPatch: z.object({
    regionalDelegationFr: z.string().optional().nullable(),
    regionalDelegationEn: z.string().optional().nullable(),
    departmentalDelegationFr: z.string().optional().nullable(),
    departmentalDelegationEn: z.string().optional().nullable(),
    mottoFr: z.string().optional().nullable(),
    mottoEn: z.string().optional().nullable(),
    poBox: z.string().optional().nullable(),
    city: z.string().optional().nullable(),
    phone: z.string().optional().nullable(),
    foundingYear: z.number().int().min(1900).max(2100).optional().nullable(),
    authorizationNumber: z.string().optional().nullable(),
    accentColor: z.string().optional().nullable(),
    useCoatOfArms: z.boolean().optional(),
  }).optional(),
  confidence: z.object({
    overall: z.number().optional(),
    header: z.number().optional(),
    table: z.number().optional(),
    footer: z.number().optional(),
    identity: z.number().optional(),
  }).optional(),
  notes: z.array(z.string()).optional(),
});

function stripThinkingAndFences(raw: string): string {
  const withoutThink = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fenced = withoutThink.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1]!.trim() : withoutThink;
  const first = candidate.indexOf('{');
  const last = candidate.lastIndexOf('}');
  if (first >= 0 && last > first) {
    return candidate.slice(first, last + 1);
  }
  return candidate;
}

function cleanHex(v: string | null | undefined): string | undefined {
  if (!v) return undefined;
  const t = v.trim();
  return /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/.test(t) ? t.toLowerCase() : undefined;
}

function clampConfidence(v: number | undefined, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.max(0, Math.min(100, Math.round(v)));
}

function buildBulletinExtractionPrompt(input: BulletinSpecimenExtractionInput, ocrText?: string): string {
  const textBlock = [input.extractedPdfText, ocrText]
    .filter((t): t is string => Boolean(t && t.trim().length > 0))
    .join('\n---\n')
    .slice(0, 3500);

  return [
    'Tu es un expert en ingénierie documentaire de bulletins scolaires camerounais (MINESEC / MINEDUB, francophone, anglophone, bilingue, technique, primaire).',
    'Ta mission : analyser ce spécimen de bulletin scolaire et retourner UNIQUEMENT un objet JSON valide reproduisant SA STRUCTURE, SES COULEURS, SES COLONNES, SON PIED DE PAGE et L’IDENTITÉ DE L’ÉTABLISSEMENT.',
    'RÈGLE STRICTE DE CONFIDENTIALITÉ : N’extrais JAMAIS aucun nom d’élève, matricule, date de naissance, note réelle ou photo d’élève. Extrais uniquement la structure du modèle et les mentions officielles de l’établissement.',
    input.schoolName ? `Établissement cible : ${input.schoolName} (sous-système: ${input.subsystem ?? 'inconnu'}, type: ${input.educationType ?? 'inconnu'}).` : '',
    input.dominantColorHex ? `Couleur dominante détectée dans l'en-tête : ${input.dominantColorHex}.` : '',
    `Valeurs autorisées pour baseSpecId : ${Array.from(VALID_BASE_SPECS).join(', ')}.`,
    `Valeurs autorisées pour defaultGroupingScheme : FLAT, GROUP_1_2_3, SCI_LIT_OTHER, TECH_GEN_PRO_DIV.`,
    `Valeurs autorisées pour columns[].key : ${SUBJECT_TABLE_COLUMN_KEYS.join(', ')}.`,
    `Valeurs autorisées pour footerGridColumns[].content : conduct, classProfile, councilDecision, studentSummary, signatures, observations.`,
    `Valeurs autorisées pour councilItems : ${Array.from(VALID_COUNCIL_ITEMS).join(', ')}.`,
    textBlock ? `Texte extrait du spécimen :\n"""\n${textBlock}\n"""` : '',
    'Réponds UNIQUEMENT par un JSON respectant exactement cette forme (sans commentaire ni texte hors JSON) :',
    '{"baseSpecId":"GENERAL_GROUPED_V1","suggestedName":"Modèle détecté","language":"fr|en|bilingual","defaultGroupingScheme":"SCI_LIT_OTHER","periodLabelMode":"TRIMESTER","appreciationScale":"A+/A/ECA/NA","showGroupRankInSubtotal":false,"inkSaverMode":false,"showCensorSignature":false,"headerStyle":"classic|modern-band|framed","logoPosition":"center|left|sides","studentCardColumns":1,"studentPhotoPosition":"right","autoFitOnePage":false,"councilItems":["honorRoll","encouragements","congratulations"],"theme":{"headerBg":"#1e293b","bannerBg":"#1e3a5f","subtotalBg":"#e2e8f0","zebraBg":"#f8fafc","borderColor":"#334155","failMarkColor":"#b91c1c","fontFamily":"sans","density":"normal"},"columns":[{"key":"subjectName","labelFr":"Matières","labelEn":"Subjects","ratio":24,"align":"left","superGroup":null}],"signatureLabels":{"principal":"Le Proviseur","vicePrincipal":null,"mainTeacher":"Prof. Principal","parent":"Parent / Tuteur"},"footerGridColumns":[{"content":"conduct","titleFr":"CONDUITE","titleEn":"CONDUCT","widthRatio":1}],"identityKitPatch":{"regionalDelegationFr":null,"regionalDelegationEn":null,"departmentalDelegationFr":null,"departmentalDelegationEn":null,"mottoFr":null,"mottoEn":null,"poBox":null,"city":null,"phone":null,"foundingYear":null,"authorizationNumber":null,"accentColor":null,"useCoatOfArms":false},"confidence":{"overall":80,"header":80,"table":80,"footer":75,"identity":80},"notes":[]}',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function parseAndSanitizeAiProposalJson(
  rawText: string,
  source: BulletinExtractionSource,
  dominantColorHex?: string,
  extraWarnings: string[] = [],
): ExtractedBulletinModelProposal {
  const warnings = [...extraWarnings];
  const rejectedKeys: string[] = [];

  const jsonText = stripThinkingAndFences(rawText);
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(jsonText);
  } catch {
    throw new Error('Réponse IA non parseable en JSON structuré.');
  }

  const zodRes = RawAiResponseSchema.safeParse(parsedJson);
  if (!zodRes.success) {
    throw new Error('La proposition IA ne respecte pas le schéma déclaratif attendu.');
  }
  const d = zodRes.data;

  const baseSpecId = d.baseSpecId && VALID_BASE_SPECS.has(d.baseSpecId)
    ? d.baseSpecId
    : GENERAL_GROUPED_SPEC_ID;
  if (d.baseSpecId && !VALID_BASE_SPECS.has(d.baseSpecId)) {
    rejectedKeys.push(`baseSpecId:${d.baseSpecId}`);
  }

  const defaultGroupingScheme: BulletinGroupingScheme =
    d.defaultGroupingScheme && VALID_SCHEMES.has(d.defaultGroupingScheme)
      ? (d.defaultGroupingScheme as BulletinGroupingScheme)
      : 'SCI_LIT_OTHER';

  const columns: SubjectTableColumnSpec[] = [];
  if (d.columns) {
    for (const c of d.columns) {
      if (!VALID_COL_KEYS.has(c.key)) {
        rejectedKeys.push(`column:${c.key}`);
        continue;
      }
      const labelFr = c.labelFr?.trim() || c.key;
      const labelEn = c.labelEn?.trim() || labelFr;
      columns.push({
        key: c.key as SubjectTableColumnKey,
        labelFr,
        labelEn,
        ratio: Math.min(60, Math.max(4, Math.round(c.ratio ?? 10))),
        ...(c.align ? { align: c.align } : {}),
        ...(c.superGroup?.trim() ? { superGroup: c.superGroup.trim() } : {}),
      });
    }
  }

  const councilItems: CouncilDecisionSpecItem[] = [];
  if (d.councilItems) {
    for (const item of d.councilItems) {
      if (VALID_COUNCIL_ITEMS.has(item)) councilItems.push(item as CouncilDecisionSpecItem);
      else rejectedKeys.push(`councilItem:${item}`);
    }
  }

  let footerGridColumns: FooterGridColumnSpec[] | null | undefined;
  if (d.footerGridColumns === null) {
    footerGridColumns = null;
  } else if (Array.isArray(d.footerGridColumns)) {
    const validCols: FooterGridColumnSpec[] = [];
    for (const fc of d.footerGridColumns.slice(0, 3)) {
      if (!VALID_FOOTER_CONTENTS.has(fc.content)) {
        rejectedKeys.push(`footerContent:${fc.content}`);
        continue;
      }
      validCols.push({
        content: fc.content as FooterGridContentKey,
        titleFr: fc.titleFr?.trim() || fc.content.toUpperCase(),
        titleEn: fc.titleEn?.trim() || fc.titleFr?.trim() || fc.content.toUpperCase(),
        widthRatio: fc.widthRatio && fc.widthRatio > 0 ? fc.widthRatio : 1,
      });
    }
    if (validCols.length > 0) footerGridColumns = validCols;
  }

  const theme: BulletinThemeSpec = {};
  if (d.theme) {
    const mapHex: Array<[keyof BulletinThemeSpec, string | null | undefined]> = [
      ['headerBg', d.theme.headerBg],
      ['bannerBg', d.theme.bannerBg],
      ['subtotalBg', d.theme.subtotalBg],
      ['zebraBg', d.theme.zebraBg],
      ['borderColor', d.theme.borderColor],
      ['failMarkColor', d.theme.failMarkColor],
    ];
    for (const [k, rawVal] of mapHex) {
      const hex = cleanHex(rawVal);
      if (hex) (theme as Record<string, string>)[k] = hex;
    }
    if (d.theme.fontFamily) theme.fontFamily = d.theme.fontFamily;
    if (d.theme.density) theme.density = d.theme.density;
  }
  const sampledHex = cleanHex(dominantColorHex);
  if (!theme.bannerBg && sampledHex) theme.bannerBg = sampledHex;

  const signatureLabels: Partial<Record<SignatureSlotKey, string>> = {};
  if (d.signatureLabels) {
    (['parent', 'mainTeacher', 'vicePrincipal', 'principal'] as const).forEach((k) => {
      const v = d.signatureLabels?.[k]?.trim();
      if (v) signatureLabels[k] = v;
    });
  }

  const kitRaw = d.identityKitPatch ?? {};
  const identityKitPatch: ExtractedIdentityKitPatch = {
    ...(kitRaw.regionalDelegationFr?.trim() ? { regionalDelegationFr: kitRaw.regionalDelegationFr.trim() } : {}),
    ...(kitRaw.regionalDelegationEn?.trim() ? { regionalDelegationEn: kitRaw.regionalDelegationEn.trim() } : {}),
    ...(kitRaw.departmentalDelegationFr?.trim() ? { departmentalDelegationFr: kitRaw.departmentalDelegationFr.trim() } : {}),
    ...(kitRaw.departmentalDelegationEn?.trim() ? { departmentalDelegationEn: kitRaw.departmentalDelegationEn.trim() } : {}),
    ...(kitRaw.mottoFr?.trim() ? { mottoFr: kitRaw.mottoFr.trim() } : {}),
    ...(kitRaw.mottoEn?.trim() ? { mottoEn: kitRaw.mottoEn.trim() } : {}),
    ...(kitRaw.poBox?.trim() ? { poBox: kitRaw.poBox.trim() } : {}),
    ...(kitRaw.city?.trim() ? { city: kitRaw.city.trim() } : {}),
    ...(kitRaw.phone?.trim() ? { phone: kitRaw.phone.trim() } : {}),
    ...(typeof kitRaw.foundingYear === 'number' ? { foundingYear: kitRaw.foundingYear } : {}),
    ...(kitRaw.authorizationNumber?.trim() ? { authorizationNumber: kitRaw.authorizationNumber.trim() } : {}),
    ...(cleanHex(kitRaw.accentColor) || sampledHex ? { accentColor: cleanHex(kitRaw.accentColor) ?? sampledHex } : {}),
    ...(typeof kitRaw.useCoatOfArms === 'boolean' ? { useCoatOfArms: kitRaw.useCoatOfArms } : {}),
  };

  if (d.notes && d.notes.length > 0) warnings.push(...d.notes.slice(0, 4));
  if (rejectedKeys.length > 0) {
    warnings.push(`${rejectedKeys.length} clé(s) hors catalogue ignorée(s) par sécurité.`);
  }

  return {
    baseSpecId,
    suggestedName: d.suggestedName?.trim() || 'Modèle extrait par IA',
    language: d.language ?? 'bilingual',
    defaultGroupingScheme,
    periodLabelMode:
      d.periodLabelMode && VALID_PERIOD_MODES.has(d.periodLabelMode)
        ? (d.periodLabelMode as PeriodLabelMode)
        : undefined,
    appreciationScale: d.appreciationScale,
    showGroupRankInSubtotal: d.showGroupRankInSubtotal,
    inkSaverMode: d.inkSaverMode,
    showCensorSignature: d.showCensorSignature,
    ...(councilItems.length > 0 ? { councilItems } : {}),
    ...(Object.keys(theme).length > 0 ? { theme } : {}),
    headerStyle: d.headerStyle,
    logoPosition: d.logoPosition,
    studentCardColumns: d.studentCardColumns,
    studentPhotoPosition: d.studentPhotoPosition,
    autoFitOnePage: d.autoFitOnePage,
    ...(columns.length >= 2 ? { columns } : {}),
    ...(Object.keys(signatureLabels).length > 0 ? { signatureLabels } : {}),
    ...(footerGridColumns !== undefined ? { footerGridColumns } : {}),
    identityKitPatch,
    confidence: {
      overall: clampConfidence(d.confidence?.overall, 72),
      header: clampConfidence(d.confidence?.header, 75),
      table: clampConfidence(d.confidence?.table, 72),
      footer: clampConfidence(d.confidence?.footer, 68),
      identity: clampConfidence(d.confidence?.identity, 75),
    },
    source,
    warnings,
    rejectedKeys,
  };
}

async function callGroqVision(prompt: string, imageBase64: string, mimeType: string): Promise<string | null> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) return null;
  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: GROQ_VISION_MODEL,
        messages: [{
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: `data:${mimeType};base64,${imageBase64}` } },
          ],
        }],
        max_tokens: 3200,
        temperature: 0.1,
      }),
      signal: AbortSignal.timeout(GROQ_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: unknown } }> };
    const content = data?.choices?.[0]?.message?.content;
    return typeof content === 'string' ? content : null;
  } catch {
    return null;
  }
}

async function callGroqText(prompt: string): Promise<string | null> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) return null;
  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: GROQ_TEXT_MODEL,
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 2400,
        temperature: 0.1,
      }),
      signal: AbortSignal.timeout(GROQ_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: unknown } }> };
    const content = data?.choices?.[0]?.message?.content;
    return typeof content === 'string' ? content : null;
  } catch {
    return null;
  }
}

async function callPaddleOcr(imageBase64: string): Promise<string | null> {
  try {
    const res = await fetch(`${ML_SERVICE_URL}/ocr/extract`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image_base64: imageBase64 }),
      signal: AbortSignal.timeout(OCR_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { text?: string };
    return typeof data.text === 'string' && data.text.trim().length > 0 ? data.text.trim() : null;
  } catch {
    return null;
  }
}

export class GroqVisionBulletinExtractor implements BulletinModelExtractorPort {
  async extractFromSpecimen(input: BulletinSpecimenExtractionInput): Promise<ExtractedBulletinModelProposal> {
    if (!process.env.GROQ_API_KEY) {
      throw new Error('Service IA Vision indisponible : variable GROQ_API_KEY non configurée.');
    }

    const warnings: string[] = [];
    const visionPrompt = buildBulletinExtractionPrompt(input);
    const visionRaw = await callGroqVision(visionPrompt, input.imageBase64, input.mimeType);
    if (visionRaw) {
      try {
        return parseAndSanitizeAiProposalJson(visionRaw, 'VISION', input.dominantColorHex, warnings);
      } catch {
        warnings.push('Réponse Vision IA incomplète — tentative de repli via analyse texte/OCR.');
      }
    } else {
      warnings.push('Modèle Vision Groq indisponible — bascule automatique vers le pipeline texte/OCR.');
    }

    const hasPdfText = Boolean(input.extractedPdfText && input.extractedPdfText.trim().length >= 30);
    const ocrText = hasPdfText ? null : await callPaddleOcr(input.imageBase64);
    if (!hasPdfText && !ocrText) {
      throw new Error(
        'Analyse IA impossible : ni le modèle Vision Groq ni le service OCR de secours n’ont pu lire ce spécimen. Vérifiez la netteté de la photo ou réessayez.',
      );
    }

    const fallbackSource: BulletinExtractionSource = hasPdfText ? 'PDF_TEXTE' : 'OCR_TEXTE';
    const textPrompt = buildBulletinExtractionPrompt(input, ocrText ?? undefined);
    const textRaw = await callGroqText(textPrompt);
    if (!textRaw) {
      throw new Error('Le service Groq texte n’a pas répondu dans les délais. Veuillez réessayer.');
    }
    return parseAndSanitizeAiProposalJson(textRaw, fallbackSource, input.dominantColorHex, warnings);
  }
}

