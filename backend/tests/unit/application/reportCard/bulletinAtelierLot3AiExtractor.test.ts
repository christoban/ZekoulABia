import { afterEach, describe, expect, it } from 'bun:test';
import {
  BulletinSpecimenError,
  detectSpecimenImageMime,
  ExtraireModeleBulletinUseCase,
} from '@application/reportCard/ExtraireModeleBulletinUseCase';
import { applyAtelierSpecOverrides } from '@application/reportCard/bulletinAtelierSpecOverrides';
import { renderAtelierPreviewPdf } from '@application/reportCard/bulletinAtelierPreview';
import type {
  BulletinModelExtractorPort,
  BulletinSpecimenExtractionInput,
  ExtractedBulletinModelProposal,
} from '@domain/ports/services/BulletinModelExtractorPort';
import type {
  FileStoragePort,
  FileStorageReadResult,
  StoredFileObject,
} from '@domain/ports/services/FileStoragePort';
import type {
  SchoolIdentityKitRecord,
  SchoolIdentityKitRepository,
  UpsertSchoolIdentityKitInput,
} from '@domain/ports/repositories/SchoolIdentityKitRepository';
import type { SchoolRepository } from '@domain/ports/repositories/SchoolRepository';
import { School } from '@domain/entities/School';
import {
  GENERAL_GROUPED_V1,
  getTemplateSpecAnyStatus,
} from '@domain/templates/bulletinCatalog';
import { parseAndSanitizeAiProposalJson } from '@infrastructure/services/ai/GroqVisionBulletinExtractor';
import { MeasuredPdfKitBulletinRenderer } from '@infrastructure/pdf/renderer/MeasuredPdfKitBulletinRenderer';

// PNG minimal valide (header magic bytes + IHDR factice)
const VALID_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);
const VALID_JPEG_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);

function createInMemoryStorage(): FileStoragePort & { map: Map<string, { buf: Buffer; ct: string }> } {
  const map = new Map<string, { buf: Buffer; ct: string }>();
  return {
    driverName: 'local',
    map,
    async put(key, buffer, contentType): Promise<StoredFileObject> {
      map.set(key, { buf: buffer, ct: contentType });
      return { key, size: buffer.length, contentType };
    },
    async get(key): Promise<FileStorageReadResult | null> {
      const hit = map.get(key);
      return hit ? { buffer: hit.buf, contentType: hit.ct } : null;
    },
    async exists(key) { return map.has(key); },
    async delete(key) { map.delete(key); },
  };
}

function createInMemoryKitRepo(): SchoolIdentityKitRepository & { record: SchoolIdentityKitRecord | null } {
  let record: SchoolIdentityKitRecord | null = null;
  return {
    get record() { return record; },
    set record(v) { record = v; },
    async findBySchoolId(schoolId) {
      return record && record.schoolId === schoolId ? record : null;
    },
    async upsert(input: UpsertSchoolIdentityKitInput) {
      const now = new Date();
      record = {
        id: record?.id ?? 'kit-ai-1',
        schoolId: input.schoolId,
        regionalDelegationFr: input.regionalDelegationFr !== undefined ? input.regionalDelegationFr : (record?.regionalDelegationFr ?? null),
        regionalDelegationEn: input.regionalDelegationEn !== undefined ? input.regionalDelegationEn : (record?.regionalDelegationEn ?? null),
        departmentalDelegationFr: input.departmentalDelegationFr !== undefined ? input.departmentalDelegationFr : (record?.departmentalDelegationFr ?? null),
        departmentalDelegationEn: input.departmentalDelegationEn !== undefined ? input.departmentalDelegationEn : (record?.departmentalDelegationEn ?? null),
        mottoFr: input.mottoFr !== undefined ? input.mottoFr : (record?.mottoFr ?? null),
        mottoEn: input.mottoEn !== undefined ? input.mottoEn : (record?.mottoEn ?? null),
        poBox: input.poBox !== undefined ? input.poBox : (record?.poBox ?? null),
        city: input.city !== undefined ? input.city : (record?.city ?? null),
        phone: input.phone !== undefined ? input.phone : (record?.phone ?? null),
        foundingYear: input.foundingYear !== undefined ? input.foundingYear : (record?.foundingYear ?? null),
        authorizationNumber: input.authorizationNumber !== undefined ? input.authorizationNumber : (record?.authorizationNumber ?? null),
        accentColor: input.accentColor !== undefined ? input.accentColor : (record?.accentColor ?? null),
        logoAssetKey: input.logoAssetKey !== undefined ? input.logoAssetKey : (record?.logoAssetKey ?? null),
        coatOfArmsAssetKey: input.coatOfArmsAssetKey !== undefined ? input.coatOfArmsAssetKey : (record?.coatOfArmsAssetKey ?? null),
        stampAssetKey: input.stampAssetKey !== undefined ? input.stampAssetKey : (record?.stampAssetKey ?? null),
        principalSignatureAssetKey: input.principalSignatureAssetKey !== undefined ? input.principalSignatureAssetKey : (record?.principalSignatureAssetKey ?? null),
        censorSignatureAssetKey: input.censorSignatureAssetKey !== undefined ? input.censorSignatureAssetKey : (record?.censorSignatureAssetKey ?? null),
        referenceSpecimenAssetKey: input.referenceSpecimenAssetKey !== undefined ? input.referenceSpecimenAssetKey : (record?.referenceSpecimenAssetKey ?? null),
        referenceSpecimenMimeType: input.referenceSpecimenMimeType !== undefined ? input.referenceSpecimenMimeType : (record?.referenceSpecimenMimeType ?? null),
        useCoatOfArms: input.useCoatOfArms !== undefined ? input.useCoatOfArms : (record?.useCoatOfArms ?? false),
        updatedById: input.updatedById ?? null,
        createdAt: record?.createdAt ?? now,
        updatedAt: now,
      };
      return record;
    },
  };
}

function createFakeSchoolRepo(schoolId: string): SchoolRepository {
  const school = {
    id: schoolId,
    toObject: () => ({
      id: schoolId,
      name: 'Collège Pilote de Yaoundé',
      subdomain: 'college-pilote',
      status: 'ACTIVE',
      subsystem: 'FRANCOPHONE',
      educationType: 'GENERAL',
      maxStudents: 500,
      isActive: true,
      createdAt: new Date(),
    }),
  } as unknown as School;
  return {
    findById: async (id) => (id === schoolId ? school : null),
  } as unknown as SchoolRepository;
}

describe('Atelier Bulletins v2 — Lot 3 (Extraction IA Vision & Stockage Spécimen)', () => {
  const originalFlag = process.env.ENABLE_BULLETIN_AI_EXTRACTOR;

  afterEach(() => {
    if (originalFlag === undefined) delete process.env.ENABLE_BULLETIN_AI_EXTRACTOR;
    else process.env.ENABLE_BULLETIN_AI_EXTRACTOR = originalFlag;
  });

  it('détecte les magic bytes PNG/JPEG et rejette les fichiers spoofés', () => {
    expect(detectSpecimenImageMime(VALID_PNG_BYTES)).toBe('image/png');
    expect(detectSpecimenImageMime(VALID_JPEG_BYTES)).toBe('image/jpeg');
    expect(detectSpecimenImageMime(Buffer.from('<html>not an image</html>'))).toBeNull();
  });

  it('nettoie les balises <think>, rejette les clés hallucinées et borne les scores de confiance', () => {
    const rawGroqResponse = `
<think>
Je vois un bulletin camerounais vert avec 2 séquences et un pied de page à 3 colonnes.
</think>
\`\`\`json
{
  "baseSpecId": "UNKNOWN_HALLUCINATED_SPEC",
  "suggestedName": "Bulletin Collège Saint-Paul",
  "language": "fr",
  "defaultGroupingScheme": "GROUP_1_2_3",
  "headerStyle": "modern-band",
  "logoPosition": "left",
  "studentCardColumns": 2,
  "studentPhotoPosition": "left",
  "columns": [
    { "key": "subjectName", "labelFr": "Matières", "labelEn": "Subjects", "ratio": 28, "align": "left" },
    { "key": "__proto__", "labelFr": "Injecté", "ratio": 10 },
    { "key": "seq1Score", "labelFr": "S1", "labelEn": "S1", "ratio": 10, "superGroup": "NOTES" },
    { "key": "subjectAverage", "labelFr": "Moy", "labelEn": "Avg", "ratio": 12, "superGroup": "NOTES" }
  ],
  "councilItems": ["honorRoll", "fakeDistinction"],
  "footerGridColumns": [
    { "content": "conduct", "titleFr": "ASSIDUITÉ", "titleEn": "CONDUCT" },
    { "content": "hallucinatedBox", "titleFr": "FAKE" },
    { "content": "signatures", "titleFr": "DIRECTION", "titleEn": "PRINCIPAL" }
  ],
  "theme": { "headerBg": "#065f46", "failMarkColor": "#b91c1c", "fontFamily": "serif" },
  "signatureLabels": { "principal": "Le Principal" },
  "identityKitPatch": { "city": "Yaoundé", "mottoFr": "Travail et Rigueur" },
  "confidence": { "overall": 140, "header": 88, "table": -10, "footer": 75, "identity": 82 }
}
\`\`\`
`;

    const proposal = parseAndSanitizeAiProposalJson(rawGroqResponse, 'VISION', '#1e40af');
    expect(proposal.baseSpecId).toBe(GENERAL_GROUPED_V1.id);
    expect(proposal.columns).toHaveLength(3);
    expect(proposal.columns?.some((c) => c.key === ('__proto__' as string))).toBe(false);
    expect(proposal.councilItems).toEqual(['honorRoll']);
    expect(proposal.footerGridColumns).toHaveLength(2);
    expect(proposal.theme?.headerBg).toBe('#065f46');
    expect(proposal.theme?.bannerBg).toBe('#1e40af'); // hérité du dominantColorHex échantillonné
    expect(proposal.confidence.overall).toBe(100);
    expect(proposal.confidence.table).toBe(0);
    expect(proposal.rejectedKeys).toContain('baseSpecId:UNKNOWN_HALLUCINATED_SPEC');
    expect(proposal.rejectedKeys).toContain('column:__proto__');
    expect(proposal.rejectedKeys).toContain('councilItem:fakeDistinction');
    expect(proposal.rejectedKeys).toContain('footerContent:hallucinatedBox');
  });

  it('archive le spécimen, exécute l’extracteur, génère un PDF valide depuis la proposition et supporte la purge', async () => {
    const storage = createInMemoryStorage();
    const kitRepo = createInMemoryKitRepo();
    const schoolRepo = createFakeSchoolRepo('school-ai');

    const capturedInputs: BulletinSpecimenExtractionInput[] = [];
    const fakeExtractor: BulletinModelExtractorPort = {
      async extractFromSpecimen(input): Promise<ExtractedBulletinModelProposal> {
        capturedInputs.push(input);
        return {
          baseSpecId: 'GENERAL_GROUPED_V1',
          suggestedName: 'Collège Pilote — Modèle IA',
          language: 'fr',
          defaultGroupingScheme: 'SCI_LIT_OTHER',
          headerStyle: 'framed',
          logoPosition: 'sides',
          studentCardColumns: 2,
          studentPhotoPosition: 'left',
          theme: { headerBg: '#0f766e', bannerBg: '#0f766e', fontFamily: 'serif' },
          signatureLabels: { principal: 'La Directrice' },
          footerGridColumns: [
            { content: 'conduct', titleFr: 'CONDUITE', titleEn: 'CONDUCT', widthRatio: 1 },
            { content: 'signatures', titleFr: 'DIRECTION', titleEn: 'HEAD', widthRatio: 1 },
          ],
          identityKitPatch: { city: 'Yaoundé', mottoFr: 'Discipline & Travail', accentColor: '#0f766e' },
          confidence: { overall: 87, header: 90, table: 85, footer: 84, identity: 89 },
          source: 'VISION',
          warnings: [],
          rejectedKeys: [],
        };
      },
    };

    const uc = new ExtraireModeleBulletinUseCase(fakeExtractor, schoolRepo, kitRepo, storage);
    const out = await uc.execute({
      schoolId: 'school-ai',
      imageDataUriOrBase64: `data:image/png;base64,${VALID_PNG_BYTES.toString('base64')}`,
      extractedPdfText: 'MINESEC Collège Pilote de Yaoundé Bulletin Trimestre 1',
      dominantColorHex: '#0f766e',
      updatedById: 'master-1',
    });

    expect(out.specimenAssetKey).toBe('school-ai/bulletin-specimen/reference.png');
    expect(storage.map.has('school-ai/bulletin-specimen/reference.png')).toBe(true);
    expect(kitRepo.record?.referenceSpecimenAssetKey).toBe('school-ai/bulletin-specimen/reference.png');
    expect(capturedInputs).toHaveLength(1);
    expect(capturedInputs[0]?.extractedPdfText).toContain('Collège Pilote');

    // Vérifie que la proposition IA produit un vrai PDF sans erreur
    const baseSpec = getTemplateSpecAnyStatus(out.proposal.baseSpecId, 1)!;
    const compiledSpec = applyAtelierSpecOverrides(baseSpec, {
      language: out.proposal.language,
      defaultGroupingScheme: out.proposal.defaultGroupingScheme,
      headerStyle: out.proposal.headerStyle,
      logoPosition: out.proposal.logoPosition,
      studentCardColumns: out.proposal.studentCardColumns,
      studentPhotoPosition: out.proposal.studentPhotoPosition,
      theme: out.proposal.theme,
      signatureLabels: out.proposal.signatureLabels,
      footerGridColumns: out.proposal.footerGridColumns,
    });
    const pdf = await renderAtelierPreviewPdf({
      schoolId: 'school-ai',
      schoolName: 'Collège Pilote de Yaoundé',
      kit: kitRepo.record,
      spec: compiledSpec,
      renderer: new MeasuredPdfKitBulletinRenderer(),
    });
    expect(pdf.subarray(0, 5).toString('utf8')).toBe('%PDF-');

    // Lecture puis purge confidentialité
    const stored = await uc.getStoredSpecimen('school-ai');
    expect(stored?.mimeType).toBe('image/png');
    expect(stored?.buffer.equals(VALID_PNG_BYTES)).toBe(true);

    const purged = await uc.purgeStoredSpecimen('school-ai', 'master-1');
    expect(purged?.referenceSpecimenAssetKey).toBeNull();
    expect(storage.map.has('school-ai/bulletin-specimen/reference.png')).toBe(false);
  });

  it('refuse l’extraction avec 503 si ENABLE_BULLETIN_AI_EXTRACTOR=false et 400 sur faux binaire', async () => {
    const uc = new ExtraireModeleBulletinUseCase(
      { async extractFromSpecimen() { throw new Error('should not be called'); } },
      createFakeSchoolRepo('school-ai'),
      createInMemoryKitRepo(),
      createInMemoryStorage(),
    );

    process.env.ENABLE_BULLETIN_AI_EXTRACTOR = 'false';
    await expect(
      uc.execute({
        schoolId: 'school-ai',
        imageDataUriOrBase64: VALID_PNG_BYTES.toString('base64'),
      }),
    ).rejects.toMatchObject({ statusCode: 503, code: 'BULLETIN_AI_EXTRACTOR_DISABLED' });

    process.env.ENABLE_BULLETIN_AI_EXTRACTOR = 'true';
    await expect(
      uc.execute({
        schoolId: 'school-ai',
        imageDataUriOrBase64: Buffer.from('not-a-valid-image-at-all').toString('base64'),
      }),
    ).rejects.toBeInstanceOf(BulletinSpecimenError);
  });
});
