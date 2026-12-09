-- =============================================================================
-- Account deletion: fixes after its security review.
-- =============================================================================
-- 1. Photos go straight into the person's folder. A file in a folder inside it
--    was missed by the app's cleanup, and delete_account() then refused for good.
-- 2. Messages stay in the chat when their sender deletes the account, so the
--    others keep the conversation and moderation keeps what was said. The app
--    shows them as from a deleted account.
-- 3. A ban outlives the account: the banned address is remembered as a hash, and
--    complete_onboarding() refuses a new profile for it.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Photos straight in the person's folder
-- -----------------------------------------------------------------------------
-- The app lists the folder to remove the photos before delete_account(), which
-- refuses while any file is left in it at any depth. Only <user id>/<file> paths
-- are accepted, so every file shows up in that list.
drop policy "People add photos only to their own folder" on storage.objects;
create policy "People add photos only to their own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and cardinality(storage.foldername(name)) = 1
    and private.is_active_user()
  );

-- -----------------------------------------------------------------------------
-- 2. Messages of a deleted account
-- -----------------------------------------------------------------------------
-- Deleting the profile now clears the sender instead of deleting the messages.
-- Nobody can send a message without a sender: the policy for sending still
-- requires the sender to be the caller.
alter table public.messages
  alter column sender_id drop not null,
  drop constraint messages_sender_id_fkey,
  add constraint messages_sender_id_fkey
    foreign key (sender_id) references public.profiles (id) on delete set null;

comment on column public.messages.sender_id is
  'Null once the sender deleted the account; the message stays for the others.';

-- A message without a sender is from someone else, so it counts as unread too.
create or replace function public.chat_unread_counts()
returns table (listing_id uuid, unread integer)
language sql
stable
set search_path = ''
as $$
  select c.listing_id, count(m.id)::integer
    from public.chat_members cm
    join public.chats c on c.id = cm.chat_id
    left join public.messages m
      on m.chat_id = cm.chat_id
     and m.sender_id is distinct from cm.user_id
     and m.hidden_at is null
     and m.created_at > coalesce(cm.last_read_at, '-infinity'::timestamptz)
   where cm.user_id = (select auth.uid())
   group by c.listing_id;
$$;

-- -----------------------------------------------------------------------------
-- 3. Banned addresses
-- -----------------------------------------------------------------------------
-- A ban used to go along with the account, and signing in again with the same
-- address started a clean profile. Now a ban also remembers a hash of the
-- address, which stays after the account is deleted. Only the server reads it.
-- To let a deleted account's address back in, delete its row by hand:
--   delete from private.banned_emails where email_hash = private.email_hash('<address>');

-- One hash for every spelling of a mailbox: lower case, without a +tag, and for
-- Gmail without dots, so an alias of a banned address is banned too.
create function private.email_hash(p_email text)
returns text
language sql
stable
set search_path = ''
as $$
  with parts as (
    select split_part(lower(btrim(p_email)), '@', 1) as local_part,
           split_part(lower(btrim(p_email)), '@', 2) as domain
  )
  select encode(sha256(convert_to(
           case
             when domain in ('gmail.com', 'googlemail.com')
               then replace(split_part(local_part, '+', 1), '.', '') || '@gmail.com'
             else split_part(local_part, '+', 1) || '@' || domain
           end,
           'UTF8')), 'hex')
    from parts;
$$;
revoke execute on function private.email_hash(text) from public;

create table private.banned_emails (
  email_hash text primary key,
  -- The banned person while the account exists, null after it is deleted.
  user_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
comment on table private.banned_emails is
  'Hashes of banned addresses (private.email_hash). complete_onboarding() refuses them.';
create index banned_emails_user_id_idx on private.banned_emails (user_id);
alter table private.banned_emails enable row level security;
revoke all on table private.banned_emails from public, anon, authenticated;
grant all on table private.banned_emails to service_role;

-- A ban remembers the address, and an unban forgets it. A ban that goes because
-- the account is deleted leaves the address remembered: by the time the ban row
-- goes, the profile is already gone.
create function private.user_bans_track_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into private.banned_emails (email_hash, user_id)
    select private.email_hash(u.email), u.id
      from auth.users u
     where u.id = new.user_id
       and u.email is not null
    on conflict (email_hash) do nothing;
  elsif exists (select 1 from public.profiles where id = old.user_id) then
    delete from private.banned_emails where user_id = old.user_id;
  end if;
  return null;
end;
$$;

create trigger user_bans_track_email
  after insert or delete on public.user_bans
  for each row execute function private.user_bans_track_email();

-- Bans made before this migration.
insert into private.banned_emails (email_hash, user_id)
select private.email_hash(u.email), u.id
  from public.user_bans b
  join auth.users u on u.id = b.user_id
 where u.email is not null
on conflict (email_hash) do nothing;

-- The same as in the onboarding interests migration, with the banned address check.
create or replace function public.complete_onboarding(
  p_display_name text,
  p_birth_date date,
  p_languages text[] default '{}',
  p_home_city text default null,
  p_ui_language text default 'en',
  p_requested_city text default null,
  p_interests jsonb default '[]'
)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_interests jsonb := coalesce(p_interests, '[]');
  v_profile public.profiles;
begin
  if v_user_id is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if exists (
    select 1
      from auth.users u
      join private.banned_emails b on b.email_hash = private.email_hash(u.email)
     where u.id = v_user_id
  ) then
    raise exception 'email_banned' using errcode = '42501';
  end if;
  if p_birth_date is null or p_birth_date > (current_date - interval '18 years')::date then
    raise exception 'must_be_adult' using errcode = '22023';
  end if;
  if p_birth_date < (current_date - interval '120 years')::date then
    raise exception 'invalid_birth_date' using errcode = '22023';
  end if;

  if jsonb_typeof(v_interests) <> 'array' then
    raise exception 'invalid_interests' using errcode = '22023';
  end if;
  if exists (
    select 1
      from jsonb_array_elements(v_interests) as interest
      left join public.categories c on c.slug = interest ->> 'category'
     where c.slug is null or not c.is_active
  ) then
    raise exception 'unknown_category' using errcode = '22023';
  end if;
  -- A repeated hobby would break the primary key with 23505, which the app reads as
  -- "this profile already exists", so it gets its own error.
  if (select count(*) from jsonb_array_elements(v_interests))
     <> (select count(distinct interest ->> 'category') from jsonb_array_elements(v_interests) as interest) then
    raise exception 'duplicate_interest' using errcode = '22023';
  end if;

  insert into public.profiles (id, display_name, languages, home_city)
  values (v_user_id, btrim(p_display_name), coalesce(p_languages, '{}'), p_home_city)
  returning * into v_profile;

  insert into public.profile_private (user_id, birth_date, ui_language, requested_city)
  values (
    v_user_id,
    p_birth_date,
    coalesce(p_ui_language, 'en'),
    -- A city from the list makes a typed one pointless.
    case when p_home_city is null then nullif(btrim(p_requested_city), '') end
  );

  -- A level outside 1–3 breaks the table's check, and the whole onboarding with it.
  insert into public.user_interests (user_id, category, skill_level)
  select v_user_id, interest ->> 'category', (interest ->> 'skill_level')::smallint
    from jsonb_array_elements(v_interests) as interest;

  return v_profile;
end;
$$;
