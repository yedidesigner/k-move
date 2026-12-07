-- Phase 1: one instructor-managed timetable for the LMS. No enrollments or
-- calendar events are created. All candidates are 180 minutes, in Asia/Seoul.
BEGIN;

CREATE TABLE private.kmove_tutoring_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  step_minutes integer NOT NULL DEFAULT 30 CHECK (step_minutes BETWEEN 1 AND 180),
  horizon_days integer NOT NULL DEFAULT 28 CHECK (horizon_days BETWEEN 1 AND 365),
  notice_hours integer NOT NULL DEFAULT 24 CHECK (notice_hours BETWEEN 0 AND 8760),
  change_notice_hours integer NOT NULL DEFAULT 24 CHECK (change_notice_hours BETWEEN 0 AND 8760),
  buffer_minutes integer NOT NULL DEFAULT 30 CHECK (buffer_minutes BETWEEN 0 AND 1440),
  max_future integer NOT NULL DEFAULT 4 CHECK (max_future BETWEEN 1 AND 100),
  windows jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(windows) = 'array'),
  holidays date[] NOT NULL DEFAULT '{}'
);
INSERT INTO private.kmove_tutoring_settings DEFAULT VALUES;
ALTER TABLE private.kmove_tutoring_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.kmove_tutoring_settings FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.kmove_tutoring_role() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE
    WHEN private.is_kmove_instructor() THEN 'instructor'
    WHEN EXISTS (SELECT 1 FROM public.kmove_classroom_accounts WHERE user_id = auth.uid()) THEN
      CASE WHEN private.kmove_classroom_student_ready() AND EXISTS (
        SELECT 1 FROM public.kmove_classrooms c
        WHERE c.kind = 'tutoring' AND private.kmove_classroom_member(c.id, true)
      ) THEN 'student' ELSE 'ineligible' END
    WHEN EXISTS (
      SELECT 1 FROM public.kmove_enrollments e JOIN public.kmove_profiles p ON p.id = e.user_id
      WHERE e.user_id = auth.uid() AND e.student_type = 'private' AND e.status = 'active'
        AND p.role = 'student'
    ) AND NOT private.kmove_tutoring_needs_pin() THEN 'student'
    ELSE 'ineligible'
  END;
$$;

CREATE FUNCTION public.kmove_tutoring_get_settings() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF private.is_kmove_instructor() IS NOT TRUE THEN
    RAISE EXCEPTION '강사 권한이 필요합니다.' USING ERRCODE = '42501';
  END IF;
  RETURN (SELECT to_jsonb(s) - 'singleton' FROM private.kmove_tutoring_settings s WHERE singleton);
END;
$$;

-- Keep JSON strings, fractions, oversized numbers and absent keys out of the
-- integer casts in the editor RPC. All field limits fit in four digits.
CREATE FUNCTION private.kmove_tutoring_integer(value jsonb, minimum integer, maximum integer) RETURNS integer
LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE
  parsed integer;
BEGIN
  IF jsonb_typeof(value) IS DISTINCT FROM 'number' OR value::text !~ '^[0-9]{1,4}$' THEN
    RAISE EXCEPTION '정수 설정값을 확인해 주세요.' USING ERRCODE = '22023';
  END IF;
  parsed := value::text::integer;
  IF parsed NOT BETWEEN minimum AND maximum THEN
    RAISE EXCEPTION '설정값의 허용 범위를 확인해 주세요.' USING ERRCODE = '22023';
  END IF;
  RETURN parsed;
END;
$$;

CREATE FUNCTION public.kmove_tutoring_save_settings(p_settings jsonb, p_revision integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  item jsonb;
  start_min integer;
  end_min integer;
  holiday text;
  holiday_dates date[] := '{}';
  required_keys text[] := ARRAY['step_minutes','horizon_days','notice_hours','change_notice_hours',
                                'buffer_minutes','max_future','windows','holidays'];
  saved jsonb;
BEGIN
  IF private.is_kmove_instructor() IS NOT TRUE THEN
    RAISE EXCEPTION '강사 권한이 필요합니다.' USING ERRCODE = '42501';
  END IF;
  IF p_revision IS NULL OR p_revision < 1 OR jsonb_typeof(p_settings) IS DISTINCT FROM 'object'
      OR NOT (p_settings ?& required_keys)
      OR p_settings - required_keys - 'revision' <> '{}'::jsonb
      OR jsonb_typeof(p_settings->'windows') <> 'array'
      OR jsonb_typeof(p_settings->'holidays') <> 'array' THEN
    RAISE EXCEPTION '시간표 설정 형식을 확인해 주세요.' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(p_settings->'windows') > 168 OR jsonb_array_length(p_settings->'holidays') > 3660 THEN
    RAISE EXCEPTION '시간표 항목의 개수를 확인해 주세요.' USING ERRCODE = '22023';
  END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(p_settings->'windows') LOOP
    IF jsonb_typeof(item) <> 'object' OR item - ARRAY['weekday','start_minute','end_minute'] <> '{}'::jsonb THEN
      RAISE EXCEPTION '요일별 시간대 형식을 확인해 주세요.' USING ERRCODE = '22023';
    END IF;
    PERFORM private.kmove_tutoring_integer(item->'weekday', 0, 6);
    start_min := private.kmove_tutoring_integer(item->'start_minute', 0, 1439);
    end_min := private.kmove_tutoring_integer(item->'end_minute', 1, 1440);
    IF start_min >= end_min THEN
      RAISE EXCEPTION '종료 시각은 시작 시각보다 늦어야 합니다.' USING ERRCODE = '22023';
    END IF;
  END LOOP;
  IF EXISTS (
    SELECT 1 FROM (
      SELECT start_minute, lag(end_minute) OVER (PARTITION BY weekday ORDER BY start_minute, end_minute) AS previous_end
      FROM jsonb_to_recordset(p_settings->'windows') AS w(weekday integer, start_minute integer, end_minute integer)
    ) compared WHERE start_minute < previous_end
  ) THEN
    RAISE EXCEPTION '같은 요일의 시간대가 겹칩니다.' USING ERRCODE = '22023';
  END IF;
  FOR holiday IN SELECT value FROM jsonb_array_elements_text(p_settings->'holidays') LOOP
    IF holiday IS NULL OR holiday !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
      RAISE EXCEPTION '휴무일 날짜를 확인해 주세요.' USING ERRCODE = '22023';
    END IF;
    BEGIN
      holiday_dates := array_append(holiday_dates, holiday::date);
    EXCEPTION WHEN datetime_field_overflow OR invalid_datetime_format THEN
      RAISE EXCEPTION '유효하지 않은 휴무일입니다.' USING ERRCODE = '22023';
    END;
  END LOOP;
  IF cardinality(holiday_dates) <> (SELECT count(DISTINCT d) FROM unnest(holiday_dates) d) THEN
    RAISE EXCEPTION '중복 휴무일이 있습니다.' USING ERRCODE = '22023';
  END IF;

  UPDATE private.kmove_tutoring_settings s SET
    revision = s.revision + 1,
    step_minutes = private.kmove_tutoring_integer(p_settings->'step_minutes', 1, 180),
    horizon_days = private.kmove_tutoring_integer(p_settings->'horizon_days', 1, 365),
    notice_hours = private.kmove_tutoring_integer(p_settings->'notice_hours', 0, 8760),
    change_notice_hours = private.kmove_tutoring_integer(p_settings->'change_notice_hours', 0, 8760),
    buffer_minutes = private.kmove_tutoring_integer(p_settings->'buffer_minutes', 0, 1440),
    max_future = private.kmove_tutoring_integer(p_settings->'max_future', 1, 100),
    windows = (SELECT coalesce(jsonb_agg(to_jsonb(w) ORDER BY weekday, start_minute), '[]'::jsonb)
               FROM jsonb_to_recordset(p_settings->'windows') AS w(weekday integer, start_minute integer, end_minute integer)),
    holidays = ARRAY(SELECT d FROM unnest(holiday_dates) d ORDER BY d)
  WHERE singleton AND s.revision = p_revision
  RETURNING to_jsonb(s) - 'singleton' INTO saved;
  IF NOT FOUND THEN
    RAISE EXCEPTION '시간표가 변경되었습니다. 다시 불러와 주세요.' USING ERRCODE = '40001';
  END IF;
  RETURN saved;
END;
$$;

-- Only the fixed-clock entry point below is executable by clients. Accepting
-- an explicit clock here lets local SQL tests cover notice/horizon boundaries.
CREATE FUNCTION private.kmove_tutoring_week_at(p_week_start date, p_at timestamptz) RETURNS jsonb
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
      -- Include day 8 so a slot starting late on day 7 can end after midnight.
      SELECT i, p_week_start + i AS day FROM generate_series(0, 7) i
      WHERE NOT ((p_week_start + i) = ANY(settings.holidays))
    ), daily_ranges AS (
      -- PostgreSQL multiranges merge adjacent windows, preserving lunch breaks.
      SELECT d.i, d.day, range_agg(int4range(w.start_minute, w.end_minute, '[)')) AS hours
      FROM workdays d
      JOIN jsonb_to_recordset(settings.windows) AS w(weekday integer, start_minute integer, end_minute integer)
        ON w.weekday = extract(dow FROM d.day)
      GROUP BY d.i, d.day
    ), slots AS (
      SELECT (d.day::timestamp + make_interval(mins => minute)) AT TIME ZONE 'Asia/Seoul' AS start_at
      FROM daily_ranges d
      CROSS JOIN LATERAL unnest(d.hours) AS segment
      CROSS JOIN LATERAL generate_series(lower(segment), upper(segment) - 1, settings.step_minutes) AS minute
      LEFT JOIN daily_ranges tomorrow ON tomorrow.i = d.i + 1
      WHERE d.i < 7 AND (minute + 180 <= upper(segment) OR
        (upper(segment) = 1440 AND minute + 180 > 1440 AND
         tomorrow.hours @> int4range(0, greatest(0, minute + 180 - 1440), '[)')))
    )
    SELECT coalesce(jsonb_agg(jsonb_build_object('start_at', start_at,
             'end_at', start_at + interval '180 minutes') ORDER BY start_at), '[]'::jsonb)
    FROM slots
    WHERE start_at BETWEEN p_at + make_interval(hours => settings.notice_hours)
                       AND p_at + make_interval(days => settings.horizon_days)
  );
END;
$$;

CREATE FUNCTION public.kmove_tutoring_week(p_week_start date) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT private.kmove_tutoring_week_at(p_week_start, statement_timestamp());
$$;

REVOKE ALL ON FUNCTION private.kmove_tutoring_integer(jsonb, integer, integer),
  private.kmove_tutoring_week_at(date, timestamptz), public.kmove_tutoring_role(),
  public.kmove_tutoring_get_settings(), public.kmove_tutoring_save_settings(jsonb, integer),
  public.kmove_tutoring_week(date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kmove_tutoring_week(date) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.kmove_tutoring_role(), public.kmove_tutoring_get_settings(),
  public.kmove_tutoring_save_settings(jsonb, integer) TO authenticated;

COMMIT;
