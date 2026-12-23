ALTER TABLE events ADD COLUMN origin text NOT NULL DEFAULT 'unknown'
  CHECK (origin IN ('unknown','webhook','api','playground'));
ALTER TABLE endpoints ADD COLUMN retry_enabled boolean NOT NULL DEFAULT false;
CREATE INDEX delivery_attempts_started_idx ON delivery_attempts(started_at);
