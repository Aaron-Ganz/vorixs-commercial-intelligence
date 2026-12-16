-- Vorixs Commercial Intelligence: database setup
-- Run once in Supabase: SQL Editor -> New query -> paste this whole file -> Run.
--
-- Decisions encoded here (16 Dec 2026, Aaron Ganz):
--   * Sign-in: email link, invite only (turn off "Allow new users to sign up" in Authentication settings).
--   * Roles: viewer, deal_lead, cfo, ceo, admin. Invited users start as viewer; an admin promotes them.
--   * Internal pricing (deal terms, pricing settings, approvals, audit log): deal lead and above.
--   * Pricing settings and benchmark libraries: admin and CFO may publish new versions.
--   * Approvals: approver must hold the required level or above. Self-approval only by an admin,
--     and it is flagged (self_approved = true) and written to the audit log.
--   * Audit log: insert-only. No one can edit or delete entries, including the service role.
--   * Nothing is exposed to the Data API unless granted below ("Automatically expose new tables" is off).

begin;

-- ---------------------------------------------------------------- helpers (not exposed to the API)
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

do $$ begin
  create type public.vx_role as enum ('viewer', 'deal_lead', 'cfo', 'ceo', 'admin');
exception when duplicate_object then null; end $$;

create table if not exists public.team_members (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  email      text not null,
  full_name  text,
  role       public.vx_role not null default 'viewer',
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function private.my_role() returns public.vx_role
language sql stable security definer set search_path = '' as $$
  select tm.role from public.team_members tm where tm.user_id = (select auth.uid()) and tm.active
$$;

create or replace function private.is_member() returns boolean
language sql stable security definer set search_path = '' as $$ select private.my_role() is not null $$;

create or replace function private.can_price() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.my_role() in ('deal_lead', 'cfo', 'ceo', 'admin'), false)
$$;

create or replace function private.can_configure() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.my_role() in ('cfo', 'admin'), false)
$$;

create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$ select coalesce(private.my_role() = 'admin', false) $$;

-- Approval authority: deal lead 1, CFO 2, CEO 3. Admin may approve at any level.
create or replace function private.authority(r public.vx_role) returns int
language sql immutable set search_path = '' as $$
  select case r when 'deal_lead' then 1 when 'cfo' then 2 when 'ceo' then 3 when 'admin' then 3 else 0 end
$$;

create or replace function private.touch() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

-- ---------------------------------------------------------------- tables
create table if not exists public.scenarios (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null check (length(name) between 1 and 200),
  audience            text not null check (audience in ('smb', 'enterprise', 'pe_company', 'pe_sponsor', 'infrastructure', 'channel')),
  inputs              jsonb not null,            -- model inputs; never deal terms
  assumptions_version text,
  created_by          uuid not null default auth.uid() references auth.users (id),
  created_at          timestamptz not null default now(),
  updated_by          uuid references auth.users (id),
  updated_at          timestamptz not null default now(),
  archived_at         timestamptz
);

create table if not exists public.deal_terms (
  scenario_id uuid primary key references public.scenarios (id) on delete restrict,
  terms       jsonb not null,                    -- policy, tier, capture, discount, escalator, term, commission basis
  price       jsonb,                             -- computed price snapshot at save time
  updated_by  uuid references auth.users (id) default auth.uid(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.pricing_config_versions (
  id         bigint generated always as identity primary key,
  config     jsonb not null,                     -- tiers, floors, capture, bands, commission presets
  note       text check (length(note) <= 1000),
  created_by uuid default auth.uid() references auth.users (id),
  created_at timestamptz not null default now()
);

create table if not exists public.benchmark_versions (
  id            bigint generated always as identity primary key,
  version_label text not null check (length(version_label) between 1 and 40),
  library       jsonb not null,                  -- vendor prices, cost libraries, verification status
  note          text check (length(note) <= 1000),
  created_by    uuid default auth.uid() references auth.users (id),
  created_at    timestamptz not null default now()
);

create table if not exists public.approvals (
  id             uuid primary key default gen_random_uuid(),
  scenario_id    uuid not null references public.scenarios (id) on delete restrict,
  approval_key   text not null,                  -- fingerprint of the exact terms being approved
  required_role  public.vx_role not null check (required_role in ('deal_lead', 'cfo', 'ceo')),
  summary        text not null check (length(summary) between 1 and 1000),
  status         text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'withdrawn', 'superseded')),
  requested_by   uuid not null default auth.uid() references auth.users (id),
  requested_at   timestamptz not null default now(),
  decided_by     uuid references auth.users (id),
  decided_at     timestamptz,
  decision_note  text check (length(decision_note) <= 1000),
  self_approved  boolean not null default false
);

create table if not exists public.customer_shares (
  token       text primary key default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  scenario_id uuid references public.scenarios (id) on delete restrict,
  snapshot    jsonb not null,                    -- frozen, customer-safe outputs
  created_by  uuid not null default auth.uid() references auth.users (id),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '30 days',
  revoked_at  timestamptz,
  view_count  int not null default 0
);

create table if not exists public.audit_log (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  actor       uuid,
  actor_email text,
  actor_role  text,
  source      text not null default 'app' check (source in ('app', 'database')),
  scenario_id uuid,
  action      text not null check (length(action) between 1 and 120),
  detail      text check (length(detail) <= 2000),
  before      jsonb,
  after       jsonb
);
create index if not exists audit_log_at_idx on public.audit_log (at desc);
create index if not exists audit_log_scenario_idx on public.audit_log (scenario_id, at desc);
create index if not exists approvals_scenario_idx on public.approvals (scenario_id, requested_at desc);

-- ---------------------------------------------------------------- audit: append-only, server-stamped
-- Runs with the caller's rights so it can tell an app user (role authenticated/anon) from the database itself.
create or replace function private.audit_stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.at := now();
  if current_user in ('authenticated', 'anon') then
    new.source := 'app';                         -- clients cannot claim database provenance
    new.actor := (select auth.uid());
  end if;
  if new.actor is not null then
    select tm.email, tm.role::text into new.actor_email, new.actor_role
    from public.team_members tm where tm.user_id = new.actor;
  end if;
  return new;
end $$;

create or replace function private.audit_immutable() returns trigger
language plpgsql set search_path = '' as $$
begin raise exception 'audit_log is append-only: entries cannot be changed or deleted'; end $$;

drop trigger if exists audit_stamp on public.audit_log;
create trigger audit_stamp before insert on public.audit_log for each row execute function private.audit_stamp();
drop trigger if exists audit_no_update on public.audit_log;
create trigger audit_no_update before update or delete on public.audit_log for each row execute function private.audit_immutable();
drop trigger if exists audit_no_truncate on public.audit_log;
create trigger audit_no_truncate before truncate on public.audit_log for each statement execute function private.audit_immutable();

-- Every change to governed tables is logged by the database itself, whatever the client does.
create or replace function private.audit_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare sid uuid; o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end; n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
begin
  sid := coalesce((n ->> 'scenario_id')::uuid, (o ->> 'scenario_id')::uuid,
                  case when tg_table_name = 'scenarios' then coalesce((n ->> 'id')::uuid, (o ->> 'id')::uuid) end);
  if tg_table_name = 'customer_shares' then   -- never store the access token itself in the log
    o := o - 'token'; n := n - 'token';
  end if;
  insert into public.audit_log (actor, source, scenario_id, action, before, after)
  values ((select auth.uid()), 'database', sid, tg_table_name || ' ' || lower(tg_op), o, n);
  return coalesce(new, old);
end $$;

do $$ declare t text; begin
  foreach t in array array['team_members', 'scenarios', 'deal_terms', 'pricing_config_versions', 'benchmark_versions', 'approvals', 'customer_shares'] loop
    execute format('drop trigger if exists audit_row on public.%I', t);
    execute format('create trigger audit_row after insert or update or delete on public.%I for each row execute function private.audit_row()', t);
  end loop;
end $$;

drop trigger if exists touch on public.team_members;
create trigger touch before update on public.team_members for each row execute function private.touch();
drop trigger if exists touch on public.scenarios;
create trigger touch before update on public.scenarios for each row execute function private.touch();
drop trigger if exists touch on public.deal_terms;
create trigger touch before update on public.deal_terms for each row execute function private.touch();

create or replace function private.terms_stamp() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_by := (select auth.uid()); return new; end $$;
drop trigger if exists stamp on public.deal_terms;
create trigger stamp before insert or update on public.deal_terms for each row execute function private.terms_stamp();

-- Versions are immutable once published.
create or replace function private.immutable() returns trigger
language plpgsql set search_path = '' as $$
begin raise exception '% is versioned: publish a new version instead of changing or deleting one', tg_table_name; end $$;
drop trigger if exists no_change on public.pricing_config_versions;
create trigger no_change before update or delete on public.pricing_config_versions for each row execute function private.immutable();
drop trigger if exists no_change on public.benchmark_versions;
create trigger no_change before update or delete on public.benchmark_versions for each row execute function private.immutable();

-- Stamp the editor on scenario updates; creators cannot be reassigned.
create or replace function private.scenario_stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_by := (select auth.uid());
  if tg_op = 'UPDATE' then new.created_by := old.created_by; new.created_at := old.created_at; end if;
  return new;
end $$;
drop trigger if exists stamp on public.scenarios;
create trigger stamp before insert or update on public.scenarios for each row execute function private.scenario_stamp();

-- A new approval request for a scenario supersedes older pending ones.
create or replace function private.approval_supersede() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.approvals set status = 'superseded'
  where scenario_id = new.scenario_id and status = 'pending' and id <> new.id;
  return new;
end $$;
drop trigger if exists supersede on public.approvals;
create trigger supersede after insert on public.approvals for each row execute function private.approval_supersede();

-- Customer snapshots must not carry internal commercial fields (server-side separation).
create or replace function private.share_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.snapshot::text ~* '"(deal|cfg|tiers|floors?|tierfloor|capture|valuecaptured|commission[a-z]*|approval[a-z]*|approvalbands|margin_internal|internalnotes?)"\s*:' then
    raise exception 'customer snapshot contains internal commercial fields';
  end if;
  if new.expires_at > now() + interval '180 days' then raise exception 'customer links can last at most 180 days'; end if;
  return new;
end $$;
drop trigger if exists guard on public.customer_shares;
create trigger guard before insert on public.customer_shares for each row execute function private.share_guard();

-- At least one active admin must always remain.
create or replace function private.keep_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.team_members where role = 'admin' and active) then
    raise exception 'at least one active admin is required';
  end if;
  return null;
end $$;
drop trigger if exists keep_admin on public.team_members;
create constraint trigger keep_admin after update or delete on public.team_members
  deferrable initially deferred for each row execute function private.keep_admin();

-- Invited users join as viewers; an admin promotes them.
create or replace function private.on_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.team_members (user_id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', null))
  on conflict (user_id) do nothing;
  return new;
end $$;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    grant usage on schema private to supabase_auth_admin;
    grant execute on function private.on_new_user() to supabase_auth_admin;
  end if;
end $$;
drop trigger if exists vx_on_new_user on auth.users;
create trigger vx_on_new_user after insert on auth.users for each row execute function private.on_new_user();

-- ---------------------------------------------------------------- functions the app calls
create or replace function public.decide_approval(p_id uuid, p_approve boolean, p_note text default null)
returns public.approvals language plpgsql security definer set search_path = '' as $$
declare a public.approvals; me uuid := (select auth.uid()); r public.vx_role := private.my_role(); self boolean;
begin
  if r is null then raise exception 'not an active team member'; end if;
  select * into a from public.approvals where id = p_id for update;
  if not found then raise exception 'approval not found'; end if;
  if a.status <> 'pending' then raise exception 'approval is %, not pending', a.status; end if;
  if private.authority(r) < private.authority(a.required_role) then
    raise exception 'requires % or above', a.required_role;
  end if;
  self := a.requested_by = me;
  if self and r <> 'admin' then raise exception 'approval must come from someone other than the requester'; end if;
  update public.approvals
     set status = case when p_approve then 'approved' else 'rejected' end,
         decided_by = me, decided_at = now(), decision_note = left(p_note, 1000),
         self_approved = self and p_approve
   where id = p_id returning * into a;
  return a;
end $$;

create or replace function public.withdraw_approval(p_id uuid)
returns public.approvals language plpgsql security definer set search_path = '' as $$
declare a public.approvals;
begin
  update public.approvals set status = 'withdrawn'
   where id = p_id and status = 'pending' and requested_by = (select auth.uid())
  returning * into a;
  if not found then raise exception 'only the requester can withdraw a pending approval'; end if;
  return a;
end $$;

-- Customers open a shared link without signing in; they get the frozen snapshot only.
create or replace function public.get_customer_share(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare s public.customer_shares;
begin
  if p_token is null or length(p_token) < 32 then return null; end if;
  update public.customer_shares set view_count = view_count + 1
   where token = p_token and revoked_at is null and expires_at > now()
  returning * into s;
  if not found then return null; end if;
  insert into public.audit_log (actor, source, scenario_id, action, detail)
  values (null, 'database', s.scenario_id, 'customer link viewed', 'view ' || s.view_count);
  return s.snapshot;
end $$;

-- ---------------------------------------------------------------- row-level security
alter table public.team_members            enable row level security;
alter table public.scenarios               enable row level security;
alter table public.deal_terms              enable row level security;
alter table public.pricing_config_versions enable row level security;
alter table public.benchmark_versions      enable row level security;
alter table public.approvals               enable row level security;
alter table public.customer_shares         enable row level security;
alter table public.audit_log               enable row level security;

do $$ declare p record; begin
  for p in select policyname, tablename from pg_policies where schemaname = 'public'
    and tablename in ('team_members', 'scenarios', 'deal_terms', 'pricing_config_versions', 'benchmark_versions', 'approvals', 'customer_shares', 'audit_log') loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

create policy "members read team"   on public.team_members for select to authenticated using ((select private.is_member()));
create policy "admins add members"  on public.team_members for insert to authenticated with check ((select private.is_admin()));
create policy "admins edit members" on public.team_members for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "members read scenarios"     on public.scenarios for select to authenticated using ((select private.is_member()));
create policy "deal team creates scenarios" on public.scenarios for insert to authenticated with check ((select private.can_price()) and created_by = (select auth.uid()));
create policy "deal team edits scenarios"  on public.scenarios for update to authenticated using ((select private.can_price())) with check ((select private.can_price()));

create policy "deal team reads terms"  on public.deal_terms for select to authenticated using ((select private.can_price()));
create policy "deal team writes terms" on public.deal_terms for insert to authenticated with check ((select private.can_price()));
create policy "deal team edits terms"  on public.deal_terms for update to authenticated using ((select private.can_price())) with check ((select private.can_price()));

create policy "deal team reads pricing"   on public.pricing_config_versions for select to authenticated using ((select private.can_price()));
create policy "cfo/admin publish pricing" on public.pricing_config_versions for insert to authenticated with check ((select private.can_configure()) and created_by = (select auth.uid()));

create policy "members read benchmarks"      on public.benchmark_versions for select to authenticated using ((select private.is_member()));
create policy "cfo/admin publish benchmarks" on public.benchmark_versions for insert to authenticated with check ((select private.can_configure()) and created_by = (select auth.uid()));

create policy "deal team reads approvals" on public.approvals for select to authenticated using ((select private.can_price()));
create policy "deal team requests approval" on public.approvals for insert to authenticated with check (
  (select private.can_price()) and requested_by = (select auth.uid()) and status = 'pending'
  and decided_by is null and decided_at is null and self_approved = false);

create policy "deal team reads links"   on public.customer_shares for select to authenticated using ((select private.can_price()));
create policy "deal team creates links" on public.customer_shares for insert to authenticated with check ((select private.can_price()) and created_by = (select auth.uid()) and revoked_at is null);
create policy "deal team revokes links" on public.customer_shares for update to authenticated using ((select private.can_price())) with check ((select private.can_price()));

create policy "deal team reads audit" on public.audit_log for select to authenticated using ((select private.can_price()));
create policy "members write audit"   on public.audit_log for insert to authenticated with check ((select private.is_member()));

-- ---------------------------------------------------------------- explicit grants (nothing else is exposed)
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;

grant select, insert, update on public.team_members to authenticated;
grant select, insert, update on public.scenarios to authenticated;
grant select, insert, update on public.deal_terms to authenticated;
grant select, insert on public.pricing_config_versions to authenticated;
grant select, insert on public.benchmark_versions to authenticated;
grant select, insert on public.approvals to authenticated;
grant select, insert on public.customer_shares to authenticated;
grant update (revoked_at) on public.customer_shares to authenticated;
grant select, insert on public.audit_log to authenticated;

grant execute on function private.my_role(), private.is_member(), private.can_price(), private.can_configure(), private.is_admin() to authenticated;
grant execute on function public.decide_approval(uuid, boolean, text), public.withdraw_approval(uuid) to authenticated;
grant execute on function public.get_customer_share(text) to anon, authenticated;

commit;
