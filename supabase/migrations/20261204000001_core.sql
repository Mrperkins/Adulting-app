-- ADULTING_OS core schema
-- Every table is owned by one user and protected by Row Level Security.
-- Business rules that must hold no matter which client writes (slot limit,
-- recurrence, reminders, source citations) are enforced here, in the database.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Profiles (preferences + personal context)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  theme text not null default 'premium' check (theme in ('premium', 'calm', 'hacker')),
  timezone text not null default 'America/Chicago',
  energy text not null default 'ok' check (energy in ('low', 'ok', 'high')),
  energy_on date,
  coach_tone text not null default 'direct' check (coach_tone in ('gentle', 'direct', 'firm')),
  gamification boolean not null default true,
  calm_motion boolean not null default false,
  show_less boolean not null default false,
  essential_mode boolean not null default false,
  life_packs text[] not null default '{}',
  checkin_midday time not null default '12:30',
  checkin_evening time not null default '20:00',
  onboarded boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Projects: Project Carousel (max 3 active) and the Hangar
-- ---------------------------------------------------------------------------
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  purpose text check (char_length(purpose) <= 300),
  status text not null default 'active' check (status in ('active', 'hangar', 'done')),
  progress int not null default 0 check (progress between 0 and 100),
  resume_note text check (char_length(resume_note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index projects_user on public.projects (user_id, status);
create trigger projects_touch before update on public.projects
  for each row execute function public.touch_updated_at();

create or replace function public.enforce_project_slots() returns trigger
language plpgsql as $$
declare
  active_count int;
begin
  if new.status = 'active' and (tg_op = 'INSERT' or old.status <> 'active') then
    perform pg_advisory_xact_lock(hashtext(new.user_id::text));
    select count(*) into active_count from public.projects
      where user_id = new.user_id and status = 'active' and id <> new.id;
    if active_count >= 3 then
      raise exception 'PROJECT_SLOTS_FULL' using hint = 'Move a project to the Hangar first.';
    end if;
  end if;
  return new;
end $$;
create trigger projects_slots before insert or update of status on public.projects
  for each row execute function public.enforce_project_slots();

-- ---------------------------------------------------------------------------
-- Assets (defined before tasks so tasks can reference them)
-- ---------------------------------------------------------------------------
create table public.assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  category text not null default 'appliance'
    check (category in ('appliance', 'vehicle', 'home_system', 'electronics', 'other')),
  manufacturer text check (char_length(manufacturer) <= 120),
  model text check (char_length(model) <= 120),
  serial text check (char_length(serial) <= 120),
  model_year int check (model_year between 1900 and 2100),
  vin text check (vin is null or vin ~ '^[A-HJ-NPR-Z0-9]{17}$'),
  location text check (char_length(location) <= 120),
  purchased_on date,
  odometer int check (odometer >= 0),
  odometer_on date,
  identified_by text not null default 'user'
    check (identified_by in ('user', 'photo_confirmed', 'vin_decode')),
  notes text check (char_length(notes) <= 2000),
  recalls_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index assets_user on public.assets (user_id);
create trigger assets_touch before update on public.assets
  for each row execute function public.touch_updated_at();

create table public.asset_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  asset_id uuid references public.assets (id) on delete cascade,
  kind text not null default 'manual' check (kind in ('manual', 'receipt', 'warranty', 'record', 'other')),
  title text not null check (char_length(title) between 1 and 200),
  storage_path text not null,
  page_count int,
  pages jsonb,               -- extracted text, one string per page (index 0 = page 1)
  extracted_at timestamptz,
  expires_on date,           -- for Vault documents (licenses, insurance, warranties)
  created_at timestamptz not null default now()
);
create index asset_documents_asset on public.asset_documents (asset_id);

create table public.maintenance_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  asset_id uuid not null references public.assets (id) on delete cascade,
  task text not null check (char_length(task) between 1 and 200),
  interval_value int check (interval_value > 0),
  interval_unit text check (interval_unit in ('days', 'weeks', 'months', 'years', 'miles', 'hours')),
  source text not null check (source in ('manual', 'user')),
  document_id uuid references public.asset_documents (id) on delete set null,
  source_page int,
  source_quote text,
  status text not null default 'proposed' check (status in ('proposed', 'active', 'dismissed')),
  last_done_on date,
  last_done_odometer int,
  next_due_on date,
  next_due_odometer int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- No fabricated schedules: anything attributed to a manual must carry its citation.
  constraint manual_items_are_cited check (
    source <> 'manual' or (source_page is not null and source_quote is not null and char_length(source_quote) >= 8)
  ),
  constraint interval_pair check ((interval_value is null) = (interval_unit is null))
);
create index maintenance_items_asset on public.maintenance_items (asset_id, status);
create trigger maintenance_items_touch before update on public.maintenance_items
  for each row execute function public.touch_updated_at();

create or replace function public.compute_next_due() returns trigger
language plpgsql as $$
begin
  if new.status <> 'active' or new.interval_unit is null then
    new.next_due_on := null;
    new.next_due_odometer := null;
    return new;
  end if;
  if new.interval_unit in ('miles') then
    new.next_due_on := null;
    new.next_due_odometer := case when new.last_done_odometer is null then null
                                  else new.last_done_odometer + new.interval_value end;
  elsif new.interval_unit = 'hours' then
    new.next_due_on := null;
    new.next_due_odometer := null;
  else
    new.next_due_on := (coalesce(new.last_done_on, current_date)
      + (new.interval_value || ' ' || new.interval_unit)::interval)::date;
  end if;
  return new;
end $$;
create trigger maintenance_items_due before insert or update on public.maintenance_items
  for each row execute function public.compute_next_due();

create table public.service_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  asset_id uuid not null references public.assets (id) on delete cascade,
  maintenance_item_id uuid references public.maintenance_items (id) on delete set null,
  performed_on date not null,
  odometer int check (odometer >= 0),
  description text not null check (char_length(description) between 1 and 500),
  vendor text check (char_length(vendor) <= 120),
  cost numeric(10, 2) check (cost >= 0),
  created_at timestamptz not null default now()
);
create index service_records_asset on public.service_records (asset_id, performed_on desc);

create or replace function public.apply_service_record() returns trigger
language plpgsql as $$
begin
  if new.maintenance_item_id is not null then
    update public.maintenance_items
       set last_done_on = greatest(coalesce(last_done_on, new.performed_on), new.performed_on),
           last_done_odometer = coalesce(new.odometer, last_done_odometer)
     where id = new.maintenance_item_id and user_id = new.user_id;
  end if;
  if new.odometer is not null then
    update public.assets
       set odometer = greatest(coalesce(odometer, 0), new.odometer), odometer_on = new.performed_on
     where id = new.asset_id and user_id = new.user_id;
  end if;
  return new;
end $$;
create trigger service_records_apply after insert on public.service_records
  for each row execute function public.apply_service_record();

create table public.recalls (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  asset_id uuid not null references public.assets (id) on delete cascade,
  source text not null check (source in ('nhtsa', 'cpsc')),
  external_id text not null,
  title text not null,
  summary text,
  remedy text,
  recall_date date,
  url text,
  match_confidence text not null check (match_confidence in ('exact_vehicle', 'possible')),
  status text not null default 'new' check (status in ('new', 'acknowledged', 'resolved', 'not_applicable')),
  first_seen_at timestamptz not null default now(),
  unique (asset_id, source, external_id)
);

-- ---------------------------------------------------------------------------
-- Tasks (with recurrence handled by complete_task)
-- ---------------------------------------------------------------------------
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 300),
  notes text check (char_length(notes) <= 4000),
  area text check (char_length(area) <= 40),
  effort_minutes int check (effort_minutes between 1 and 1440),
  energy text not null default 'ok' check (energy in ('low', 'ok', 'high')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  essential boolean not null default false,  -- protected in Essential mode (bills, deadlines)
  due_on date,
  due_at timestamptz,
  recurrence jsonb check (
    recurrence is null or (
      recurrence ->> 'freq' in ('daily', 'weekly', 'monthly', 'yearly')
      and coalesce((recurrence ->> 'interval')::int, 1) between 1 and 365
    )
  ),
  status text not null default 'open' check (status in ('open', 'done', 'dropped')),
  completed_at timestamptz,
  project_id uuid references public.projects (id) on delete set null,
  asset_id uuid references public.assets (id) on delete set null,
  maintenance_item_id uuid references public.maintenance_items (id) on delete set null,
  source text not null default 'manual'
    check (source in ('manual', 'capture', 'routine', 'protocol', 'maintenance', 'recall', 'unstuck')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tasks_user_open on public.tasks (user_id, status, due_on);
create trigger tasks_touch before update on public.tasks
  for each row execute function public.touch_updated_at();

create or replace function public.next_occurrence(d date, rec jsonb) returns date
language sql immutable as $$
  select case rec ->> 'freq'
    when 'daily' then d + coalesce((rec ->> 'interval')::int, 1)
    when 'weekly' then d + 7 * coalesce((rec ->> 'interval')::int, 1)
    when 'monthly' then (d + make_interval(months => coalesce((rec ->> 'interval')::int, 1)))::date
    when 'yearly' then (d + make_interval(years => coalesce((rec ->> 'interval')::int, 1)))::date
  end
$$;

-- ---------------------------------------------------------------------------
-- Daily Commitment Lock, barrier modeling, routines, events, captures, XP
-- ---------------------------------------------------------------------------
create table public.routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  cadence text not null default 'weekly' check (cadence in ('daily', 'weekly', 'monthly')),
  steps jsonb not null default '[]' check (jsonb_typeof(steps) = 'array'),
  streak int not null default 0,
  last_done_on date,
  created_at timestamptz not null default now()
);

create table public.commitments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  for_date date not null,
  title text not null check (char_length(title) between 1 and 200),
  status text not null default 'locked' check (status in ('locked', 'started', 'done', 'missed')),
  shrunk boolean not null default false,
  routine_id uuid references public.routines (id) on delete set null,
  task_id uuid references public.tasks (id) on delete set null,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, for_date)
);

create table public.barrier_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  occurred_at timestamptz not null default now(),
  kind text not null check (kind in ('missed', 'stuck', 'overwhelmed')),
  barrier text check (barrier in ('start', 'big', 'feel', 'how', 'missing', 'energy')),
  reason text check (char_length(reason) <= 200),
  energy text,
  commitment_id uuid references public.commitments (id) on delete set null,
  task_title text
);
create index barrier_logs_user on public.barrier_logs (user_id, occurred_at desc);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  starts_at timestamptz not null,
  duration_minutes int not null default 60 check (duration_minutes between 1 and 1440),
  notes text check (char_length(notes) <= 2000),
  remind_minutes_before int check (remind_minutes_before between 0 and 10080),
  created_at timestamptz not null default now()
);
create index events_user_time on public.events (user_id, starts_at);

create table public.captures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  processed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.xp_events (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  amount int not null check (amount between -1000 and 1000),
  reason text not null,
  created_at timestamptz not null default now()
);
create index xp_events_user on public.xp_events (user_id);

create or replace function public.award_xp(p_user uuid, p_amount int, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.profiles where id = p_user and gamification) then
    insert into public.xp_events (user_id, amount, reason) values (p_user, p_amount, p_reason);
  end if;
end $$;

create or replace function public.complete_task(p_id uuid) returns public.tasks
language plpgsql security definer set search_path = public as $$
declare
  t public.tasks;
begin
  update public.tasks set status = 'done', completed_at = now()
   where id = p_id and status = 'open' and user_id = auth.uid()
   returning * into t;
  if t.id is null then
    raise exception 'TASK_NOT_OPEN';
  end if;
  if t.recurrence is not null then
    insert into public.tasks (user_id, title, notes, area, effort_minutes, energy, priority, essential,
                              due_on, due_at, recurrence, project_id, asset_id, maintenance_item_id, source)
    values (t.user_id, t.title, t.notes, t.area, t.effort_minutes, t.energy, t.priority, t.essential,
            public.next_occurrence(coalesce(t.due_on, current_date), t.recurrence),
            case when t.due_at is null then null
                 else t.due_at + (public.next_occurrence(coalesce(t.due_on, t.due_at::date), t.recurrence)
                                  - coalesce(t.due_on, t.due_at::date)) * interval '1 day' end,
            t.recurrence, t.project_id, t.asset_id, t.maintenance_item_id, t.source);
  end if;
  perform public.award_xp(t.user_id, 25, 'task');
  return t;
end $$;

create or replace function public.complete_commitment(p_id uuid) returns public.commitments
language plpgsql security definer set search_path = public as $$
declare
  c public.commitments;
begin
  update public.commitments set status = 'done', completed_at = now()
   where id = p_id and user_id = auth.uid() and status in ('locked', 'started')
   returning * into c;
  if c.id is null then
    raise exception 'COMMITMENT_NOT_OPEN';
  end if;
  if c.routine_id is not null then
    update public.routines
       set streak = case when last_done_on is not null and c.for_date - last_done_on <=
                           case cadence when 'daily' then 1 when 'weekly' then 7 else 31 end
                         then streak + 1 else 1 end,
           last_done_on = c.for_date
     where id = c.routine_id and user_id = c.user_id;
  end if;
  if c.task_id is not null then
    update public.tasks set status = 'done', completed_at = now()
     where id = c.task_id and user_id = c.user_id and status = 'open';
  end if;
  perform public.award_xp(c.user_id, 100, 'commitment');
  return c;
end $$;

create or replace function public.miss_commitment(p_id uuid, p_reason text) returns public.commitments
language plpgsql security definer set search_path = public as $$
declare
  c public.commitments;
  e text;
begin
  update public.commitments set status = 'missed'
   where id = p_id and user_id = auth.uid() and status in ('locked', 'started')
   returning * into c;
  if c.id is null then
    raise exception 'COMMITMENT_NOT_OPEN';
  end if;
  select energy into e from public.profiles where id = c.user_id;
  insert into public.barrier_logs (user_id, kind, reason, energy, commitment_id, task_title)
  values (c.user_id, 'missed', left(p_reason, 200), e, c.id, c.title);
  return c;
end $$;

-- Daily streak: consecutive days (ending today, or yesterday if today is still open) with a completed commitment.
create or replace function public.commitment_streak(p_today date) returns int
language plpgsql stable as $$
declare
  d date;
  n int := 0;
begin
  d := case when exists (select 1 from public.commitments
                          where user_id = auth.uid() and status = 'done' and for_date = p_today)
            then p_today else p_today - 1 end;
  while exists (select 1 from public.commitments
                 where user_id = auth.uid() and status = 'done' and for_date = d) loop
    n := n + 1;
    d := d - 1;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------------------
-- Notifications: push subscriptions + reminder queue maintained by triggers
-- ---------------------------------------------------------------------------
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('task', 'commitment_midday', 'commitment_evening', 'event', 'maintenance', 'recall')),
  ref_id uuid not null,
  fire_at timestamptz not null,
  title text not null,
  body text,
  url text,
  sent_at timestamptz,
  delivered int,
  unique (kind, ref_id)
);
create index reminders_due on public.reminders (fire_at) where sent_at is null;

create or replace function public.local_ts(p_user uuid, d date, t time) returns timestamptz
language sql stable as $$
  select (d + t) at time zone coalesce((select timezone from public.profiles where id = p_user), 'UTC')
$$;

create or replace function public.upsert_reminder(p_user uuid, p_kind text, p_ref uuid, p_fire timestamptz,
                                                  p_title text, p_body text, p_url text) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.reminders (user_id, kind, ref_id, fire_at, title, body, url)
  values (p_user, p_kind, p_ref, p_fire, p_title, p_body, p_url)
  on conflict (kind, ref_id) do update
    set fire_at = excluded.fire_at, title = excluded.title, body = excluded.body, url = excluded.url,
        sent_at = case when public.reminders.fire_at is distinct from excluded.fire_at then null
                       else public.reminders.sent_at end;
end $$;

create or replace function public.drop_reminders(p_kinds text[], p_ref uuid) returns void
language sql security definer set search_path = public as $$
  delete from public.reminders where ref_id = p_ref and kind = any (p_kinds) and sent_at is null
$$;

create or replace function public.tasks_reminders() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    perform public.drop_reminders(array['task'], old.id);
    return old;
  end if;
  if new.status = 'open' and new.due_at is not null then
    perform public.upsert_reminder(new.user_id, 'task', new.id, new.due_at, new.title, 'Due now', '/');
  else
    perform public.drop_reminders(array['task'], new.id);
  end if;
  return new;
end $$;
create trigger tasks_reminders after insert or update or delete on public.tasks
  for each row execute function public.tasks_reminders();

create or replace function public.commitments_reminders() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  p public.profiles;
begin
  if tg_op = 'DELETE' then
    perform public.drop_reminders(array['commitment_midday', 'commitment_evening'], old.id);
    return old;
  end if;
  if new.status in ('done', 'missed') then
    perform public.drop_reminders(array['commitment_midday', 'commitment_evening'], new.id);
    return new;
  end if;
  select * into p from public.profiles where id = new.user_id;
  if new.status = 'locked' then
    perform public.upsert_reminder(new.user_id, 'commitment_midday', new.id,
      public.local_ts(new.user_id, new.for_date, coalesce(p.checkin_midday, '12:30')),
      'Did you start it?', new.title, '/');
  else
    perform public.drop_reminders(array['commitment_midday'], new.id);
  end if;
  perform public.upsert_reminder(new.user_id, 'commitment_evening', new.id,
    public.local_ts(new.user_id, new.for_date, coalesce(p.checkin_evening, '20:00')),
    'Did you finish it?', new.title, '/');
  return new;
end $$;
create trigger commitments_reminders after insert or update or delete on public.commitments
  for each row execute function public.commitments_reminders();

create or replace function public.events_reminders() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    perform public.drop_reminders(array['event'], old.id);
    return old;
  end if;
  if new.remind_minutes_before is not null then
    perform public.upsert_reminder(new.user_id, 'event', new.id,
      new.starts_at - make_interval(mins => new.remind_minutes_before), new.title,
      'Starts ' || case when new.remind_minutes_before = 0 then 'now'
                        else 'in ' || new.remind_minutes_before || ' min' end, '/plan');
  else
    perform public.drop_reminders(array['event'], new.id);
  end if;
  return new;
end $$;
create trigger events_reminders after insert or update or delete on public.events
  for each row execute function public.events_reminders();

create or replace function public.maintenance_reminders() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  asset_name text;
begin
  if tg_op = 'DELETE' then
    perform public.drop_reminders(array['maintenance'], old.id);
    return old;
  end if;
  if new.status = 'active' and new.next_due_on is not null then
    select name into asset_name from public.assets where id = new.asset_id;
    perform public.upsert_reminder(new.user_id, 'maintenance', new.id,
      public.local_ts(new.user_id, new.next_due_on, '09:00'), new.task, coalesce(asset_name, 'Maintenance due'),
      '/life/assets/' || new.asset_id);
  else
    perform public.drop_reminders(array['maintenance'], new.id);
  end if;
  return new;
end $$;
create trigger maintenance_reminders after insert or update or delete on public.maintenance_items
  for each row execute function public.maintenance_reminders();

create or replace function public.recalls_reminders() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.upsert_reminder(new.user_id, 'recall', new.id, now(),
    'Recall found', left(new.title, 140), '/life/assets/' || new.asset_id);
  return new;
end $$;
create trigger recalls_reminders after insert on public.recalls
  for each row execute function public.recalls_reminders();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
create policy profiles_own on public.profiles for all
  using (id = auth.uid()) with check (id = auth.uid());

do $$
declare
  t text;
begin
  foreach t in array array['projects', 'assets', 'asset_documents', 'maintenance_items', 'service_records',
                           'tasks', 'routines', 'commitments', 'barrier_logs', 'events', 'captures',
                           'push_subscriptions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for all using (user_id = auth.uid()) with check (user_id = auth.uid())',
                   t || '_own', t);
  end loop;
end $$;

-- Read-only to the owner; written only by triggers (security definer) or the server.
alter table public.recalls enable row level security;
create policy recalls_read on public.recalls for select using (user_id = auth.uid());
create policy recalls_status on public.recalls for update using (user_id = auth.uid()) with check (user_id = auth.uid());

alter table public.xp_events enable row level security;
create policy xp_read on public.xp_events for select using (user_id = auth.uid());

alter table public.reminders enable row level security;
create policy reminders_read on public.reminders for select using (user_id = auth.uid());

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
revoke insert, update, delete on public.xp_events, public.reminders from authenticated;
revoke insert, delete on public.recalls from authenticated;
grant execute on function public.complete_task(uuid), public.complete_commitment(uuid),
  public.miss_commitment(uuid, text), public.commitment_streak(date) to authenticated;
revoke execute on function public.upsert_reminder(uuid, text, uuid, timestamptz, text, text, text),
  public.drop_reminders(text[], uuid), public.award_xp(uuid, int, text) from public, anon, authenticated;
