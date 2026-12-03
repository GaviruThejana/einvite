ALTER TABLE "InvitationTemplate"
  ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "description" TEXT,
  ADD COLUMN "previewImage" TEXT,
  ADD COLUMN "config" JSONB;
