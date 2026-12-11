-- Persist each member's preferred language and keep message translations separate from originals.
ALTER TABLE users ADD COLUMN preferred_language TEXT NOT NULL DEFAULT 'ar'
  CHECK (preferred_language IN ('ar', 'en'));

CREATE TABLE IF NOT EXISTS dm_message_translations (
  message_id TEXT NOT NULL REFERENCES dm_messages(id) ON DELETE CASCADE,
  target_language TEXT NOT NULL CHECK (target_language IN ('ar', 'en')),
  translated_body TEXT NOT NULL,
  provider TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (message_id, target_language)
);
CREATE INDEX IF NOT EXISTS idx_dm_translations_language ON dm_message_translations(target_language, created_at);
