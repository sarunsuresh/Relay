DROP INDEX delivery_attempts_started_idx;
ALTER TABLE endpoints DROP COLUMN retry_enabled;
ALTER TABLE events DROP COLUMN origin;
