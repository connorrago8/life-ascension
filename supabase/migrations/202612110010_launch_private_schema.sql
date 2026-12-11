-- Production launch helper. The private schema was first created by a TEST-only
-- Quiet Days playtest migration; connector_award_modes depends on it.
-- Additive and idempotent. Rollback: none needed (schema is dropped only if empty).
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
