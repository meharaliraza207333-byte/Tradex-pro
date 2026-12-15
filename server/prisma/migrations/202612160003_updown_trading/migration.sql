-- Additive short-duration trading schema foundation only.
-- No market assets, providers, prices, trading configurations, contracts, or settlements are seeded.
-- This migration is unapplied and must be reviewed against the verified database history first.

CREATE TABLE public.market_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  symbol varchar(20) NOT NULL UNIQUE,
  base_asset varchar(12) NOT NULL,
  quote_asset varchar(12) NOT NULL,
  display_name varchar(80) NOT NULL,
  status varchar(16) NOT NULL DEFAULT 'DISABLED' CHECK (status IN ('ACTIVE','DISABLED','MAINTENANCE')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT market_assets_symbol_format CHECK (symbol ~ '^[A-Z0-9]{2,20}$')
);
CREATE INDEX market_assets_status_symbol_idx ON public.market_assets(status,symbol);

CREATE TABLE public.market_data_providers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(80) NOT NULL UNIQUE,
  status varchar(16) NOT NULL DEFAULT 'DISABLED' CHECK (status IN ('ACTIVE','DISABLED','DEGRADED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.market_price_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id uuid NOT NULL REFERENCES public.market_assets(id) ON DELETE RESTRICT,
  provider_id uuid NOT NULL REFERENCES public.market_data_providers(id) ON DELETE RESTRICT,
  price numeric(38,18) NOT NULL CHECK (price > 0),
  provider_timestamp timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  sequence_reference varchar(200),
  validation_status varchar(20) NOT NULL DEFAULT 'PENDING' CHECK (validation_status IN ('PENDING','ACCEPTED','REJECTED','STALE','INCONSISTENT')),
  CONSTRAINT market_price_provider_sequence_unique UNIQUE(provider_id,sequence_reference)
);
CREATE INDEX market_price_asset_validation_time_idx ON public.market_price_snapshots(asset_id,validation_status,provider_timestamp DESC);
CREATE INDEX market_price_received_at_idx ON public.market_price_snapshots(received_at);

CREATE TABLE public.trading_configurations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id uuid NOT NULL REFERENCES public.market_assets(id) ON DELETE RESTRICT,
  duration_seconds integer NOT NULL CHECK (duration_seconds > 0 AND duration_seconds <= 86400),
  minimum_amount numeric(38,18) NOT NULL CHECK (minimum_amount > 0),
  maximum_amount numeric(38,18) NOT NULL CHECK (maximum_amount >= minimum_amount),
  amount_increment numeric(38,18) NOT NULL CHECK (amount_increment > 0),
  payout_configuration jsonb NOT NULL,
  fee_configuration jsonb NOT NULL,
  tie_rule varchar(20) NOT NULL CHECK (tie_rule IN ('REFUND','LOSS','REVIEW')),
  status varchar(16) NOT NULL DEFAULT 'DISABLED' CHECK (status IN ('ACTIVE','DISABLED','RETIRED')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  effective_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT trading_config_asset_duration_version_unique UNIQUE(asset_id,duration_seconds,version)
);
CREATE INDEX trading_config_asset_status_effective_idx ON public.trading_configurations(asset_id,status,effective_at);

CREATE TABLE public.trading_contracts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_reference varchar(48) NOT NULL UNIQUE,
  idempotency_key varchar(128) NOT NULL UNIQUE,
  user_id uuid NOT NULL REFERENCES public.tradex_users(id) ON DELETE RESTRICT,
  wallet_account_id uuid NOT NULL REFERENCES public.wallet_accounts(id) ON DELETE RESTRICT,
  asset_id uuid NOT NULL REFERENCES public.market_assets(id) ON DELETE RESTRICT,
  configuration_id uuid NOT NULL REFERENCES public.trading_configurations(id) ON DELETE RESTRICT,
  commitment_ledger_transaction_id uuid UNIQUE REFERENCES public.ledger_transactions(id) ON DELETE RESTRICT,
  entry_snapshot_id uuid NOT NULL REFERENCES public.market_price_snapshots(id) ON DELETE RESTRICT,
  expiry_snapshot_id uuid REFERENCES public.market_price_snapshots(id) ON DELETE RESTRICT,
  direction varchar(8) NOT NULL CHECK (direction IN ('UP','DOWN')),
  duration_seconds integer NOT NULL CHECK (duration_seconds > 0),
  investment_amount numeric(38,18) NOT NULL CHECK (investment_amount > 0),
  entry_price numeric(38,18) NOT NULL CHECK (entry_price > 0),
  entry_price_timestamp timestamptz NOT NULL,
  expiry_price numeric(38,18) CHECK (expiry_price IS NULL OR expiry_price > 0),
  expiry_price_timestamp timestamptz,
  settlement_amount numeric(38,18) CHECK (settlement_amount IS NULL OR settlement_amount >= 0),
  payout_configuration_snapshot jsonb NOT NULL,
  fee_configuration_snapshot jsonb NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','ACTIVE','EXPIRING','SETTLING','COMPLETED','CANCELLED','FAILED','REFUNDED','UNDER_REVIEW')),
  settlement_result varchar(20) CHECK (settlement_result IS NULL OR settlement_result IN ('UP_WIN','DOWN_WIN','TIE','REFUNDED','REVIEW')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  settled_at timestamptz,
  CONSTRAINT trading_contract_expiry_after_entry CHECK (expires_at > entry_price_timestamp)
);
CREATE INDEX trading_contract_user_status_created_idx ON public.trading_contracts(user_id,status,created_at DESC);
CREATE INDEX trading_contract_status_expiry_idx ON public.trading_contracts(status,expires_at);

CREATE TABLE public.trading_settlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id uuid NOT NULL UNIQUE REFERENCES public.trading_contracts(id) ON DELETE RESTRICT,
  settlement_reference varchar(48) NOT NULL UNIQUE,
  entry_price numeric(38,18) NOT NULL CHECK (entry_price > 0),
  expiry_price numeric(38,18) NOT NULL CHECK (expiry_price > 0),
  result varchar(20) NOT NULL CHECK (result IN ('UP_WIN','DOWN_WIN','TIE','REFUNDED','REVIEW')),
  gross_payout numeric(38,18) NOT NULL CHECK (gross_payout >= 0),
  fees numeric(38,18) NOT NULL CHECK (fees >= 0),
  net_payout numeric(38,18) NOT NULL CHECK (net_payout >= 0),
  price_snapshot_id uuid NOT NULL REFERENCES public.market_price_snapshots(id) ON DELETE RESTRICT,
  ledger_transaction_id uuid UNIQUE REFERENCES public.ledger_transactions(id) ON DELETE RESTRICT,
  status varchar(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','POSTED','FAILED','UNDER_REVIEW')),
  evidence jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT trading_settlement_net_nonnegative CHECK (net_payout <= gross_payout)
);
CREATE INDEX trading_settlements_status_created_idx ON public.trading_settlements(status,created_at);

CREATE OR REPLACE FUNCTION public.prevent_trading_evidence_mutation() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Trading price snapshots and settlements are immutable';
END;
$$;
REVOKE ALL ON FUNCTION public.prevent_trading_evidence_mutation() FROM PUBLIC;
CREATE TRIGGER market_price_snapshots_immutable BEFORE UPDATE OR DELETE ON public.market_price_snapshots
  FOR EACH ROW EXECUTE FUNCTION public.prevent_trading_evidence_mutation();
CREATE TRIGGER trading_settlements_immutable BEFORE UPDATE OR DELETE ON public.trading_settlements
  FOR EACH ROW EXECUTE FUNCTION public.prevent_trading_evidence_mutation();

ALTER TABLE public.market_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_data_providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_price_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trading_configurations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trading_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trading_settlements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.market_assets,public.market_data_providers,public.market_price_snapshots,public.trading_configurations,public.trading_contracts,public.trading_settlements FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
    REVOKE ALL ON public.market_assets,public.market_data_providers,public.market_price_snapshots,public.trading_configurations,public.trading_contracts,public.trading_settlements FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
    REVOKE ALL ON public.market_assets,public.market_data_providers,public.market_price_snapshots,public.trading_configurations,public.trading_contracts,public.trading_settlements FROM authenticated;
  END IF;
END;
$$;
