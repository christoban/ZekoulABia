import { afterEach, describe, expect, it } from 'bun:test';
import PDFDocument from 'pdfkit';
import {
  applyAtelierSpecOverrides,
  sanitizeColumnsOverride,
} from '@application/reportCard/bulletinAtelierSpecOverrides';
import { renderAtelierPreviewPdf } from '@application/reportCard/bulletinAtelierPreview';
import {
  clearCustomTemplateSpecsForRestartSimulation,
  createNewTemplateSpecVersion,
  getTemplateSpecAnyStatus,
} from '@domain/templates/bulletinCatalog';
import type { SchoolIdentityKitRecord } from '@domain/ports/repositories/SchoolIdentityKitRepository';
import type { FooterGridBlockSpec, SubjectTableBlockSpec } from '@domain/types/bulletinTemplateSpec';
import { MeasuredPdfKitBulletinRenderer } from '@infrastructure/pdf/renderer/MeasuredPdfKitBulletinRenderer';
import { resolveBulletinTheme, resolveCellTextColor } from '@infrastructure/pdf/renderer/measuredThemeHelpers';

function capturePdfTexts(run: () => Promise<Buffer>): Promise<{ pdf: Buffer; texts: string[] }> {
  const texts: string[] = [];
  const proto = PDFDocument.prototype as unknown as {
    text: (...args: unknown[]) => unknown;
  };
  const originalText = proto.text;
  proto.text = function patchedText(...args: unknown[]) {
    if (typeof args[0] === 'string' && args[0].trim().length > 0) {
      texts.push(args[0]);
    }
    return originalText.apply(this, args);
  };
  return run()
    .then((pdf) => ({ pdf, texts }))
    .finally(() => {
      proto.text = originalText;
    });
}

const SAMPLE_KIT: SchoolIdentityKitRecord = {
  id: 'kit-v2',
  schoolId: 'school-v2',
  regionalDelegationFr: 'Délégation Régionale du Littoral',
  regionalDelegationEn: 'Regional Delegation of Littoral',
  departmentalDelegationFr: 'Délégation Départementale du Wouri',
  departmentalDelegationEn: 'Divisional Delegation of Wouri',
  mottoFr: 'Excellence — Rigueur — Réussite',
  mottoEn: 'Excellence — Rigor — Success',
  poBox: 'B.P. 450 Douala',
  city: 'Douala',
  phone: '+237 677 11 22 33',
  foundingYear: 1995,
  authorizationNumber: 'N° 99/MINESEC',
  accentColor: '#065f46',
  logoAssetKey: null,
  coatOfArmsAssetKey: null,
  stampAssetKey: null,
  principalSignatureAssetKey: null,
  censorSignatureAssetKey: null,
  useCoatOfArms: false,
  referenceSpecimenAssetKey: null,
  referenceSpecimenMimeType: null,
  updatedById: null,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

describe('Atelier Bulletins v2 — Lot 2 (Moteur PDFKit Déclaratif v2)', () => {
  afterEach(() => {
    clearCustomTemplateSpecsForRestartSimulation();
  });

  it('rejette toute clé de colonne inconnue ou injectée dans sanitizeColumnsOverride', () => {
    const cleaned = sanitizeColumnsOverride([
      { key: 'subjectName', labelFr: 'Discipline', labelEn: 'Subject', ratio: 25 },
      { key: '__proto__', labelFr: 'Hack', labelEn: 'Hack', ratio: 10 },
      { key: 'invalid_sql_col', labelFr: 'Bad', labelEn: 'Bad', ratio: 10 },
      { key: 'subjectAverage', labelFr: 'Moyenne', labelEn: 'Avg', ratio: 10, superGroup: 'RÉSULTATS' },
    ]);
    expect(cleaned).toHaveLength(2);
    expect(cleaned?.[0]?.key).toBe('subjectName');
    expect(cleaned?.[1]?.key).toBe('subjectAverage');
    expect(cleaned?.[1]?.superGroup).toBe('RÉSULTATS');
  });

  it('résout failMarkColor uniquement hors mode économique et pour les notes sous le seuil', () => {
    const colorTheme = resolveBulletinTheme({ failMarkColor: '#b91c1c' }, '#1e3a5f', false);
    const inkSaverTheme = resolveBulletinTheme({ failMarkColor: '#b91c1c' }, '#1e3a5f', true);

    const failingLine = {
      subjectId: 'm1',
      subjectName: 'Maths',
      coefficient: 4,
      groupKey: 'SCI',
      groupLabel: 'Sciences',
      groupOrder: 1,
      subjectAverage: 7.5,
      weightedScore: 30,
      subjectRank: 28,
      subjectTotalStudents: 35,
      classSubjectAverage: 11.2,
      minSubjectAverage: 4,
      maxSubjectAverage: 18,
    };
    const passingLine = { ...failingLine, subjectAverage: 14.5, weightedScore: 58 };

    expect(resolveCellTextColor('subjectAverage', failingLine, colorTheme, 10)).toBe('#b91c1c');
    expect(resolveCellTextColor('subjectAverage', passingLine, colorTheme, 10)).toBe('#0f172a');
    expect(resolveCellTextColor('subjectAverage', failingLine, inkSaverTheme, 10)).toBe('#0f172a');
  });

  it('dessine les en-têtes sur 2 niveaux (superGroup), les libellés personnalisés et les titres de signatures libres', async () => {
    const renderer = new MeasuredPdfKitBulletinRenderer();
    const base = getTemplateSpecAnyStatus('GENERAL_GROUPED_V1', 1)!;

    const customSpec = applyAtelierSpecOverrides(base, {
      theme: {
        headerBg: '#064e3b',
        bannerBg: '#065f46',
        subtotalBg: '#d1fae5',
        zebraBg: '#ecfdf5',
        borderColor: '#065f46',
        failMarkColor: '#b91c1c',
        fontFamily: 'serif',
        density: 'compact',
      },
      headerStyle: 'modern-band',
      logoPosition: 'left',
      studentCardColumns: 2,
      studentPhotoPosition: 'left',
      autoFitOnePage: true,
      columns: [
        { key: 'subjectName', labelFr: 'Discipline Scolaire', labelEn: 'Subject', ratio: 26, align: 'left' },
        { key: 'seq1Score', labelFr: 'Eval 1', labelEn: 'Test 1', ratio: 9, superGroup: 'ÉVALUATIONS' },
        { key: 'seq2Score', labelFr: 'Eval 2', labelEn: 'Test 2', ratio: 9, superGroup: 'ÉVALUATIONS' },
        { key: 'subjectAverage', labelFr: 'Moy. Finale', labelEn: 'Avg', ratio: 10, superGroup: 'BILAN' },
        { key: 'coefficient', labelFr: 'Coef', labelEn: 'Coef', ratio: 7, superGroup: 'BILAN' },
        { key: 'weightedScore', labelFr: 'Points', labelEn: 'Pts', ratio: 10, superGroup: 'BILAN' },
        { key: 'teacherComment', labelFr: 'Appréciation Prof', labelEn: 'Remarks', ratio: 29, align: 'left' },
      ],
      signatureLabels: {
        principal: 'La Directrice Générale',
        mainTeacher: 'Le Titulaire de Classe',
      },
    });

    const tableBlock = customSpec.blocks.find((b): b is SubjectTableBlockSpec => b.type === 'subjectTable');
    expect(tableBlock?.columns).toHaveLength(7);
    expect(customSpec.theme?.fontFamily).toBe('serif');

    const { pdf, texts } = await capturePdfTexts(() =>
      renderAtelierPreviewPdf({
        schoolId: 'school-v2',
        schoolName: 'Collège Bilingue de Douala',
        kit: SAMPLE_KIT,
        spec: customSpec,
        renderer,
        scenario: { studentProfile: 'struggling' },
      }),
    );

    expect(pdf.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    expect(texts.some((t) => t.includes('ÉVALUATIONS'))).toBe(true);
    expect(texts.some((t) => t.includes('BILAN'))).toBe(true);
    expect(texts.some((t) => t.includes('Discipline Scolaire'))).toBe(true);
    expect(texts.some((t) => t.includes('Moy. Finale'))).toBe(true);
    expect(texts.some((t) => t.includes('La Directrice Générale'))).toBe(true);
    expect(texts.some((t) => t.includes('Le Titulaire de Classe'))).toBe(true);
  });

  it('rend une grille de pied de page déclarative 3 colonnes et persiste theme lors du versionnage', async () => {
    const renderer = new MeasuredPdfKitBulletinRenderer();
    const base = getTemplateSpecAnyStatus('GENERAL_GROUPED_V1', 1)!;

    const withFooter = applyAtelierSpecOverrides(base, {
      headerStyle: 'framed',
      logoPosition: 'sides',
      theme: { fontFamily: 'serif', headerBg: '#1d4ed8' },
      signatureLabels: { principal: 'Le Principal' },
      footerGridColumns: [
        { content: 'conduct', titleFr: 'ASSIDUITÉ PERSO', titleEn: 'ATTENDANCE', widthRatio: 1 },
        { content: 'studentSummary', titleFr: 'SYNTHÈSE ÉLÈVE', titleEn: 'SUMMARY', widthRatio: 1 },
        { content: 'signatures', titleFr: 'CACHET DIRECTION', titleEn: 'HEAD VISA', widthRatio: 1 },
      ],
    });

    const fgBlock = withFooter.blocks.find((b): b is FooterGridBlockSpec => b.type === 'footerGrid');
    expect(fgBlock?.columns).toHaveLength(3);

    const versioned = createNewTemplateSpecVersion(withFooter, {
      schoolId: 'school-v2',
      name: 'Modèle Collège Douala v2',
      theme: withFooter.theme,
      blocks: structuredClone(withFooter.blocks),
      publish: true,
    });
    expect(versioned.theme?.fontFamily).toBe('serif');
    expect(versioned.theme?.headerBg).toBe('#1d4ed8');
    expect(Object.isFrozen(versioned.theme)).toBe(true);

    const { pdf, texts } = await capturePdfTexts(() =>
      renderAtelierPreviewPdf({
        schoolId: 'school-v2',
        schoolName: 'Collège Bilingue de Douala',
        kit: SAMPLE_KIT,
        spec: versioned,
        renderer,
      }),
    );

    expect(pdf.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    expect(texts.some((t) => t.includes('ASSIDUITÉ PERSO'))).toBe(true);
    expect(texts.some((t) => t.includes('SYNTHÈSE ÉLÈVE'))).toBe(true);
    expect(texts.some((t) => t.includes('CACHET DIRECTION'))).toBe(true);
    expect(texts.some((t) => t.includes('Le Principal'))).toBe(true);
  });
});

