-- Adds audit fields without rewriting or deleting existing prediction rows.
ALTER TABLE "predictions"
  ADD COLUMN IF NOT EXISTS "prediction_path" TEXT NOT NULL DEFAULT 'fast',
  ADD COLUMN IF NOT EXISTS "source" TEXT NOT NULL DEFAULT 'API',
  ADD COLUMN IF NOT EXISTS "model_name" TEXT NOT NULL DEFAULT 'MobileNetV3-Large',
  ADD COLUMN IF NOT EXISTS "model_version" TEXT NOT NULL DEFAULT 'unknown',
  ADD COLUMN IF NOT EXISTS "checkpoint_hash" TEXT,
  ADD COLUMN IF NOT EXISTS "cache_hit" BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS "predictions_prediction_path_created_at_idx"
  ON "predictions" ("prediction_path", "created_at" DESC);
