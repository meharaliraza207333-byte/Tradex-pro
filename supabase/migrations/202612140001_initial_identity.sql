create extension if not exists pgcrypto with schema extensions;

create or replace function public.generate_uid() returns text language sql volatile as $$
  select 'TX' || upper(encode(gen_random_bytes(6), 'hex'))
$$;
create or replace function public.generate_referral_code() returns text language sql volatile as $$
  select upper(encode(gen_random_bytes(5), 'hex'))
$$;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  uid text not null unique default public.generate_uid(),
  username text not null unique check (username ~ '^[a-zA-Z0-9_]{3,24}$'),
  full_name text,
  email text,
  phone text,
  country text,
  avatar_url text,
  referral_code text not null unique default public.generate_referral_code(),
  kyc_status text not null default 'NOT_SUBMITTED' check (kyc_status in ('NOT_SUBMITTED','PENDING','UNDER_REVIEW','APPROVED','REJECTED','RESUBMISSION_REQUIRED','SUSPENDED')),
  account_status text not null default 'active' check (account_status in ('active','suspended','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.referral_relationships (
  id uuid primary key default gen_random_uuid(),
  referred_user_id uuid not null unique references public.profiles(id) on delete cascade,
  referrer_user_id uuid not null references public.profiles(id) on delete restrict,
  level smallint not null default 1 check (level between 1 and 3),
  created_at timestamptz not null default now(),
  check (referred_user_id <> referrer_user_id)
);
create index referral_relationships_referrer_idx on public.referral_relationships(referrer_user_id, level);

create table public.login_history (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
  occurred_at timestamptz not null default now(), ip_address inet, user_agent text, outcome text not null default 'success' check (outcome in ('success','failure'))
);
create index login_history_user_time_idx on public.login_history(user_id, occurred_at desc);

create table public.user_security_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  two_factor_enabled boolean not null default false, login_alerts boolean not null default true,
  updated_at timestamptz not null default now()
);
create table public.kyc_applications (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'PENDING' check (status in ('PENDING','UNDER_REVIEW','APPROVED','REJECTED','RESUBMISSION_REQUIRED','SUSPENDED')),
  submitted_at timestamptz not null default now(), reviewed_at timestamptz, reviewer_id uuid references auth.users(id), notes text
);
create index kyc_applications_user_idx on public.kyc_applications(user_id, submitted_at desc);
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(), actor_id uuid references auth.users(id), subject_user_id uuid references auth.users(id),
  action text not null, details jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger profiles_touch_updated before update on public.profiles for each row execute function public.touch_updated_at();
create trigger security_settings_touch_updated before update on public.user_security_settings for each row execute function public.touch_updated_at();

create or replace function public.protect_profile_fields() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() = old.id and (new.uid is distinct from old.uid or new.referral_code is distinct from old.referral_code or new.kyc_status is distinct from old.kyc_status or new.account_status is distinct from old.account_status or new.id is distinct from old.id) then
    raise exception 'Protected profile fields cannot be changed';
  end if;
  return new;
end $$;
create trigger profiles_protect_fields before update on public.profiles for each row execute function public.protect_profile_fields();

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
declare new_profile public.profiles%rowtype; referrer uuid; supplied_code text;
begin
  insert into public.profiles(id, username, full_name, email, phone, country)
  values(new.id, lower(coalesce(new.raw_user_meta_data->>'username', 'user_' || substr(new.id::text,1,8))), nullif(new.raw_user_meta_data->>'full_name',''), new.email, nullif(new.raw_user_meta_data->>'phone',''), nullif(new.raw_user_meta_data->>'country',''))
  returning * into new_profile;
  insert into public.user_security_settings(user_id) values(new.id);
  supplied_code := nullif(new.raw_user_meta_data->>'referral_code','');
  if supplied_code is not null then
    select id into referrer from public.profiles where referral_code = supplied_code;
    if referrer is null then raise exception 'Invalid referral code'; end if;
    if referrer = new.id then raise exception 'Self referral is not allowed'; end if;
    insert into public.referral_relationships(referred_user_id, referrer_user_id, level) values(new.id, referrer, 1);
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.referral_relationships enable row level security;
alter table public.login_history enable row level security;
alter table public.user_security_settings enable row level security;
alter table public.kyc_applications enable row level security;
alter table public.audit_logs enable row level security;

create policy "profiles own read" on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "profiles permitted update" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "referral own read" on public.referral_relationships for select to authenticated using ((select auth.uid()) = referred_user_id or (select auth.uid()) = referrer_user_id);
create policy "security own read" on public.user_security_settings for select to authenticated using ((select auth.uid()) = user_id);
create policy "security own update" on public.user_security_settings for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "login history own read" on public.login_history for select to authenticated using ((select auth.uid()) = user_id);
create policy "kyc own read" on public.kyc_applications for select to authenticated using ((select auth.uid()) = user_id);
create policy "kyc own submit" on public.kyc_applications for insert to authenticated with check ((select auth.uid()) = user_id and status = 'PENDING');
revoke all on public.audit_logs from anon, authenticated;
revoke insert, delete on public.profiles from anon, authenticated;
grant select, update on public.profiles to authenticated;
grant select on public.referral_relationships, public.login_history, public.kyc_applications to authenticated;
grant select, update on public.user_security_settings to authenticated;
grant insert on public.kyc_applications to authenticated;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('avatars','avatars',false,5242880,array['image/png','image/jpeg','image/webp']) on conflict (id) do nothing;
create policy "avatar owner read" on storage.objects for select to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatar owner upload" on storage.objects for insert to authenticated with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatar owner update" on storage.objects for update to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text) with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatar owner delete" on storage.objects for delete to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
