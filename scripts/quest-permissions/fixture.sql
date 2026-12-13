-- This file is only for a clean, isolated local PostgreSQL instance.
-- Existing Supabase-like schemas or roles will cause setup to abort.
BEGIN;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA auth;
CREATE SCHEMA private;
GRANT USAGE ON SCHEMA auth,private,public TO authenticated,anon;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;

CREATE FUNCTION private.kmove_classroom_needs_pin() RETURNS boolean LANGUAGE sql STABLE
AS $$ SELECT coalesce(current_setting('fixture.pin_required',true),'false')='true' $$;
CREATE TABLE public.kmove_profiles(id uuid PRIMARY KEY, role text NOT NULL);
CREATE TABLE public.kmove_enrollments(
 user_id uuid PRIMARY KEY, student_id uuid UNIQUE NOT NULL,
 name text NOT NULL,student_type text NOT NULL,status text NOT NULL
);
CREATE TABLE public.kmove_classroom_accounts(user_id uuid PRIMARY KEY,is_test boolean,enabled boolean);
CREATE TABLE public.kmove_test_enrollments(user_id uuid PRIMARY KEY);
CREATE FUNCTION private.is_kmove_instructor() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT auth.uid() IS NOT NULL AND EXISTS(
   SELECT 1 FROM public.kmove_profiles WHERE id=(SELECT auth.uid()) AND role='instructor'
 )
$$;
CREATE FUNCTION public.fixture_id(n int) RETURNS uuid IMMUTABLE LANGUAGE sql
AS $$ SELECT ('a0000000-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid $$;
-- 1..15 are active regular members, 16 is the instructor. 17..24 are outsiders.
INSERT INTO public.kmove_profiles
  SELECT public.fixture_id(n),CASE WHEN n=16 THEN 'instructor' ELSE 'student' END FROM generate_series(1,24) n;
INSERT INTO public.kmove_enrollments
 SELECT public.fixture_id(n),public.fixture_id(n+100),
  'Student ' || lpad(n::text,2,'0'),
  CASE WHEN n=18 THEN 'private' ELSE 'regular' END,
  CASE WHEN n=17 THEN 'inactive' ELSE 'active' END
 FROM generate_series(1,24) n WHERE n NOT IN (16,20,21);
INSERT INTO public.kmove_classroom_accounts VALUES
 (public.fixture_id(19),true,true),
 (public.fixture_id(22),false,false),
 (public.fixture_id(23),true,true);
INSERT INTO public.kmove_test_enrollments VALUES (public.fixture_id(19)),(public.fixture_id(24));
-- Public source tables grant no direct access here. The public read RPC
-- should use tightly-scoped access and expose only board fields.
COMMIT;
