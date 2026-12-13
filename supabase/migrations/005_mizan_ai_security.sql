
-- MIZAN LEGAL AI
-- User AI usage protection
-- Limit: 20 requests per 24 hours

CREATE TABLE IF NOT EXISTS public.mizan_ai_usage (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    request_count INTEGER NOT NULL DEFAULT 0,
    window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.mizan_ai_usage ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.mizan_ai_usage FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.consume_mizan_ai_quota(
    p_max_requests INTEGER DEFAULT 20
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_user_id UUID;
    v_count INTEGER;
    v_started_at TIMESTAMPTZ;
    v_reset_at TIMESTAMPTZ;
BEGIN
    v_user_id := auth.uid();

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    IF p_max_requests < 1 OR p_max_requests > 100 THEN
        RAISE EXCEPTION 'Invalid request limit';
    END IF;

    INSERT INTO public.mizan_ai_usage (
        user_id, request_count, window_started_at
    )
    VALUES (v_user_id, 1, NOW())
    ON CONFLICT (user_id)
    DO UPDATE SET
        request_count = CASE
            WHEN public.mizan_ai_usage.window_started_at
                 <= NOW() - INTERVAL '24 hours'
            THEN 1
            ELSE public.mizan_ai_usage.request_count + 1
        END,
        window_started_at = CASE
            WHEN public.mizan_ai_usage.window_started_at
                 <= NOW() - INTERVAL '24 hours'
            THEN NOW()
            ELSE public.mizan_ai_usage.window_started_at
        END
    RETURNING request_count, window_started_at
    INTO v_count, v_started_at;

    v_reset_at := v_started_at + INTERVAL '24 hours';

    RETURN json_build_object(
        'allowed', v_count <= p_max_requests,
        'remaining', GREATEST(p_max_requests - v_count, 0),
        'limit', p_max_requests,
        'reset_at', v_reset_at
    );
END;
$$;

REVOKE ALL ON FUNCTION public.consume_mizan_ai_quota(INTEGER)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.consume_mizan_ai_quota(INTEGER)
TO authenticated;
