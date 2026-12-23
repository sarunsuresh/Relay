CREATE TYPE user_role AS ENUM ('user', 'admin');
ALTER TABLE users ADD COLUMN role user_role NOT NULL DEFAULT 'user';
CREATE UNIQUE INDEX users_single_admin ON users (role) WHERE role = 'admin';
