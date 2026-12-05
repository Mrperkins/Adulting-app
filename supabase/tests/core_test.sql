-- SQL test suite: run with `npm run test:sql`. Any failed assertion aborts with an error.
\set ON_ERROR_STOP 1
set client_min_messages = warning;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.com');

do $$ begin
  assert (select count(*) from public.profiles) = 2, 'profiles auto-created on signup';
end $$;
update public.profiles set timezone = 'America/Chicago';

-- Helper to act as a user
create or replace function pg_temp.as_user(u text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', u, false);
  execute 'set role authenticated';
end $$;

-- ---------------- RLS isolation ----------------
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into public.tasks (title, due_on) values ('A private task', current_date);
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$ begin
  assert (select count(*) from public.tasks) = 0, 'user B cannot see user A tasks';
  assert (select count(*) from public.profiles) = 1, 'user B sees only own profile';
end $$;
do $$ begin
  begin
    insert into public.tasks (user_id, title) values ('00000000-0000-0000-0000-00000000000a', 'spoof');
    raise exception 'spoofed insert should fail';
  exception when insufficient_privilege then null; -- RLS with check violation
  end;
end $$;
do $$ declare tid uuid; begin
  reset role;
  select id into tid from public.tasks limit 1;
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
  set role authenticated;
  begin
    perform public.complete_task(tid);
    raise exception 'B completed A task';
  exception when others then
    assert sqlerrm = 'TASK_NOT_OPEN', 'expected TASK_NOT_OPEN, got ' || sqlerrm;
  end;
end $$;
reset role;

-- ---------------- Project Carousel slot limit ----------------
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into public.projects (name) values ('One'), ('Two'), ('Three');
do $$ begin
  begin
    insert into public.projects (name) values ('Four');
    raise exception 'fourth active project should fail';
  exception when others then
    assert sqlerrm = 'PROJECT_SLOTS_FULL', 'expected PROJECT_SLOTS_FULL, got ' || sqlerrm;
  end;
end $$;
insert into public.projects (name, status, resume_note) values ('Parked', 'hangar', 'Stopped at chapter 2');
do $$ begin
  begin
    update public.projects set status = 'active' where name = 'Parked';
    raise exception 'activating with full slots should fail';
  exception when others then
    assert sqlerrm = 'PROJECT_SLOTS_FULL', 'expected PROJECT_SLOTS_FULL';
  end;
end $$;
update public.projects set status = 'hangar' where name = 'One';
update public.projects set status = 'active' where name = 'Parked';
do $$ begin
  assert (select count(*) from public.projects where status = 'active') = 3, 'still exactly 3 active';
end $$;
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
insert into public.projects (name) values ('B1'), ('B2'), ('B3');  -- B has own slots
reset role;

-- ---------------- Recurring task completion + XP ----------------
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into public.tasks (title, due_on, recurrence) values ('Take out trash', date '2026-12-04', '{"freq":"weekly","interval":1}');
do $$ declare t public.tasks; begin
  select * into t from public.tasks where title = 'Take out trash';
  perform public.complete_task(t.id);
  assert (select status from public.tasks where id = t.id) = 'done', 'task marked done';
  assert (select due_on from public.tasks where title = 'Take out trash' and status = 'open') = date '2026-12-11',
    'next weekly occurrence created';
  assert (select coalesce(sum(amount), 0) from public.xp_events) = 25, 'xp awarded once';
  begin
    perform public.complete_task(t.id);
    raise exception 'completing twice should fail';
  exception when others then assert sqlerrm = 'TASK_NOT_OPEN'; end;
end $$;
insert into public.tasks (title, due_on, recurrence) values ('Pay rent', date '2026-01-31', '{"freq":"monthly"}');
do $$ begin
  perform public.complete_task((select id from public.tasks where title = 'Pay rent'));
  assert (select due_on from public.tasks where title = 'Pay rent' and status = 'open') = date '2026-02-28',
    'monthly clamps to end of month';
end $$;
do $$ begin
  begin
    insert into public.xp_events (amount, reason) values (1000, 'cheat');
    raise exception 'direct xp insert should fail';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.reminders (user_id, kind, ref_id, fire_at, title)
    values (auth.uid(), 'task', gen_random_uuid(), now(), 'x');
    raise exception 'direct reminder insert should fail';
  exception when insufficient_privilege then null; end;
end $$;

-- Task reminders follow due_at
insert into public.tasks (title, due_at) values ('Call insurer', '2026-12-05 15:00-06');
do $$ declare tid uuid; begin
  select id into tid from public.tasks where title = 'Call insurer';
  assert (select fire_at from public.reminders where ref_id = tid) = '2026-12-05 15:00-06', 'task reminder created';
  update public.tasks set due_at = null where id = tid;
  assert not exists (select 1 from public.reminders where ref_id = tid), 'reminder removed when due cleared';
end $$;

-- Gamification off: no XP
reset role;
update public.profiles set gamification = false where id = '00000000-0000-0000-0000-00000000000a';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into public.tasks (title) values ('No XP please');
do $$ begin
  perform public.complete_task((select id from public.tasks where title = 'No XP please'));
  assert (select sum(amount) from public.xp_events) = 50, 'no XP awarded while gamification is off';
end $$;
reset role;
update public.profiles set gamification = true where id = '00000000-0000-0000-0000-00000000000a';

-- ---------------- Daily Commitment Lock ----------------
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into public.routines (name, cadence, steps, streak, last_done_on)
  values ('Sunday reset', 'weekly', '["Laundry","Review week"]', 2, current_date - 7);
insert into public.commitments (for_date, title, routine_id)
  values (current_date, 'Sunday reset', (select id from public.routines where name = 'Sunday reset'));
do $$ declare c public.commitments; begin
  select * into c from public.commitments where for_date = current_date;
  assert (select count(*) from public.reminders where ref_id = c.id) = 2, 'midday and evening check-ins scheduled';
  assert (select fire_at from public.reminders where ref_id = c.id and kind = 'commitment_midday')
       = ((current_date + time '12:30') at time zone 'America/Chicago'), 'midday check-in in user timezone';
  update public.commitments set status = 'started', started_at = now() where id = c.id;
  assert (select count(*) from public.reminders where ref_id = c.id) = 1, 'midday dropped once started';
  perform public.complete_commitment(c.id);
  assert (select count(*) from public.reminders where ref_id = c.id and sent_at is null) = 0, 'check-ins cleared when done';
  assert (select streak from public.routines where name = 'Sunday reset') = 3, 'routine streak continues';
  assert public.commitment_streak(current_date) = 1, 'commitment streak counts today';
end $$;
insert into public.commitments (for_date, title) values (current_date - 1, 'Yesterday thing');
do $$ begin
  perform public.complete_commitment((select id from public.commitments where for_date = current_date - 1));
  assert public.commitment_streak(current_date) = 2, 'streak spans consecutive days';
end $$;
insert into public.commitments (for_date, title) values (current_date + 1, 'Tomorrow thing');
do $$ begin
  perform public.miss_commitment((select id from public.commitments where for_date = current_date + 1), 'Too tired after shift');
  assert (select count(*) from public.barrier_logs where kind = 'missed' and reason = 'Too tired after shift') = 1,
    'miss recorded as a barrier';
end $$;
do $$ begin
  begin
    insert into public.commitments (for_date, title) values (current_date, 'Second one today');
    raise exception 'only one commitment per day';
  exception when unique_violation then null; end;
end $$;

-- ---------------- Assets, cited maintenance, service history ----------------
insert into public.assets (name, category, manufacturer, model) values ('Dishwasher', 'appliance', 'Bosch', 'SHX878WD5N');
do $$ declare a uuid; d uuid; m uuid; begin
  select id into a from public.assets where name = 'Dishwasher';
  insert into public.asset_documents (asset_id, title, storage_path, page_count, pages)
    values (a, 'Bosch manual', 'u/manual.pdf', 2, '["Intro","Clean the filter every month"]') returning id into d;
  begin
    insert into public.maintenance_items (asset_id, task, interval_value, interval_unit, source, document_id)
      values (a, 'Clean filter', 1, 'months', 'manual', d);
    raise exception 'uncited manual item should fail';
  exception when check_violation then null; end;
  insert into public.maintenance_items (asset_id, task, interval_value, interval_unit, source, document_id, source_page, source_quote)
    values (a, 'Clean filter', 1, 'months', 'manual', d, 2, 'Clean the filter every month') returning id into m;
  assert (select next_due_on from public.maintenance_items where id = m) is null, 'proposed items are not scheduled';
  assert not exists (select 1 from public.reminders where ref_id = m), 'no reminder until confirmed';
  update public.maintenance_items set status = 'active' where id = m;
  assert (select next_due_on from public.maintenance_items where id = m) = (current_date + interval '1 month')::date,
    'active item scheduled from today';
  assert exists (select 1 from public.reminders where ref_id = m and kind = 'maintenance'), 'maintenance reminder queued';
  insert into public.service_records (asset_id, maintenance_item_id, performed_on, description)
    values (a, m, date '2026-11-20', 'Cleaned filter');
  assert (select next_due_on from public.maintenance_items where id = m) = date '2026-12-20', 'service record moves next due';
end $$;
insert into public.assets (name, category, vin, model_year) values ('Truck', 'vehicle', '1FTFW1E50NFA00001', 2022);
do $$ declare a uuid; m uuid; begin
  select id into a from public.assets where name = 'Truck';
  insert into public.maintenance_items (asset_id, task, interval_value, interval_unit, source, status)
    values (a, 'Oil change', 5000, 'miles', 'user', 'active') returning id into m;
  insert into public.service_records (asset_id, maintenance_item_id, performed_on, odometer, description)
    values (a, m, current_date, 42000, 'Oil change');
  assert (select next_due_odometer from public.maintenance_items where id = m) = 47000, 'mileage interval tracked';
  assert (select odometer from public.assets where id = a) = 42000, 'odometer updated from service';
  begin
    insert into public.assets (name, category, vin) values ('Bad VIN', 'vehicle', 'NOTAVIN');
    raise exception 'invalid VIN should fail';
  exception when check_violation then null; end;
  begin
    insert into public.recalls (user_id, asset_id, source, external_id, title, match_confidence)
      values (auth.uid(), a, 'nhtsa', 'X', 'Fake', 'exact_vehicle');
    raise exception 'client recall insert should fail';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- Server (service role) inserts recalls; owner gets a reminder and can acknowledge.
insert into public.recalls (user_id, asset_id, source, external_id, title, match_confidence)
  select user_id, id, 'nhtsa', '22V123000', 'Rear camera may fail', 'exact_vehicle' from public.assets where name = 'Truck';
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
do $$ begin
  assert exists (select 1 from public.reminders where kind = 'recall'), 'recall reminder queued for owner';
  update public.recalls set status = 'acknowledged';
  assert (select status from public.recalls) = 'acknowledged', 'owner can update recall status';
end $$;
reset role;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
do $$ begin
  assert (select count(*) from public.recalls) = 0, 'recalls private to owner';
  assert (select count(*) from public.reminders) = 0, 'reminders private to owner';
end $$;
reset role;
select 'ok' as core_tests;
