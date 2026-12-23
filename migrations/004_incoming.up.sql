ALTER TABLE endpoints ADD COLUMN incoming_token text NOT NULL UNIQUE
  DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');

CREATE TABLE signup_codes (
  email text PRIMARY KEY,
  digest text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL
);
