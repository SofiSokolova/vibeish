-- =============================================================================
-- How meetups end.
-- =============================================================================
-- A meetup ends with its day in its city, or with the day it was cancelled if
-- that came first. Its chat takes messages for three more days, so people can
-- share photos and arrange the next time, and then stays as an archive they can
-- only read. A month after the chat closes, the meetup is deleted together with
-- its chat and requests by a job that runs every hour (Supabase Cron).
--
-- Organizers cancel a meetup with cancel_listing() instead of changing its status;
-- one that nobody has asked to join is simply deleted. When organizers delete
-- their account, their meetups with other people in them stay for those people
-- without an organizer, the upcoming ones cancelled; the rest go with the account.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- When a chat closes and a meetup goes
-- -----------------------------------------------------------------------------
alter table public.listings
  add column cancelled_at timestamptz,
  add column chat_closes_at timestamptz,
  add column expires_at timestamptz;

comment on column public.listings.cancelled_at is
  'When the meetup was cancelled, by its organizer or with their account.';
comment on column public.listings.chat_closes_at is
  'From then on the chat can only be read: three days after the end of the meetup''s day in its city, or of the day it was cancelled. Set by private.listings_set_lifecycle().';
comment on column public.listings.expires_at is
  'A month after the chat closes, private.delete_expired_listings() deletes the meetup with its chat.';

-- Works out when the chat closes and when the meetup goes, in the meetup's own
-- time zone, whenever its time, city or status changes.
create function private.listings_set_lifecycle()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_timezone text;
  v_end timestamp;
begin
  if new.status = 'cancelled' then
    new.cancelled_at := coalesce(new.cancelled_at, now());
  else
    new.cancelled_at := null;
  end if;

  select c.timezone into v_timezone from public.cities c where c.slug = new.city;
  -- Midnight after the meetup's day, or after the day it was cancelled if that came first.
  v_end := least(
    (new.starts_at at time zone v_timezone)::date,
    (new.cancelled_at at time zone v_timezone)::date
  ) + 1;
  new.chat_closes_at := (v_end + interval '3 days') at time zone v_timezone;
  new.expires_at := (v_end + interval '3 days' + interval '1 month') at time zone v_timezone;
  return new;
end;
$$;

revoke execute on function private.listings_set_lifecycle() from public;

create trigger listings_set_lifecycle
  before insert or update of starts_at, city, status, cancelled_at on public.listings
  for each row execute function private.listings_set_lifecycle();

-- Meetups made before this migration get their times the same way.
update public.listings set city = city;

alter table public.listings
  alter column chat_closes_at set not null,
  alter column expires_at set not null;

create index listings_expires_at_idx on public.listings (expires_at);


-- -----------------------------------------------------------------------------
-- Cancelling a meetup
-- -----------------------------------------------------------------------------
-- cancel_listing() below decides between cancelling and deleting, so the status
-- is no longer the client's to change, and a cancelled meetup cannot reopen.
revoke update (status) on public.listings from authenticated;

-- The organizer calls off a meetup before it starts. It leaves the feed, and the
-- people in its group and those waiting for an answer see it as cancelled, while
-- its chat stays open for three days. A meetup that nobody is waiting on or coming
-- to has no one to tell, so it is deleted instead. Says which of the two happened.
create function public.cancel_listing(p_listing_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_listing public.listings;
begin
  select * into v_listing from public.listings where id = p_listing_id for update;
  if not found or v_listing.author_id is distinct from (select auth.uid()) then
    raise exception 'not_listing_author' using errcode = '42501';
  end if;
  if v_listing.status <> 'open' or v_listing.starts_at <= now() then
    raise exception 'listing_closed' using errcode = '22023';
  end if;

  if not exists (
    select 1
      from public.applications a
     where a.listing_id = p_listing_id
       and a.status in ('pending', 'accepted')
  ) then
    delete from public.listings where id = p_listing_id;
    return 'deleted';
  end if;

  update public.listings set status = 'cancelled' where id = p_listing_id;
  return 'cancelled';
end;
$$;

-- New functions are executable by everyone by default; only signed-in users and the
-- server may call this one.
revoke execute on function public.cancel_listing(uuid) from public, anon, authenticated;
grant execute on function public.cancel_listing(uuid) to authenticated, service_role;


-- -----------------------------------------------------------------------------
-- Closed chats take no messages
-- -----------------------------------------------------------------------------
create function private.is_chat_open(p_chat_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.chats c
      join public.listings l on l.id = c.listing_id
     where c.id = p_chat_id
       and l.chat_closes_at > now()
  );
$$;

revoke execute on function private.is_chat_open(uuid) from public;
grant execute on function private.is_chat_open(uuid) to authenticated, service_role;

drop policy "Active members send messages" on public.messages;
create policy "Active members send messages until the chat closes"
  on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and private.is_chat_member(chat_id)
    and private.is_active_user()
    and private.is_chat_open(chat_id)
  );


-- -----------------------------------------------------------------------------
-- An organizer's deleted account
-- -----------------------------------------------------------------------------
-- A meetup outlives its organizer's account while other people are in it.
alter table public.listings
  alter column author_id drop not null,
  drop constraint listings_author_id_fkey,
  add constraint listings_author_id_fkey
    foreign key (author_id) references public.profiles (id) on delete set null;

comment on column public.listings.author_id is
  'The organizer. Null once they deleted the account: the meetup stays for the people in it.';

-- Before a profile goes, its meetups that nobody is waiting on or coming to go
-- with it, and the upcoming ones with people in them are cancelled. Past ones stay
-- as they are until they expire, for the chat archive. Runs however the account is
-- deleted, in the app or in the dashboard.
create function private.profiles_settle_listings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.listings l
   where l.author_id = old.id
     and not exists (
       select 1
         from public.applications a
        where a.listing_id = l.id
          and a.status in ('pending', 'accepted')
     );

  update public.listings
     set status = 'cancelled'
   where author_id = old.id
     and status = 'open'
     and starts_at > now();

  return old;
end;
$$;

revoke execute on function private.profiles_settle_listings() from public;

create trigger profiles_settle_listings
  before delete on public.profiles
  for each row execute function private.profiles_settle_listings();


-- -----------------------------------------------------------------------------
-- Deleting expired meetups
-- -----------------------------------------------------------------------------
-- Deletes the meetups whose chat closed a month ago, with their chats, messages,
-- requests and swipes. Reports keep their copy of what was reported. Says how
-- many meetups went.
create function private.delete_expired_listings()
returns integer
language sql
set search_path = ''
as $$
  with deleted as (
    delete from public.listings where expires_at <= now() returning 1
  )
  select count(*)::integer from deleted;
$$;

revoke execute on function private.delete_expired_listings() from public;

create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

-- Every hour, so a meetup goes on the day its chat archive shows.
select cron.schedule(
  'delete-expired-meetups',
  '0 * * * *',
  'select private.delete_expired_listings()'
);
