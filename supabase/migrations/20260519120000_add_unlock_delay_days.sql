ALTER TABLE modules ADD COLUMN IF NOT EXISTS unlock_delay_days integer NOT NULL DEFAULT 0;
