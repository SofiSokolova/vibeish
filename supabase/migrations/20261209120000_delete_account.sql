-- =============================================================================
-- Deleting an account.
-- =============================================================================
-- People delete their own account in the app's settings. The app first removes
-- their photos through the Storage API, because files cannot be deleted with SQL,
-- and then calls delete_account(), which deletes the sign-in user. Everything else
-- goes with it: the profile cascades from auth.users and the rest of the person's
-- data from the profile. Reports about them keep their copy of what was reported.
-- =============================================================================

-- A deleted accepted request frees its spot, the way withdraw_application() frees
-- it by hand, so a meetup keeps counting only the people who are still coming.
-- Runs with its owner's rights, whoever deletes the request.
create function private.applications_free_spot()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.listings
     set accepted_count = accepted_count - 1
   where id = old.listing_id
     and accepted_count > 0;
  return null;
end;
$$;

create trigger applications_free_spot
  after delete on public.applications
  for each row
  when (old.status = 'accepted')
  execute function private.applications_free_spot();

-- Deletes the caller's account with all their data. Photos go first: while a file
-- is left in the caller's folder the account stays, so no photo outlives it.
create function public.delete_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  if exists (
    select 1
      from storage.objects o
     where o.bucket_id = 'avatars'
       and (storage.foldername(o.name))[1] = v_user::text
  ) then
    raise exception 'photos_left' using errcode = '55000';
  end if;

  delete from auth.users where id = v_user;
end;
$$;

-- New functions are executable by everyone by default; only signed-in users and the
-- server may call this one.
revoke execute on function public.delete_account() from public, anon, authenticated;
grant execute on function public.delete_account() to authenticated, service_role;
