-- Add bucket-level liability accounts so available and locked projections can
-- each be reconciled to immutable double-entry journal entries.
ALTER TABLE public.ledger_accounts
  DROP CONSTRAINT IF EXISTS ledger_accounts_wallet_account_id_key;
ALTER TABLE public.ledger_accounts
  ADD COLUMN balance_bucket text NOT NULL DEFAULT 'AVAILABLE'
  CHECK (balance_bucket IN ('AVAILABLE','LOCKED'));
CREATE UNIQUE INDEX ledger_accounts_wallet_account_id_balance_bucket_key
  ON public.ledger_accounts(wallet_account_id,balance_bucket);

ALTER TABLE public.ledger_transactions
  ADD COLUMN reversal_of_transaction_id uuid
  REFERENCES public.ledger_transactions(id) ON DELETE RESTRICT;
CREATE UNIQUE INDEX ledger_transactions_reversal_of_transaction_id_key
  ON public.ledger_transactions(reversal_of_transaction_id);
ALTER TABLE public.ledger_transactions
  DROP CONSTRAINT IF EXISTS ledger_transactions_transaction_type_check;
ALTER TABLE public.ledger_transactions
  ADD CONSTRAINT ledger_transactions_transaction_type_check
  CHECK (transaction_type IN ('INTERNAL_WALLET_TRANSFER','REVERSAL','ADJUSTMENT','FUNDS_LOCK','FUNDS_RELEASE'));

-- Existing wallet accounts receive a distinct locked-liability ledger account.
INSERT INTO public.ledger_accounts(account_code,account_type,user_id,wallet_account_id,
  balance_bucket,asset_code,normal_side)
SELECT 'USER:' || w.user_id::text || ':' || w.wallet_type || ':' || w.asset_code || ':LOCKED',
  'USER_WALLET_LIABILITY',w.user_id,w.id,'LOCKED',w.asset_code,'CREDIT'
FROM public.wallet_accounts w
ON CONFLICT DO NOTHING;

-- The account creation trigger is idempotent and creates both ledger buckets.
CREATE OR REPLACE FUNCTION public.initialize_trade_x_wallets_for_user(user_id_value uuid) RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE wallet_type_value text; wallet_id uuid; bucket_value text;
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
    FOREACH bucket_value IN ARRAY ARRAY['AVAILABLE','LOCKED'] LOOP
      INSERT INTO public.ledger_accounts(account_code,account_type,user_id,wallet_account_id,
          balance_bucket,asset_code,normal_side)
        VALUES ('USER:' || user_id_value::text || ':' || wallet_type_value || ':USDT' ||
          CASE WHEN bucket_value='LOCKED' THEN ':LOCKED' ELSE '' END,
          'USER_WALLET_LIABILITY',user_id_value,wallet_id,bucket_value,'USDT','CREDIT')
        ON CONFLICT DO NOTHING;
    END LOOP;
    INSERT INTO public.wallet_balances(wallet_account_id,asset_code)
      VALUES (wallet_id,'USDT') ON CONFLICT (wallet_account_id) DO NOTHING;
    wallet_id := NULL;
  END LOOP;
END;
$$;

-- Keep the trigger self-contained for account creation while keeping direct
-- EXECUTE access to the initializer unavailable to API roles.
CREATE OR REPLACE FUNCTION public.initialize_trade_x_wallets() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.initialize_trade_x_wallets_for_user(NEW.id);
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.initialize_trade_x_wallets() FROM PUBLIC;

-- Retain the existing transfer function while making bucket selection explicit.
CREATE OR REPLACE FUNCTION public.post_internal_wallet_transfer(
  user_id_value uuid, source_wallet_id uuid, destination_wallet_id uuid,
  amount_value numeric, idempotency_value text,
  description_value text DEFAULT 'Internal wallet transfer'
) RETURNS TABLE(transaction_id uuid, transaction_reference text)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  source_row public.wallet_accounts%ROWTYPE;
  destination_row public.wallet_accounts%ROWTYPE;
  source_ledger_id uuid; destination_ledger_id uuid;
  created_transaction_id uuid; created_reference text;
BEGIN
  IF user_id_value IS NULL OR source_wallet_id IS NULL OR destination_wallet_id IS NULL
     OR source_wallet_id=destination_wallet_id THEN
    RAISE EXCEPTION 'Invalid transfer accounts' USING ERRCODE='22023';
  END IF;
  IF amount_value IS NULL OR amount_value <= 0 OR amount_value::text IN ('NaN','Infinity','-Infinity') THEN
    RAISE EXCEPTION 'Transfer amount must be a finite positive decimal' USING ERRCODE='22023';
  END IF;
  IF idempotency_value IS NULL OR length(btrim(idempotency_value)) NOT BETWEEN 8 AND 128 THEN
    RAISE EXCEPTION 'A valid idempotency key is required' USING ERRCODE='22023';
  END IF;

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
  IF NOT EXISTS (SELECT 1 FROM public.wallet_transfer_rules r
      WHERE r.source_wallet_type=source_row.wallet_type
        AND r.destination_wallet_type=destination_row.wallet_type
        AND r.asset_code=source_row.asset_code AND r.enabled) THEN
    RAISE EXCEPTION 'This wallet movement is not enabled' USING ERRCODE='42501';
  END IF;
  PERFORM 1 FROM public.wallet_balances
   WHERE wallet_account_id IN (source_wallet_id,destination_wallet_id)
   ORDER BY wallet_account_id FOR UPDATE;
  IF (SELECT available_balance FROM public.wallet_balances
      WHERE wallet_account_id=source_wallet_id) < amount_value THEN
    RAISE EXCEPTION 'Insufficient available balance' USING ERRCODE='23514';
  END IF;
  SELECT id INTO source_ledger_id FROM public.ledger_accounts
   WHERE wallet_account_id=source_wallet_id AND balance_bucket='AVAILABLE' AND status='ACTIVE';
  SELECT id INTO destination_ledger_id FROM public.ledger_accounts
   WHERE wallet_account_id=destination_wallet_id AND balance_bucket='AVAILABLE' AND status='ACTIVE';
  IF source_ledger_id IS NULL OR destination_ledger_id IS NULL THEN
    RAISE EXCEPTION 'Wallet ledger account is unavailable' USING ERRCODE='55000';
  END IF;

  created_reference := 'TXW-' || upper(replace(gen_random_uuid()::text,'-',''));
  INSERT INTO public.ledger_transactions(transaction_reference,transaction_type,status,
      idempotency_key,description,initiated_by,metadata)
    VALUES (created_reference,'INTERNAL_WALLET_TRANSFER','PENDING',btrim(idempotency_value),
      left(description_value,240),user_id_value,
      jsonb_build_object('sourceWalletType',source_row.wallet_type,
                         'destinationWalletType',destination_row.wallet_type))
    RETURNING id INTO created_transaction_id;
  INSERT INTO public.ledger_entries(transaction_id,ledger_account_id,entry_type,amount,asset_code) VALUES
    (created_transaction_id,source_ledger_id,'DEBIT',amount_value,source_row.asset_code),
    (created_transaction_id,destination_ledger_id,'CREDIT',amount_value,source_row.asset_code);
  UPDATE public.wallet_balances SET available_balance=available_balance-amount_value,updated_at=now()
   WHERE wallet_account_id=source_wallet_id;
  UPDATE public.wallet_balances SET available_balance=available_balance+amount_value,updated_at=now()
   WHERE wallet_account_id=destination_wallet_id;
  UPDATE public.ledger_transactions SET status='POSTED',posted_at=now()
   WHERE id=created_transaction_id;
  RETURN QUERY SELECT created_transaction_id,created_reference;
END;
$$;

-- Permit only the two one-way status transitions required by posting and
-- compensating reversal. All transaction identity and journal data stay fixed.
CREATE OR REPLACE FUNCTION public.protect_posted_ledger_transaction() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Ledger transactions are immutable'; END IF;
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.transaction_reference IS DISTINCT FROM OLD.transaction_reference
     OR NEW.transaction_type IS DISTINCT FROM OLD.transaction_type
     OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key
     OR NEW.description IS DISTINCT FROM OLD.description
     OR NEW.initiated_by IS DISTINCT FROM OLD.initiated_by
     OR NEW.metadata IS DISTINCT FROM OLD.metadata
     OR NEW.reversal_of_transaction_id IS DISTINCT FROM OLD.reversal_of_transaction_id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Ledger transaction fields are immutable';
  END IF;
  IF OLD.status='PENDING' AND NEW.status='POSTED' AND NEW.posted_at IS NOT NULL THEN
    RETURN NEW;
  END IF;
  IF OLD.status='POSTED' AND NEW.status='REVERSED'
     AND NEW.posted_at IS NOT DISTINCT FROM OLD.posted_at THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Ledger transaction status transition is not permitted';
END;
$$;

-- Check each asset independently at transaction commit, after all journal rows
-- and the status transition have been written atomically.
CREATE OR REPLACE FUNCTION public.assert_ledger_transaction_balanced() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE target_id uuid;
BEGIN
  target_id := CASE WHEN TG_TABLE_NAME='ledger_entries' THEN NEW.transaction_id ELSE NEW.id END;
  IF NOT EXISTS (SELECT 1 FROM public.ledger_transactions t
      WHERE t.id=target_id AND t.status IN ('POSTED','REVERSED')) THEN
    RETURN NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.ledger_entries e WHERE e.transaction_id=target_id)
     OR EXISTS (
       SELECT e.asset_code FROM public.ledger_entries e
        WHERE e.transaction_id=target_id GROUP BY e.asset_code
        HAVING count(*) < 2
          OR coalesce(sum(e.amount) FILTER (WHERE e.entry_type='DEBIT'),0)
             <> coalesce(sum(e.amount) FILTER (WHERE e.entry_type='CREDIT'),0)
     ) THEN
    RAISE EXCEPTION 'Posted ledger transaction is not balanced by asset'
      USING ERRCODE='23514';
  END IF;
  RETURN NULL;
END;
$$;
CREATE CONSTRAINT TRIGGER ledger_transactions_balanced
  AFTER INSERT OR UPDATE ON public.ledger_transactions
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
  EXECUTE FUNCTION public.assert_ledger_transaction_balanced();
CREATE CONSTRAINT TRIGGER ledger_entries_balanced
  AFTER INSERT ON public.ledger_entries
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
  EXECUTE FUNCTION public.assert_ledger_transaction_balanced();

REVOKE ALL ON FUNCTION public.initialize_trade_x_wallets_for_user(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.initialize_trade_x_wallets() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.post_internal_wallet_transfer(uuid,uuid,uuid,numeric,text,text) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
    REVOKE ALL ON FUNCTION public.initialize_trade_x_wallets_for_user(uuid) FROM anon;
    REVOKE ALL ON FUNCTION public.initialize_trade_x_wallets() FROM anon;
    REVOKE ALL ON FUNCTION public.post_internal_wallet_transfer(uuid,uuid,uuid,numeric,text,text) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
    REVOKE ALL ON FUNCTION public.initialize_trade_x_wallets_for_user(uuid) FROM authenticated;
    REVOKE ALL ON FUNCTION public.initialize_trade_x_wallets() FROM authenticated;
    REVOKE ALL ON FUNCTION public.post_internal_wallet_transfer(uuid,uuid,uuid,numeric,text,text) FROM authenticated;
  END IF;
END;
$$;
