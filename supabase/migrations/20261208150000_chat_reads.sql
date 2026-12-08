-- =============================================================================
-- Chats: read marks that update live, and unread counts.
-- =============================================================================
-- The chat shows a message as read once someone else in it has opened the chat, and
-- the meetups screen shows how many messages wait unread. Realtime now also pushes
-- changes to chat_members, which carry last_read_at, and chat_unread_counts() counts
-- for each of the caller's chats the messages from others since they last read it.
-- =============================================================================

do $$
begin
  if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.chat_members;
  end if;
end;
$$;

-- For each chat the caller is in: its meetup and how many messages from others came
-- after the caller last read it. Runs with the caller's rights, so the access rules
-- on chats and messages apply as usual.
create function public.chat_unread_counts()
returns table (listing_id uuid, unread integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select c.listing_id, count(m.id)::integer
    from public.chat_members cm
    join public.chats c on c.id = cm.chat_id
    left join public.messages m
      on m.chat_id = cm.chat_id
     and m.sender_id <> cm.user_id
     and m.hidden_at is null
     and m.created_at > coalesce(cm.last_read_at, '-infinity'::timestamptz)
   where cm.user_id = (select auth.uid())
   group by c.listing_id;
$$;

-- New functions are executable by everyone by default; only signed-in users and the
-- server may call this one.
revoke execute on function public.chat_unread_counts() from public, anon, authenticated;
grant execute on function public.chat_unread_counts() to authenticated, service_role;
