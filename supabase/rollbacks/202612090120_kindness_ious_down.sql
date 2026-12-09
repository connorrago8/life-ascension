-- Never remove real agreements, rule history or kindness receipts.
do $$ begin
  if exists(select 1 from public.kindness_agreements) then
    raise exception 'Rollback would discard kindness history; retain additive schema';
  end if;
end $$;
drop function public.kindness_redeem(uuid),public.kindness_private_state(),public.kindness_state(),
 public.kindness_confirm_chore(uuid),public._kindness_evaluate(uuid),public.kindness_set_rule(text,text,boolean),
 public.kindness_respond(uuid,boolean),public.kindness_propose(text[]),public.kindness_pause();
drop function public._kindness_chore_candidates(uuid,date,date);
drop table public.kindness_ious,public.kindness_rules,public.kindness_agreements;
