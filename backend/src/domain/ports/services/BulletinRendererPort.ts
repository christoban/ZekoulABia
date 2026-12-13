/**
 * DOMAIN LAYER — Port de rendu des bulletins scolaires
 *
 * Contrat pur : prend un snapshot mathématiquement scellé, une spec déclarative JSON
 * et le contexte d'identité de l'école, et retourne le Buffer PDF final.
 * Ne réalise aucun calcul de moyenne ou de rang.
 */
import type { StudentBulletinSnapshot } from '@domain/types/bulletinSnapshot';
import type {
  BulletinAppreciationScaleConfig,
  BulletinTemplateSpec,
} from '@domain/types/bulletinTemplateSpec';

export interface SchoolIdentityRenderContext {
  schoolName: string;
  schoolMotto?: string | null;
  regionalDelegation?: string | null;
  departmentalDelegation?: string | null;
  city?: string | null;
  phone?: string | null;
  bp?: string | null;
  logoUrl?: string | null;
  coatOfArmsEnabled?: boolean;
  foundingYear?: number | null;
  authorizationNumber?: string | null;
  logoBuffer?: Buffer | null;
  coatOfArmsBuffer?: Buffer | null;
  stampBuffer?: Buffer | null;
  principalSignatureBuffer?: Buffer | null;
  censorSignatureBuffer?: Buffer | null;
  accentColor?: string | null;
}

export interface BulletinGradingPolicy {
  mode: string;
  evalCount?: number;
  classTestWeight?: number;
  terminalExamWeight?: number;
  ds1Weight?: number;
  ds2Weight?: number;
  compositionWeight?: number;
  passThresholdOn20?: number;
  scaleConfig?: BulletinAppreciationScaleConfig;
}

export interface BulletinRenderOptions {
  className: string;
  periodName: string;
  yearName: string;
  mention: string;
  classMasterComment?: string | null;
  isOfficial?: boolean;
  isAnnual?: boolean;
  /** true uniquement en aperçu (Atelier Master / Admin / spécimens) ; jamais sur un bulletin scellé */
  isPreview?: boolean;
  verifyUrl?: string;
  verifyBaseUrl?: string;
  verifyToken?: string;
  shortVerifyCode?: string;
  isDuplicate?: boolean;
  reprintCount?: number;
  seq1Label?: string;
  seq2Label?: string;
  language: 'fr' | 'en';
  school: SchoolIdentityRenderContext;
  gradingPolicy?: BulletinGradingPolicy;
  studentPhotoBuffer?: Buffer | null;
  issuedAt?: Date;
}

export interface BulletinRendererPort {
  readonly engineName: string;

  render(
    snapshot: StudentBulletinSnapshot,
    templateSpec: BulletinTemplateSpec,
    options: BulletinRenderOptions,
  ): Promise<Buffer>;

  renderBatch?(
    items: Array<{ snapshot: StudentBulletinSnapshot; options: BulletinRenderOptions }>,
    templateSpec: BulletinTemplateSpec,
  ): Promise<Buffer[]>;

  renderMergedClassPdf?(
    items: Array<{
      snapshot: StudentBulletinSnapshot;
      templateSpec: BulletinTemplateSpec;
      options: BulletinRenderOptions;
    }>,
  ): Promise<Buffer>;
}

