import type { StudentBulletinSnapshot } from '@domain/types/bulletinSnapshot';
import type {
  BulletinAppreciationScaleConfig,
  ClassProfileBlockSpec,
  ConductSummaryBlockSpec,
  CouncilDecisionBlockSpec,
  CouncilDecisionSpecItem,
  FooterGridBlockSpec,
  FooterGridColumnSpec,
  SignaturesBlockSpec,
} from '@domain/types/bulletinTemplateSpec';
import type { BulletinRenderOptions } from '@domain/ports/services/BulletinRendererPort';
import { resolveEffectiveCoteScale } from '@domain/services/bulletin/bulletinAppreciationScales';
import { formatAbsenceHoursDisplay } from '@application/reportCard/bulletinEnrichmentHelpers';
import type { FontSet, MeasuredPdfDoc } from './measuredHeaderHelpers';
import { formatRankLabel, resolveApcCote } from './measuredSubjectTableHelpers';
import { formatLocalizedNumber, formatLocalizedPercent } from './measuredFormatHelpers';
import type { ResolvedBulletinTheme } from './measuredThemeHelpers';

function ensureSpace(doc: MeasuredPdfDoc, neededHeight: number): void {
  const limit = doc.page.height - doc.page.margins.bottom;
  if (doc.y + neededHeight > limit) {
    doc.addPage();
  }
}

function drawFooterBoxTitle(
  doc: MeasuredPdfDoc,
  fonts: FontSet,
  x: number,
  y: number,
  w: number,
  title: string,
  theme: ResolvedBulletinTheme,
): void {
  doc.rect(x, y, w, 13).fillAndStroke(theme.subtotalBg, theme.borderColor);
  doc.font(fonts.bold).fontSize(7).fillColor('#0f172a')
    .text(title, x + 3, y + 3, { width: w - 6, align: 'center' });
}

function buildColumnLines(
  col: FooterGridColumnSpec,
  snapshot: StudentBulletinSnapshot,
  options: BulletinRenderOptions,
  context: {
    conductBlock?: ConductSummaryBlockSpec;
    classProfileBlock?: ClassProfileBlockSpec;
    councilBlock?: CouncilDecisionBlockSpec;
    scaleConfig?: BulletinAppreciationScaleConfig;
  },
): string[] {
  const isEn = options.language === 'en';
  const num = (v: number | undefined): string => formatLocalizedNumber(v, isEn, 2);
  const c = snapshot.conduct;
  const cp = snapshot.classProfile;
  const dec = snapshot.councilDecision;
  const mark = (v: boolean | undefined) => (v ? '[X]' : '[ ]');

  switch (col.content) {
    case 'conduct': {
      const fields = context.conductBlock?.fields ?? ['absJ', 'absNJ', 'late', 'warnings', 'blames', 'exclusions'];
      const lines: string[] = [];
      if (fields.includes('absJ')) lines.push(`${isEn ? 'Justified Abs.' : 'Abs. Justifiées'} : ${formatAbsenceHoursDisplay(c?.justifiedAbsenceHours, options.language)}`);
      if (fields.includes('absNJ')) lines.push(`${isEn ? 'Unjustified Abs.' : 'Abs. Non Justifiées'} : ${formatAbsenceHoursDisplay(c?.unjustifiedAbsenceHours, options.language)}`);
      if (fields.includes('totalHours')) lines.push(`${isEn ? 'Total Hours' : 'Total heures'} : ${formatAbsenceHoursDisplay(c?.totalAbsenceHours, options.language)}`);
      if (fields.includes('days')) lines.push(`${isEn ? 'Absent Days' : 'Jours absents'} : ${c?.totalAbsenceDays ?? 0}`);
      if (fields.includes('late')) lines.push(`${isEn ? 'Late' : 'Retards'} : ${c?.lateCount ?? 0}`);
      if (fields.includes('consignes')) lines.push(`${isEn ? 'Detentions' : 'Consignes'} : ${c?.consignesCount ?? 0}`);
      if (fields.includes('warnings')) lines.push(`${isEn ? 'Warnings' : 'Avertissements'} : ${c?.warningsCount ?? 0}`);
      if (fields.includes('blames')) lines.push(`${isEn ? 'Blames' : 'Blâmes'} : ${c?.blamesCount ?? 0}`);
      if (fields.includes('exclusions')) lines.push(`${isEn ? 'Exclusions' : 'Exclusions'} : ${c?.exclusionsCount ?? 0}`);
      return lines;
    }

    case 'classProfile': {
      const fields = context.classProfileBlock?.fields ?? ['classAverage', 'topAverage', 'lowAverage', 'passCount', 'passRate'];
      const lines: string[] = [];
      if (fields.includes('classAverage')) lines.push(`${isEn ? 'Class Average' : 'Moy. classe'} : ${cp ? `${num(cp.classAverage)} / 20` : '—'}`);
      if (fields.includes('topAverage')) lines.push(`${isEn ? 'Highest Avg' : 'Moy. 1er'} : ${cp ? `${num(cp.topAverage)} / 20` : '—'}`);
      if (fields.includes('lowAverage')) lines.push(`${isEn ? 'Lowest Avg' : 'Moy. dernier'} : ${cp ? `${num(cp.lowAverage)} / 20` : '—'}`);
      if (fields.includes('passCount')) lines.push(`${isEn ? 'Passed' : 'Admis'} : ${cp ? `${cp.passCount} / ${cp.classSize}` : '—'}`);
      if (fields.includes('passRate')) lines.push(`${isEn ? 'Pass Rate' : 'Taux réussite'} : ${cp ? formatLocalizedPercent(cp.passRate, isEn, 2) : '—'}`);
      return lines;
    }

    case 'studentSummary': {
      const coteScale = resolveEffectiveCoteScale(options.gradingPolicy?.scaleConfig, context.scaleConfig);
      const cote = resolveApcCote(snapshot.generalAverage, coteScale);
      const lines = [
        `${isEn ? 'Total Coef' : 'Total Coef'} : ${snapshot.totalCoefficient}`,
        `${isEn ? 'Total Points' : 'Total Points'} : ${num(snapshot.totalWeightedScore)}`,
        `${isEn ? 'General Average' : 'Moyenne Générale'} : ${num(snapshot.generalAverage)} / 20`,
        `${isEn ? 'Rank' : 'Rang'} : ${formatRankLabel(snapshot.rank, isEn)} / ${snapshot.totalStudents}`,
        `${isEn ? 'Grade' : 'Cote'} : ${cote}`,
      ];
      if (options.mention && options.mention !== '—') {
        lines.push(`Mention : ${options.mention}`);
      }
      return lines;
    }

    case 'councilDecision': {
      const items: CouncilDecisionSpecItem[] = context.councilBlock?.items ?? [
        'honorRoll',
        'encouragements',
        'congratulations',
        'workWarning',
        'blame',
      ];
      const lines: string[] = [];
      for (const item of items) {
        if (item === 'honorRoll') lines.push(`${mark(dec?.honorRoll)} ${isEn ? 'Honor Roll' : "Tableau d'honneur"}`);
        if (item === 'encouragements') lines.push(`${mark(dec?.encouragements)} Encouragements`);
        if (item === 'congratulations') lines.push(`${mark(dec?.congratulations)} ${isEn ? 'Congratulations' : 'Félicitations'}`);
        if (item === 'workWarning') lines.push(`${mark(dec?.workWarning)} ${isEn ? 'Work Warning' : 'Avert. travail'}`);
        if (item === 'conductWarning') lines.push(`${mark((c?.warningsCount ?? 0) > 0)} ${isEn ? 'Conduct Warning' : 'Avert. conduite'}`);
        if (item === 'warning') lines.push(`${mark((c?.warningsCount ?? 0) > 0)} ${isEn ? 'Warning' : 'Avertissement'}`);
        if (item === 'blame') lines.push(`${mark(dec?.workBlame || (c?.blamesCount ?? 0) > 0)} ${isEn ? 'Blame' : 'Blâme'}`);
        if (item === 'disciplinaryCouncil') lines.push(`[ ] ${isEn ? 'Disciplinary Council' : 'Conseil de discipline'}`);
        if (item === 'exclusion') lines.push(`${mark((c?.exclusionsCount ?? 0) > 0)} Exclusion`);
      }
      if (options.isAnnual && dec?.decision) {
        const lbl =
          dec.decision === 'PASS'
            ? (isEn ? 'Promoted' : 'Admis(e)')
            : dec.decision === 'REPEAT'
              ? (isEn ? 'Repeat' : 'Redouble')
              : (isEn ? 'Deliberation' : 'Délibération');
        lines.push(`${isEn ? 'Decision' : 'Décision'} : ${lbl}`);
      }
      return lines;
    }

    case 'observations': {
      const lines: string[] = [];
      if (options.classMasterComment?.trim()) {
        lines.push(`${isEn ? 'Class Master' : 'Prof. Principal'} : ${options.classMasterComment.trim()}`);
      }
      if (dec?.observations?.trim()) {
        lines.push(`${isEn ? 'Council' : 'Conseil'} : ${dec.observations.trim()}`);
      }
      if (lines.length === 0) {
        lines.push(isEn ? 'Class Master / Parent Remarks :' : 'Observations Prof. Principal / Parents :');
      }
      return lines;
    }

    case 'signatures':
      return [];
  }
}

export function drawConfigurableFooterGrid(
  doc: MeasuredPdfDoc,
  fonts: FontSet,
  footerBlock: FooterGridBlockSpec,
  snapshot: StudentBulletinSnapshot,
  options: BulletinRenderOptions,
  theme: ResolvedBulletinTheme,
  context: {
    conductBlock?: ConductSummaryBlockSpec;
    classProfileBlock?: ClassProfileBlockSpec;
    councilBlock?: CouncilDecisionBlockSpec;
    sigBlock?: SignaturesBlockSpec;
    scaleConfig?: BulletinAppreciationScaleConfig;
  },
): void {
  const cols = footerBlock.columns.slice(0, 3);
  if (cols.length === 0) return;

  const isEn = options.language === 'en';
  const left = doc.page.margins.left;
  const usableW = doc.page.width - left - doc.page.margins.right;
  const gap = 5;
  const totalRatio = cols.reduce((sum, c) => sum + (c.widthRatio && c.widthRatio > 0 ? c.widthRatio : 1), 0);
  const availW = usableW - gap * (cols.length - 1);
  const widths = cols.map((c) => (availW * (c.widthRatio && c.widthRatio > 0 ? c.widthRatio : 1)) / totalRatio);

  const linesByCol = cols.map((col) => buildColumnLines(col, snapshot, options, context));
  doc.font(fonts.regular).fontSize(7);
  const maxTextH = linesByCol.reduce((maxH, lines, idx) => {
    const h = lines.reduce((sum, l) => sum + doc.heightOfString(l, { width: Math.max(20, widths[idx]! - 8) }) + 1.5, 0);
    return Math.max(maxH, h);
  }, 46);

  const boxH = Math.max(theme.isCompact ? 76 : 86, Math.ceil(maxTextH + 22));
  ensureSpace(doc, boxH + 6);
  const y = doc.y;

  let x = left;
  cols.forEach((col, idx) => {
    const w = widths[idx]!;
    const title = isEn ? col.titleEn : col.titleFr;
    doc.rect(x, y, w, boxH).strokeColor(theme.borderColor).lineWidth(0.7).stroke();
    drawFooterBoxTitle(doc, fonts, x, y, w, title, theme);

    if (col.content === 'signatures') {
      const city = options.school.city?.trim();
      const dStr = (options.issuedAt ?? new Date()).toLocaleDateString(isEn ? 'en-GB' : 'fr-FR');
      const placeDate = city
        ? (isEn ? `${city}, ${dStr}` : `Fait à ${city}, le ${dStr}`)
        : (isEn ? `Date: ${dStr}` : `Fait le ${dStr}`);
      const principalTitle =
        context.sigBlock?.customLabels?.principal?.trim() ||
        (isEn ? 'The Principal' : "Le Chef d'établissement");

      doc.font(fonts.italic).fontSize(6.8).fillColor('#334155')
        .text(placeDate, x + 4, y + 16, { width: w - 8, align: 'right' });
      doc.font(fonts.bold).fontSize(7).fillColor('#0f172a')
        .text(principalTitle, x + 4, y + 25, { width: w - 8, align: 'center' });

      const mediaTop = y + 36;
      const mediaH = Math.max(18, boxH - 40);
      if (options.school.stampBuffer) {
        try {
          doc.image(options.school.stampBuffer, x + 6, mediaTop, { fit: [w * 0.44, mediaH] });
        } catch { /* ignore */ }
      }
      if (options.school.principalSignatureBuffer) {
        try {
          doc.image(options.school.principalSignatureBuffer, x + w * 0.48, mediaTop, { fit: [w * 0.46, mediaH] });
        } catch { /* ignore */ }
      }
    } else {
      const lines = linesByCol[idx]!;
      doc.font(fonts.regular).fontSize(7).fillColor('#0f172a')
        .text(lines.join('\n'), x + 4, y + 16, { width: w - 8, lineGap: 1.4 });
    }
    x += w + gap;
  });

  doc.y = y + boxH + 4;
}

