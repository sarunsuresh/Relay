-- Destructive: only use on disposable databases or after backing up the data.
DROP TABLE delivery_attempts;
DROP TABLE deliveries;
DROP TABLE events;
DROP TABLE endpoints;
DROP TABLE users;
DROP FUNCTION set_updated_at();
DROP TYPE attempt_status;
DROP TYPE delivery_status;
