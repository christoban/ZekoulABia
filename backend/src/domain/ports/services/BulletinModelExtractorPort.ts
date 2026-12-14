/**
 * DOMAIN LAYER — Port d'extraction IA d'un modèle de bulletin à partir d'un spécimen (photo ou PDF rendu)
 *
 * Contrat pur hexagonal : aucune dépendance vers Groq, PaddleOCR, Zod ou HTTP.
 * Toute clé retournée appartient au catalogue fermé de BulletinTemplateSpec v2.
 */
import type { BulletinGroupingScheme } from '@domain/services/bulletin/bulletinGroupingSchemes';
import type {
  BulletinThemeSpec,
  CouncilDecisionSpecItem,
  FooterGridColumnSpec,
  HeaderLogoPosition,
  OfficialHeaderStyle,
  PeriodLabelMode,
  SignatureSlotKey,
  SubjectTableColumnSpec,
} from '@domain/types/bulletinTemplateSpec';

export interface BulletinSpecimenExtractionInput {
  /** Image PNG ou JPEG encodée en base64 brut (sans préfixe data:) */
  imageBase64: string;
  mimeType: 'image/png' | 'image/jpeg';
  /** Texte vectoriel optionnel extrait côté client d'un PDF numérique (accroît fortement la précision) */
  extractedPdfText?: string;
  /** Couleur dominante échantillonnée côté client dans la zone d'en-tête (#rrggbb) */
  dominantColorHex?: string;
  /** Contexte établissement pour orienter les valeurs par défaut */
  schoolName?: string;
  subsystem?: string | null;
  educationType?: string | null;
}

export interface ExtractedIdentityKitPatch {
  regionalDelegationFr?: string | null;
  regionalDelegationEn?: string | null;
  departmentalDelegationFr?: string | null;
  departmentalDelegationEn?: string | null;
  mottoFr?: string | null;
  mottoEn?: string | null;
  poBox?: string | null;
  city?: string | null;
  phone?: string | null;
  foundingYear?: number | null;
  authorizationNumber?: string | null;
  accentColor?: string | null;
  useCoatOfArms?: boolean;
}

export interface BulletinExtractionConfidence {
  /** Score global 0..100 */
  overall: number;
  header: number;
  table: number;
  footer: number;
  identity: number;
}

export type BulletinExtractionSource = 'VISION' | 'PDF_TEXTE' | 'OCR_TEXTE' | 'HEURISTIC';

export interface ExtractedBulletinModelProposal {
  baseSpecId: string;
  suggestedName: string;
  language: 'fr' | 'en' | 'bilingual';
  defaultGroupingScheme: BulletinGroupingScheme;
  periodLabelMode?: PeriodLabelMode;
  appreciationScale?: 'A+/A/ECA/NA' | 'APC_TEXT' | 'FREE_TEXT';
  showGroupRankInSubtotal?: boolean;
  inkSaverMode?: boolean;
  showCensorSignature?: boolean;
  councilItems?: CouncilDecisionSpecItem[];
  theme?: BulletinThemeSpec;
  headerStyle?: OfficialHeaderStyle;
  logoPosition?: HeaderLogoPosition;
  studentCardColumns?: 1 | 2;
  studentPhotoPosition?: 'left' | 'right';
  autoFitOnePage?: boolean;
  columns?: SubjectTableColumnSpec[];
  signatureLabels?: Partial<Record<SignatureSlotKey, string>>;
  footerGridColumns?: FooterGridColumnSpec[] | null;
  identityKitPatch: ExtractedIdentityKitPatch;
  confidence: BulletinExtractionConfidence;
  source: BulletinExtractionSource;
  warnings: string[];
  rejectedKeys: string[];
}

export interface BulletinModelExtractorPort {
  extractFromSpecimen(input: BulletinSpecimenExtractionInput): Promise<ExtractedBulletinModelProposal>;
}

