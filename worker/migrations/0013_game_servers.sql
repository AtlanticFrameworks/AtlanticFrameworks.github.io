-- Migration 0013: Running game servers, reported by the game every 60 s (POST /api/game/status)
-- Run: cd worker && wrangler d1 execute bwrp-staff --file=migrations/0013_game_servers.sql --remote

CREATE TABLE IF NOT EXISTS game_servers (
  job_id  TEXT    PRIMARY KEY,
  units   TEXT    NOT NULL DEFAULT '{}',
  event   TEXT,
  seen_at INTEGER NOT NULL
);
