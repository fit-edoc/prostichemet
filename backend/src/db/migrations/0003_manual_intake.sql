CREATE UNIQUE INDEX IF NOT EXISTS crm_manual_content_unique
  ON crm_prospects (workspace_id, content_hash) WHERE source = 'manual';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'lead_feedback'::regclass AND conname = 'lead_feedback_outcome_check'
  ) THEN
    ALTER TABLE lead_feedback DROP CONSTRAINT IF EXISTS lead_feedback_action_check;
    ALTER TABLE lead_feedback ADD CONSTRAINT lead_feedback_outcome_check
      CHECK (action IN ('opened', 'contacted', 'replied', 'won', 'lost', 'bad_fit'));
  END IF;
END $$;
