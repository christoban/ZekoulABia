/**
 * APPLICATION LAYER — Use Case ExtraireModeleBulletinUseCase (Lot 3)
 *
 * Prend une photo smartphone ou la page 1 rendue d'un PDF numérique d'un bulletin d'école,
 * valide le binaire par magic bytes (PNG/JPEG <= 5 Mo), archive optionnellement le spécimen
 * dans FileStoragePort, invoque BulletinModelExtractorPort et garantit que la proposition
 * produite compile vers une BulletinTemplateSpec v2 valide.
 */
import type { FileStoragePort } from '@domain/ports/services/FileStoragePort';
import type {
  BulletinModelExtractorPort,
  ExtractedBulletinModelProposal,
} from '@domain/ports/services/BulletinModelExtractorPort';
import type {
  SchoolIdentityKitRecord,
  SchoolIdentityKitRepository,
} from '@domain/ports/repositories/SchoolIdentityKitRepository';
import type { SchoolRepository } from '@domain/ports/repositories/SchoolRepository';
import {
  GENERAL_GROUPED_V1,
  getTemplateSpecAnyStatus,
} from '@domain/templates/bulletinCatalog';
import { applyAtelierSpecOverrides } from './bulletinAtelierSpecOverrides';

const MAX_SPECIMEN_BYTES = 5 * 1024 * 1024; // 5 Mo

export class BulletinSpecimenError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 400,
    public readonly code: string = 'BULLETIN_SPECIMEN_INVALID',
  ) {
    super(message);
    this.name = 'BulletinSpecimenError';
  }
}

export function detectSpecimenImageMime(buf: Buffer): 'image/png' | 'image/jpeg' | null {
  if (buf.length < 8) return null;
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  if (isPng) return 'image/png';
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (isJpeg) return 'image/jpeg';
  return null;
}

function decodeBase64Payload(raw: string): Buffer {
  const trimmed = raw.trim();
  const base64Part = trimmed.startsWith('data:')
    ? trimmed.slice(trimmed.indexOf(',') + 1)
    : trimmed;
  if (!base64Part) {
    throw new BulletinSpecimenError('Fichier spécimen vide.', 400, 'EMPTY_SPECIMEN');
  }
  const buf = Buffer.from(base64Part, 'base64');
  if (buf.length === 0) {
    throw new BulletinSpecimenError('Contenu base64 invalide.', 400, 'INVALID_BASE64');
  }
  if (buf.length > MAX_SPECIMEN_BYTES) {
    throw new BulletinSpecimenError(
      'Le spécimen dépasse la taille maximale autorisée (5 Mo). Compressez ou recadrez l’image.',
      400,
      'SPECIMEN_TOO_LARGE',
    );
  }
  return buf;
}

export interface ExtractBulletinSpecimenInput {
  schoolId: string;
  imageDataUriOrBase64: string;
  extractedPdfText?: string;
  dominantColorHex?: string;
  persistSpecimen?: boolean;
  updatedById?: string | null;
}

export interface ExtractBulletinSpecimenOutput {
  proposal: ExtractedBulletinModelProposal;
  specimenAssetKey: string | null;
  specimenMimeType: 'image/png' | 'image/jpeg';
  identityKit: SchoolIdentityKitRecord | null;
}

export class ExtraireModeleBulletinUseCase {
  constructor(
    private readonly extractor: BulletinModelExtractorPort,
    private readonly schoolRepository: SchoolRepository,
    private readonly identityKitRepository: SchoolIdentityKitRepository,
    private readonly fileStorage: FileStoragePort,
  ) {}

  async execute(input: ExtractBulletinSpecimenInput): Promise<ExtractBulletinSpecimenOutput> {
    if (process.env.ENABLE_BULLETIN_AI_EXTRACTOR === 'false') {
      throw new BulletinSpecimenError(
        "L'extraction IA des modèles de bulletins est désactivée sur cet environnement (ENABLE_BULLETIN_AI_EXTRACTOR=false).",
        503,
        'BULLETIN_AI_EXTRACTOR_DISABLED',
      );
    }

    const school = await this.schoolRepository.findById(input.schoolId);
    if (!school) {
      throw new BulletinSpecimenError('Établissement introuvable.', 404, 'SCHOOL_NOT_FOUND');
    }
    const schoolObj = school.toObject();

    const buffer = decodeBase64Payload(input.imageDataUriOrBase64);
    const mimeType = detectSpecimenImageMime(buffer);
    if (!mimeType) {
      throw new BulletinSpecimenError(
        'Format d’image non pris en charge : fournissez une image PNG ou JPEG réelle (ou convertissez le PDF en image).',
        400,
        'UNSUPPORTED_SPECIMEN_FORMAT',
      );
    }

    let specimenAssetKey: string | null = null;
    let updatedKit: SchoolIdentityKitRecord | null = null;
    if (input.persistSpecimen !== false) {
      const ext = mimeType === 'image/png' ? 'png' : 'jpg';
      specimenAssetKey = `${input.schoolId}/bulletin-specimen/reference.${ext}`;
      await this.fileStorage.put(specimenAssetKey, buffer, mimeType, {
        schoolId: input.schoolId,
        purpose: 'bulletin-reference-specimen',
      });
      updatedKit = await this.identityKitRepository.upsert({
        schoolId: input.schoolId,
        referenceSpecimenAssetKey: specimenAssetKey,
        referenceSpecimenMimeType: mimeType,
        updatedById: input.updatedById ?? null,
      });
    } else {
      updatedKit = await this.identityKitRepository.findBySchoolId(input.schoolId);
    }

    const rawProposal = await this.extractor.extractFromSpecimen({
      imageBase64: buffer.toString('base64'),
      mimeType,
      extractedPdfText: input.extractedPdfText,
      dominantColorHex: input.dominantColorHex,
      schoolName: schoolObj.name,
      subsystem: schoolObj.subsystem,
      educationType: schoolObj.educationType,
    });

    // Vérification finale : s'assure que le baseSpecId existe et que les surcharges compilent sans erreur
    const resolvedBase = getTemplateSpecAnyStatus(rawProposal.baseSpecId, 1) ?? GENERAL_GROUPED_V1;
    const verifiedSpec = applyAtelierSpecOverrides(resolvedBase, {
      language: rawProposal.language,
      defaultGroupingScheme: rawProposal.defaultGroupingScheme,
      periodLabelMode: rawProposal.periodLabelMode,
      appreciationScale: rawProposal.appreciationScale,
      showGroupRankInSubtotal: rawProposal.showGroupRankInSubtotal,
      inkSaverMode: rawProposal.inkSaverMode,
      showCensorSignature: rawProposal.showCensorSignature,
      councilItems: rawProposal.councilItems,
      theme: rawProposal.theme,
      headerStyle: rawProposal.headerStyle,
      logoPosition: rawProposal.logoPosition,
      studentCardColumns: rawProposal.studentCardColumns,
      studentPhotoPosition: rawProposal.studentPhotoPosition,
      autoFitOnePage: rawProposal.autoFitOnePage,
      columns: rawProposal.columns,
      signatureLabels: rawProposal.signatureLabels,
      footerGridColumns: rawProposal.footerGridColumns,
    });

    return {
      proposal: {
        ...rawProposal,
        baseSpecId: verifiedSpec.id,
      },
      specimenAssetKey,
      specimenMimeType: mimeType,
      identityKit: updatedKit,
    };
  }

  async getStoredSpecimen(schoolId: string): Promise<{ buffer: Buffer; mimeType: string } | null> {
    const kit = await this.identityKitRepository.findBySchoolId(schoolId);
    const key = kit?.referenceSpecimenAssetKey;
    if (!key) return null;
    const stored = await this.fileStorage.get(key);
    if (!stored) return null;
    return {
      buffer: stored.buffer,
      mimeType: kit.referenceSpecimenMimeType || stored.contentType || 'image/jpeg',
    };
  }

  async purgeStoredSpecimen(schoolId: string, updatedById?: string | null): Promise<SchoolIdentityKitRecord | null> {
    const kit = await this.identityKitRepository.findBySchoolId(schoolId);
    if (kit?.referenceSpecimenAssetKey) {
      await this.fileStorage.delete(kit.referenceSpecimenAssetKey).catch(() => {});
    }
    if (!kit) return null;
    return this.identityKitRepository.upsert({
      schoolId,
      referenceSpecimenAssetKey: null,
      referenceSpecimenMimeType: null,
      updatedById: updatedById ?? null,
    });
  }
}

