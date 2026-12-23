ALTER TABLE users
  ADD COLUMN workspace_name varchar(60) NOT NULL DEFAULT 'My workspace',
  ADD COLUMN avatar_color varchar(16) NOT NULL DEFAULT 'ember';

CREATE TABLE submission_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name varchar(60) NOT NULL,
  fingerprint text UNIQUE NOT NULL,
  suffix text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz
);
CREATE INDEX submission_keys_user_idx ON submission_keys(user_id);
