// Project refs are public identifiers. Never forward a service key before the host matches.
export function tutorDbRef(env: Record<string, string | undefined>, live = false) {
  const test = env["TUTOR_TEST_SUPABASE_REF"];
  const production = env["TUTOR_PRODUCTION_SUPABASE_REF"];
  const ref = live ? production : test;
  if (
    !production ||
    !/^[a-z0-9]+$/.test(production) ||
    !ref ||
    !/^[a-z0-9]+$/.test(ref) ||
    (!live && test === production)
  )
    return null;
  return env["VITE_SUPABASE_URL"] === `https://${ref}.supabase.co` ? ref : null;
}
