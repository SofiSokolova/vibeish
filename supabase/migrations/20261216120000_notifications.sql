-- =============================================================================
-- Notifications.
-- =============================================================================
-- What happens to people's meetups and requests reaches them as notifications:
-- a list behind the bell in the app, and pushes on Android. Triggers write them
-- in the same transaction as the change they tell about, whichever way it was
-- made: new requests for the organizer (one item per meetup that counts them
-- while unread), invitations and "Not this time" for the person who asked, an
-- invited person withdrawing for the organizer, and cancellations for everyone
-- invited or waiting, also when the organizer deleted their account. A job
-- reminds the organizer and the invited people before a meetup. Chat messages
-- are pushed but not listed.
--
-- Nothing is sent between two people when one has blocked the other, so the
-- requests a block cancels stay silent, and nobody is pushed the messages of
-- someone they blocked. Each person can switch kinds off in settings; a kind
-- that is off creates neither a list item nor a push.
--
-- Pushes wait in a queue that the Edge Function send-push empties through
-- Expo's push service. A trigger on the queue calls the function through
-- pg_net, with its address and the secret key from Vault; a job every minute
-- calls it again while pushes wait, and every 15 minutes for Expo's receipts.
-- =============================================================================

create extension if not exists pg_net with schema extensions;


-- -----------------------------------------------------------------------------
-- What is kept
-- -----------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('requests', 'invited', 'declined', 'left', 'cancelled', 'reminder')),
  listing_id uuid not null references public.listings (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  request_count integer not null default 1 check (request_count > 0),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
comment on table public.notifications is
  'What the bell lists. Written by triggers and jobs only; kept for 30 days and with the meetup.';
comment on column public.notifications.actor_id is
  'The person who left the group, for kind left. Null once they deleted the account.';
comment on column public.notifications.request_count is
  'For kind requests: the requests that came while the item was unread.';
create index notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index notifications_listing_idx on public.notifications (listing_id);
create index notifications_actor_idx on public.notifications (actor_id) where actor_id is not null;
-- New requests to a meetup add up in one unread item.
create unique index notifications_open_requests_idx on public.notifications (user_id, listing_id)
  where kind = 'requests' and read_at is null;

-- The kinds a person switched off in settings.
alter table public.profile_private
  add column muted_notifications text[] not null default '{}'
    check (muted_notifications <@ array['requests', 'answers', 'messages', 'reminders', 'cancellations']);
comment on column public.profile_private.muted_notifications is
  'Notification kinds switched off in settings: requests (new requests, someone left), answers (invited, not this time), messages, reminders, cancellations.';

alter table public.listings add column reminded_at timestamptz;
comment on column public.listings.reminded_at is
  'When the reminder before the meetup went out. Set by private.send_meetup_reminders(); a new time clears it.';

-- Pushes waiting for send-push: each is for one person, about a notification or
-- a chat message.
create table private.push_queue (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  notification_id uuid references public.notifications (id) on delete cascade,
  message_id uuid references public.messages (id) on delete cascade,
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  attempts smallint not null default 0,
  check (num_nonnulls(notification_id, message_id) = 1)
);
comment on column private.push_queue.claimed_at is
  'When send-push took the push. A claim older than two minutes counts as failed and is taken again.';
create index push_queue_user_idx on private.push_queue (user_id);
create index push_queue_notification_idx on private.push_queue (notification_id) where notification_id is not null;
create index push_queue_message_idx on private.push_queue (message_id) where message_id is not null;

-- Expo's tickets for sent pushes, until their receipts are checked.
create table private.push_tickets (
  id text primary key,
  token text not null,
  created_at timestamptz not null default now()
);
create index push_tickets_created_idx on private.push_tickets (created_at);


-- -----------------------------------------------------------------------------
-- Who may see what
-- -----------------------------------------------------------------------------
alter table public.notifications enable row level security;
alter table private.push_queue enable row level security;
alter table private.push_tickets enable row level security;

grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant all on public.notifications to service_role;
grant update (muted_notifications) on public.profile_private to authenticated;
revoke all on private.push_queue, private.push_tickets from public, anon, authenticated;
grant all on private.push_queue, private.push_tickets to service_role;

create policy "People see their own notifications"
  on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));

create policy "People mark their own notifications read"
  on public.notifications for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- The bell's counter follows new notifications live.
do $$
begin
  if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end;
$$;


-- -----------------------------------------------------------------------------
-- Writing a notification
-- -----------------------------------------------------------------------------
-- Whether one of the two people blocked the other.
create function private.blocked_between(p_one uuid, p_other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.blocks b
     where (b.blocker_id = p_one and b.blocked_id = p_other)
        or (b.blocker_id = p_other and b.blocked_id = p_one)
  );
$$;

-- Whether a person gets notifications of a settings kind.
create function private.wants_notifications(p_user_id uuid, p_setting text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select not (p_setting = any (pp.muted_notifications))
       from public.profile_private pp
      where pp.user_id = p_user_id),
    true
  );
$$;

-- Lists a notification for a person and queues its push, unless they switched
-- that kind off. New requests to a meetup add up in its unread item, which moves
-- to the top; its push waits in the queue only once.
create function private.notify(p_user_id uuid, p_kind text, p_listing_id uuid, p_actor_id uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_setting text := case p_kind
    when 'requests' then 'requests'
    when 'left' then 'requests'
    when 'invited' then 'answers'
    when 'declined' then 'answers'
    when 'cancelled' then 'cancellations'
    when 'reminder' then 'reminders'
  end;
  v_id uuid;
begin
  if p_user_id is null or not private.wants_notifications(p_user_id, v_setting) then
    return;
  end if;

  if p_kind = 'requests' then
    insert into public.notifications (user_id, kind, listing_id)
    values (p_user_id, 'requests', p_listing_id)
    on conflict (user_id, listing_id) where kind = 'requests' and read_at is null
    do update set request_count = public.notifications.request_count + 1,
                  created_at = now()
    returning id into v_id;
  else
    insert into public.notifications (user_id, kind, listing_id, actor_id)
    values (p_user_id, p_kind, p_listing_id, p_actor_id)
    returning id into v_id;
  end if;

  insert into private.push_queue (user_id, notification_id)
  select p_user_id, v_id
   where exists (
           select 1 from public.push_tokens t where t.user_id = p_user_id and t.platform <> 'web'
         )
     and not exists (
           select 1 from private.push_queue q where q.notification_id = v_id and q.claimed_at is null
         );
end;
$$;

-- Requests: a new one tells the organizer; an invitation or "Not this time"
-- tells the person who asked; an invited person withdrawing from an upcoming
-- meetup tells the organizer. A request withdrawn before an answer, and anything
-- between two people with a block, tell nobody.
create function private.applications_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_listing public.listings;
begin
  select * into v_listing from public.listings l where l.id = new.listing_id;
  if v_listing.author_id is null or private.blocked_between(v_listing.author_id, new.applicant_id) then
    return null;
  end if;

  if tg_op = 'INSERT' then
    if new.status = 'pending' then
      perform private.notify(v_listing.author_id, 'requests', new.listing_id);
    end if;
  elsif new.status is distinct from old.status then
    if new.status = 'accepted' then
      perform private.notify(new.applicant_id, 'invited', new.listing_id);
    elsif new.status = 'declined' and old.status = 'pending' then
      perform private.notify(new.applicant_id, 'declined', new.listing_id);
    elsif new.status = 'withdrawn' and old.status = 'accepted'
          and v_listing.status = 'open' and v_listing.starts_at > now() then
      perform private.notify(v_listing.author_id, 'left', new.listing_id, new.applicant_id);
    end if;
  end if;
  return null;
end;
$$;

create trigger applications_notify
  after insert or update of status on public.applications
  for each row execute function private.applications_notify();

-- A cancelled meetup tells everyone invited or waiting for an answer, whether the
-- organizer cancelled it or deleted their account.
create function private.listings_notify_cancelled()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_person uuid;
begin
  for v_person in
    select a.applicant_id
      from public.applications a
     where a.listing_id = new.id
       and a.status in ('pending', 'accepted')
  loop
    if new.author_id is null or not private.blocked_between(new.author_id, v_person) then
      perform private.notify(v_person, 'cancelled', new.id);
    end if;
  end loop;
  return null;
end;
$$;

create trigger listings_notify_cancelled
  after update of status on public.listings
  for each row
  when (old.status = 'open' and new.status = 'cancelled')
  execute function private.listings_notify_cancelled();

-- A chat message is pushed to the other members who have a phone to push to,
-- unless they switched chat messages off or blocked the sender.
create function private.messages_push()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.push_queue (user_id, message_id)
  select cm.user_id, new.id
    from public.chat_members cm
   where cm.chat_id = new.chat_id
     and cm.user_id is distinct from new.sender_id
     and private.wants_notifications(cm.user_id, 'messages')
     and exists (
           select 1 from public.push_tokens t where t.user_id = cm.user_id and t.platform <> 'web'
         )
     and not exists (
           select 1 from public.blocks b where b.blocker_id = cm.user_id and b.blocked_id = new.sender_id
         );
  return null;
end;
$$;

create trigger messages_push
  after insert on public.messages
  for each row execute function private.messages_push();


-- -----------------------------------------------------------------------------
-- Reminders and cleanup
-- -----------------------------------------------------------------------------
-- Reminds the organizer and the invited people once per meetup: an hour before a
-- meetup with a time, if it was published earlier than that; at 19:00 in its city
-- on the evening before a meetup whose time is agreed in the chat, if it was
-- published before then. Only open meetups with someone invited. Says how many
-- meetups were reminded; p_now lets the tests pick the moment.
create function private.send_meetup_reminders(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_listing record;
  v_person uuid;
  v_count integer := 0;
begin
  for v_listing in
    select l.id, l.author_id
      from public.listings l
      join public.cities c on c.slug = l.city
     where l.status = 'open'
       and l.reminded_at is null
       and l.accepted_count > 0
       and l.starts_at > p_now
       and (
         (not l.time_tbd
           and l.starts_at <= p_now + interval '1 hour'
           and l.created_at <= l.starts_at - interval '1 hour')
         or (l.time_tbd
           and (l.starts_at at time zone c.timezone)::date = (p_now at time zone c.timezone)::date + 1
           and (p_now at time zone c.timezone)::time >= time '19:00'
           and l.created_at <= (((p_now at time zone c.timezone)::date + time '19:00') at time zone c.timezone))
       )
       for update of l skip locked
  loop
    update public.listings set reminded_at = p_now where id = v_listing.id;

    perform private.notify(v_listing.author_id, 'reminder', v_listing.id);
    for v_person in
      select a.applicant_id
        from public.applications a
       where a.listing_id = v_listing.id
         and a.status = 'accepted'
    loop
      perform private.notify(v_person, 'reminder', v_listing.id);
    end loop;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

-- A meetup moved to another time is reminded again before it.
create function private.listings_reset_reminder()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.reminded_at := null;
  return new;
end;
$$;

create trigger listings_reset_reminder
  before update of starts_at, time_tbd on public.listings
  for each row
  when (old.starts_at is distinct from new.starts_at or old.time_tbd is distinct from new.time_tbd)
  execute function private.listings_reset_reminder();

-- The list keeps 30 days; pushes and tickets that waited a day are given up.
create function private.delete_old_notifications()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.notifications where created_at < now() - interval '30 days';
  delete from private.push_queue where created_at < now() - interval '1 day';
  delete from private.push_tickets where created_at < now() - interval '1 day';
$$;


-- -----------------------------------------------------------------------------
-- Calling the sender
-- -----------------------------------------------------------------------------
-- Asks send-push to send what waits, or with p_receipts to check Expo's receipts.
-- The function's address and the secret key it checks come from Vault; without
-- them nothing is called, and the pushes wait. A failing call never fails the
-- change that queued the pushes: the job below calls again.
create function private.kick_push_sender(p_receipts boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_key text;
begin
  select s.decrypted_secret into v_url from vault.decrypted_secrets s where s.name = 'project_url';
  select s.decrypted_secret into v_key from vault.decrypted_secrets s where s.name = 'secret_key';
  if v_url is null or v_key is null then
    return;
  end if;

  perform net.http_post(
    url := rtrim(v_url, '/') || '/functions/v1/send-push',
    body := jsonb_build_object('receipts', p_receipts),
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', v_key),
    timeout_milliseconds := 10000
  );
exception when others then
  raise warning 'send-push was not called: %', sqlerrm;
end;
$$;

-- New pushes call the sender at once, once per transaction, since it takes
-- everything that waits; pg_net sends the call after the commit.
create function private.push_queue_kick()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if current_setting('vibeish.push_sender_called', true) is distinct from 'on' then
    perform set_config('vibeish.push_sender_called', 'on', true);
    perform private.kick_push_sender();
  end if;
  return null;
end;
$$;

create trigger push_queue_kick
  after insert on private.push_queue
  for each row execute function private.push_queue_kick();

-- The jobs below call the sender again while pushes wait or tickets are due.
create function private.retry_pushes()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from private.push_queue q
     where q.claimed_at is null or q.claimed_at < now() - interval '2 minutes'
  ) then
    perform private.kick_push_sender();
  end if;
end;
$$;

create function private.check_push_receipts()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from private.push_tickets t where t.created_at <= now() - interval '15 minutes') then
    perform private.kick_push_sender(true);
  end if;
end;
$$;

revoke execute on function private.blocked_between(uuid, uuid) from public;
revoke execute on function private.wants_notifications(uuid, text) from public;
revoke execute on function private.notify(uuid, text, uuid, uuid) from public;
revoke execute on function private.applications_notify() from public;
revoke execute on function private.listings_notify_cancelled() from public;
revoke execute on function private.messages_push() from public;
revoke execute on function private.listings_reset_reminder() from public;
revoke execute on function private.send_meetup_reminders(timestamptz) from public;
revoke execute on function private.delete_old_notifications() from public;
revoke execute on function private.kick_push_sender(boolean) from public;
revoke execute on function private.push_queue_kick() from public;
revoke execute on function private.retry_pushes() from public;
revoke execute on function private.check_push_receipts() from public;

select cron.schedule('send-pushes', '* * * * *', 'select private.retry_pushes()');
select cron.schedule('check-push-receipts', '*/15 * * * *', 'select private.check_push_receipts()');
select cron.schedule('remind-meetups', '*/5 * * * *', 'select private.send_meetup_reminders()');
select cron.schedule('delete-old-notifications', '30 3 * * *', 'select private.delete_old_notifications()');


-- -----------------------------------------------------------------------------
-- What the app asks
-- -----------------------------------------------------------------------------
-- The caller's list: the last 30 days, newest first, with what its texts need.
-- Runs with the caller's rights, so every table's access rules apply.
create function public.my_notifications()
returns table (
  id uuid,
  kind text,
  listing_id uuid,
  request_count integer,
  created_at timestamptz,
  read_at timestamptz,
  listing_title text,
  place_name text,
  starts_at timestamptz,
  time_tbd boolean,
  timezone text,
  chat_closes_at timestamptz,
  actor_name text,
  in_chat boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select n.id, n.kind, n.listing_id, n.request_count, n.created_at, n.read_at,
         l.title, l.place_name, l.starts_at, l.time_tbd, c.timezone, l.chat_closes_at,
         p.display_name,
         exists (
           select 1
             from public.chats ch
             join public.chat_members cm on cm.chat_id = ch.id
            where ch.listing_id = n.listing_id
              and cm.user_id = (select auth.uid())
         )
    from public.notifications n
    join public.listings l on l.id = n.listing_id
    join public.cities c on c.slug = l.city
    left join public.profiles p on p.id = n.actor_id
   where n.user_id = (select auth.uid())
     and n.created_at > now() - interval '30 days'
   order by n.created_at desc
   limit 200;
$$;

-- Opening the list marks everything in it read.
create function public.mark_notifications_read()
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.notifications
     set read_at = now()
   where user_id = (select auth.uid())
     and read_at is null;
$$;

revoke execute on function public.my_notifications() from public, anon, authenticated;
grant execute on function public.my_notifications() to authenticated, service_role;
revoke execute on function public.mark_notifications_read() from public, anon, authenticated;
grant execute on function public.mark_notifications_read() to authenticated, service_role;


-- -----------------------------------------------------------------------------
-- What send-push asks
-- -----------------------------------------------------------------------------
-- Only the server may call these: they reach the queue and every person's tokens.
-- They run with the server role's own rights.

-- Takes up to p_limit waiting pushes for sending, each with everything its text
-- needs. Pushes that failed three times are given up. Of a chat's messages
-- waiting for the same person only the newest is sent, and none that they have
-- read meanwhile, that was hidden or that is from a chat they left.
create function public.claim_pushes(p_limit integer default 500)
returns table (
  queue_id bigint,
  tokens text[],
  language text,
  kind text,
  listing_id uuid,
  listing_title text,
  place_name text,
  starts_at timestamptz,
  time_tbd boolean,
  timezone text,
  chat_closes_at timestamptz,
  request_count integer,
  actor_name text,
  in_chat boolean,
  chat_id uuid,
  sender_name text,
  message_body text,
  unread_count integer
)
language plpgsql
security invoker
set search_path = ''
as $$
#variable_conflict use_column
begin
  delete from private.push_queue q
   where q.attempts >= 3
     and (q.claimed_at is null or q.claimed_at < now() - interval '2 minutes');

  delete from private.push_queue q
   using public.messages m
   where q.message_id = m.id
     and q.claimed_at is null
     and (
       m.hidden_at is not null
       or not exists (
            select 1
              from public.chat_members cm
             where cm.chat_id = m.chat_id
               and cm.user_id = q.user_id
               and (cm.last_read_at is null or cm.last_read_at < m.created_at)
          )
       or exists (
            select 1
              from private.push_queue newer
              join public.messages nm on nm.id = newer.message_id
             where newer.user_id = q.user_id
               and nm.chat_id = m.chat_id
               and newer.claimed_at is null
               and newer.id > q.id
          )
     );

  return query
  with claimed as (
    update private.push_queue q
       set claimed_at = now(),
           attempts = q.attempts + 1
     where q.id in (
             select w.id
               from private.push_queue w
              where w.claimed_at is null or w.claimed_at < now() - interval '2 minutes'
              order by w.id
              limit p_limit
                for update skip locked
           )
    returning q.id, q.user_id, q.notification_id, q.message_id
  )
  select c.id,
         array(
           select t.token
             from public.push_tokens t
            where t.user_id = c.user_id
              and t.platform <> 'web'
            order by t.updated_at desc
         ),
         coalesce(pp.ui_language, 'en'),
         coalesce(n.kind, 'message'),
         l.id,
         l.title,
         l.place_name,
         l.starts_at,
         l.time_tbd,
         ci.timezone,
         l.chat_closes_at,
         n.request_count,
         actor.display_name,
         exists (
           select 1
             from public.chats ch2
             join public.chat_members cm2 on cm2.chat_id = ch2.id
            where ch2.listing_id = l.id
              and cm2.user_id = c.user_id
         ),
         m.chat_id,
         sender.display_name,
         m.body,
         case when m.id is null then null else (
           select count(*)::integer
             from public.messages m3
             join public.chat_members cm3 on cm3.chat_id = m3.chat_id and cm3.user_id = c.user_id
            where m3.chat_id = m.chat_id
              and m3.sender_id is distinct from c.user_id
              and m3.hidden_at is null
              and m3.created_at > coalesce(cm3.last_read_at, '-infinity'::timestamptz)
              and not exists (
                    select 1 from public.blocks b where b.blocker_id = c.user_id and b.blocked_id = m3.sender_id
                  )
         ) end
    from claimed c
    left join public.notifications n on n.id = c.notification_id
    left join public.messages m on m.id = c.message_id
    left join public.chats ch on ch.id = m.chat_id
    join public.listings l on l.id = coalesce(n.listing_id, ch.listing_id)
    join public.cities ci on ci.slug = l.city
    left join public.profile_private pp on pp.user_id = c.user_id
    left join public.profiles actor on actor.id = n.actor_id
    left join public.profiles sender on sender.id = m.sender_id
   order by c.id;
end;
$$;

-- Drops the sent pushes, keeps Expo's tickets for the receipts and deletes the
-- tokens Expo says are gone.
create function public.finish_pushes(
  p_queue_ids bigint[],
  p_tickets jsonb default '[]'::jsonb,
  p_gone_tokens text[] default '{}'
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  delete from private.push_queue where id = any (p_queue_ids);

  insert into private.push_tickets (id, token)
  select t ->> 'id', t ->> 'token'
    from jsonb_array_elements(p_tickets) t
   where t ->> 'id' is not null
     and t ->> 'token' is not null
  on conflict (id) do nothing;

  delete from public.push_tokens where token = any (p_gone_tokens);
end;
$$;

-- Tickets whose receipts are due: Expo has them about 15 minutes after sending.
create function public.due_push_tickets(p_limit integer default 1000)
returns table (id text, token text)
language sql
stable
security invoker
set search_path = ''
as $$
  select t.id, t.token
    from private.push_tickets t
   where t.created_at <= now() - interval '15 minutes'
   order by t.created_at
   limit p_limit;
$$;

-- Drops checked tickets and deletes the tokens their receipts call gone.
create function public.finish_push_receipts(p_ticket_ids text[], p_gone_tokens text[] default '{}')
returns void
language sql
security invoker
set search_path = ''
as $$
  delete from private.push_tickets where id = any (p_ticket_ids);
  delete from public.push_tokens where token = any (p_gone_tokens);
$$;

revoke execute on function public.claim_pushes(integer) from public, anon, authenticated;
grant execute on function public.claim_pushes(integer) to service_role;
revoke execute on function public.finish_pushes(bigint[], jsonb, text[]) from public, anon, authenticated;
grant execute on function public.finish_pushes(bigint[], jsonb, text[]) to service_role;
revoke execute on function public.due_push_tickets(integer) from public, anon, authenticated;
grant execute on function public.due_push_tickets(integer) to service_role;
revoke execute on function public.finish_push_receipts(text[], text[]) from public, anon, authenticated;
grant execute on function public.finish_push_receipts(text[], text[]) to service_role;
