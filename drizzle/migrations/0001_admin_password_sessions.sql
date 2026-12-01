CREATE TABLE public.admin_access_sessions (token_hash text PRIMARY KEY, expires_at timestamptz NOT NULL);
GRANT ALL ON public.admin_access_sessions TO service_role;
ALTER TABLE public.admin_access_sessions ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.admin_login_limits (bucket_hash text PRIMARY KEY, window_started timestamptz NOT NULL DEFAULT now(), attempts integer NOT NULL DEFAULT 1);
GRANT ALL ON public.admin_login_limits TO service_role;
ALTER TABLE public.admin_login_limits ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.consume_admin_login_attempt(p_bucket text, p_limit integer) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_attempts integer;
BEGIN
INSERT INTO public.admin_login_limits(bucket_hash) VALUES(p_bucket)
ON CONFLICT(bucket_hash) DO UPDATE SET attempts = CASE WHEN admin_login_limits.window_started < now() - interval '15 minutes' THEN 1 ELSE admin_login_limits.attempts + 1 END, window_started = CASE WHEN admin_login_limits.window_started < now() - interval '15 minutes' THEN now() ELSE admin_login_limits.window_started END
RETURNING attempts INTO v_attempts;
RETURN v_attempts <= p_limit;
END; $$;
REVOKE ALL ON FUNCTION public.consume_admin_login_attempt(text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_admin_login_attempt(text, integer) TO service_role;