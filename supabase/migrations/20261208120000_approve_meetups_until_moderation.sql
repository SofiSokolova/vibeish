-- =============================================================================
-- Until the AI moderation exists, meetups go straight into the feed.
-- =============================================================================
-- A meetup starts as `pending` and only approved ones reach the feed, but nothing
-- approves them yet. While private.listings_auto_approve() says so, a new meetup is
-- approved as it is created, and editing its text no longer sends it back to review.
-- The moderation's own migration turns the switch off again; everything else about
-- moderation (the statuses, the review on edits, admin_moderate_listing()) stays.
-- =============================================================================

create function private.listings_auto_approve()
returns boolean
language sql
stable
set search_path = ''
as $$
  select true;
$$;

comment on function private.listings_auto_approve() is
  'True while there is no moderation yet: new and edited meetups are approved right away.';

-- New meetups are approved as they are created while the switch is on.
create function private.listings_approve_new()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.listings_auto_approve() then
    new.moderation_status := 'approved';
    new.moderation_reason := null;
  end if;
  return new;
end;
$$;

create trigger listings_approve_new
  before insert on public.listings
  for each row execute function private.listings_approve_new();

-- Editing the visible text of a listing sends it back to moderation, unless the
-- update is itself a moderation decision or the switch approves meetups anyway.
create or replace function public.listings_require_review()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.title, new.description, new.place_name) is distinct from (old.title, old.description, old.place_name)
     and new.moderation_status is not distinct from old.moderation_status
     and not private.listings_auto_approve() then
    new.moderation_status := 'pending';
    new.moderation_reason := null;
  end if;
  return new;
end;
$$;

-- Meetups that already wait for a review would wait forever, so they are approved too.
update public.listings
   set moderation_status = 'approved'
 where moderation_status = 'pending';
