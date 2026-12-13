-- Atelier des Bulletins v2 — colonnes purement additives et non destructives
-- 1) Isolation multi-tenant des versions custom de specs (NULL = Bibliothèque Master globale)
ALTER TABLE "BulletinTemplateSpecRecord" ADD COLUMN "schoolId" TEXT;
CREATE INDEX "BulletinTemplateSpecRecord_schoolId_idx" ON "BulletinTemplateSpecRecord"("schoolId");

-- 2) Conservation de la pièce témoin (photo ou PDF du bulletin d'origine) par établissement
ALTER TABLE "SchoolIdentityKit" ADD COLUMN "referenceSpecimenAssetKey" TEXT;
ALTER TABLE "SchoolIdentityKit" ADD COLUMN "referenceSpecimenMimeType" TEXT;

