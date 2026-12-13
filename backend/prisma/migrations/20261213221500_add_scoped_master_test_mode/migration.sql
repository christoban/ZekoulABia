-- Purely additive migration: scoped Mode Test per Master operator ("Mes écoles uniquement")
-- alongside platform-wide Mode Test (reserved to Principal Super Admin / Owner).

ALTER TABLE "PlatformSettings"
ADD COLUMN "disabledMasterUserIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

