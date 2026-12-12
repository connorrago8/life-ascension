-- Monarch + money quests smoke. Run on TEST inside a transaction; it rolls back.
-- Replace :owner with a TEST owner uuid (not a companion).
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', :'owner', true);
do $$
declare t date := public.quest_today(); rows jsonb; r jsonb;
begin
  rows := jsonb_build_array(
    jsonb_build_object('id','syn-g1','date',t-1,'merchant','Synthetic Grocer','category','Groceries','account_label','Synthetic TEST Account','amount',-20),
    jsonb_build_object('id','syn-c2','date',t-2,'merchant','Synthetic Cafe','category','Restaurants & Bars','account_label','Synthetic TEST Account','amount',-8.5),
    jsonb_build_object('id','syn-s1','date',t-65,'merchant','Synthetic Stream Plus','category','Entertainment','account_label','Synthetic TEST Account','amount',-9.99),
    jsonb_build_object('id','syn-s2','date',t-35,'merchant','Synthetic Stream Plus','category','Entertainment','account_label','Synthetic TEST Account','amount',-9.99),
    jsonb_build_object('id','syn-s3','date',t-5,'merchant','Synthetic Stream Plus','category','Entertainment','account_label','Synthetic TEST Account','amount',-9.99),
    jsonb_build_object('id','syn-p1','date',t-6,'merchant','Synthetic Card Payment','category','Credit Card Payment','account_label','Synthetic TEST Account','amount',-40));
  r := public.ingest_monarch_sync(gen_random_uuid(), rows, t-70, t, array['Synthetic TEST Account'],
    jsonb_build_array(jsonb_build_object('id','syn-bill','label','Synthetic Card','match','Synthetic Card','due_on',t-4,'minimum',25)), null);
  assert (r->>'xp_awarded')::int > 0, 'first sync awards';
  r := public.ingest_monarch_sync(gen_random_uuid(), rows, t-70, t, array['Synthetic TEST Account'], '[]'::jsonb, null);
  assert (r->>'xp_awarded')::int = 0, 're-sync is idempotent';
  r := public.finance_subscription_review('synthetic stream plus', 'keep');
  assert (r->>'xp_awarded')::int > 0, 'review awards once';
  r := public.finance_subscription_review('synthetic stream plus', 'cancel');
  assert (r->>'xp_awarded')::int = 0, 'second review same month pays nothing';
end $$;
rollback;
