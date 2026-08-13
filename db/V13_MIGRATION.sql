-- Amana Digital CRM v13 additive migration
ALTER TABLE messages ADD COLUMN recipient_id INTEGER REFERENCES users(id);
ALTER TABLE messages ADD COLUMN message_kind TEXT DEFAULT 'group' NOT NULL;
CREATE INDEX IF NOT EXISTS messages_recipient_id_idx ON messages(recipient_id);
CREATE INDEX IF NOT EXISTS messages_kind_idx ON messages(message_kind);
UPDATE users SET role='ADMIN'
WHERE lower(trim(email))='sahar@amanadigital.ma'
   OR lower(trim(username))='sahar';
