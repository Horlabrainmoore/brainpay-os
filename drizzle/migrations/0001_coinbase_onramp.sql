CREATE TABLE public.onramp_sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, partner_ref text NOT NULL UNIQUE,
 asset text NOT NULL, network text NOT NULL, wallet_address text NOT NULL, requested_amount numeric NOT NULL,
 fiat_currency text NOT NULL DEFAULT 'USD', environment text NOT NULL DEFAULT 'sandbox',
 status text NOT NULL DEFAULT 'creating', error_code text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.onramp_sessions TO authenticated;
GRANT ALL ON public.onramp_sessions TO service_role;
ALTER TABLE public.onramp_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY onramp_read ON public.onramp_sessions FOR SELECT TO authenticated USING (user_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin')));
CREATE INDEX onramp_sessions_user_created_idx ON public.onramp_sessions(user_id, created_at DESC, id);
CREATE TABLE public.onramp_transactions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), session_id uuid NOT NULL REFERENCES public.onramp_sessions(id), user_id uuid NOT NULL,
 provider_transaction_id text NOT NULL UNIQUE, asset text NOT NULL, network text NOT NULL, amount numeric NOT NULL DEFAULT 0,
 fiat_amount numeric NOT NULL DEFAULT 0, fiat_currency text NOT NULL DEFAULT 'USD', status text NOT NULL,
 tx_hash text, event_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.onramp_transactions TO authenticated;
GRANT ALL ON public.onramp_transactions TO service_role;
ALTER TABLE public.onramp_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY onramp_transactions_read ON public.onramp_transactions FOR SELECT TO authenticated USING (user_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin')));
CREATE INDEX onramp_transactions_user_created_idx ON public.onramp_transactions(user_id, created_at DESC, id);
CREATE INDEX onramp_transactions_session_idx ON public.onramp_transactions(session_id);
CREATE FUNCTION public.apply_onramp_update(p_ref text, p_transaction_id text, p_status text, p_asset text, p_network text, p_wallet text, p_amount numeric, p_fiat_amount numeric, p_fiat_currency text, p_tx_hash text, p_event_at timestamptz) RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE s public.onramp_sessions; old public.onramp_transactions;
BEGIN
 IF p_status NOT IN ('pending','completed','failed') OR p_amount < 0 OR p_fiat_amount < 0 THEN RAISE EXCEPTION 'Invalid transaction update'; END IF;
 SELECT * INTO s FROM public.onramp_sessions WHERE partner_ref = p_ref FOR UPDATE;
 IF s.id IS NULL THEN RETURN 'unknown_session'; END IF;
 IF s.asset <> p_asset OR s.network <> p_network OR s.wallet_address <> p_wallet THEN RETURN 'mismatch'; END IF;
 SELECT * INTO old FROM public.onramp_transactions WHERE provider_transaction_id = p_transaction_id FOR UPDATE;
 IF old.id IS NOT NULL THEN
  IF old.session_id <> s.id THEN RETURN 'mismatch'; END IF;
  IF old.status = 'completed' OR (old.status = 'failed' AND p_status = 'pending') OR old.event_at > p_event_at THEN RETURN 'ignored'; END IF;
 END IF;
 INSERT INTO public.onramp_transactions(session_id,user_id,provider_transaction_id,asset,network,amount,fiat_amount,fiat_currency,status,tx_hash,event_at)
 VALUES(s.id,s.user_id,p_transaction_id,p_asset,p_network,p_amount,p_fiat_amount,p_fiat_currency,p_status,p_tx_hash,p_event_at)
 ON CONFLICT(provider_transaction_id) DO UPDATE SET amount=excluded.amount,fiat_amount=excluded.fiat_amount,fiat_currency=excluded.fiat_currency,status=excluded.status,tx_hash=excluded.tx_hash,event_at=excluded.event_at,updated_at=now();
 UPDATE public.onramp_sessions SET status = CASE WHEN status = 'completed' THEN status ELSE p_status END, error_code=null, updated_at=now() WHERE id=s.id;
 RETURN 'applied';
END; $$;
REVOKE ALL ON FUNCTION public.apply_onramp_update(text,text,text,text,text,text,numeric,numeric,text,text,timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_onramp_update(text,text,text,text,text,text,numeric,numeric,text,text,timestamptz) TO service_role;