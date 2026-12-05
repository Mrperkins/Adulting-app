-- Vault, Sub Slayer and Protocols. Runs after core_test.sql in the same database.
\set ON_ERROR_STOP 1
set client_min_messages = warning;
reset role;
create or replace function pg_temp.as_user(u text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', u, false);
  execute 'set role authenticated';
end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');

-- ---------------- Life Vault ----------------
insert into public.asset_documents (kind, title, expires_on, remind_days_before)
  values ('id', 'Driver''s license', current_date + 90, 30);
insert into public.asset_documents (kind, title, expires_on) values ('insurance', 'Car insurance', current_date + 10);
insert into public.asset_documents (kind, title, expires_on) values ('legal', 'Expired permit', current_date - 3);
insert into public.asset_documents (kind, title) values ('medical', 'Vaccination record');
do $$ begin
  assert (select fire_at from public.reminders r join public.asset_documents d on d.id = r.ref_id where d.title = 'Driver''s license')
       = public.local_ts(auth.uid(), current_date + 60, '09:00'), 'license reminder 30 days ahead at 9am local';
  assert (select fire_at from public.reminders r join public.asset_documents d on d.id = r.ref_id where d.title = 'Car insurance')
       <= now() + interval '1 minute', 'inside the window: remind right away';
  assert not exists (select 1 from public.reminders r join public.asset_documents d on d.id = r.ref_id
                     where d.title in ('Expired permit', 'Vaccination record')), 'no reminder for expired or undated documents';
  update public.asset_documents set expires_on = null where title = 'Driver''s license';
  assert not exists (select 1 from public.reminders r join public.asset_documents d on d.id = r.ref_id where d.title = 'Driver''s license'),
    'clearing the date removes the reminder';
end $$;

-- ---------------- Sub Slayer ----------------
insert into public.subscriptions (name, amount, cycle, next_renewal) values ('Streaming', 15.99, 'monthly', current_date + 10);
do $$ declare s uuid; begin
  select id into s from public.subscriptions where name = 'Streaming';
  assert (select fire_at from public.reminders where ref_id = s) = public.local_ts(auth.uid(), current_date + 7, '09:00'),
    'renewal warning 3 days ahead';
  assert (select body from public.reminders where ref_id = s) like '%$15.99%', 'reminder states the charge';
  update public.subscriptions set status = 'cancelled', cancelled_on = current_date where id = s;
  assert not exists (select 1 from public.reminders where ref_id = s and sent_at is null), 'cancelled: no more warnings';
  begin
    insert into public.subscriptions (name, amount, next_renewal, cancel_url) values ('Bad', 1, current_date, 'javascript:alert(1)');
    raise exception 'unsafe cancel_url should fail';
  exception when check_violation then null; end;
end $$;
do $$ begin
  assert public.next_renewal_after(date '2026-01-31', 'monthly', date '2026-03-15') = date '2026-03-31', 'monthly keeps the anchor day';
  assert public.next_renewal_after(date '2026-12-01', 'weekly', date '2026-12-16') = date '2026-12-22', 'weekly rolls forward';
  assert public.next_renewal_after(date '2025-06-01', 'yearly', date '2026-12-05') = date '2027-06-01', 'yearly rolls forward';
  assert public.next_renewal_after(date '2027-01-01', 'monthly', date '2026-12-05') = date '2027-01-01', 'future dates unchanged';
end $$;
do $$ begin
  begin
    perform public.roll_subscription_renewals();
    raise exception 'users must not run the roll job';
  exception when insufficient_privilege then null; end;
end $$;
insert into public.subscriptions (name, amount, cycle, next_renewal) values ('Gym', 30, 'monthly', current_date - 40);
reset role;
select public.roll_subscription_renewals();
do $$ begin
  assert (select next_renewal from public.subscriptions where name = 'Gym') >= current_date, 'cron rolls past renewals forward';
end $$;

-- ---------------- Life Protocols ----------------
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into public.protocol_runs (protocol_key, name, target_date) values ('moving', 'Moving home', current_date + 30);
insert into public.tasks (title, due_on, protocol_run_id, source)
  select x, current_date + 10, (select id from public.protocol_runs where protocol_key = 'moving'), 'protocol'
  from unnest(array['Book movers', 'Forward mail']) x;
do $$ declare r uuid; begin
  select id into r from public.protocol_runs where protocol_key = 'moving';
  perform public.complete_task((select id from public.tasks where title = 'Book movers'));
  update public.protocol_runs set status = 'cancelled' where id = r;
  assert (select status from public.tasks where title = 'Forward mail') = 'dropped', 'cancel drops unfinished protocol tasks';
  assert (select status from public.tasks where title = 'Book movers') = 'done', 'finished protocol tasks are kept';
end $$;
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$ begin
  assert (select count(*) from public.subscriptions) = 0 and (select count(*) from public.protocol_runs) = 0
     and (select count(*) from public.asset_documents) = 0, 'new tables are private';
end $$;
reset role;
select 'ok' as feature_tests;
