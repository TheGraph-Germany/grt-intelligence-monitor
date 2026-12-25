CREATE TABLE IF NOT EXISTS notifications (
 id TEXT PRIMARY KEY, category TEXT NOT NULL, digest TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('reserved','sent','uncertain')),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 sent_at TEXT, telegram_message_id INTEGER
);
