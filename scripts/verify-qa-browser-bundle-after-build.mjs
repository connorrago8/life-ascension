// Run Alpha's browser-bundle scanner after Next.js has emitted static assets.
// This is a source-build gate, not evidence of hosted QA runtime isolation.
import { pathToFileURL } from 'node:url';
import { playtestSupabaseRef } from '../lib/playtestDeployment.mjs';
import { inspectQaBrowserBundle } from './verify-qa-browser-bundle.mjs';

const PROTECTED_QA_BRANCHES = new Set(['audit/qa-isolation-and-reliability-20261027', 'beta/quest-ui-clean-review', 'beta/crypt-intro-exit-accessibility-20261029', 'grok/companion-dark-fix', 'chatgpt/test-integration-20261111', 'chatgpt/quest-workspace-20261111', 'grok/engagement-pwa-push-20261114', 'grok/test-combined-20261114', 'grok/health-finance-20261125', 'grok/refero-style-pass-20261128', 'test/integration-20261128', 'grok/consolidated-20261128', 'grok/stabilize-20261207', 'codex/treasury-quests-20261208', 'codex/monarch-sync-20261208', 'codex/gambling-free-practice-20261208', 'codex/journal-stabilize-20261208', 'codex/photo-rewards-stabilize-20261208', 'codex/health-tabs-20261209', 'codex/together-more-20261209', 'codex/finance-tabs-20261209', 'chatgpt/two-account-e2e-20261207']);

export async function verifyQaBrowserBundleAfterBuild({
  env = process.env,
  root = '.next/static',
  inspect = inspectQaBrowserBundle,
} = {}) {
  // Production and local development must not be scanned as though they were QA.
  if (env.VERCEL_ENV !== 'preview') return { skipped: true };
  // Repeat the protected-branch condition here so this gate fails closed if
  // the prebuild guard is accidentally removed or its invocation changes.
  if (!PROTECTED_QA_BRANCHES.has(env.VERCEL_GIT_COMMIT_REF) && !playtestSupabaseRef(env)) {
    throw new Error('QA browser bundle scan blocked: not the protected QA branch');
  }
  const result = await inspect(root);
  return { skipped: false, ...result };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = await verifyQaBrowserBundleAfterBuild();
    console.log(result.skipped ? 'QA browser bundle scan skipped for non-Preview build' :
      'QA browser bundle scan PASS', result.skipped ? '' : result);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
