CREATE TABLE IF NOT EXISTS sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), token text NOT NULL UNIQUE, created timestamp NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS products (id text PRIMARY KEY,name text NOT NULL,category text NOT NULL,finish text NOT NULL,price integer NOT NULL CHECK(price>0),description text NOT NULL,image text NOT NULL);
CREATE TABLE IF NOT EXISTS lines(session uuid REFERENCES sessions NOT NULL, product text REFERENCES products NOT NULL,quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 20), PRIMARY KEY(session,product));
CREATE TABLE IF NOT EXISTS turns(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),session uuid REFERENCES sessions NOT NULL,client uuid NOT NULL,prompt text NOT NULL,reply jsonb,created timestamp NOT NULL DEFAULT now(),UNIQUE(session,client));
CREATE INDEX IF NOT EXISTS turns_history ON turns(session,created DESC);
CREATE TABLE IF NOT EXISTS orders(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),session uuid REFERENCES sessions NOT NULL,attempt uuid NOT NULL,amount integer NOT NULL,items jsonb NOT NULL,gateway text UNIQUE,status text NOT NULL DEFAULT 'pending',UNIQUE(session,attempt));
CREATE TABLE IF NOT EXISTS quotas(bucket text PRIMARY KEY,calls integer NOT NULL,tokens integer NOT NULL);
CREATE TABLE IF NOT EXISTS cart_actions(action text PRIMARY KEY, session uuid NOT NULL REFERENCES sessions);
CREATE TABLE IF NOT EXISTS payment_events(event text PRIMARY KEY, order_id uuid NOT NULL REFERENCES orders);
