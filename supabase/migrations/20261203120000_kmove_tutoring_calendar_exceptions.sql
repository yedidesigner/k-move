-- Extend the private operating schedule. No student rows or external events
-- participate in this projection. The old seven-day API remains start-based.
BEGIN;

ALTER TABLE private.kmove_tutoring_settings
  ADD COLUMN exceptions jsonb NOT NULL DEFAULT '[]'
  CHECK (jsonb_typeof(exceptions) = 'array');

-- Reuse the existing instructor check, validation, and compare-and-swap
-- update. Only the outer RPC can write exceptions; both writes commit together.
ALTER FUNCTION public.kmove_tutoring_save_settings(jsonb, integer) SET SCHEMA private;
ALTER FUNCTION private.kmove_tutoring_save_settings(jsonb, integer)
  RENAME TO kmove_tutoring_save_base_settings;
REVOKE ALL ON FUNCTION private.kmove_tutoring_save_base_settings(jsonb, integer)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.kmove_tutoring_save_settings(p_settings jsonb, p_revision integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  item jsonb;
  start_min integer;
  end_min integer;
  saved jsonb;
BEGIN
  IF private.is_kmove_instructor() IS NOT TRUE THEN
    RAISE EXCEPTION '강사 권한이 필요합니다.' USING ERRCODE = '42501';
  END IF;
  IF NOT coalesce(p_settings ? 'exceptions', false) THEN
    RETURN private.kmove_tutoring_save_base_settings(p_settings, p_revision);
  END IF;
  IF jsonb_typeof(p_settings->'exceptions') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION '날짜별 예외 시간의 형식을 확인해 주세요.' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(p_settings->'exceptions') > 3660 THEN
    RAISE EXCEPTION '날짜별 예외 시간의 개수를 확인해 주세요.' USING ERRCODE = '22023';
  END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(p_settings->'exceptions') LOOP
    IF jsonb_typeof(item) <> 'object'
        OR item - ARRAY['date','kind','start_minute','end_minute'] <> '{}'::jsonb
        OR coalesce(item->>'kind', '') NOT IN ('open','closed')
        OR coalesce(item->>'date', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
      RAISE EXCEPTION '날짜별 예외 시간의 형식을 확인해 주세요.' USING ERRCODE = '22023';
    END IF;
    BEGIN
      PERFORM (item->>'date')::date;
    EXCEPTION WHEN datetime_field_overflow OR invalid_datetime_format THEN
      RAISE EXCEPTION '유효하지 않은 예외 날짜입니다.' USING ERRCODE = '22023';
    END;
    start_min := private.kmove_tutoring_integer(item->'start_minute', 0, 1439);
    end_min := private.kmove_tutoring_integer(item->'end_minute', 1, 1440);
    IF start_min >= end_min THEN
      RAISE EXCEPTION '종료 시각은 시작 시각보다 늦어야 합니다.' USING ERRCODE = '22023';
    END IF;
  END LOOP;
  IF EXISTS (
    SELECT 1 FROM (
      SELECT start_minute, lag(end_minute) OVER (PARTITION BY date, kind ORDER BY start_minute, end_minute) AS previous_end
      FROM jsonb_to_recordset(p_settings->'exceptions') AS e(date date, kind text, start_minute integer, end_minute integer)
    ) compared WHERE start_minute < previous_end
  ) THEN
    RAISE EXCEPTION '같은 날짜와 종류의 예외 시간이 겹칩니다.' USING ERRCODE = '22023';
  END IF;

  PERFORM private.kmove_tutoring_save_base_settings(p_settings - 'exceptions', p_revision);
  UPDATE private.kmove_tutoring_settings s SET exceptions = (
    SELECT coalesce(jsonb_agg(to_jsonb(e) ORDER BY date, kind, start_minute), '[]'::jsonb)
    FROM jsonb_to_recordset(p_settings->'exceptions') AS e(date date, kind text, start_minute integer, end_minute integer)
  ) WHERE singleton RETURNING to_jsonb(s) - 'singleton' INTO saved;
  RETURN saved;
END;
$$;
REVOKE ALL ON FUNCTION public.kmove_tutoring_save_settings(jsonb, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kmove_tutoring_save_settings(jsonb, integer) TO authenticated;

CREATE FUNCTION private.kmove_tutoring_week_slots(p_week_start date, p_at timestamptz, include_carry boolean) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path = '' SET timezone = 'UTC' AS $$
DECLARE
  settings private.kmove_tutoring_settings;
  today_seoul date := (p_at AT TIME ZONE 'Asia/Seoul')::date;
BEGIN
  SELECT * INTO STRICT settings FROM private.kmove_tutoring_settings WHERE singleton;
  IF p_week_start IS NULL OR p_at IS NULL OR NOT isfinite(p_at)
      OR p_week_start < today_seoul - 6 OR p_week_start > today_seoul + settings.horizon_days THEN
    RETURN '[]'::jsonb;
  END IF;

  RETURN (
    WITH workdays AS (
      -- Day 7 supplies overnight coverage; day -1 supplies carry-in events
      -- only to the Monday-based display API.
      SELECT i, p_week_start + i AS day
      FROM generate_series(CASE WHEN include_carry THEN -1 ELSE 0 END, 7) i
      WHERE NOT ((p_week_start + i) = ANY(settings.holidays))
    ), intervals AS (
      SELECT d.i, d.day, true AS is_open, int4range(w.start_minute, w.end_minute, '[)') AS minutes
      FROM workdays d
      JOIN jsonb_to_recordset(settings.windows) AS w(weekday integer, start_minute integer, end_minute integer)
        ON w.weekday = extract(dow FROM d.day)
      UNION ALL
      SELECT d.i, d.day, e.kind = 'open', int4range(e.start_minute, e.end_minute, '[)')
      FROM workdays d
      JOIN jsonb_to_recordset(settings.exceptions) AS e(date date, kind text, start_minute integer, end_minute integer)
        ON e.date = d.day
    ), daily_ranges AS (
      -- One effective set per date: union of all openings, minus all closures.
      SELECT i, day, range_agg(minutes) FILTER (WHERE is_open)
                     - coalesce(range_agg(minutes) FILTER (WHERE NOT is_open), '{}'::int4multirange) AS hours
      FROM intervals GROUP BY i, day
    ), slots AS (
      SELECT (d.day::timestamp + make_interval(mins => minute)) AT TIME ZONE 'Asia/Seoul' AS start_at
      FROM daily_ranges d
      CROSS JOIN LATERAL unnest(d.hours) AS segment
      CROSS JOIN LATERAL generate_series(lower(segment), upper(segment) - 1, settings.step_minutes) AS minute
      LEFT JOIN daily_ranges tomorrow ON tomorrow.i = d.i + 1
      WHERE d.i < 7 AND (d.i >= 0 OR minute + 180 > 1440)
        AND (minute + 180 <= upper(segment) OR
          (upper(segment) = 1440 AND minute + 180 > 1440 AND
           tomorrow.hours @> int4range(0, greatest(0, minute + 180 - 1440), '[)')))
    )
    SELECT coalesce(jsonb_agg(jsonb_build_object('start_at', start_at, 'end_at', start_at + interval '180 minutes')
                              ORDER BY start_at), '[]'::jsonb)
    FROM slots
    WHERE start_at BETWEEN p_at + make_interval(hours => settings.notice_hours)
                       AND p_at + make_interval(days => settings.horizon_days)
  );
END;
$$;
REVOKE ALL ON FUNCTION private.kmove_tutoring_week_slots(date, timestamptz, boolean)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION private.kmove_tutoring_week_at(p_week_start date, p_at timestamptz) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT private.kmove_tutoring_week_slots(p_week_start, p_at, false);
$$;

CREATE FUNCTION private.kmove_tutoring_calendar_week_at(p_week_start date, p_at timestamptz) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  local_now timestamp := p_at AT TIME ZONE 'Asia/Seoul';
  first_week date := date_trunc('week', local_now)::date;
  last_week date;
  requested date := coalesce(p_week_start, first_week);
  slots jsonb := '[]';
BEGIN
  SELECT date_trunc('week', local_now + make_interval(days => horizon_days))::date INTO STRICT last_week
  FROM private.kmove_tutoring_settings WHERE singleton;
  IF requested BETWEEN first_week AND last_week AND extract(isodow FROM requested) = 1 THEN
    slots := private.kmove_tutoring_week_slots(requested, p_at, true);
  END IF;
  RETURN jsonb_build_object('first_week', first_week, 'last_week', last_week, 'slots', slots);
END;
$$;
REVOKE ALL ON FUNCTION private.kmove_tutoring_calendar_week_at(date, timestamptz)
  FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.kmove_tutoring_calendar_week(p_week_start date) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT private.kmove_tutoring_calendar_week_at(p_week_start, statement_timestamp());
$$;
REVOKE ALL ON FUNCTION public.kmove_tutoring_calendar_week(date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kmove_tutoring_calendar_week(date) TO anon, authenticated;

COMMIT;
