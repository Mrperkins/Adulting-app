-- Life Vault, Sub Slayer and Life Protocols

-- ---------------------------------------------------------------------------
-- Life Vault: documents that aren't tied to an asset, with expiry reminders
-- ---------------------------------------------------------------------------
alter table public.asset_documents drop constraint asset_documents_kind_check;
alter table public.asset_documents add constraint asset_documents_kind_check
  check (kind in ('manual', 'receipt', 'warranty', 'record', 'other', 'id', 'insurance', 'medical', 'vehicle', 'home', 'legal', 'finance'));
alter table public.asset_documents alter column storage_path drop not null;  -- a Vault entry can be a reminder without a file
alter table public.asset_documents add column remind_days_before int not null default 30
  check (remind_days_before between 0 and 365);
alter table public.asset_documents add column notes text check (char_length(notes) <= 2000);
create index asset_documents_user_expiry on public.asset_documents (user_id, expires_on);

alter table public.reminders drop constraint reminders_kind_check;
alter table public.reminders add constraint reminders_kind_check
  check (kind in ('task', 'commitment_midday', 'commitment_evening', 'event', 'maintenance', 'recall', 'document', 'subscription'));

create or replace function public.documents_reminders() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  fire timestamptz;
begin
  if tg_op = 'DELETE' then
    perform public.drop_reminders(array['document'], old.id);
    return old;
  end if;
  if new.expires_on is null or new.expires_on < (now() at time zone coalesce(
       (select timezone from public.profiles where id = new.user_id), 'UTC'))::date then
    perform public.drop_reminders(array['document'], new.id);
    return new;
  end if;
  fire := greatest(public.local_ts(new.user_id, new.expires_on - new.remind_days_before, '09:00'), now());
  perform public.upsert_reminder(new.user_id, 'document', new.id, fire, new.title || ' expires ' || to_char(new.expires_on, 'Mon DD'),
    'Renew it before it lapses.', '/life/vault');
  return new;
end $$;
create trigger documents_reminders after insert or update of expires_on, remind_days_before, title or delete
  on public.asset_documents for each row execute function public.documents_reminders();

-- ---------------------------------------------------------------------------
-- Sub Slayer: recurring costs and renewal warnings
-- ---------------------------------------------------------------------------
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  amount numeric(10, 2) not null check (amount >= 0 and amount < 100000),
  cycle text not null default 'monthly' check (cycle in ('weekly', 'monthly', 'quarterly', 'yearly')),
  next_renewal date not null,
  remind_days_before int not null default 3 check (remind_days_before between 0 and 60),
  category text check (char_length(category) <= 40),
  status text not null default 'active' check (status in ('active', 'cancelling', 'cancelled')),
  cancel_url text check (cancel_url is null or cancel_url ~ '^https://'),
  notes text check (char_length(notes) <= 1000),
  cancelled_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index subscriptions_user on public.subscriptions (user_id, status);
create trigger subscriptions_touch before update on public.subscriptions
  for each row execute function public.touch_updated_at();

create or replace function public.next_renewal_after(d date, cycle text, today date) returns date
language plpgsql immutable as $$
declare
  n date := d;
  i int := 0;
begin
  while n < today and i < 1000 loop
    n := case cycle
      when 'weekly' then n + 7
      when 'monthly' then (d + make_interval(months => i + 1))::date
      when 'quarterly' then (d + make_interval(months => 3 * (i + 1)))::date
      else (d + make_interval(years => i + 1))::date end;
    i := i + 1;
  end loop;
  return n;
end $$;

create or replace function public.subscriptions_reminders() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    perform public.drop_reminders(array['subscription'], old.id);
    return old;
  end if;
  if new.status = 'cancelled' then
    perform public.drop_reminders(array['subscription'], new.id);
    return new;
  end if;
  perform public.upsert_reminder(new.user_id, 'subscription', new.id,
    greatest(public.local_ts(new.user_id, new.next_renewal - new.remind_days_before, '09:00'), now()),
    new.name || ' renews ' || to_char(new.next_renewal, 'Mon DD'),
    'Keep it, or cancel before it charges you ' || to_char(new.amount, 'FM$999,990.00') || '.', '/life/subscriptions');
  return new;
end $$;
create trigger subscriptions_reminders after insert or update of next_renewal, remind_days_before, status, amount, name or delete
  on public.subscriptions for each row execute function public.subscriptions_reminders();

-- Called by the notification cron: move past renewal dates forward so reminders keep coming.
create or replace function public.roll_subscription_renewals() returns int
language plpgsql security definer set search_path = public as $$
declare
  n int;
begin
  update public.subscriptions s
     set next_renewal = public.next_renewal_after(s.next_renewal, s.cycle,
           (now() at time zone coalesce((select timezone from public.profiles p where p.id = s.user_id), 'UTC'))::date)
   where s.status <> 'cancelled'
     and s.next_renewal < (now() at time zone coalesce((select timezone from public.profiles p where p.id = s.user_id), 'UTC'))::date;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.roll_subscription_renewals() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Life Protocols: a checklist applied to a target date becomes linked tasks
-- ---------------------------------------------------------------------------
create table public.protocol_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  protocol_key text not null check (char_length(protocol_key) between 1 and 60),
  name text not null check (char_length(name) between 1 and 120),
  target_date date not null,
  status text not null default 'active' check (status in ('active', 'done', 'cancelled')),
  created_at timestamptz not null default now()
);
create index protocol_runs_user on public.protocol_runs (user_id, status);
alter table public.tasks add column protocol_run_id uuid references public.protocol_runs (id) on delete cascade;
create index tasks_protocol_run on public.tasks (protocol_run_id);

-- Cancelling a run drops its unfinished tasks; finished ones stay as history.
create or replace function public.protocol_runs_cancel() returns trigger
language plpgsql as $$
begin
  if new.status = 'cancelled' and old.status <> 'cancelled' then
    update public.tasks set status = 'dropped' where protocol_run_id = new.id and status = 'open';
  end if;
  return new;
end $$;
create trigger protocol_runs_cancel after update of status on public.protocol_runs
  for each row execute function public.protocol_runs_cancel();

-- ---------------------------------------------------------------------------
-- RLS and grants
-- ---------------------------------------------------------------------------
alter table public.subscriptions enable row level security;
create policy subscriptions_own on public.subscriptions for all using (user_id = auth.uid()) with check (user_id = auth.uid());
alter table public.protocol_runs enable row level security;
create policy protocol_runs_own on public.protocol_runs for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.subscriptions, public.protocol_runs to authenticated;
