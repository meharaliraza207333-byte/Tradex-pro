-- Additive USDT deposit/withdrawal schema foundation only.
-- Deliberately inserts no asset/network/provider configuration and enables no transactions.
-- Review against the intended database's migration history before deployment.

CREATE TABLE public.supported_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(12) NOT NULL UNIQUE,
  name varchar(80) NOT NULL,
  decimals integer NOT NULL DEFAULT 6 CHECK (decimals BETWEEN 0 AND 18),
  status varchar(16) NOT NULL DEFAULT 'DISABLED' CHECK (status IN ('ACTIVE','DISABLED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.supported_networks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id uuid NOT NULL REFERENCES public.supported_assets(id) ON DELETE RESTRICT,
  identifier varchar(40) NOT NULL UNIQUE,
  name varchar(40) NOT NULL,
  chain_identifier varchar(100),
  token_contract_address varchar(160),
  minimum_deposit numeric(38,18) CHECK (minimum_deposit IS NULL OR minimum_deposit > 0),
  minimum_withdrawal numeric(38,18) CHECK (minimum_withdrawal IS NULL OR minimum_withdrawal > 0),
  maximum_withdrawal numeric(38,18) CHECK (maximum_withdrawal IS NULL OR maximum_withdrawal >= minimum_withdrawal),
  required_confirmations integer CHECK (required_confirmations IS NULL OR required_confirmations > 0),
  withdrawal_fee numeric(38,18) CHECK (withdrawal_fee IS NULL OR withdrawal_fee >= 0),
  deposits_enabled boolean NOT NULL DEFAULT false,
  withdrawals_enabled boolean NOT NULL DEFAULT false,
  status varchar(16) NOT NULL DEFAULT 'DISABLED' CHECK (status IN ('ACTIVE','DISABLED','MAINTENANCE')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT supported_network_asset_identifier_unique UNIQUE (asset_id, identifier)
);
CREATE INDEX supported_networks_asset_status_idx ON public.supported_networks(asset_id,status);

CREATE TABLE public.deposit_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.tradex_users(id) ON DELETE RESTRICT,
  asset_id uuid NOT NULL REFERENCES public.supported_assets(id) ON DELETE RESTRICT,
  network_id uuid NOT NULL REFERENCES public.supported_networks(id) ON DELETE RESTRICT,
  address varchar(200) NOT NULL,
  provider_address_ref varchar(200),
  status varchar(16) NOT NULL DEFAULT 'INACTIVE' CHECK (status IN ('ACTIVE','INACTIVE','REVOKED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT deposit_addresses_user_network_unique UNIQUE (user_id,network_id)
);
CREATE INDEX deposit_addresses_network_address_idx ON public.deposit_addresses(network_id,address);

CREATE TABLE public.deposits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference varchar(48) NOT NULL UNIQUE,
  idempotency_key varchar(128) NOT NULL UNIQUE,
  user_id uuid NOT NULL REFERENCES public.tradex_users(id) ON DELETE RESTRICT,
  wallet_account_id uuid REFERENCES public.wallet_accounts(id) ON DELETE RESTRICT,
  asset_id uuid NOT NULL REFERENCES public.supported_assets(id) ON DELETE RESTRICT,
  network_id uuid NOT NULL REFERENCES public.supported_networks(id) ON DELETE RESTRICT,
  deposit_address_id uuid REFERENCES public.deposit_addresses(id) ON DELETE RESTRICT,
  transaction_hash varchar(160),
  from_address varchar(200),
  to_address varchar(200) NOT NULL,
  amount numeric(38,18) NOT NULL CHECK (amount > 0),
  status varchar(24) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','DETECTED','CONFIRMING','CONFIRMED','CREDITED','FAILED','REJECTED','UNDER_REVIEW')),
  block_number bigint,
  confirmations integer NOT NULL DEFAULT 0 CHECK (confirmations >= 0),
  credited_ledger_transaction_id uuid UNIQUE REFERENCES public.ledger_transactions(id) ON DELETE RESTRICT,
  detected_at timestamptz,
  confirmed_at timestamptz,
  credited_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT deposits_network_transaction_unique UNIQUE (network_id,transaction_hash)
);
CREATE INDEX deposits_user_created_idx ON public.deposits(user_id,created_at DESC);
CREATE INDEX deposits_status_created_idx ON public.deposits(status,created_at);

CREATE TABLE public.withdrawals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference varchar(48) NOT NULL UNIQUE,
  idempotency_key varchar(128) NOT NULL UNIQUE,
  user_id uuid NOT NULL REFERENCES public.tradex_users(id) ON DELETE RESTRICT,
  wallet_account_id uuid NOT NULL REFERENCES public.wallet_accounts(id) ON DELETE RESTRICT,
  asset_id uuid NOT NULL REFERENCES public.supported_assets(id) ON DELETE RESTRICT,
  network_id uuid NOT NULL REFERENCES public.supported_networks(id) ON DELETE RESTRICT,
  destination_address varchar(200) NOT NULL,
  amount numeric(38,18) NOT NULL CHECK (amount > 0),
  network_fee numeric(38,18) NOT NULL CHECK (network_fee >= 0),
  net_amount numeric(38,18) NOT NULL CHECK (net_amount > 0),
  status varchar(24) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','UNDER_REVIEW','APPROVED','PROCESSING','COMPLETED','REJECTED','CANCELLED','FAILED','REVERSED')),
  locked_ledger_transaction_id uuid UNIQUE REFERENCES public.ledger_transactions(id) ON DELETE RESTRICT,
  released_ledger_transaction_id uuid UNIQUE REFERENCES public.ledger_transactions(id) ON DELETE RESTRICT,
  transaction_hash varchar(160),
  block_number bigint,
  requested_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT withdrawals_amounts_consistent CHECK (net_amount <= amount AND network_fee + net_amount = amount),
  CONSTRAINT withdrawals_network_transaction_unique UNIQUE (network_id,transaction_hash)
);
CREATE INDEX withdrawals_user_requested_idx ON public.withdrawals(user_id,requested_at DESC);
CREATE INDEX withdrawals_status_requested_idx ON public.withdrawals(status,requested_at);

CREATE TABLE public.withdrawal_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  withdrawal_id uuid NOT NULL REFERENCES public.withdrawals(id) ON DELETE RESTRICT,
  reviewer_id uuid NOT NULL REFERENCES public.tradex_users(id) ON DELETE RESTRICT,
  decision varchar(16) NOT NULL CHECK (decision IN ('APPROVED','REJECTED')),
  reason varchar(500) NOT NULL CHECK (length(btrim(reason)) >= 8),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX withdrawal_reviews_withdrawal_time_idx ON public.withdrawal_reviews(withdrawal_id,created_at);
CREATE INDEX withdrawal_reviews_reviewer_time_idx ON public.withdrawal_reviews(reviewer_id,created_at DESC);

CREATE TABLE public.blockchain_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  network_id uuid NOT NULL REFERENCES public.supported_networks(id) ON DELETE RESTRICT,
  deposit_id uuid REFERENCES public.deposits(id) ON DELETE RESTRICT,
  provider_event_id varchar(200) NOT NULL,
  event_type varchar(40) NOT NULL,
  transaction_hash varchar(160) NOT NULL,
  payload_digest char(64) NOT NULL,
  status varchar(16) NOT NULL DEFAULT 'RECEIVED' CHECK (status IN ('RECEIVED','PROCESSING','PROCESSED','FAILED')),
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  CONSTRAINT blockchain_events_network_provider_id_unique UNIQUE (network_id,provider_event_id)
);
CREATE INDEX blockchain_events_network_tx_idx ON public.blockchain_events(network_id,transaction_hash);
CREATE INDEX blockchain_events_status_received_idx ON public.blockchain_events(status,received_at);

CREATE TABLE public.deposit_provider_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  network_id uuid NOT NULL UNIQUE REFERENCES public.supported_networks(id) ON DELETE RESTRICT,
  provider_name varchar(80) NOT NULL,
  provider_account_ref varchar(200),
  credential_reference varchar(240),
  enabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.withdrawal_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  withdrawal_id uuid NOT NULL REFERENCES public.withdrawals(id) ON DELETE RESTRICT,
  admin_user_id uuid NOT NULL REFERENCES public.tradex_users(id) ON DELETE RESTRICT,
  action varchar(40) NOT NULL,
  previous jsonb,
  next jsonb,
  reason varchar(500) NOT NULL CHECK (length(btrim(reason)) >= 8),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX withdrawal_audit_withdrawal_time_idx ON public.withdrawal_audit_logs(withdrawal_id,created_at DESC);
CREATE INDEX withdrawal_audit_admin_time_idx ON public.withdrawal_audit_logs(admin_user_id,created_at DESC);

-- Add catalog keys only. No roles receive these permissions in this milestone.
INSERT INTO public.permissions(permission_key,description,module) VALUES
  ('deposits.read','Read deposit records.','deposits'),
  ('withdrawals.read','Read withdrawal records.','withdrawals'),
  ('withdrawals.review','Approve or reject withdrawal requests.','withdrawals'),
  ('network_config.read','Read verified network configuration.','network_config'),
  ('network_config.manage','Manage verified network configuration.','network_config'),
  ('withdrawal_settings.manage','Manage withdrawal limits and settings.','withdrawals')
ON CONFLICT (permission_key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.prevent_withdrawal_audit_mutation() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Withdrawal audit records are immutable';
END;
$$;
REVOKE ALL ON FUNCTION public.prevent_withdrawal_audit_mutation() FROM PUBLIC;
CREATE TRIGGER withdrawal_audit_logs_immutable BEFORE UPDATE OR DELETE ON public.withdrawal_audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_withdrawal_audit_mutation();

ALTER TABLE public.supported_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supported_networks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deposit_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deposits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.withdrawals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.withdrawal_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blockchain_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deposit_provider_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.withdrawal_audit_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.supported_assets,public.supported_networks,public.deposit_addresses,public.deposits,public.withdrawals,public.withdrawal_reviews,public.blockchain_events,public.deposit_provider_configs,public.withdrawal_audit_logs FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
    REVOKE ALL ON public.supported_assets,public.supported_networks,public.deposit_addresses,public.deposits,public.withdrawals,public.withdrawal_reviews,public.blockchain_events,public.deposit_provider_configs,public.withdrawal_audit_logs FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
    REVOKE ALL ON public.supported_assets,public.supported_networks,public.deposit_addresses,public.deposits,public.withdrawals,public.withdrawal_reviews,public.blockchain_events,public.deposit_provider_configs,public.withdrawal_audit_logs FROM authenticated;
  END IF;
END;
$$;
