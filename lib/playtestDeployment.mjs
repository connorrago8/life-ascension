export const PLAYTEST_BRANCH = 'codex/life-ascension-playtest';

export const PLAYTEST_SUPABASE_REF = 'njqwwimzrsunheehnnnt';

export function playtestSupabaseRef(env) {
  const ref = env.LIFE_ASCENSION_PLAYTEST_SUPABASE_REF;
  if (env.VERCEL_ENV !== 'preview' || env.VERCEL_GIT_COMMIT_REF !== PLAYTEST_BRANCH
    || ref !== PLAYTEST_SUPABASE_REF) return null;
  return ref;
}
