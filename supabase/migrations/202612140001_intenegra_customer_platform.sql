create extension if not exists pgcrypto;
create schema if not exists private;

create table public.customer_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  legal_name text,
  preferred_name text,
  phone_e164 text,
  country_code char(2),
  onboarding_status text not null default 'not_started'
    check (onboarding_status in ('not_started','submitted','in_review','approved','rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.onboarding_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  country_code char(2) not null,
  customer_type text not null check (customer_type in ('individual','business')),
  status text not null default 'submitted'
    check (status in ('submitted','in_review','approved','rejected','more_information_required')),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.bank_accounts (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customer_profiles(user_id) on delete restrict,
  account_reference text not null unique,
  currency char(3) not null check (currency in ('EUR','GBP','CHF','SEK','NOK','DKK','PLN','CZK')),
  account_type text not null check (account_type in ('current','savings')),
  status text not null default 'pending' check (status in ('pending','active','restricted','closed')),
  created_at timestamptz not null default now()
);
create table private.ledger_journals (
  id uuid primary key default gen_random_uuid(),
  journal_reference text not null unique,
  journal_type text not null,
  currency char(3) not null,
  status text not null default 'posted' check (status in ('pending','posted','reversed')),
  description text,
  created_at timestamptz not null default now()
);
create table private.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  journal_id uuid not null references private.ledger_journals(id) on delete restrict,
  account_id uuid not null references public.bank_accounts(id) on delete restrict,
  side text not null check (side in ('debit','credit')),
  amount_minor bigint not null check (amount_minor > 0),
  currency char(3) not null,
  created_at timestamptz not null default now()
);
create index ledger_entries_account_created_idx on private.ledger_entries(account_id, created_at desc);
create table public.issued_cards (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.bank_accounts(id) on delete restrict,
  processor_reference text unique,
  display_last_four char(4) check (display_last_four is null or display_last_four ~ '^[0-9]{4}$'),
  network text check (network in ('visa','mastercard','other')),
  status text not null default 'requested' check (status in ('requested','active','frozen','cancelled','expired')),
  card_type text not null check (card_type in ('virtual','physical')),
  created_at timestamptz not null default now()
);
-- Never store PAN, CVV, PIN, or other card authentication data.
create table public.payment_requests (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customer_profiles(user_id) on delete restrict,
  source_account_id uuid not null references public.bank_accounts(id) on delete restrict,
  amount_minor bigint not null check (amount_minor > 0),
  currency char(3) not null,
  beneficiary_name text not null,
  beneficiary_iban text not null,
  reference text,
  status text not null default 'submitted' check (status in ('submitted','screening','approved','rejected','processing','settled','failed','cancelled')),
  created_at timestamptz not null default now()
);
create table private.audit_events (
  id bigint generated always as identity primary key,
  actor_user_id uuid,
  event_type text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function private.create_customer_profile()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.customer_profiles(user_id, preferred_name)
  values(new.id, nullif(new.raw_user_meta_data ->> 'preferred_name',''))
  on conflict(user_id) do nothing;
  return new;
end;
$$;
revoke all on function private.create_customer_profile() from public, anon, authenticated;
drop trigger if exists on_auth_user_created_customer_profile on auth.users;
create trigger on_auth_user_created_customer_profile after insert on auth.users
for each row execute function private.create_customer_profile();

alter table public.customer_profiles enable row level security;
alter table public.onboarding_applications enable row level security;
alter table public.bank_accounts enable row level security;
alter table public.issued_cards enable row level security;
alter table public.payment_requests enable row level security;
alter table private.ledger_journals enable row level security;
alter table private.ledger_entries enable row level security;
alter table private.audit_events enable row level security;

create policy "read own customer profile" on public.customer_profiles for select to authenticated
using ((select auth.uid()) = user_id);
create policy "update own customer contact fields" on public.customer_profiles for update to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "submit own onboarding" on public.onboarding_applications for insert to authenticated
with check ((select auth.uid()) = user_id);
create policy "read own onboarding" on public.onboarding_applications for select to authenticated
using ((select auth.uid()) = user_id);
create policy "read own accounts" on public.bank_accounts for select to authenticated
using ((select auth.uid()) = customer_id);
create policy "read own cards" on public.issued_cards for select to authenticated
using (exists(select 1 from public.bank_accounts a where a.id = issued_cards.account_id and a.customer_id = (select auth.uid())));
create policy "submit own payment request" on public.payment_requests for insert to authenticated
with check ((select auth.uid()) = customer_id and exists(
  select 1 from public.bank_accounts a where a.id = source_account_id
  and a.customer_id = (select auth.uid()) and a.status = 'active' and a.currency = currency
));
create policy "read own payment requests" on public.payment_requests for select to authenticated
using ((select auth.uid()) = customer_id);

revoke all on schema private from public, anon, authenticated;
revoke all on all tables in schema private from public, anon, authenticated;
revoke insert, update, delete on public.bank_accounts from anon, authenticated;
revoke insert, update, delete on public.issued_cards from anon, authenticated;
revoke update, delete on public.payment_requests from anon, authenticated;
revoke update, delete on public.onboarding_applications from anon, authenticated;
grant select on public.customer_profiles, public.onboarding_applications, public.bank_accounts, public.issued_cards, public.payment_requests to authenticated;
grant insert on public.onboarding_applications, public.payment_requests to authenticated;
grant update (legal_name, preferred_name, phone_e164, country_code) on public.customer_profiles to authenticated;

-- Keep the customer-facing application status in sync without allowing
-- customers to self-approve or change the review outcome.
create or replace function private.mark_customer_application_submitted()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.customer_profiles
  set onboarding_status = 'submitted', updated_at = now()
  where user_id = new.user_id
    and onboarding_status = 'not_started';
  return new;
end;
$$;
revoke all on function private.mark_customer_application_submitted() from public, anon, authenticated;
drop trigger if exists onboarding_application_submitted on public.onboarding_applications;
create trigger onboarding_application_submitted
after insert on public.onboarding_applications
for each row execute function private.mark_customer_application_submitted();
