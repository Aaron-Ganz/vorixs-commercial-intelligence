-- Vorixs Commercial Intelligence: hardening after the round-3 review (prepared 16 Dec 2026).
-- NOT YET APPLIED to the live project: apply only after Aaron approves. Safe to re-run.
--
-- 1. Scenario inputs may not carry deal terms or pricing settings. Viewers can read scenarios, so anything
--    internal must live in deal_terms (deal lead and above) or pricing_config_versions (CFO and admin).
-- 2. Customer snapshots reject a wider set of internal keys.
-- 3. An approval is bound to the exact deal terms it was requested on: if the terms change, pending and
--    approved requests are superseded, and a decision on stale terms is refused.
-- 4. Client versions (decided 16 Dec): every save of a client scenario is kept as an append-only version,
--    with who saved it and when. Nobody, the owner included, can change or delete a version.
-- Still open for phase B: the required approval level is computed by the app; a server-side pricing
-- check (edge function running the same engine) would stop a requester choosing a lower level.

-- ---------------------------------------------------------------- 1. scenario inputs guard
create or replace function private.inputs_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.inputs::text ~* '"(deal|deals|cfg|tiers|floors?|tierfloor|customfloor|capture|refcapture|valuecaptured|commission[a-z]*|approval[a-z]*|approvalbands|pricingpolicy|archetypetier|lowercapture|entryminshare|channelminimum|channelrule|margin_internal|internalnotes?|proposal)"\s*:' then
    raise exception 'scenario inputs contain deal terms or pricing settings; save them in deal_terms';
  end if;
  return new;
end $$;
drop trigger if exists inputs_guard on public.scenarios;
create trigger inputs_guard before insert or update of inputs on public.scenarios for each row execute function private.inputs_guard();

-- ---------------------------------------------------------------- 2. wider customer snapshot guard
create or replace function private.share_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.snapshot::text ~* '"(deal|deals|cfg|tiers|floors?|tierfloor|customfloor|capture|refcapture|valuecaptured|commission[a-z]*|approval[a-z]*|approvalbands|pricingpolicy|archetypetier|lowercapture|entryminshare|channelminimum|channelrule|margin_internal|internalnotes?|proposal|showevearly|userset|sponsor)"\s*:' then
    raise exception 'customer snapshot contains internal commercial fields';
  end if;
  if new.expires_at > now() + interval '180 days' then raise exception 'customer links can last at most 180 days'; end if;
  return new;
end $$;

-- ---------------------------------------------------------------- 3. approvals bound to the terms
alter table public.approvals add column if not exists terms_hash text;

create or replace function private.approval_bind() returns trigger
language plpgsql security definer set search_path = '' as $$
declare h text;
begin
  select md5(terms::text) into h from public.deal_terms where scenario_id = new.scenario_id;
  if h is null then raise exception 'save the deal terms before requesting approval'; end if;
  new.terms_hash := h;                                   -- server-set; the client cannot choose it
  return new;
end $$;
drop trigger if exists bind on public.approvals;
create trigger bind before insert on public.approvals for each row execute function private.approval_bind();

create or replace function private.terms_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.terms is distinct from old.terms then
    update public.approvals set status = 'superseded'
     where scenario_id = new.scenario_id and status in ('pending', 'approved');
  end if;
  return new;
end $$;
drop trigger if exists terms_changed on public.deal_terms;
create trigger terms_changed after update on public.deal_terms for each row execute function private.terms_changed();

create or replace function public.decide_approval(p_id uuid, p_approve boolean, p_note text default null)
returns public.approvals language plpgsql security definer set search_path = '' as $$
declare a public.approvals; me uuid := (select auth.uid()); r public.vx_role := private.my_role(); self boolean; h text;
begin
  if r is null then raise exception 'not an active team member'; end if;
  select * into a from public.approvals where id = p_id for update;
  if not found then raise exception 'approval not found'; end if;
  if a.status <> 'pending' then raise exception 'approval is %, not pending', a.status; end if;
  select md5(terms::text) into h from public.deal_terms where scenario_id = a.scenario_id;
  if a.terms_hash is not null and h is distinct from a.terms_hash then
    raise exception 'the deal terms changed after this request; request approval again';
  end if;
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

-- ---------------------------------------------------------------- 4. client versions, append-only
create table if not exists public.scenario_versions (
  id          bigint generated always as identity primary key,
  scenario_id uuid not null references public.scenarios (id) on delete restrict,
  client      text check (length(client) <= 200),
  inputs      jsonb not null,                    -- model inputs at save time; never deal terms
  terms       jsonb,                             -- deal terms at save time (deal lead and above read this table)
  note        text check (length(note) <= 500),
  created_by  uuid not null default auth.uid() references auth.users (id),
  created_at  timestamptz not null default now()
);
create index if not exists scenario_versions_idx on public.scenario_versions (scenario_id, created_at desc);
alter table public.scenario_versions enable row level security;

create or replace function private.version_stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.created_at := now();
  if current_user in ('authenticated', 'anon') then new.created_by := (select auth.uid()); end if;
  return new;
end $$;
create or replace function private.version_immutable() returns trigger
language plpgsql set search_path = '' as $$
begin raise exception 'client versions are kept as saved: they cannot be changed or deleted'; end $$;
drop trigger if exists stamp on public.scenario_versions;
create trigger stamp before insert on public.scenario_versions for each row execute function private.version_stamp();
drop trigger if exists inputs_guard on public.scenario_versions;
create trigger inputs_guard before insert on public.scenario_versions for each row execute function private.inputs_guard();
drop trigger if exists no_change on public.scenario_versions;
create trigger no_change before update or delete on public.scenario_versions for each row execute function private.version_immutable();
drop trigger if exists no_truncate on public.scenario_versions;
create trigger no_truncate before truncate on public.scenario_versions for each statement execute function private.version_immutable();

drop policy if exists "deal team reads versions" on public.scenario_versions;
create policy "deal team reads versions" on public.scenario_versions for select to authenticated using ((select private.can_price()));
drop policy if exists "deal team saves versions" on public.scenario_versions;
create policy "deal team saves versions" on public.scenario_versions for insert to authenticated with check ((select private.can_price()));

revoke all on public.scenario_versions from anon, authenticated;
grant select, insert on public.scenario_versions to authenticated;
