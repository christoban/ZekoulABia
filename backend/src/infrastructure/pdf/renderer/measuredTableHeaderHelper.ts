import type {
  BulletinLayoutVariant,
  SubjectTableColumnSpec,
} from '@domain/types/bulletinTemplateSpec';
import type { FontSet, MeasuredPdfDoc } from './measuredHeaderHelpers';
import type { ResolvedBulletinTheme } from './measuredThemeHelpers';

export function resolveColumnHeaderLabel(
  col: SubjectTableColumnSpec,
  isEn: boolean,
  evalLabels: [string, string],
  layoutVariant?: BulletinLayoutVariant,
): string {
  const usesPeriodEvalNumbers =
    layoutVariant === 'BILINGUAL_APC' ||
    layoutVariant === 'TECHNICAL_GROUPED' ||
    layoutVariant === 'EN_SECONDARY';
  if (usesPeriodEvalNumbers) {
    if (col.key === 'seq1Score') return evalLabels[0];
    if (col.key === 'seq2Score') return evalLabels[1];
  }
  return isEn ? col.labelEn : col.labelFr;
}

interface SuperHeaderSpan {
  label: string;
  startIndex: number;
  endIndex: number;
  x: number;
  width: number;
}

function buildSuperHeaderSpans(
  cols: SubjectTableColumnSpec[],
  colWidths: number[],
  left: number,
): SuperHeaderSpan[] {
  const spans: SuperHeaderSpan[] = [];
  let x = left;
  let i = 0;
  while (i < cols.length) {
    const grp = cols[i]!.superGroup?.trim();
    if (!grp) {
      x += colWidths[i]!;
      i += 1;
      continue;
    }
    const startX = x;
    let spanW = colWidths[i]!;
    let j = i + 1;
    while (j < cols.length && cols[j]!.superGroup?.trim() === grp) {
      spanW += colWidths[j]!;
      j += 1;
    }
    spans.push({ label: grp, startIndex: i, endIndex: j - 1, x: startX, width: spanW });
    x += spanW;
    i = j;
  }
  return spans;
}

export function drawTableHeaderRow(
  doc: MeasuredPdfDoc,
  fonts: FontSet,
  cols: SubjectTableColumnSpec[],
  colWidths: number[],
  left: number,
  isEn: boolean,
  fontSize: number,
  evalLabels: [string, string],
  layoutVariant: BulletinLayoutVariant | undefined,
  theme: ResolvedBulletinTheme,
): void {
  const hdrFontSize = Math.max(7, fontSize - 0.2);
  doc.font(fonts.bold).fontSize(hdrFontSize);
  const totalW = colWidths.reduce((s, w) => s + w, 0);
  const hasSuperGroups = cols.some((c) => Boolean(c.superGroup?.trim()));

  if (!hasSuperGroups) {
    let headerH = cols.length >= 12 ? 16 : 18;
    cols.forEach((col, i) => {
      const label = resolveColumnHeaderLabel(col, isEn, evalLabels, layoutVariant);
      const h = doc.heightOfString(label, { width: Math.max(6, colWidths[i]! - 3) });
      if (h + 6 > headerH) headerH = Math.ceil(h + 6);
    });
    const y = doc.y;
    doc.rect(left, y, totalW, headerH).fillAndStroke(theme.headerBg, '#0f172a');
    let x = left;
    cols.forEach((col, i) => {
      const w = colWidths[i]!;
      const label = resolveColumnHeaderLabel(col, isEn, evalLabels, layoutVariant);
      if (i > 0) {
        doc.moveTo(x, y).lineTo(x, y + headerH).strokeColor(theme.headerDivider).lineWidth(0.4).stroke();
      }
      const textH = doc.heightOfString(label, { width: Math.max(6, w - 3) });
      const ty = y + Math.max(2, (headerH - textH) / 2);
      doc.font(fonts.bold).fontSize(hdrFontSize).fillColor(theme.headerText)
        .text(label, x + 1.5, ty, { width: Math.max(6, w - 3), align: col.align ?? 'center' });
      x += w;
    });
    doc.y = y + headerH;
    return;
  }

  // En-tête sur 2 niveaux (ligne supérieure de sur-groupes + ligne inférieure de colonnes)
  const superH = 13;
  let subH = 15;
  cols.forEach((col, i) => {
    const label = resolveColumnHeaderLabel(col, isEn, evalLabels, layoutVariant);
    const h = doc.heightOfString(label, { width: Math.max(6, colWidths[i]! - 3) });
    const needed = col.superGroup?.trim() ? h + 5 : Math.max(0, h + 6 - superH);
    if (needed > subH) subH = Math.ceil(needed);
  });

  const totalH = superH + subH;
  const y = doc.y;
  doc.rect(left, y, totalW, totalH).fillAndStroke(theme.headerBg, '#0f172a');

  const spans = buildSuperHeaderSpans(cols, colWidths, left);
  for (const span of spans) {
    doc.rect(span.x, y, span.width, superH).strokeColor(theme.headerDivider).lineWidth(0.5).stroke();
    doc.font(fonts.bold).fontSize(Math.max(6.8, hdrFontSize - 0.2)).fillColor(theme.headerText)
      .text(span.label, span.x + 2, y + 3, { width: Math.max(6, span.width - 4), align: 'center' });
  }

  let x = left;
  cols.forEach((col, i) => {
    const w = colWidths[i]!;
    const label = resolveColumnHeaderLabel(col, isEn, evalLabels, layoutVariant);
    const inGroup = Boolean(col.superGroup?.trim());
    const cellTop = inGroup ? y + superH : y;
    const cellH = inGroup ? subH : totalH;
    if (i > 0) {
      doc.moveTo(x, cellTop).lineTo(x, y + totalH).strokeColor(theme.headerDivider).lineWidth(0.4).stroke();
    }
    const textH = doc.heightOfString(label, { width: Math.max(6, w - 3) });
    const ty = cellTop + Math.max(2, (cellH - textH) / 2);
    doc.font(fonts.bold).fontSize(hdrFontSize).fillColor(theme.headerText)
      .text(label, x + 1.5, ty, { width: Math.max(6, w - 3), align: col.align ?? 'center' });
    x += w;
  });

  doc.y = y + totalH;
}

