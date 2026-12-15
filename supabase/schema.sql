-- Conti di Famiglia — schema del database per Supabase
-- Incolla tutto questo file in Supabase > SQL Editor e premi "Run".
-- È sicuro rieseguirlo: non cancella dati esistenti.

create extension if not exists pgcrypto;

-- ───────────── tabelle ─────────────

create table if not exists public.households (
  id          uuid primary key default gen_random_uuid(),
  name        text not null default 'Conti di Famiglia',
  invite_code text not null unique default substr(md5(random()::text || clock_timestamp()::text), 1, 8),
  settings    jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create table if not exists public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  member_key   text not null check (member_key in ('m1', 'm2')),
  created_at   timestamptz not null default now(),
  primary key (household_id, user_id),
  unique (household_id, member_key),
  unique (user_id)
);

create table if not exists public.transactions (
  id            uuid primary key,
  household_id  uuid not null references public.households(id) on delete cascade,
  type          text not null check (type in ('expense', 'income')),
  amount_cents  bigint not null check (amount_cents >= 0),
  description   text not null default '',
  category_id   text not null,
  sub_id        text,
  date          date not null,
  paid_by       text not null default 'common',
  method        text not null default '',
  tax           boolean not null default false,
  tax_category  text,
  tax_owner     text,
  tax_status    text check (tax_status in ('to_verify', 'verified', 'unusable')),
  receipt_path  text,
  created_by    text not null default '',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists transactions_household_date on public.transactions (household_id, date desc);

-- ───────────── funzioni di supporto ─────────────

-- vero se l'utente collegato appartiene al nucleo familiare
create or replace function public.is_member(hid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.household_members
    where household_id = hid and user_id = auth.uid()
  );
$$;

-- crea un nucleo familiare e vi inserisce chi lo crea
create or replace function public.create_household(p_name text, p_member_key text, p_settings jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  hid uuid;
begin
  if auth.uid() is null then
    raise exception 'Accesso richiesto';
  end if;
  if exists (select 1 from public.household_members where user_id = auth.uid()) then
    raise exception 'Fai già parte di un nucleo familiare';
  end if;
  insert into public.households (name, settings)
    values (coalesce(nullif(p_name, ''), 'Conti di Famiglia'), jsonb_build_object('members', p_settings->'members', 'categories', p_settings->'categories'))
    returning id into hid;
  insert into public.household_members (household_id, user_id, member_key) values (hid, auth.uid(), p_member_key);
  return hid;
end;
$$;

-- quali posti (m1/m2) sono già occupati nel nucleo con questo codice
create or replace function public.household_taken_keys(p_code text)
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  hid uuid;
begin
  if auth.uid() is null then
    raise exception 'Accesso richiesto';
  end if;
  select id into hid from public.households where invite_code = lower(trim(p_code));
  if hid is null then
    raise exception 'Codice non valido';
  end if;
  return coalesce((select array_agg(member_key) from public.household_members where household_id = hid), '{}');
end;
$$;

-- entra in un nucleo familiare esistente con il codice di invito
create or replace function public.join_household(p_code text, p_member_key text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  hid uuid;
begin
  if auth.uid() is null then
    raise exception 'Accesso richiesto';
  end if;
  if exists (select 1 from public.household_members where user_id = auth.uid()) then
    raise exception 'Fai già parte di un nucleo familiare';
  end if;
  select id into hid from public.households where invite_code = lower(trim(p_code));
  if hid is null then
    raise exception 'Codice non valido';
  end if;
  if exists (select 1 from public.household_members where household_id = hid and member_key = p_member_key) then
    raise exception 'Questa persona è già collegata';
  end if;
  insert into public.household_members (household_id, user_id, member_key) values (hid, auth.uid(), p_member_key);
  return hid;
end;
$$;

revoke all on function public.create_household(text, text, jsonb) from public, anon;
revoke all on function public.household_taken_keys(text) from public, anon;
revoke all on function public.join_household(text, text) from public, anon;
grant execute on function public.create_household(text, text, jsonb) to authenticated;
grant execute on function public.household_taken_keys(text) to authenticated;
grant execute on function public.join_household(text, text) to authenticated;

-- ───────────── permessi di accesso alle tabelle ─────────────
-- (necessari se in Supabase non è attiva l'opzione "Grant API access to new tables automatically")
-- L'accesso resta comunque limitato dalle regole di sicurezza qui sotto.

grant usage on schema public to authenticated;
grant select, update on public.households to authenticated;
grant select on public.household_members to authenticated;
grant select, insert, update, delete on public.transactions to authenticated;

-- ───────────── sicurezza: ognuno vede solo il proprio nucleo ─────────────

alter table public.households        enable row level security;
alter table public.household_members enable row level security;
alter table public.transactions      enable row level security;

drop policy if exists households_select on public.households;
drop policy if exists households_update on public.households;
create policy households_select on public.households for select to authenticated using (public.is_member(id));
create policy households_update on public.households for update to authenticated using (public.is_member(id)) with check (public.is_member(id));

drop policy if exists members_select on public.household_members;
create policy members_select on public.household_members for select to authenticated using (public.is_member(household_id));

drop policy if exists tx_select on public.transactions;
drop policy if exists tx_insert on public.transactions;
drop policy if exists tx_update on public.transactions;
drop policy if exists tx_delete on public.transactions;
create policy tx_select on public.transactions for select to authenticated using (public.is_member(household_id));
create policy tx_insert on public.transactions for insert to authenticated with check (public.is_member(household_id));
create policy tx_update on public.transactions for update to authenticated using (public.is_member(household_id)) with check (public.is_member(household_id));
create policy tx_delete on public.transactions for delete to authenticated using (public.is_member(household_id));

-- ───────────── archivio degli scontrini (privato) ─────────────

insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', false)
on conflict (id) do nothing;

drop policy if exists receipts_select on storage.objects;
drop policy if exists receipts_insert on storage.objects;
drop policy if exists receipts_update on storage.objects;
drop policy if exists receipts_delete on storage.objects;
create policy receipts_select on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy receipts_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy receipts_update on storage.objects for update to authenticated
  using (bucket_id = 'receipts' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy receipts_delete on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and public.is_member(((storage.foldername(name))[1])::uuid));

-- ───────────── aggiornamenti in tempo reale tra i due telefoni ─────────────

do $$
begin
  begin
    alter publication supabase_realtime add table public.transactions;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.households;
  exception when duplicate_object then null;
  end;
end $$;
