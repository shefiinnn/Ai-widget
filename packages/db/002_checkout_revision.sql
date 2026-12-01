ALTER TABLE sessions ADD COLUMN IF NOT EXISTS revision integer NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS revision integer NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS created timestamp NOT NULL DEFAULT now();
CREATE INDEX IF NOT EXISTS orders_session_revision ON orders(session,revision);
CREATE TABLE IF NOT EXISTS ingress_windows (bucket text PRIMARY KEY, count integer NOT NULL, expires_at timestamptz NOT NULL);
CREATE INDEX IF NOT EXISTS ingress_window_expiry ON ingress_windows(expires_at);
