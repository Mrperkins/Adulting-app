-- Growth Engine rules and the Dopamine Menu. Uses a fresh user so totals are predictable.
\set ON_ERROR_STOP 1
set client_min_messages = warning;
reset role;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000c', 'c@example.com');
update public.profiles set timezone = 'America/Chicago' where id = '00000000-0000-0000-0000-00000000000c';
create or replace function pg_temp.as_user(u text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', u, false);
  execute 'set role authenticated';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');

-- Task size decides XP
insert into public.tasks (title, effort_minutes) values ('Quick', 5), ('Normal', 30), ('Big', 90);
insert into public.tasks (title, energy) values ('Low energy', 'low');
do $$ begin
  perform public.complete_task((select id from public.tasks where title = 'Quick'));
  perform public.complete_task((select id from public.tasks where title = 'Normal'));
  perform public.complete_task((select id from public.tasks where title = 'Big'));
  perform public.complete_task((select id from public.tasks where title = 'Low energy'));
  assert (select string_agg(event_type || ':' || amount, ',' order by id) from public.xp_events)
       = 'task_quick:10,task:25,task_big:50,task_quick:10', 'xp by task size';
  assert public.lifetime_xp() = 95, 'lifetime xp';
end $$;

-- Long-standing obligation (open 30+ days)
reset role;
insert into public.tasks (user_id, title, created_at) values ('00000000-0000-0000-0000-00000000000c', 'Old one', now() - interval '45 days');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
do $$ begin
  perform public.complete_task((select id from public.tasks where title = 'Old one'));
  assert (select amount from public.xp_events where event_type = 'long_standing') = 100, 'resolving a long-standing obligation';
end $$;

-- Commitment: start (+25) and finish (+100), once each
insert into public.commitments (for_date, title) values (current_date, 'Do the thing');
do $$ declare c uuid; begin
  select id into c from public.commitments where title = 'Do the thing';
  update public.commitments set status = 'started' where id = c;
  perform public.complete_commitment(c);
  assert (select count(*) from public.xp_events where ref_id = c) = 2, 'start and finish rewarded';
  assert (select sum(amount) from public.xp_events where ref_id = c) = 125, '25 + 100';
end $$;

-- Daily cap on task XP (400/day)
do $$ declare i int; begin
  for i in 1..12 loop
    insert into public.tasks (title, effort_minutes) values ('Farm ' || i, 90);
    perform public.complete_task((select id from public.tasks where title = 'Farm ' || i));
  end loop;
  assert (select sum(amount) from public.xp_events where event_type in ('task_quick','task','task_big','long_standing')) <= 450,
    'task XP capped near 400 a day';
  assert (select sum(amount) from public.xp_events where event_type in ('task_quick','task','task_big','long_standing')) >= 400,
    'cap is reached, not undershot';
end $$;

-- Unstuck session: once, own recent log only
insert into public.barrier_logs (kind, barrier, task_title) values ('stuck', 'big', 'Taxes');
do $$ declare l uuid; begin
  select id into l from public.barrier_logs where task_title = 'Taxes';
  assert public.finish_unstuck(l) = 30, 'unstuck rewarded';
  assert public.finish_unstuck(l) = 0, 'not twice';
end $$;

-- Maintenance, project and protocol completions
insert into public.assets (name) values ('Washer');
insert into public.maintenance_items (asset_id, task, interval_value, interval_unit, source, status)
  values ((select id from public.assets where name = 'Washer'), 'Clean filter', 1, 'months', 'user', 'active');
insert into public.service_records (asset_id, maintenance_item_id, performed_on, description)
  values ((select id from public.assets where name = 'Washer'), (select id from public.maintenance_items where task = 'Clean filter'), current_date, 'Cleaned');
insert into public.projects (name) values ('Launch');
update public.projects set status = 'done' where name = 'Launch';
update public.projects set status = 'hangar' where name = 'Launch';
update public.projects set status = 'done' where name = 'Launch';
insert into public.protocol_runs (protocol_key, name, target_date) values ('moving', 'Moving', current_date);
update public.protocol_runs set status = 'done';
do $$ begin
  assert (select amount from public.xp_events where event_type = 'maintenance') = 40, 'maintenance +40';
  assert (select count(*) from public.xp_events where event_type = 'project_done') = 1, 'project rewarded once even if re-finished';
  assert (select amount from public.xp_events where event_type = 'protocol_done') = 200, 'protocol +200';
  begin
    perform public.award_xp(auth.uid(), 'project_done', gen_random_uuid(), 1000);
    raise exception 'users must not call award_xp';
  exception when insufficient_privilege then null; end;
end $$;

-- Welcome back after 7 quiet days
reset role;
update public.xp_events set created_at = created_at - interval '10 days' where user_id = '00000000-0000-0000-0000-00000000000c';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
insert into public.tasks (title) values ('First one back');
do $$ begin
  perform public.complete_task((select id from public.tasks where title = 'First one back'));
  assert (select count(*) from public.xp_events where event_type = 'welcome_back') = 1, 'welcome back bonus';
  insert into public.tasks (title) values ('Second one back');
  perform public.complete_task((select id from public.tasks where title = 'Second one back'));
  assert (select count(*) from public.xp_events where event_type = 'welcome_back') = 1, 'only once per return';
end $$;

-- Dopamine Menu and milestones
insert into public.rewards (title, kind) values ('Movie night', 'free');
insert into public.rewards (title, kind, est_cost) values ('New headphones', 'paid', 120);
do $$ declare free_r uuid; begin
  begin
    insert into public.rewards (title, kind) values ('No price', 'paid');
    raise exception 'paid reward needs a cost';
  exception when check_violation then null; end;
  select id into free_r from public.rewards where title = 'Movie night';
  perform public.claim_milestone(100, free_r);
  assert (select reward_title from public.reward_claims where milestone = 100) = 'Movie night', 'claimed';
  begin
    perform public.claim_milestone(100, free_r);
    raise exception 'milestone claimed twice';
  exception when unique_violation then null; end;
  begin
    perform public.claim_milestone(25000, free_r);
    raise exception 'unreached milestone';
  exception when others then assert sqlerrm = 'MILESTONE_NOT_REACHED'; end;
  begin
    perform public.claim_milestone(123, free_r);
    raise exception 'not a milestone';
  exception when others then assert sqlerrm = 'NOT_A_MILESTONE'; end;
  begin
    insert into public.reward_claims (milestone, reward_title) values (250, 'cheat');
    raise exception 'direct claim insert should fail';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
do $$ begin
  assert (select count(*) from public.rewards) = 0 and (select count(*) from public.reward_claims) = 0, 'rewards are private';
  begin
    perform public.claim_milestone(100, (select id from public.rewards limit 1));
    raise exception 'cannot claim with someone else''s reward';
  exception when others then assert sqlerrm in ('REWARD_NOT_FOUND', 'MILESTONE_NOT_REACHED'), sqlerrm; end;
end $$;
reset role;
select 'ok' as growth_tests;
