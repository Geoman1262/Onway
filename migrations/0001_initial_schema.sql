-- ONWAY initial data model.
-- No names, phone numbers, email addresses, or message archives are stored.
-- Message rows are transient and must be deleted when a conversation ends.

CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  qr_token TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'deleted')),
  requests_paused INTEGER NOT NULL DEFAULT 0 CHECK (requests_paused IN (0, 1)),
  request_expiry_hours INTEGER NOT NULL DEFAULT 1 CHECK (request_expiry_hours BETWEEN 1 AND 5),
  created_at INTEGER NOT NULL,
  deleted_at INTEGER
);

CREATE TABLE visitors (
  id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
);

CREATE TABLE contact_requests (
  id TEXT PRIMARY KEY,
  owner_account_id TEXT NOT NULL REFERENCES accounts(id),
  visitor_id TEXT NOT NULL REFERENCES visitors(id),
  message TEXT NOT NULL CHECK (length(message) BETWEEN 1 AND 200),
  status TEXT NOT NULL CHECK (status IN ('pending', 'viewed', 'accepted', 'rejected', 'expired', 'cancelled')),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  responded_at INTEGER,
  UNIQUE (owner_account_id, visitor_id, status)
);

CREATE INDEX contact_requests_owner_status_expiry
  ON contact_requests(owner_account_id, status, expires_at);

CREATE INDEX contact_requests_visitor_owner
  ON contact_requests(visitor_id, owner_account_id, status);

CREATE TABLE visitor_blocks (
  owner_account_id TEXT NOT NULL REFERENCES accounts(id),
  visitor_id TEXT NOT NULL REFERENCES visitors(id),
  blocked_at INTEGER NOT NULL,
  PRIMARY KEY (owner_account_id, visitor_id)
);

CREATE TABLE conversations (
  id TEXT PRIMARY KEY,
  owner_account_id TEXT NOT NULL REFERENCES accounts(id),
  visitor_id TEXT NOT NULL REFERENCES visitors(id),
  request_id TEXT NOT NULL UNIQUE REFERENCES contact_requests(id),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'ended')),
  started_at INTEGER NOT NULL,
  ended_at INTEGER
);

CREATE UNIQUE INDEX one_active_conversation_per_owner
  ON conversations(owner_account_id)
  WHERE status = 'active';

CREATE TABLE conversation_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_role TEXT NOT NULL CHECK (sender_role IN ('owner', 'visitor')),
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 400),
  created_at INTEGER NOT NULL
);

CREATE INDEX conversation_messages_conversation
  ON conversation_messages(conversation_id, created_at);

CREATE TABLE scheduled_pauses (
  id TEXT PRIMARY KEY,
  owner_account_id TEXT NOT NULL REFERENCES accounts(id),
  starts_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL,
  CHECK (ends_at > starts_at)
);

CREATE INDEX scheduled_pauses_owner_time
  ON scheduled_pauses(owner_account_id, starts_at, ends_at);
