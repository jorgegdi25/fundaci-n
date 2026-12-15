-- Separate namespace on the existing live database. No Sandbox or PayPal rows change.
CREATE SCHEMA IF NOT EXISTS wompi_live;
CREATE TABLE IF NOT EXISTS wompi_live.environment (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  environment text NOT NULL CHECK (environment='production')
);
INSERT INTO wompi_live.environment(singleton,environment) VALUES(true,'production') ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS wompi_live.donation_intents (
  id uuid PRIMARY KEY, access_hash text NOT NULL,
  amount integer NOT NULL CHECK (amount BETWEEN 1500 AND 100000000),
  cause text NOT NULL CHECK (cause IN ('general','el-cairo','sierra-nevada','amazonas','mhuysqa')),
  frequency text NOT NULL CHECK (frequency IN ('once','monthly')),
  lang text NOT NULL CHECK (lang IN ('es','en')),
  environment text NOT NULL DEFAULT 'production' CHECK (environment='production'),
  email text, consent jsonb, payment_source_id bigint, payment_source_type text,
  source_state text NOT NULL DEFAULT 'new', subscription_state text NOT NULL DEFAULT 'pending',
  anchor_day integer, next_charge_at timestamptz, cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS wompi_live.donation_attempts (
  reference text PRIMARY KEY, intent_id uuid NOT NULL REFERENCES wompi_live.donation_intents(id),
  transaction_id text UNIQUE, status text NOT NULL DEFAULT 'CREATED', cycle integer NOT NULL DEFAULT 0,
  due_at timestamptz NOT NULL DEFAULT now(), event_timestamp bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(intent_id,cycle)
);
CREATE TABLE IF NOT EXISTS wompi_live.donation_rate_limits (
  bucket text PRIMARY KEY, count integer NOT NULL DEFAULT 1, expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS wompi_live_due ON wompi_live.donation_intents(next_charge_at) WHERE subscription_state='active';
