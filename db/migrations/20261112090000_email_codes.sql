-- Email sign-in by one-time code (Jatin, 12 Nov 2026): an email address counts only once its owner has typed the
-- code we mailed to it. Password sign-up never checked the address, so anyone could claim any email.
CREATE TABLE IF NOT EXISTS email_codes (
  email      TEXT PRIMARY KEY,
  code_hash  TEXT NOT NULL,
  expires_at BIGINT NOT NULL,
  attempts   INTEGER NOT NULL DEFAULT 0,
  sent_at    BIGINT NOT NULL
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE;
-- Google has already checked these addresses
UPDATE users SET email_verified = TRUE WHERE google_sub IS NOT NULL AND email IS NOT NULL;
