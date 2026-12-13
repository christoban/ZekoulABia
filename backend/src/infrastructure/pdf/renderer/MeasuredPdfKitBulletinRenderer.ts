/**
 * INFRASTRUCTURE LAYER — Adaptateur MeasuredPdfKitBulletinRenderer
 *
 * Implémente BulletinRendererPort avec PDFKit + polices TTF embarquées + calcul strict
 * des hauteurs de chaque cellule avant dessin (0 chevauchement, lisible en N&B).
 */
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import type { StudentBulletinSnapshot } from '@domain/types/bulletinSnapshot';
import type {
  BulletinTemplateSpec,
  ClassProfileBlockSpec,
  ConductSummaryBlockSpec,
  CouncilDecisionBlockSpec,
  FooterGridBlockSpec,
  SignaturesBlockSpec,
  VerifyQrBlockSpec,
} from '@domain/types/bulletinTemplateSpec';
import type {
  BulletinRendererPort,
  BulletinRenderOptions,
} from '@domain/ports/services/BulletinRendererPort';
import {
  DEFAULT_EMBEDDED_FONT_DIR,
  drawOfficialHeaderBlock,
  drawStudentCardBlock,
  registerEmbeddedFonts,
} from './measuredHeaderHelpers';
import { drawMeasuredSubjectTable } from './measuredSubjectTableHelpers';
import {
  drawClassProfileBlock,
  drawConductSummaryBlock,
  drawCouncilDecisionBlock,
  drawSignaturesAndQrBlock,
} from './measuredSummaryHelpers';
import {
  drawAnnualBilingualSummary,
  drawBilingualApcSummary,
  drawPrimaryPointsRatioSummary,
  drawTechnicalGroupedSummary,
} from './measuredFamilySummaryHelpers';
import { drawConfigurableFooterGrid } from './measuredConfigurableFooter';
import { resolveBulletinTheme } from './measuredThemeHelpers';
import {
  QR_QUIET_ZONE_MODULES,
  drawVerificationFooterStrip,
} from './measuredVerificationFooter';

function collectPdfBuffer(
  doc: InstanceType<typeof PDFDocument>,
  build: () => void,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    try {
      build();
      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

export const MIN_BULLETIN_FONT_SIZE = 7;

function resolveTableFontSize(snapshot: StudentBulletinSnapshot, templateSpec: BulletinTemplateSpec): number {
  const count = snapshot.subjectLines.length;
  if (templateSpec.theme?.density === 'compact') return MIN_BULLETIN_FONT_SIZE;
  const tableBlock = templateSpec.blocks.find((b) => b.type === 'subjectTable');
  if (tableBlock?.type === 'subjectTable' && tableBlock.autoFitOnePage && count >= 14) {
    return MIN_BULLETIN_FONT_SIZE;
  }
  if (templateSpec.layoutVariant === 'ANNUAL_BILINGUAL') return MIN_BULLETIN_FONT_SIZE;
  if (templateSpec.layoutVariant === 'PRIMARY_POINTS_RATIO') return MIN_BULLETIN_FONT_SIZE;
  return count >= 14 ? 7.2 : 7.6;
}

export async function generateBulletinQrPng(verifyUrl?: string): Promise<Buffer | null> {
  if (!verifyUrl) return null;
  return QRCode.toBuffer(verifyUrl, {
    type: 'png',
    errorCorrectionLevel: 'M',
    margin: QR_QUIET_ZONE_MODULES,
    scale: 6,
  }).catch(() => null);
}

function drawBulletinPageOnDoc(
  doc: InstanceType<typeof PDFDocument>,
  fonts: ReturnType<typeof registerEmbeddedFonts>,
  snapshot: StudentBulletinSnapshot,
  templateSpec: BulletinTemplateSpec,
  options: BulletinRenderOptions,
  qrBuffer: Buffer | null,
): void {
  const sigBlock = templateSpec.blocks.find((b): b is SignaturesBlockSpec => b.type === 'signatures');
  const qrBlock = templateSpec.blocks.find((b): b is VerifyQrBlockSpec => b.type === 'verifyQr');
  const footerGridBlock = templateSpec.blocks.find((b): b is FooterGridBlockSpec => b.type === 'footerGrid');
  const conductBlock = templateSpec.blocks.find((b): b is ConductSummaryBlockSpec => b.type === 'conductSummary');
  const classProfileBlock = templateSpec.blocks.find((b): b is ClassProfileBlockSpec => b.type === 'classProfile');
  const councilBlock = templateSpec.blocks.find((b): b is CouncilDecisionBlockSpec => b.type === 'councilDecision');
  const tableBlock = templateSpec.blocks.find((b) => b.type === 'subjectTable');
  const specScaleConfig = tableBlock?.type === 'subjectTable' ? tableBlock.scaleConfig : undefined;
  const baseFontSize = resolveTableFontSize(snapshot, templateSpec);
  const variant = templateSpec.layoutVariant;
  const hasConfigurableFooter = Boolean(footerGridBlock && footerGridBlock.columns.length > 0);
  const usesFamilyFooter =
    !hasConfigurableFooter &&
    (variant === 'ANNUAL_BILINGUAL' ||
      variant === 'TECHNICAL_GROUPED' ||
      variant === 'BILINGUAL_APC' ||
      variant === 'PRIMARY_POINTS_RATIO');

  const inkSaver = Boolean(templateSpec.inkSaverMode);
  const resolvedTheme = resolveBulletinTheme(templateSpec.theme, options.school.accentColor, inkSaver);

  for (const block of templateSpec.blocks) {
    switch (block.type) {
      case 'officialHeader':
        drawOfficialHeaderBlock(doc, fonts, block, options, inkSaver, resolvedTheme);
        break;
      case 'studentCard':
        drawStudentCardBlock(doc, fonts, block, snapshot, options, resolvedTheme);
        break;
      case 'subjectTable':
        drawMeasuredSubjectTable(doc, fonts, block, snapshot, options.language, baseFontSize, options, templateSpec);
        break;
      case 'classProfile':
        if (!usesFamilyFooter && !hasConfigurableFooter) {
          drawClassProfileBlock(doc, fonts, block, snapshot, options.language, options, specScaleConfig, inkSaver);
        }
        break;
      case 'councilDecision':
        if (!usesFamilyFooter && !hasConfigurableFooter) {
          drawCouncilDecisionBlock(doc, fonts, block, snapshot, options);
        }
        break;
      case 'conductSummary':
        if (!usesFamilyFooter && !hasConfigurableFooter) {
          drawConductSummaryBlock(doc, fonts, block, snapshot, options.language);
        }
        break;
      case 'signatures':
      case 'footerGrid':
      case 'verifyQr':
        break;
    }
  }

  if (hasConfigurableFooter && footerGridBlock) {
    drawConfigurableFooterGrid(doc, fonts, footerGridBlock, snapshot, options, resolvedTheme, {
      conductBlock,
      classProfileBlock,
      councilBlock,
      sigBlock,
      scaleConfig: specScaleConfig,
    });
    const gridHasSignatures = footerGridBlock.columns.some((c) => c.content === 'signatures');
    if (!gridHasSignatures && sigBlock) {
      drawSignaturesAndQrBlock(doc, fonts, sigBlock, options, inkSaver);
    }
  } else if (variant === 'ANNUAL_BILINGUAL') {
    drawAnnualBilingualSummary(doc, fonts, snapshot, options, inkSaver, councilBlock?.items);
  } else if (variant === 'TECHNICAL_GROUPED') {
    drawTechnicalGroupedSummary(doc, fonts, snapshot, options, inkSaver, councilBlock?.items);
  } else if (variant === 'BILINGUAL_APC') {
    drawBilingualApcSummary(doc, fonts, snapshot, options, inkSaver, councilBlock?.items);
  } else if (variant === 'PRIMARY_POINTS_RATIO') {
    drawPrimaryPointsRatioSummary(doc, fonts, snapshot, options, specScaleConfig, inkSaver);
  } else if (sigBlock) {
    drawSignaturesAndQrBlock(doc, fonts, sigBlock, options, inkSaver);
  }

  // Emplacement unique pour TOUTES les familles : sceau QR épuré en bas à droite (sans texte ni bandeau)
  drawVerificationFooterStrip(doc, fonts, qrBlock, options, qrBuffer);

  const noticeText =
    templateSpec.validationNotice ||
    (templateSpec.validationStatus === 'TO_VALIDATE' ? 'À VALIDER SUR UN BULLETIN RÉEL' : undefined);
  if (options.isPreview === true && noticeText) {
    const left = doc.page.margins.left;
    const usableW = doc.page.width - left - doc.page.margins.right;
    const yNotice = Math.min(doc.y + 1, doc.page.height - 14);
    doc.font(fonts.italic).fontSize(MIN_BULLETIN_FONT_SIZE).fillColor('#64748b')
      .text(`[${noticeText}]`, left, yNotice, { width: usableW, align: 'right' });
  }
}

export class MeasuredPdfKitBulletinRenderer implements BulletinRendererPort {
  readonly engineName = 'measured-pdfkit';

  async render(
    snapshot: StudentBulletinSnapshot,
    templateSpec: BulletinTemplateSpec,
    options: BulletinRenderOptions,
  ): Promise<Buffer> {
    const qrBlock = templateSpec.blocks.find((b): b is VerifyQrBlockSpec => b.type === 'verifyQr');
    const qrBuffer = qrBlock ? await generateBulletinQrPng(options.verifyUrl) : null;

    const doc = new PDFDocument({
      size: templateSpec.page.size,
      layout: templateSpec.page.orientation,
      margin: templateSpec.page.margin,
      bufferPages: true,
    });

    return collectPdfBuffer(doc, () => {
      const fonts = registerEmbeddedFonts(doc, DEFAULT_EMBEDDED_FONT_DIR, templateSpec.theme?.fontFamily ?? 'sans');
      drawBulletinPageOnDoc(doc, fonts, snapshot, templateSpec, options, qrBuffer);
    });
  }

  async renderBatch(
    items: Array<{ snapshot: StudentBulletinSnapshot; options: BulletinRenderOptions }>,
    templateSpec: BulletinTemplateSpec,
  ): Promise<Buffer[]> {
    const out: Buffer[] = [];
    for (const item of items) {
      out.push(await this.render(item.snapshot, templateSpec, item.options));
    }
    return out;
  }

  async renderMergedClassPdf(
    items: Array<{
      snapshot: StudentBulletinSnapshot;
      templateSpec: BulletinTemplateSpec;
      options: BulletinRenderOptions;
    }>,
  ): Promise<Buffer> {
    if (items.length === 0) {
      throw new Error('Aucun bulletin à fusionner dans le PDF de classe.');
    }
    const firstSpec = items[0]!.templateSpec;
    const qrBuffers = await Promise.all(
      items.map((item) => {
        const qrBlock = item.templateSpec.blocks.find((b): b is VerifyQrBlockSpec => b.type === 'verifyQr');
        return qrBlock ? generateBulletinQrPng(item.options.verifyUrl) : Promise.resolve(null);
      }),
    );

    const doc = new PDFDocument({
      size: firstSpec.page.size,
      layout: firstSpec.page.orientation,
      margin: firstSpec.page.margin,
      bufferPages: true,
    });

    return collectPdfBuffer(doc, () => {
      const fonts = registerEmbeddedFonts(doc, DEFAULT_EMBEDDED_FONT_DIR, firstSpec.theme?.fontFamily ?? 'sans');
      items.forEach((item, idx) => {
        if (idx > 0) {
          doc.addPage({
            size: item.templateSpec.page.size,
            layout: item.templateSpec.page.orientation,
            margin: item.templateSpec.page.margin,
          });
        }
        drawBulletinPageOnDoc(doc, fonts, item.snapshot, item.templateSpec, item.options, qrBuffers[idx] ?? null);
      });
    });
  }
}
