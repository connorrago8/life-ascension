import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyQaPreviewEnvMetadata, PROTECTED_QA_BRANCH, APPROVED_QA_BRANCHES } from '../scripts/verify-qa-preview-env-metadata.mjs';

const item = (key, target, gitBranch = null) => ({ key, target, gitBranch, value: 'SECRET_MUST_NEVER_LOG' });
const good = () => ({ result: { envs: [
  item('NEXT_PUBLIC_SUPABASE_URL', ['preview'], PROTECTED_QA_BRANCH),
  item('NEXT_PUBLIC_SUPABASE_ANON_KEY', ['preview'], PROTECTED_QA_BRANCH),
  item('SUPABASE_PUBLIC_KEY_SHA256', ['preview'], PROTECTED_QA_BRANCH),
  item('NEXT_PUBLIC_SUPABASE_URL', ['production', 'preview']),
  item('NEXT_PUBLIC_SUPABASE_ANON_KEY', ['production', 'preview']),
  item('SUPABASE_SERVICE_ROLE_KEY', ['production']),
] } });
const check = s => verifyQaPreviewEnvMetadata(s);

test('allows exact protected QA overrides while identifying result as metadata-only', () => {
  assert.deepEqual(check(good()), { ok: true, metadata_only: true, runtime_verified: false, blockers: [] });
});
test('rejects missing independent public-key fingerprint pin', () => {
  const s = good(); s.result.envs.splice(2, 1); assert.equal(check(s).ok, false);
});
test('rejects duplicated QA branch override', () => {
  const s = good(); s.result.envs.push(item('NEXT_PUBLIC_SUPABASE_URL', ['preview'], PROTECTED_QA_BRANCH));
  assert.equal(check(s).ok, false);
});
test('rejects every privileged credential/database variable targeting Preview, even with empty value metadata', () => {
  const names = ['SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEY', 'DATABASE_URL',
    'POSTGRES_URL', 'POSTGRES_PRISMA_URL', 'SUPABASE_DB_PASSWORD'];
  for (const name of names) {
    for (const value of ['synthetic-secret', '']) {
      const s = good();
      s.result.envs.push(item(name, ['preview'], PROTECTED_QA_BRANCH));
      s.result.envs.at(-1).value = value;
      assert.equal(check(s).ok, false, `${name} targeting Preview must be rejected`);
    }
  }
});
test('rejects privileged unscoped Preview key', () => {
  const s = good(); s.result.envs.push(item('SUPABASE_SECRET_KEY', ['preview']));
  assert.equal(check(s).ok, false);
});
test('rejects Preview database connection strings', () => {
  const s = good(); s.result.envs.push(item('DATABASE_URL', ['preview']));
  assert.equal(check(s).ok, false);
});
test('rejects protected branch overrides targeting Production', () => {
  const s = good(); s.result.envs[0].target = ['production', 'preview'];
  assert.equal(check(s).ok, false);
});
test('accepts candidate branch only with its own exact Preview-scoped URL, key and pin', () => {
  const candidate = 'beta/quest-ui-clean-review';
  const s = good();
  for (const entry of s.result.envs) {
    if (entry.gitBranch === PROTECTED_QA_BRANCH) entry.gitBranch = candidate;
  }
  assert.deepEqual(verifyQaPreviewEnvMetadata(s, candidate),
    { ok: true, metadata_only: true, runtime_verified: false, blockers: [] });
  assert.equal(verifyQaPreviewEnvMetadata(good(), candidate).ok, false);
  assert.equal(verifyQaPreviewEnvMetadata(s, 'main').ok, false);
});
test('Health tabs branch is approved for its own scoped TEST Preview metadata', () => {
  const branch = 'codex/health-tabs-20261209';
  assert.equal(APPROVED_QA_BRANCHES.has(branch), true);
  const s = good();
  for (const entry of s.result.envs) {
    if (entry.gitBranch === PROTECTED_QA_BRANCH) entry.gitBranch = branch;
  }
  assert.deepEqual(verifyQaPreviewEnvMetadata(s, branch),
    { ok: true, metadata_only: true, runtime_verified: false, blockers: [] });
});

test('Finance tabs branch is approved for its own scoped TEST Preview metadata', () => {
  const branch = 'codex/finance-tabs-20261209';
  assert.equal(APPROVED_QA_BRANCHES.has(branch), true);
  const s = good();
  for (const entry of s.result.envs) {
    if (entry.gitBranch === PROTECTED_QA_BRANCH) entry.gitBranch = branch;
  }
  assert.deepEqual(verifyQaPreviewEnvMetadata(s, branch),
    { ok: true, metadata_only: true, runtime_verified: false, blockers: [] });
});
test('rejects malformed metadata', () => {
  assert.equal(check({ envs: 'not an array' }).ok, false);
  const s = good(); s.result.envs[0].target = 'preview'; assert.equal(check(s).ok, false);
});
test('rejects shared fallback without exact QA overrides', () => {
  const s = good(); s.result.envs = s.result.envs.filter(e => !e.gitBranch);
  assert.equal(check(s).ok, false);
});
test('never returns secret values or treats metadata as runtime proof', () => {
  const result = check(good()); assert.equal(result.runtime_verified, false);
  assert.doesNotMatch(JSON.stringify(result), /SECRET_MUST_NEVER_LOG/);
});
test('does not accept prefix-matched branch as QA override', () => {
  const s = good(); s.result.envs[0].gitBranch += '-other';
  assert.equal(check(s).ok, false);
});
