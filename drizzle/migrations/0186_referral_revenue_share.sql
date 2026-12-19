ALTER TABLE public.referral_partners
  ADD COLUMN IF NOT EXISTS revenue_share_bps integer NULL CHECK (revenue_share_bps IS NULL OR (revenue_share_bps > 0 AND revenue_share_bps <= 10000)),
  ADD COLUMN IF NOT EXISTS share_starts_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS share_ends_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS crew_id uuid NULL REFERENCES public.groups(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS referral_partners_crew_id_idx ON public.referral_partners (crew_id);

CREATE TABLE public.referral_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.referral_partners(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  rc_event_id text NOT NULL UNIQUE,
  event_type text NOT NULL,
  product_id text,
  gross_cents integer NOT NULL,
  net_cents integer NOT NULL,
  partner_cents integer NOT NULL,
  occurred_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.referral_payments TO service_role;
ALTER TABLE public.referral_payments ENABLE ROW LEVEL SECURITY;
CREATE INDEX referral_payments_partner_occurred_idx ON public.referral_payments (partner_id, occurred_at);
CREATE INDEX referral_payments_user_idx ON public.referral_payments (user_id, occurred_at);

CREATE FUNCTION public.referral_partner_earnings(p_partner uuid, p_month_start timestamptz)
RETURNS TABLE (lifetime_cents bigint, month_cents bigint)
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT COALESCE(sum(partner_cents), 0)::bigint,
         COALESCE(sum(partner_cents) FILTER (WHERE occurred_at >= p_month_start), 0)::bigint
  FROM public.referral_payments
  WHERE partner_id = p_partner
$$;
REVOKE ALL ON FUNCTION public.referral_partner_earnings(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.referral_partner_earnings(uuid, timestamptz) TO service_role;