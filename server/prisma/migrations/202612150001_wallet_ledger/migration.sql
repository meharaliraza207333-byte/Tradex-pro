-- Wallet/ledger foundation for the existing TradeX identity schema.
-- This migration creates no funds and enables no browser-facing posting API.

CREATE TABLE public.wallet_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.tradex_users(id) ON DELETE RESTRICT,
  wallet_type text NOT NULL CHECK (wallet_type IN ('FUNDING','TRADING','INVESTMENT','EARNINGS','COMMISSION')),
  asset_code text NOT NULL DEFAULT 'USDT' CHECK (asset_code = 'USDT'),
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','FROZEN','CLOSED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT wallet_accounts_owner_type_asset_unique UNIQUE (user_id,wallet_type,asset_code)
);
CREATE INDEX wallet_accounts_user_idx ON public.wallet_accounts(user_id,wallet_type);

CREATE TABLE public.ledger_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_code text NOT NULL UNIQUE,
  account_type text NOT NULL CHECK (account_type IN ('USER_WALLET_LIABILITY','PLATFORM_ASSET','PLATFORM_CLEARING','PLATFORM_SUSPENSE')),
  user_id uuid REFERENCES public.tradex_users(id) ON DELETE RESTRICT,
  wallet_account_id uuid UNIQUE REFERENCES public.wallet_accounts(id) ON DELETE RESTRICT,
  asset_code text NOT NULL CHECK (asset_code = 'USDT'),
  normal_side text NOT NULL CHECK (normal_side IN ('DEBIT','CREDIT')),
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','FROZEN','CLOSED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ledger_wallet_owner_shape CHECK ((account_type = 'USER_WALLET_LIABILITY' AND user_id IS NOT NULL AND wallet_account_id IS NOT NULL AND normal_side = 'CREDIT') OR (account_type <> 'USER_WALLET_LIABILITY' AND user_id IS NULL AND wallet_account_id IS NULL))
);

CREATE TABLE public.ledger_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_reference text NOT NULL UNIQUE,
  transaction_type text NOT NULL CHECK (transaction_type IN ('INTERNAL_WALLET_TRANSFER','REVERSAL','ADJUSTMENT')),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','POSTED','REVERSED','FAILED')),
  idempotency_key text NOT NULL UNIQUE,
  description text NOT NULL,
  initiated_by uuid REFERENCES public.tradex_users(id) ON DELETE RESTRICT,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  posted_at timestamptz
);
CREATE INDEX ledger_transactions_initiator_time_idx ON public.ledger_transactions(initiated_by,created_at DESC);

CREATE TABLE public.ledger_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id uuid NOT NULL REFERENCES public.ledger_transactions(id) ON DELETE RESTRICT,
  ledger_account_id uuid NOT NULL REFERENCES public.ledger_accounts(id) ON DELETE RESTRICT,
  entry_type text NOT NULL CHECK (entry_type IN ('DEBIT','CREDIT')),
  amount numeric(38,18) NOT NULL CHECK (amount > 0),
  asset_code text NOT NULL CHECK (asset_code = 'USDT'),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ledger_entries_transaction_idx ON public.ledger_entries(transaction_id);
CREATE INDEX ledger_entries_account_time_idx ON public.ledger_entries(ledger_account_id,created_at DESC);

CREATE TABLE public.wallet_balances (
  wallet_account_id uuid PRIMARY KEY REFERENCES public.wallet_accounts(id) ON DELETE RESTRICT,
  available_balance numeric(38,18) NOT NULL DEFAULT 0 CHECK (available_balance >= 0),
  locked_balance numeric(38,18) NOT NULL DEFAULT 0 CHECK (locked_balance >= 0),
  asset_code text NOT NULL DEFAULT 'USDT' CHECK (asset_code = 'USDT'),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.wallet_transfer_rules (
  source_wallet_type text NOT NULL CHECK (source_wallet_type IN ('FUNDING','TRADING','INVESTMENT','EARNINGS','COMMISSION')),
  destination_wallet_type text NOT NULL CHECK (destination_wallet_type IN ('FUNDING','TRADING','INVESTMENT','EARNINGS','COMMISSION')),
  asset_code text NOT NULL CHECK (asset_code = 'USDT'),
  enabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source_wallet_type,destination_wallet_type,asset_code),
  CHECK (source_wallet_type <> destination_wallet_type)
);
INSERT INTO public.wallet_transfer_rules(source_wallet_type,destination_wallet_type,asset_code,enabled) VALUES
  ('FUNDING','TRADING','USDT',true),
  ('FUNDING','INVESTMENT','USDT',true);

INSERT INTO public.ledger_accounts(account_code,account_type,asset_code,normal_side) VALUES
  ('PLATFORM:ASSET:USDT','PLATFORM_ASSET','USDT','DEBIT'),
  ('PLATFORM:CLEARING:USDT','PLATFORM_CLEARING','USDT','CREDIT'),
  ('PLATFORM:SUSPENSE:USDT','PLATFORM_SUSPENSE','USDT','CREDIT');

CREATE OR REPLACE FUNCTION public.touch_wallet_updated_at() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;
CREATE TRIGGER wallet_accounts_touch_updated BEFORE UPDATE ON public.wallet_accounts
FOR EACH ROW EXECUTE FUNCTION public.touch_wallet_updated_at();

CREATE OR REPLACE FUNCTION public.protect_ledger_entry() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN RAISE EXCEPTION 'Ledger entries are immutable'; END;
$$;
CREATE TRIGGER ledger_entries_immutable BEFORE UPDATE OR DELETE ON public.ledger_entries
FOR EACH ROW EXECUTE FUNCTION public.protect_ledger_entry();

CREATE OR REPLACE FUNCTION public.protect_posted_ledger_transaction() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF OLD.status <> 'PENDING' OR NEW.id IS DISTINCT FROM OLD.id
     OR NEW.transaction_reference IS DISTINCT FROM OLD.transaction_reference
     OR NEW.transaction_type IS DISTINCT FROM OLD.transaction_type
     OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key
     OR NEW.description IS DISTINCT FROM OLD.description
     OR NEW.initiated_by IS DISTINCT FROM OLD.initiated_by
     OR NEW.metadata IS DISTINCT FROM OLD.metadata
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR NEW.status <> 'POSTED' OR NEW.posted_at IS NULL THEN
    RAISE EXCEPTION 'Ledger transaction mutation is not permitted';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER ledger_transactions_immutable BEFORE UPDATE OR DELETE ON public.ledger_transactions
FOR EACH ROW EXECUTE FUNCTION public.protect_posted_ledger_transaction();

-- Each new application user receives exactly five zero-balance USDT wallets.
CREATE OR REPLACE FUNCTION public.initialize_trade_x_wallets_for_user(user_id_value uuid) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE wallet_type_value text; wallet_id uuid;
BEGIN
  FOREACH wallet_type_value IN ARRAY ARRAY['FUNDING','TRADING','INVESTMENT','EARNINGS','COMMISSION'] LOOP
    INSERT INTO public.wallet_accounts(user_id,wallet_type,asset_code)
      VALUES (user_id_value,wallet_type_value,'USDT')
      ON CONFLICT (user_id,wallet_type,asset_code) DO NOTHING
      RETURNING id INTO wallet_id;
    IF wallet_id IS NULL THEN
      SELECT id INTO wallet_id FROM public.wallet_accounts
       WHERE user_id=user_id_value AND wallet_type=wallet_type_value AND asset_code='USDT';
    END IF;
    INSERT INTO public.ledger_accounts(account_code,account_type,user_id,wallet_account_id,asset_code,normal_side)
      VALUES ('USER:' || user_id_value::text || ':' || wallet_type_value || ':USDT','USER_WALLET_LIABILITY',user_id_value,wallet_id,'USDT','CREDIT')
      ON CONFLICT (account_code) DO NOTHING
      ;
    INSERT INTO public.wallet_balances(wallet_account_id,asset_code)
      VALUES (wallet_id,'USDT') ON CONFLICT (wallet_account_id) DO NOTHING;
    wallet_id := NULL;
  END LOOP;
END;
$$;
CREATE OR REPLACE FUNCTION public.initialize_trade_x_wallets() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  PERFORM public.initialize_trade_x_wallets_for_user(NEW.id);
  RETURN NEW;
END;
$$;
CREATE TRIGGER tradex_user_initialize_wallets AFTER INSERT ON public.tradex_users
FOR EACH ROW EXECUTE FUNCTION public.initialize_trade_x_wallets();

-- Existing users also receive accounts, all initialized to exactly zero.
DO $$
DECLARE user_row record;
BEGIN
  FOR user_row IN SELECT id FROM public.tradex_users LOOP
    PERFORM public.initialize_trade_x_wallets_for_user(user_row.id);
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.post_internal_wallet_transfer(
  user_id_value uuid,
  source_wallet_id uuid,
  destination_wallet_id uuid,
  amount_value numeric,
  idempotency_value text,
  description_value text DEFAULT 'Internal wallet transfer'
) RETURNS TABLE(transaction_id uuid, transaction_reference text)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  source_row public.wallet_accounts%ROWTYPE;
  destination_row public.wallet_accounts%ROWTYPE;
  source_ledger_id uuid;
  destination_ledger_id uuid;
  created_transaction_id uuid;
  created_reference text;
BEGIN
  IF user_id_value IS NULL OR source_wallet_id IS NULL OR destination_wallet_id IS NULL
     OR source_wallet_id = destination_wallet_id THEN
    RAISE EXCEPTION 'Invalid transfer accounts' USING ERRCODE='22023';
  END IF;
  IF amount_value IS NULL OR amount_value <= 0 OR amount_value::text IN ('NaN','Infinity','-Infinity') THEN
    RAISE EXCEPTION 'Transfer amount must be a finite positive decimal' USING ERRCODE='22023';
  END IF;
  IF idempotency_value IS NULL OR length(btrim(idempotency_value)) NOT BETWEEN 8 AND 128 THEN
    RAISE EXCEPTION 'A valid idempotency key is required' USING ERRCODE='22023';
  END IF;

  -- Stable lock order serializes concurrent transfers without cross-wallet deadlocks.
  PERFORM 1 FROM public.wallet_accounts
   WHERE id IN (source_wallet_id,destination_wallet_id) AND user_id=user_id_value
   ORDER BY id FOR UPDATE;
  SELECT * INTO source_row FROM public.wallet_accounts
   WHERE id=source_wallet_id AND user_id=user_id_value FOR UPDATE;
  SELECT * INTO destination_row FROM public.wallet_accounts
   WHERE id=destination_wallet_id AND user_id=user_id_value FOR UPDATE;
  IF source_row.id IS NULL OR destination_row.id IS NULL THEN
    RAISE EXCEPTION 'Wallet not found for authenticated owner' USING ERRCODE='42501';
  END IF;
  IF source_row.status <> 'ACTIVE' OR destination_row.status <> 'ACTIVE'
     OR source_row.asset_code <> destination_row.asset_code THEN
    RAISE EXCEPTION 'Wallet status or asset does not permit this transfer' USING ERRCODE='22023';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.wallet_transfer_rules r
     WHERE r.source_wallet_type=source_row.wallet_type
       AND r.destination_wallet_type=destination_row.wallet_type
       AND r.asset_code=source_row.asset_code AND r.enabled
  ) THEN
    RAISE EXCEPTION 'This wallet movement is not enabled' USING ERRCODE='42501';
  END IF;
  PERFORM 1 FROM public.wallet_balances
   WHERE wallet_account_id IN (source_wallet_id,destination_wallet_id)
   ORDER BY wallet_account_id FOR UPDATE;
  IF (SELECT available_balance FROM public.wallet_balances WHERE wallet_account_id=source_wallet_id) < amount_value THEN
    RAISE EXCEPTION 'Insufficient available balance' USING ERRCODE='23514';
  END IF;
  SELECT id INTO source_ledger_id FROM public.ledger_accounts WHERE wallet_account_id=source_wallet_id AND status='ACTIVE';
  SELECT id INTO destination_ledger_id FROM public.ledger_accounts WHERE wallet_account_id=destination_wallet_id AND status='ACTIVE';
  IF source_ledger_id IS NULL OR destination_ledger_id IS NULL THEN
    RAISE EXCEPTION 'Wallet ledger account is unavailable' USING ERRCODE='55000';
  END IF;

  created_reference := 'TXW-' || upper(replace(gen_random_uuid()::text,'-',''));
  INSERT INTO public.ledger_transactions(transaction_reference,transaction_type,status,idempotency_key,description,initiated_by,metadata)
    VALUES (created_reference,'INTERNAL_WALLET_TRANSFER','PENDING',btrim(idempotency_value),left(description_value,240),user_id_value,
      jsonb_build_object('sourceWalletType',source_row.wallet_type,'destinationWalletType',destination_row.wallet_type))
    RETURNING id INTO created_transaction_id;
  INSERT INTO public.ledger_entries(transaction_id,ledger_account_id,entry_type,amount,asset_code) VALUES
    (created_transaction_id,source_ledger_id,'DEBIT',amount_value,source_row.asset_code),
    (created_transaction_id,destination_ledger_id,'CREDIT',amount_value,source_row.asset_code);
  IF EXISTS (
    SELECT 1 FROM public.ledger_entries e WHERE e.transaction_id=created_transaction_id
    GROUP BY e.asset_code HAVING sum(e.amount) FILTER (WHERE e.entry_type='DEBIT')
      <> sum(e.amount) FILTER (WHERE e.entry_type='CREDIT')
  ) THEN RAISE EXCEPTION 'Journal is not balanced' USING ERRCODE='23514'; END IF;

  UPDATE public.wallet_balances SET available_balance=available_balance-amount_value,updated_at=now()
   WHERE wallet_account_id=source_wallet_id;
  UPDATE public.wallet_balances SET available_balance=available_balance+amount_value,updated_at=now()
   WHERE wallet_account_id=destination_wallet_id;
  UPDATE public.ledger_transactions SET status='POSTED',posted_at=now() WHERE id=created_transaction_id;
  RETURN QUERY SELECT created_transaction_id,created_reference;
END;
$$;

-- RLS is intentionally deny-by-default until auth.uid() is mapped to tradex_users.
-- The current Express app uses its own JWT/session database and is not Supabase Auth.
ALTER TABLE public.wallet_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ledger_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ledger_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_transfer_rules ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.wallet_accounts,public.ledger_accounts,public.ledger_transactions,
  public.ledger_entries,public.wallet_balances,public.wallet_transfer_rules FROM PUBLIC;
REVOKE ALL ON FUNCTION public.initialize_trade_x_wallets_for_user(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.post_internal_wallet_transfer(uuid,uuid,uuid,numeric,text,text) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
    REVOKE ALL ON public.wallet_accounts,public.ledger_accounts,public.ledger_transactions,public.ledger_entries,public.wallet_balances,public.wallet_transfer_rules FROM anon;
    REVOKE ALL ON FUNCTION public.initialize_trade_x_wallets_for_user(uuid) FROM anon;
    REVOKE ALL ON FUNCTION public.post_internal_wallet_transfer(uuid,uuid,uuid,numeric,text,text) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
    REVOKE ALL ON public.wallet_accounts,public.ledger_accounts,public.ledger_transactions,public.ledger_entries,public.wallet_balances,public.wallet_transfer_rules FROM authenticated;
    REVOKE ALL ON FUNCTION public.initialize_trade_x_wallets_for_user(uuid) FROM authenticated;
    REVOKE ALL ON FUNCTION public.post_internal_wallet_transfer(uuid,uuid,uuid,numeric,text,text) FROM authenticated;
  END IF;
END;
$$;
