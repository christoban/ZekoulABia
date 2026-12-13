import type { BulletinSubjectSnapshotLine } from '@domain/types/bulletinSnapshot';
import type {
  BulletinThemeSpec,
  SubjectTableColumnKey,
} from '@domain/types/bulletinTemplateSpec';

export interface ResolvedBulletinTheme {
  headerBg: string;
  headerText: string;
  headerDivider: string;
  bannerBg: string;
  bannerText: string;
  subtotalBg: string;
  zebraBg: string;
  borderColor: string;
  failMarkColor: string | null;
  fontFamily: 'sans' | 'serif';
  isCompact: boolean;
}

export function sanitizeHexColor(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return null;
}

export function pickContrastTextColor(bgHex: string): string {
  const clean = bgHex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return '#0f172a';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.52 ? '#ffffff' : '#0f172a';
}

export function resolveBulletinTheme(
  theme: BulletinThemeSpec | undefined,
  schoolAccentColor: string | null | undefined,
  inkSaverMode: boolean,
): ResolvedBulletinTheme {
  const borderColor = sanitizeHexColor(theme?.borderColor) ?? '#334155';
  const fontFamily = theme?.fontFamily === 'serif' ? 'serif' : 'sans';
  const isCompact = theme?.density === 'compact';

  if (inkSaverMode) {
    return {
      headerBg: '#f1f5f9',
      headerText: '#0f172a',
      headerDivider: '#64748b',
      bannerBg: '#f1f5f9',
      bannerText: '#0f172a',
      subtotalBg: '#f8fafc',
      zebraBg: '#ffffff',
      borderColor: '#334155',
      failMarkColor: null,
      fontFamily,
      isCompact,
    };
  }

  const headerBg = sanitizeHexColor(theme?.headerBg) ?? '#1e293b';
  const headerText = sanitizeHexColor(theme?.headerText) ?? pickContrastTextColor(headerBg);
  const bannerBg = sanitizeHexColor(theme?.bannerBg) ?? sanitizeHexColor(schoolAccentColor) ?? '#e2e8f0';
  const bannerText = sanitizeHexColor(theme?.bannerText) ?? pickContrastTextColor(bannerBg);
  const subtotalBg = sanitizeHexColor(theme?.subtotalBg) ?? '#e2e8f0';
  const zebraBg = sanitizeHexColor(theme?.zebraBg) ?? '#f8fafc';
  const failMarkColor = sanitizeHexColor(theme?.failMarkColor);

  return {
    headerBg,
    headerText,
    headerDivider: headerText === '#ffffff' ? '#475569' : '#64748b',
    bannerBg,
    bannerText,
    subtotalBg,
    zebraBg,
    borderColor,
    failMarkColor,
    fontFamily,
    isCompact,
  };
}

export function getNumericScoreForFailCheck(
  line: BulletinSubjectSnapshotLine,
  key: SubjectTableColumnKey,
): number | null {
  switch (key) {
    case 'subjectAverage': return line.subjectAverage;
    case 'rawMark': return line.rawMark ?? line.subjectAverage;
    case 'seq1Score': return line.seq1Score ?? null;
    case 'seq2Score': return line.seq2Score ?? null;
    case 'seq3Score': return line.seq3Score ?? null;
    case 'seq4Score': return line.seq4Score ?? null;
    case 'seq5Score': return line.seq5Score ?? null;
    case 'seq6Score': return line.seq6Score ?? null;
    case 'trim1Average': return line.trim1Average ?? null;
    case 'trim2Average': return line.trim2Average ?? null;
    case 'trim3Average': return line.trim3Average ?? null;
    case 'classTestScore': return line.classTestScore ?? null;
    case 'terminalExamScore': return line.terminalExamScore ?? null;
    default: return null;
  }
}

export function resolveCellTextColor(
  key: SubjectTableColumnKey,
  line: BulletinSubjectSnapshotLine,
  theme: ResolvedBulletinTheme,
  passThresholdOn20 = 10,
): string {
  if (!theme.failMarkColor) return '#0f172a';
  const score = getNumericScoreForFailCheck(line, key);
  if (score === null || !Number.isFinite(score)) return '#0f172a';
  const threshold = key === 'rawMark' && line.maxMark && line.maxMark > 0
    ? (line.maxMark * passThresholdOn20) / 20
    : passThresholdOn20;
  return score < threshold ? theme.failMarkColor : '#0f172a';
}

