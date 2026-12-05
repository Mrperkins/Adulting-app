-- Growth Engine rules (no animations yet): fair XP per event, welcome-back bonus,
-- anti-farming cap, and the Dopamine Menu with milestone rewards.

-- ---------------------------------------------------------------------------
-- XP ledger: every award has an event type and (usually) the thing it was for
-- ---------------------------------------------------------------------------
alter table public.xp_events add column event_type text not null default 'legacy';
alter table public.xp_events add column ref_id uuid;
create unique index xp_events_once on public.xp_events (user_id, event_type, ref_id) where ref_id is not null;

drop function if exists public.award_xp(uuid, int, text);

/**
 * Award XP once per (event, thing). Returns the XP actually granted (0 if gamification is off,
 * the event was already rewarded, or the daily task cap was hit). Also grants +50 the first time
 * someone does anything after 7+ quiet days.
 */
create or replace function public.award_xp(p_user uuid, p_event text, p_ref uuid, p_amount int) returns int
language plpgsql security definer set search_path = public as $$
declare
  last_at timestamptz;
  today_start timestamptz;
  task_xp_today int;
  granted int;
begin
  if not exists (select 1 from public.profiles where id = p_user and gamification) then
    return 0;
  end if;
  perform pg_advisory_xact_lock(hashtext('xp' || p_user::text));

  select max(created_at) into last_at from public.xp_events where user_id = p_user;
  if last_at is not null and last_at < now() - interval '7 days' then
    insert into public.xp_events (user_id, amount, reason, event_type, ref_id)
    values (p_user, 50, 'Welcome back', 'welcome_back', null);
  end if;

  if p_event in ('task_quick', 'task', 'task_big', 'long_standing') then
    today_start := public.local_ts(p_user,
      (now() at time zone coalesce((select timezone from public.profiles where id = p_user), 'UTC'))::date, '00:00');
    select coalesce(sum(amount), 0) into task_xp_today from public.xp_events
     where user_id = p_user and created_at >= today_start
       and event_type in ('task_quick', 'task', 'task_big', 'long_standing');
    if task_xp_today >= 400 then
      return 0;  -- daily cap on task XP keeps it about real effort, not volume
    end if;
  end if;

  insert into public.xp_events (user_id, amount, reason, event_type, ref_id)
  values (p_user, p_amount, p_event, p_event, p_ref)
  on conflict (user_id, event_type, ref_id) where ref_id is not null do nothing
  returning amount into granted;
  return coalesce(granted, 0);
end $$;
revoke execute on function public.award_xp(uuid, text, uuid, int) from public, anon, authenticated;

/** XP for finishing a task, by size. Long-standing obligations (open 30+ days) earn the most. */
create or replace function public.task_xp(t public.tasks) returns table (event text, amount int)
language sql stable as $$
  select case
    when t.created_at < now() - interval '30 days' then 'long_standing'
    when coalesce(t.effort_minutes, 0) >= 60 or t.energy = 'high' then 'task_big'
    when (t.effort_minutes is not null and t.effort_minutes <= 15) or t.energy = 'low' then 'task_quick'
    else 'task' end,
  case
    when t.created_at < now() - interval '30 days' then 100
    when coalesce(t.effort_minutes, 0) >= 60 or t.energy = 'high' then 50
    when (t.effort_minutes is not null and t.effort_minutes <= 15) or t.energy = 'low' then 10
    else 25 end
$$;

create or replace function public.complete_task(p_id uuid) returns public.tasks
language plpgsql security definer set search_path = public as $$
declare
  t public.tasks;
  x record;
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
  select * into x from public.task_xp(t);
  perform public.award_xp(t.user_id, x.event, t.id, x.amount);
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
  perform public.award_xp(c.user_id, 'commitment', c.id, 100);
  return c;
end $$;

-- Starting the day's commitment counts: initiating is the hard part.
create or replace function public.xp_commitment_start() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'started' and old.status = 'locked' then
    perform public.award_xp(new.user_id, 'commitment_start', new.id, 25);
  end if;
  return new;
end $$;
create trigger xp_commitment_start after update of status on public.commitments
  for each row execute function public.xp_commitment_start();

-- Preventive maintenance logged against a scheduled item.
create or replace function public.xp_maintenance() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.maintenance_item_id is not null then
    perform public.award_xp(new.user_id, 'maintenance', new.id, 40);
  end if;
  return new;
end $$;
create trigger xp_maintenance after insert on public.service_records
  for each row execute function public.xp_maintenance();

-- Finishing a project (+500) or a life protocol (+200).
create or replace function public.xp_project_done() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'done' and old.status <> 'done' then
    perform public.award_xp(new.user_id, 'project_done', new.id, 500);
  end if;
  return new;
end $$;
create trigger xp_project_done after update of status on public.projects
  for each row execute function public.xp_project_done();

create or replace function public.xp_protocol_done() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'done' and old.status <> 'done' then
    perform public.award_xp(new.user_id, 'protocol_done', new.id, 200);
  end if;
  return new;
end $$;
create trigger xp_protocol_done after update of status on public.protocol_runs
  for each row execute function public.xp_protocol_done();

/** Finishing an Unstuck session (+30). Only for the caller's own stuck moment from the last 12 hours. */
create or replace function public.finish_unstuck(p_log uuid) returns int
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.barrier_logs
                  where id = p_log and user_id = auth.uid() and kind = 'stuck' and occurred_at > now() - interval '12 hours') then
    raise exception 'UNSTUCK_NOT_FOUND';
  end if;
  return public.award_xp(auth.uid(), 'unstuck', p_log, 30);
end $$;
grant execute on function public.finish_unstuck(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Dopamine Menu: the user's own rewards, and milestone claims
-- ---------------------------------------------------------------------------
alter table public.profiles add column reward_budget_monthly numeric(10, 2)
  check (reward_budget_monthly is null or reward_budget_monthly >= 0);

create table public.rewards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  kind text not null default 'free' check (kind in ('free', 'paid')),
  est_cost numeric(10, 2) check (est_cost is null or est_cost >= 0),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  constraint paid_has_cost check (kind = 'free' or est_cost is not null)
);
create index rewards_user on public.rewards (user_id) where not archived;

create table public.reward_claims (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  milestone int not null,
  reward_id uuid references public.rewards (id) on delete set null,
  reward_title text not null,
  est_cost numeric(10, 2),
  claimed_at timestamptz not null default now(),
  unique (user_id, milestone)
);

/** The caller's lifetime XP (positive awards only; RLS limits it to their own rows). */
create or replace function public.lifetime_xp() returns int
language sql stable as $$
  select coalesce(sum(amount), 0)::int from public.xp_events where user_id = auth.uid() and amount > 0
$$;

/** Claim a reached milestone with one of your own rewards. */
create or replace function public.claim_milestone(p_milestone int, p_reward uuid) returns public.reward_claims
language plpgsql security definer set search_path = public as $$
declare
  r public.rewards;
  c public.reward_claims;
begin
  if p_milestone not in (100, 250, 500, 1000, 2500, 5000, 10000, 25000) then
    raise exception 'NOT_A_MILESTONE';
  end if;
  if (select coalesce(sum(amount), 0) from public.xp_events where user_id = auth.uid() and amount > 0) < p_milestone then
    raise exception 'MILESTONE_NOT_REACHED';
  end if;
  select * into r from public.rewards where id = p_reward and user_id = auth.uid() and not archived;
  if r.id is null then
    raise exception 'REWARD_NOT_FOUND';
  end if;
  insert into public.reward_claims (user_id, milestone, reward_id, reward_title, est_cost)
  values (auth.uid(), p_milestone, r.id, r.title, case when r.kind = 'paid' then r.est_cost end)
  returning * into c;
  return c;
end $$;
grant execute on function public.claim_milestone(int, uuid), public.lifetime_xp() to authenticated;

alter table public.rewards enable row level security;
create policy rewards_own on public.rewards for all using (user_id = auth.uid()) with check (user_id = auth.uid());
alter table public.reward_claims enable row level security;
create policy reward_claims_read on public.reward_claims for select using (user_id = auth.uid());
grant select, insert, update, delete on public.rewards to authenticated;
grant select on public.reward_claims to authenticated;
