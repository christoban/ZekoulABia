import { afterEach, describe, expect, it } from 'bun:test';
import PDFDocument from 'pdfkit';
import {
  applyAtelierSpecOverrides,
  mergePreviewIdentityKit,
  parsePreviewScenario,
} from '@application/reportCard/bulletinAtelierSpecOverrides';
import {
  buildFictitiousPreviewSnapshot,
  renderAtelierPreviewPdf,
} from '@application/reportCard/bulletinAtelierPreview';
import { buildCouncilDecisionSnapshot } from '@application/reportCard/bulletinEnrichmentHelpers';
import {
  clearCustomTemplateSpecsForRestartSimulation,
  createNewTemplateSpecVersion,
  getTemplateSpecAnyStatus,
  listAllTemplateSpecs,
  registerTemplateSpecVersion,
  TECH_GROUPED_SPEC_ID,
} from '@domain/templates/bulletinCatalog';
import type { SchoolIdentityKitRecord } from '@domain/ports/repositories/SchoolIdentityKitRepository';
import type { SignaturesBlockSpec, SubjectTableBlockSpec } from '@domain/types/bulletinTemplateSpec';
import { MeasuredPdfKitBulletinRenderer } from '@infrastructure/pdf/renderer/MeasuredPdfKitBulletinRenderer';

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
  id: 'kit-1',
  schoolId: 'school-1',
  regionalDelegationFr: 'Délégation Régionale du Centre',
  regionalDelegationEn: 'Regional Delegation of the Centre',
  departmentalDelegationFr: 'Délégation Départementale du Mfoundi',
  departmentalDelegationEn: 'Divisional Delegation of Mfoundi',
  mottoFr: 'Discipline - Travail - Succès',
  mottoEn: 'Discipline - Hardwork - Success',
  poBox: 'B.P. 1234 Yaoundé',
  city: 'Yaoundé',
  phone: '+237 699 00 00 00',
  foundingYear: 1988,
  authorizationNumber: 'N° 42/MINESEC',
  accentColor: '#1e3a5f',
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

describe('Atelier Bulletins v2 — Lot 1 (fiabilisation réglages, isolation multi-tenant, scénarios)', () => {
  afterEach(() => {
    clearCustomTemplateSpecsForRestartSimulation();
  });

  it('synchronise defaultGroupingScheme vers subjectTable.grouping et showGroupSubtotals', () => {
    const base = getTemplateSpecAnyStatus('GENERAL_GROUPED_V1', 1);
    expect(base).not.toBeNull();

    const flatSpec = applyAtelierSpecOverrides(base!, { defaultGroupingScheme: 'FLAT' });
    const flatTable = flatSpec.blocks.find((b): b is SubjectTableBlockSpec => b.type === 'subjectTable');
    expect(flatSpec.defaultGroupingScheme).toBe('FLAT');
    expect(flatTable?.grouping).toBe('flat');
    expect(flatTable?.showGroupSubtotals).toBe(false);

    const groupedSpec = applyAtelierSpecOverrides(flatSpec, { defaultGroupingScheme: 'SCI_LIT_OTHER' });
    const groupedTable = groupedSpec.blocks.find((b): b is SubjectTableBlockSpec => b.type === 'subjectTable');
    expect(groupedSpec.defaultGroupingScheme).toBe('SCI_LIT_OTHER');
    expect(groupedTable?.grouping).toBe('byGroup');
    expect(groupedTable?.showGroupSubtotals).toBe(true);
  });

  it('active et désactive le slot vicePrincipal via showCensorSignature', () => {
    const base = getTemplateSpecAnyStatus('GENERAL_GROUPED_V1', 1)!;
    const withCensor = applyAtelierSpecOverrides(base, { showCensorSignature: true });
    const sigWith = withCensor.blocks.find((b): b is SignaturesBlockSpec => b.type === 'signatures');
    expect(sigWith?.slots).toContain('vicePrincipal');

    const withoutCensor = applyAtelierSpecOverrides(withCensor, { showCensorSignature: false });
    const sigWithout = withoutCensor.blocks.find((b): b is SignaturesBlockSpec => b.type === 'signatures');
    expect(sigWithout?.slots).not.toContain('vicePrincipal');
  });

  it('permet d’effacer un champ texte du Kit d’identité en aperçu sans repli sur la valeur stockée', () => {
    const merged = mergePreviewIdentityKit('school-1', SAMPLE_KIT, {
      mottoFr: '',
      accentColor: '#0f766e',
      useCoatOfArms: true,
    });
    expect(merged).not.toBeNull();
    expect(merged?.mottoFr).toBeNull();
    expect(merged?.accentColor).toBe('#0f766e');
    expect(merged?.useCoatOfArms).toBe(true);
    expect(merged?.city).toBe('Yaoundé');
  });

  it('isole les specs personnalisées par schoolId dans listAllTemplateSpecs', () => {
    const base = getTemplateSpecAnyStatus('GENERAL_GROUPED_V1', 1)!;
    const specA = createNewTemplateSpecVersion(base, {
      name: 'Spec École A',
      schoolId: 'school-A',
      publish: true,
    });
    registerTemplateSpecVersion(specA);
    const specB = createNewTemplateSpecVersion(base, {
      name: 'Spec École B',
      schoolId: 'school-B',
      publish: true,
    });
    registerTemplateSpecVersion(specB);

    const listA = listAllTemplateSpecs({ includeDrafts: true, schoolId: 'school-A' });
    const listB = listAllTemplateSpecs({ includeDrafts: true, schoolId: 'school-B' });

    expect(listA.some((s) => s.name === 'Spec École A')).toBe(true);
    expect(listA.some((s) => s.name === 'Spec École B')).toBe(false);
    expect(listB.some((s) => s.name === 'Spec École B')).toBe(true);
    expect(listB.some((s) => s.name === 'Spec École A')).toBe(false);
    // Specs globales (schoolId null) visibles pour les deux
    expect(listA.some((s) => s.id === 'GENERAL_GROUPED_V1' && s.version === 1)).toBe(true);
    expect(listB.some((s) => s.id === 'GENERAL_GROUPED_V1' && s.version === 1)).toBe(true);
  });

  it('honore councilBlock.distinctionThresholds en production via buildCouncilDecisionSnapshot', () => {
    const strictDecision = buildCouncilDecisionSnapshot(
      { decision: 'PASS', observations: null },
      13.5,
      0,
      {
        isAnnual: false,
        thresholds: {
          honorRollMinAverage: 14,
          encouragementsMinAverage: 15,
          congratulationsMinAverage: 17,
        },
      },
    );
    expect(strictDecision?.honorRoll).toBe(false);
    expect(strictDecision?.encouragements).toBe(false);

    const relaxedDecision = buildCouncilDecisionSnapshot(
      { decision: 'PASS', observations: null },
      13.5,
      0,
      {
        isAnnual: false,
        thresholds: {
          honorRollMinAverage: 13,
          encouragementsMinAverage: 13.5,
          congratulationsMinAverage: 16,
        },
      },
    );
    expect(relaxedDecision?.honorRoll).toBe(true);
    expect(relaxedDecision?.encouragements).toBe(true);
    expect(relaxedDecision?.congratulations).toBe(false);
  });

  it('rend showGroupRankInSubtotal sur Famille A, filtre councilItems sur Famille B et respecte scenario EN + struggling', async () => {
    const renderer = new MeasuredPdfKitBulletinRenderer();

    // 1. Famille A avec showGroupRankInSubtotal = true → dessine "Rang :" dans les sous-totaux
    const famA = applyAtelierSpecOverrides(getTemplateSpecAnyStatus('GENERAL_GROUPED_V1', 1)!, {
      showGroupRankInSubtotal: true,
    });
    const resFamA = await capturePdfTexts(() =>
      renderAtelierPreviewPdf({
        schoolId: 'school-1',
        schoolName: 'Lycée Pilote',
        kit: SAMPLE_KIT,
        spec: famA,
        renderer,
      }),
    );
    expect(resFamA.pdf.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    expect(resFamA.texts.some((t) => t.includes('Rang :'))).toBe(true);

    // 2. Famille B avec councilItems restreint à ['honorRoll'] → n'affiche pas "Félicitations"
    const famB = applyAtelierSpecOverrides(getTemplateSpecAnyStatus(TECH_GROUPED_SPEC_ID, 1)!, {
      councilItems: ['honorRoll'],
      inkSaverMode: true,
    });
    const resFamB = await capturePdfTexts(() =>
      renderAtelierPreviewPdf({
        schoolId: 'school-1',
        schoolName: 'Lycée Technique Pilote',
        kit: SAMPLE_KIT,
        spec: famB,
        renderer,
      }),
    );
    expect(resFamB.pdf.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    expect(resFamB.texts.some((t) => /T\.H\./i.test(t))).toBe(true);
    expect(resFamB.texts.some((t) => /Félicitations/i.test(t))).toBe(false);
    expect(resFamB.texts.some((t) => /Encouragements/i.test(t))).toBe(false);

    // 3. Scénario EN + élève en difficulté sur spec bilingue → affiche la délégation EN et moyenne < 10
    const parsedScenario = parsePreviewScenario({
      previewLanguage: 'en',
      periodKind: 'SEQUENCE',
      studentProfile: 'struggling',
    });
    const snap = buildFictitiousPreviewSnapshot(famA, 10, parsedScenario);
    expect(snap.snapshot.generalAverage).toBeLessThan(10);
    expect(snap.periodName).toContain('Sequence');

    const resEn = await capturePdfTexts(() =>
      renderAtelierPreviewPdf({
        schoolId: 'school-1',
        schoolName: 'Lycée Pilote',
        kit: SAMPLE_KIT,
        spec: famA,
        renderer,
        scenario: parsedScenario,
      }),
    );
    expect(resEn.texts.some((t) => t.includes('Regional Delegation of the Centre'))).toBe(true);
  });
});
