-- =============================================================================
-- Reports and blocks.
-- =============================================================================
-- People report a meetup, a chat message or a person, and block someone from
-- their profile or after a report. A block keeps the two people's meetups out of
-- each other's feeds and cancels the requests between them for upcoming meetups.
-- It does not show itself to the blocked person: profiles, hobbies and photos stay
-- visible, meetups either of them asked to join stay with their chats, and only
-- the blocker's app collapses the blocked person's messages.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- What a block hides
-- -----------------------------------------------------------------------------
drop policy "Profiles are visible unless one person blocked the other" on public.profiles;
create policy "Signed-in users see profiles"
  on public.profiles for select to authenticated
  using (true);

drop policy "Interests are visible unless one person blocked the other" on public.user_interests;
create policy "Signed-in users see interests"
  on public.user_interests for select to authenticated
  using (true);

-- A photo is visible like the profile it belongs to.
create or replace function private.can_see_avatar(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
begin
  begin
    v_owner := (storage.foldername(p_name))[1]::uuid;
  exception when invalid_text_representation then
    return false;
  end;
  return v_owner = (select auth.uid())
      or exists (select 1 from public.profiles p where p.id = v_owner);
end;
$$;

drop policy "Profile photos are visible unless one person blocked the other" on storage.objects;
create policy "Signed-in users see profile photos"
  on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and private.can_see_avatar(name));

-- A meetup the person asked to join stays visible to them across a block, with
-- the people they met in it. The other meetups of someone they blocked, or who
-- blocked them, are hidden.
drop policy "Listings are visible when approved, own or applied to" on public.listings;
create policy "Listings are visible when approved, own or applied to"
  on public.listings for select to authenticated
  using (
    author_id = (select auth.uid())
    or private.is_admin()
    or private.has_applied(id)
    or (
      moderation_status = 'approved'
      and not private.is_banned(author_id)
      and not private.is_blocked_with(author_id)
    )
  );

-- Listings for the swipe feed: approved, open, upcoming, with free spots, within
-- p_radius_km of the given point, not the caller's own and not swiped before.
-- Runs with the caller's rights, so banned authors are filtered out by the access
-- rules on listings. Blocks are checked here, because those rules keep a meetup
-- the caller asked to join visible across a block.
create or replace function public.feed_listings(
  p_lat double precision,
  p_lng double precision,
  p_radius_km double precision default 25,
  p_category text default null,
  p_limit integer default 30
)
returns table (
  id uuid,
  author_id uuid,
  category text,
  skill_level smallint,
  title text,
  description text,
  starts_at timestamptz,
  time_tbd boolean,
  duration_minutes smallint,
  city text,
  place_name text,
  lat double precision,
  lng double precision,
  distance_km double precision,
  group_max smallint,
  spots_left integer,
  cost_type text,
  cost_eur numeric,
  languages text[]
)
language sql
stable
security invoker
set search_path = ''
as $$
  with area as (
    select r.radius_km,
           r.radius_km / 111.32 as dlat,
           r.radius_km / (111.32 * greatest(cos(radians(p_lat)), 0.01)) as dlng
      from (select least(greatest(p_radius_km, 1), 200) as radius_km) r
  )
  select l.id,
         l.author_id,
         l.category,
         l.skill_level,
         l.title,
         l.description,
         l.starts_at,
         l.time_tbd,
         l.duration_minutes,
         l.city,
         l.place_name,
         l.lat,
         l.lng,
         public.distance_km(p_lat, p_lng, l.lat, l.lng),
         l.group_max,
         (l.group_max - l.already_going - l.accepted_count)::integer,
         l.cost_type,
         l.cost_eur,
         l.languages
    from public.listings l
   cross join area a
   where l.status = 'open'
     and l.moderation_status = 'approved'
     and l.starts_at > now()
     and l.already_going + l.accepted_count < l.group_max
     and l.author_id <> (select auth.uid())
     and not private.is_blocked_with(l.author_id)
     and (p_category is null or l.category = p_category)
     and l.lat between p_lat - a.dlat and p_lat + a.dlat
     and l.lng between p_lng - a.dlng and p_lng + a.dlng
     and public.distance_km(p_lat, p_lng, l.lat, l.lng) <= a.radius_km
     and not exists (
       select 1 from public.swipes s
        where s.user_id = (select auth.uid()) and s.listing_id = l.id
     )
   order by l.starts_at
   limit least(greatest(p_limit, 1), 100);
$$;

-- -----------------------------------------------------------------------------
-- What a block cancels
-- -----------------------------------------------------------------------------
-- A new block cancels the requests between the two people for meetups that have
-- not started: the blocker's own requests are withdrawn and the other person's
-- requests to the blocker's meetups declined. An accepted request frees its spot
-- and its owner leaves the meetup's chat, the way withdraw_application() does it.
-- Requests for past meetups stay, so both keep the meetups they shared. Runs with
-- its owner's rights, however the block was inserted.
create function private.blocks_settle_requests()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request record;
begin
  for v_request in
    select a.id, a.listing_id, a.applicant_id, a.status
      from public.applications a
      join public.listings l on l.id = a.listing_id
     where a.status in ('pending', 'accepted')
       and l.starts_at > now()
       and ((a.applicant_id = new.blocker_id and l.author_id = new.blocked_id)
         or (a.applicant_id = new.blocked_id and l.author_id = new.blocker_id))
       for update of a
  loop
    update public.applications
       set status = case when v_request.applicant_id = new.blocker_id then 'withdrawn' else 'declined' end,
           decided_at = now()
     where id = v_request.id;

    if v_request.status = 'accepted' then
      update public.listings
         set accepted_count = accepted_count - 1
       where id = v_request.listing_id;

      delete from public.chat_members cm
       using public.chats c
       where c.listing_id = v_request.listing_id
         and cm.chat_id = c.id
         and cm.user_id = v_request.applicant_id;
    end if;
  end loop;
  return null;
end;
$$;

create trigger blocks_settle_requests
  after insert on public.blocks
  for each row
  execute function private.blocks_settle_requests();

-- -----------------------------------------------------------------------------
-- What the app asks about blocks
-- -----------------------------------------------------------------------------
-- Whether someone the caller blocked is already in a meetup's group, for the
-- warning before asking to join it. It never says who.
create function public.blocked_in_group(p_listing_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.applications a
      join public.blocks b on b.blocked_id = a.applicant_id
     where a.listing_id = p_listing_id
       and a.status = 'accepted'
       and b.blocker_id = (select auth.uid())
  );
$$;

-- Whether the caller and someone else have requests to each other's upcoming
-- meetups, which a block between them would cancel. Runs with the caller's
-- rights: people see their own requests and the requests to their own meetups.
create function public.requests_with(p_other uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1
      from public.applications a
      join public.listings l on l.id = a.listing_id
     where a.status in ('pending', 'accepted')
       and l.starts_at > now()
       and ((a.applicant_id = (select auth.uid()) and l.author_id = p_other)
         or (a.applicant_id = p_other and l.author_id = (select auth.uid())))
  );
$$;

revoke execute on function public.blocked_in_group(uuid) from public, anon, authenticated;
grant execute on function public.blocked_in_group(uuid) to authenticated, service_role;
revoke execute on function public.requests_with(uuid) from public, anon, authenticated;
grant execute on function public.requests_with(uuid) to authenticated, service_role;

-- Messages from someone the caller blocked are collapsed in the chat, so they do
-- not count as unread either.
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
     and not exists (
       select 1 from public.blocks b
        where b.blocker_id = cm.user_id and b.blocked_id = m.sender_id
     )
   where cm.user_id = (select auth.uid())
   group by c.listing_id;
$$;

-- -----------------------------------------------------------------------------
-- What a report keeps
-- -----------------------------------------------------------------------------
-- A report about a person also keeps the notes they sent with their requests to
-- the reporter's meetups, since the reporter may have seen rude words only there.
create or replace function public.reports_fill_target()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.target_message_id is not null then
    select m.sender_id,
           jsonb_build_object('type', 'message', 'body', m.body, 'chat_id', m.chat_id, 'sent_at', m.created_at)
      into new.target_user_id, new.target_snapshot
      from public.messages m
     where m.id = new.target_message_id;
  elsif new.target_listing_id is not null then
    select l.author_id,
           jsonb_build_object('type', 'listing', 'title', l.title, 'description', l.description,
                              'place_name', l.place_name)
      into new.target_user_id, new.target_snapshot
      from public.listings l
     where l.id = new.target_listing_id;
  elsif new.target_user_id is not null then
    select jsonb_build_object(
             'type', 'profile',
             'display_name', p.display_name,
             'bio', p.bio,
             'notes', coalesce((
               select jsonb_agg(jsonb_build_object('listing_title', l.title, 'note', a.note, 'sent_at', a.created_at)
                                order by a.created_at)
                 from public.applications a
                 join public.listings l on l.id = a.listing_id
                where a.applicant_id = p.id
                  and l.author_id = new.reporter_id
                  and a.note <> ''
             ), '[]'::jsonb))
      into new.target_snapshot
      from public.profiles p
     where p.id = new.target_user_id;
  end if;
  return new;
end;
$$;
