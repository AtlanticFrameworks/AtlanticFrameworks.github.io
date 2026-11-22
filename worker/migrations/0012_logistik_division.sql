-- Migration 0012: Add Logistiktruppe division
-- Run: cd worker && wrangler d1 execute bwrp-staff --file=migrations/0012_logistik_division.sql --remote

INSERT OR IGNORE INTO divisions (slug, name, color, icon, description, sub_roles) VALUES
  ('logistik', 'Logistiktruppe', '#f59e0b', 'truck', 'Nachschub, Transport und Instandsetzung.', '[]');
