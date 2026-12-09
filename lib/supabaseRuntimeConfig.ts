import { PLAYTEST_BRANCH, playtestSupabaseRef } from './playtestDeployment.mjs';

// Runtime defense-in-depth for server and Edge auth routes. The build guard
// remains authoritative; this rejects post-build Preview configuration drift.
// The operator must independently pin the intended project's public key.
const PROTECTED_QA_BRANCHES = new Set([
  'audit/qa-isolation-and-reliability-20261027',
  'beta/quest-ui-clean-review',
  'beta/crypt-intro-exit-accessibility-20261029',
  'grok/companion-dark-fix', 'chatgpt/test-integration-20261111', 'chatgpt/quest-workspace-20261111',
  'grok/engagement-pwa-push-20261114',
  'grok/test-combined-20261114',
  'grok/health-finance-20261125',
  'grok/refero-style-pass-20261128',
  'test/integration-20261128', 'grok/consolidated-20261128', 'grok/stabilize-20261207',
  'codex/treasury-quests-20261208',
  'codex/monarch-sync-20261208',
  'codex/gambling-free-practice-20261208',
  'codex/health-tabs-20261209',
  'codex/together-more-20261209',
  'codex/finance-tabs-20261209',
  'chatgpt/two-account-e2e-20261207',
]);
const PRIVILEGED_NONPRODUCTION_KEYS = [
  'SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEY', 'DATABASE_URL',
  'POSTGRES_URL', 'POSTGRES_PRISMA_URL', 'SUPABASE_DB_PASSWORD',
] as const;

const PROJECTS: Record<string, string> = {
  production: 'ugcvhmrriazbbymjxvch',
  preview: 'njqwwimzrsunheehnnnt',
  development: 'njqwwimzrsunheehnnnt',
};

export async function readServerSupabaseConfig(): Promise<{ url: string; key: string } | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;

  const target = process.env.VERCEL_ENV;
  if (!target && process.env.VERCEL !== '1') return { url, key }; // Local only.
  const playtest = process.env.VERCEL_GIT_COMMIT_REF === PLAYTEST_BRANCH;
  const ref = playtest ? playtestSupabaseRef(process.env) : target ? PROJECTS[target] : undefined;
  if (!ref) return null; // Unknown or missing Vercel target: fail closed.
  // Runtime defense if branch metadata drifts after the build-time guard ran.
  if (target === 'preview' && !playtest && !PROTECTED_QA_BRANCHES.has(process.env.VERCEL_GIT_COMMIT_REF ?? '')) return null;
  // A Preview may receive an injected privileged key after the build. Deny
  // server/Edge public-key clients too, so the QA probe cannot report PASS
  // while a privileged credential is present in this runtime.
  if (target !== 'production' && PRIVILEGED_NONPRODUCTION_KEYS.some(name =>
      Object.prototype.hasOwnProperty.call(process.env, name))) return null;

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || parsed.hostname !== `${ref}.supabase.co` ||
        parsed.username || parsed.password || parsed.port || parsed.pathname !== '/' ||
        parsed.search || parsed.hash) return null;

    const pin = process.env.SUPABASE_PUBLIC_KEY_SHA256;
    if (!pin || !/^[a-f0-9]{64}$/i.test(pin) || key.trim() !== key) return null;
    if (key.startsWith('sb_publishable_')) {
      if (key.length <= 'sb_publishable_'.length || /\s/.test(key)) return null;
    } else {
      const parts = key.split('.');
      if (parts.length !== 3 || parts.some(part => !part)) return null;
      const decode = (value: string) =>
        JSON.parse(atob(value.replace(/-/g, '+').replace(/_/g, '/')));
      const header = decode(parts[0]);
      const claims = decode(parts[1]);
      // JWT payload is not a signature check; the independent key pin is required.
      if (header?.alg !== 'HS256' || claims?.iss !== 'supabase' ||
          claims?.role !== 'anon' || claims?.ref !== ref) return null;
    }

    // Web Crypto works in Next.js Edge middleware and Node server routes.
    const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
    const actual = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    if (actual !== pin.toLowerCase()) return null;
    return { url, key };
  } catch {
    return null; // Never log URLs, keys, or fingerprints from auth paths.
  }
}
