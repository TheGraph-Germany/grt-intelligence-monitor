-- V1.4 development database only. Never apply to production.
CREATE TABLE IF NOT EXISTS research_reports (
  report_id TEXT NOT NULL CHECK(length(report_id) BETWEEN 1 AND 200),
  revision INTEGER NOT NULL CHECK(revision >= 1),
  payload TEXT NOT NULL CHECK(json_valid(payload)),
  payload_sha256 TEXT NOT NULL CHECK(length(payload_sha256) = 64),
  received_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY(report_id, revision)
);
-- Reject conflicting revisions even under concurrent writes.
CREATE TRIGGER IF NOT EXISTS research_revision_immutable
BEFORE UPDATE ON research_reports
BEGIN
  SELECT RAISE(ABORT, 'immutable report revision');
END;
