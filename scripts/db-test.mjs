#!/usr/bin/env node

/**
 * Database tests that need no Docker: applies every migration in supabase/migrations
 * to an in-memory Postgres (PGlite) with a small stand-in for Supabase's auth schema
 * and roles, then checks the access rules by acting as different users.
 *
 * Run: npm run db:test
 */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const migrationsDir = path.join(root, 'supabase', 'migrations');

// The parts of a Supabase database that the migrations rely on.
const SUPABASE_STAND_IN = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;

  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid
  $$;

  create schema extensions;
  grant usage on schema public, auth, extensions to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;

  -- Storage: buckets, files and the path helper that policies use. As in Supabase,
  -- clients may touch storage.objects, and row level security decides what they get.
  create schema storage;
  create table storage.buckets (
    id text primary key,
    name text not null,
    public boolean default false,
    file_size_limit bigint,
    allowed_mime_types text[]
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets (id),
    name text,
    owner uuid default auth.uid()
  );
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language plpgsql as $$
  declare
    _parts text[];
  begin
    select string_to_array(name, '/') into _parts;
    return _parts[1:array_length(_parts, 1) - 1];
  end
  $$;
  grant usage on schema storage to anon, authenticated, service_role;
  grant all on storage.objects to anon, authenticated, service_role;
  grant select on storage.buckets to anon, authenticated, service_role;

  -- Supabase Cron: only the list of jobs, since nothing runs them here. PGlite has no
  -- pg_cron, so the migrations' create extension for it is skipped below.
  create schema cron;
  create table cron.job (
    jobid bigserial primary key,
    jobname text unique,
    schedule text not null,
    command text not null
  );
  create function cron.schedule(job_name text, schedule text, command text) returns bigint language sql as $$
    insert into cron.job (jobname, schedule, command) values (job_name, schedule, command)
    on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command
    returning jobid
  $$;

  -- pg_net: only the queue of requests, since nothing sends them here. PGlite has no
  -- pg_net either, so its create extension is skipped too.
  create schema net;
  create table net.http_request_queue (
    id bigserial primary key,
    method text not null,
    url text not null,
    headers jsonb,
    body jsonb,
    timeout_milliseconds integer
  );
  create function net.http_post(
    url text,
    body jsonb default '{}'::jsonb,
    params jsonb default '{}'::jsonb,
    headers jsonb default '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds integer default 5000
  ) returns bigint language sql as $$
    insert into net.http_request_queue (method, url, headers, body, timeout_milliseconds)
    values ('POST', url, headers, body, timeout_milliseconds)
    returning id
  $$;

  -- Vault: secrets kept as they are, since nothing here needs them encrypted.
  create schema vault;
  create table vault.secrets (
    id uuid primary key default gen_random_uuid(),
    name text unique,
    secret text not null
  );
  create view vault.decrypted_secrets as select id, name, secret as decrypted_secret from vault.secrets;
  create function vault.create_secret(new_secret text, new_name text default null, new_description text default '')
  returns uuid language sql as $$
    insert into vault.secrets (name, secret) values (new_name, new_secret) returning id
  $$;

  -- Like a project created with "Automatically expose new tables" turned off: new
  -- tables get no privileges until a migration grants them.
`;

const users = {
  alice: '00000000-0000-4000-8000-00000000000a', // creates listings
  bob: '00000000-0000-4000-8000-00000000000b',
  carol: '00000000-0000-4000-8000-00000000000c',
  dave: '00000000-0000-4000-8000-00000000000d', // admin
  erin: '00000000-0000-4000-8000-00000000000e', // banned
  teen: '00000000-0000-4000-8000-00000000000f', // 16 years old
  frank: '00000000-0000-4000-8000-000000000010', // lives in a city that is not supported yet
  grace: '00000000-0000-4000-8000-000000000011', // picks hobbies during onboarding
  henry: '00000000-0000-4000-8000-000000000012', // sends a wrong list of hobbies
  ivy: '00000000-0000-4000-8000-000000000013', // organizes a meetup, then deletes the account
  jack: '00000000-0000-4000-8000-000000000014', // joins Ivy's meetup, then deletes the account
  kate: '00000000-0000-4000-8000-000000000015', // banned, then deletes the account
  kate2: '00000000-0000-4000-8000-000000000016', // Kate signing up again after that
  liam: '00000000-0000-4000-8000-000000000017', // organizes a meetup with Bob in it, then deletes the account
  mia: '00000000-0000-4000-8000-000000000018', // blocks Noah
  noah: '00000000-0000-4000-8000-000000000019', // blocked by Mia
  olive: '00000000-0000-4000-8000-00000000001a', // has both of them in her meetups
  pat: '00000000-0000-4000-8000-00000000001b', // organizes meetups and gets notified
  quinn: '00000000-0000-4000-8000-00000000001c', // asks to join them, with a phone
  ruby: '00000000-0000-4000-8000-00000000001d', // asks to join them, on the web only
  sam: '00000000-0000-4000-8000-00000000001e', // asks to join them, then deletes the account
  uma: '00000000-0000-4000-8000-00000000001f', // blocks Vic
  vic: '00000000-0000-4000-8000-000000000020', // blocked by Uma
  wes: '00000000-0000-4000-8000-000000000021', // organizes a meetup, then deletes the account
};

// Kadriorg park, about 2 km from the centre of Tallinn.
const KADRIORG = { lat: 59.4383, lng: 24.79 };
const TALLINN = { lat: 59.437, lng: 24.7536 };
const HELSINKI = { lat: 60.1699, lng: 24.9384 };
const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
// A day as the create form sends it, far enough ahead to be upcoming in any time zone.
const inTwoDays = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

function yearsAgo(years) {
  const date = new Date();
  date.setFullYear(date.getFullYear() - years);
  return date.toISOString().slice(0, 10);
}

const db = await PGlite.create();

async function run(sql, params) {
  return (await db.query(sql, params)).rows;
}

/** Runs fn as the given user, the way the Supabase API would after sign-in. */
async function as(user, fn) {
  const claims = JSON.stringify({ sub: users[user], role: 'authenticated' });
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [claims]);
  await db.exec('set role authenticated');
  try {
    return await fn();
  } finally {
    await db.exec('reset role');
    await db.query(`select set_config('request.jwt.claims', '', false)`);
  }
}

/** Runs fn as a signed-out visitor. */
async function asAnon(fn) {
  await db.exec('set role anon');
  try {
    return await fn();
  } finally {
    await db.exec('reset role');
  }
}

async function fails(promise, pattern) {
  await assert.rejects(promise, (error) => {
    assert.match(error.message, pattern);
    return true;
  });
}

function insertListing(fields = {}) {
  const listing = {
    category: 'table_tennis',
    title: 'Table tennis in Kadriorg',
    starts_at: tomorrow,
    city: 'tallinn',
    place_name: 'Kadriorg park',
    lat: KADRIORG.lat,
    lng: KADRIORG.lng,
    group_max: 3,
    ...fields,
  };
  const columns = Object.keys(listing);
  const placeholders = columns.map((_, index) => `$${index + 1}`);
  return run(
    `insert into public.listings (${columns.join(', ')}) values (${placeholders.join(', ')}) returning *`,
    Object.values(listing)
  );
}

/** Makes a meetup the way the create form does. */
function createListing(fields = {}) {
  const form = {
    category: 'board_games',
    skill_level: null,
    title: 'Board games and pizza',
    description: '  Bring a friend  ',
    day: inTwoDays,
    time: '18:30',
    city: 'tallinn',
    place_name: ' Telliskivi ',
    lat: 59.4405,
    lng: 24.7286,
    already_going: 2,
    group_max: 6,
    cost_type: 'split',
    cost_eur: 10,
    languages: '{et,en}',
    ...fields,
  };
  return run(
    `select public.create_listing($1, $2::smallint, $3, $4, $5::date, $6::time, $7, $8, $9, $10,
                                  $11::smallint, $12::smallint, $13, $14::numeric, $15::text[]) as id`,
    [
      form.category,
      form.skill_level,
      form.title,
      form.description,
      form.day,
      form.time,
      form.city,
      form.place_name,
      form.lat,
      form.lng,
      form.already_going,
      form.group_max,
      form.cost_type,
      form.cost_eur,
      form.languages,
    ]
  );
}

function feed(point = TALLINN, radiusKm = 25) {
  return run('select * from public.feed_listings($1, $2, $3)', [point.lat, point.lng, radiusKm]);
}

/** Turns on or off the approval that stands in for moderation until the moderation exists. */
function setAutoApprove(on) {
  return run(
    `create or replace function private.listings_auto_approve() returns boolean
       language sql stable set search_path = '' as $$ select ${on ? 'true' : 'false'} $$`
  );
}

const results = [];
async function test(name, fn) {
  try {
    await fn();
    results.push(true);
    console.log(`  ✓ ${name}`);
  } catch (error) {
    results.push(false);
    console.log(`  ✗ ${name}\n      ${error.message.split('\n').join('\n      ')}`);
  }
}

// --- Set up -------------------------------------------------------------------

await db.exec(SUPABASE_STAND_IN);
for (const file of readdirSync(migrationsDir).filter((name) => name.endsWith('.sql')).sort()) {
  try {
    const sql = readFileSync(path.join(migrationsDir, file), 'utf8');
    // PGlite has no pg_cron or pg_net; the stand-ins above take their place.
    await db.exec(sql.replace(/create extension if not exists (pg_cron|pg_net)[^;]*;/gi, ''));
    console.log(`applied ${file}`);
  } catch (error) {
    console.error(`✗ ${file}: ${error.message}`);
    process.exit(1);
  }
}
for (const [name, id] of Object.entries(users)) {
  await run('insert into auth.users (id, email) values ($1, $2)', [id, `${name}@example.test`]);
}

// --- Tests ----------------------------------------------------------------------

console.log('\nOnboarding and profiles');

await test('people under 18 cannot finish onboarding', () =>
  as('teen', () =>
    fails(run(`select public.complete_onboarding('Teen', $1::date)`, [yearsAgo(16)]), /must_be_adult/)
  )
);

await test('signed-out visitors cannot finish onboarding', () =>
  asAnon(() =>
    fails(run(`select public.complete_onboarding('Anon', $1::date)`, [yearsAgo(30)]), /permission denied/)
  )
);

await test('adults finish onboarding', async () => {
  for (const name of ['alice', 'bob', 'carol', 'dave', 'erin']) {
    const displayName = name[0].toUpperCase() + name.slice(1);
    await as(name, () =>
      run(`select public.complete_onboarding($1, $2::date, '{en,ru}', 'tallinn', 'en')`, [
        displayName,
        yearsAgo(30),
      ])
    );
  }
  const [{ count }] = await run('select count(*)::int as count from public.profiles');
  assert.equal(count, 5);
});

await test('people from a city that is not supported yet finish onboarding and keep it private', async () => {
  await as('frank', () =>
    run(`select public.complete_onboarding(' Frank ', $1::date, '{et}', null, 'et', '  Pärnu ')`, [
      yearsAgo(25),
    ])
  );
  const [frank] = await run(
    `select p.display_name, p.home_city, pp.requested_city
       from public.profiles p join public.profile_private pp on pp.user_id = p.id
      where p.id = $1`,
    [users.frank]
  );
  assert.deepEqual(frank, { display_name: 'Frank', home_city: null, requested_city: 'Pärnu' });
  const seenByBob = await as('bob', () =>
    run('select requested_city from public.profile_private where user_id = $1', [users.frank])
  );
  assert.equal(seenByBob.length, 0);
});

await test('a typed city is dropped when a city from the list is chosen', async () => {
  // Onboard Carol again, this time with both a city from the list and a typed one.
  await run('delete from public.profiles where id = $1', [users.carol]);
  await as('carol', () =>
    run(`select public.complete_onboarding('Carol', $1::date, '{en}', 'tallinn', 'en', 'Narva')`, [yearsAgo(30)])
  );
  const [carol] = await run('select requested_city from public.profile_private where user_id = $1', [users.carol]);
  assert.equal(carol.requested_city, null);
});

await test('hobbies are saved with the profile, each with an optional level', async () => {
  await as('grace', () =>
    run(`select public.complete_onboarding('Grace', $1::date, '{en}', 'tallinn', 'en', null, $2::jsonb)`, [
      yearsAgo(28),
      JSON.stringify([
        { category: 'tennis', skill_level: 2 },
        { category: 'chess', skill_level: 3 },
        { category: 'language_exchange' },
      ]),
    ])
  );
  const rows = await run(
    'select category, skill_level from public.user_interests where user_id = $1 order by category',
    [users.grace]
  );
  assert.deepEqual(rows, [
    { category: 'chess', skill_level: 3 },
    { category: 'language_exchange', skill_level: null },
    { category: 'tennis', skill_level: 2 },
  ]);
});

await test('a wrong list of hobbies stops onboarding and leaves nothing behind', async () => {
  const onboardHenry = (interests) =>
    as('henry', () =>
      run(`select public.complete_onboarding('Henry', $1::date, '{en}', 'tallinn', 'en', null, $2::jsonb)`, [
        yearsAgo(40),
        JSON.stringify(interests),
      ])
    );
  await fails(onboardHenry([{ category: 'skydiving' }]), /unknown_category/);
  await fails(onboardHenry([{ category: 'tennis' }, { category: 'tennis', skill_level: 1 }]), /duplicate_interest/);
  await fails(onboardHenry([{ category: 'tennis', skill_level: 4 }]), /skill_level/);
  // A hobby that has been switched off cannot be picked either.
  await run(`update public.categories set is_active = false where slug = 'football'`);
  try {
    await fails(onboardHenry([{ category: 'football' }]), /unknown_category/);
  } finally {
    await run(`update public.categories set is_active = true where slug = 'football'`);
  }
  assert.equal((await run('select id from public.profiles where id = $1', [users.henry])).length, 0);
  assert.equal((await run('select category from public.user_interests where user_id = $1', [users.henry])).length, 0);
});

await test('others see hobbies and their levels', async () => {
  const rows = await as('bob', () =>
    run('select category, skill_level from public.user_interests where user_id = $1', [users.grace])
  );
  assert.equal(rows.length, 3);
});

await test("users cannot add hobbies to someone else's profile", () =>
  as('bob', () =>
    fails(
      run(`insert into public.user_interests (user_id, category) values ($1, 'football')`, [users.grace]),
      /permission denied/
    )
  )
);

await test('people edit their profile and hobbies in one step', async () => {
  await as('grace', () =>
    run(`select public.update_profile(' Grace H. ', ' Tennis twice a week ', '{en,et}', 'tartu', null, $1::jsonb)`, [
      JSON.stringify([{ category: 'tennis', skill_level: 3 }, { category: 'running' }]),
    ])
  );
  const [grace] = await run('select display_name, bio, languages, home_city from public.profiles where id = $1', [
    users.grace,
  ]);
  assert.deepEqual(grace, {
    display_name: 'Grace H.',
    bio: 'Tennis twice a week',
    languages: ['en', 'et'],
    home_city: 'tartu',
  });
  // Chess and language exchange are gone, tennis has a new level, running is new.
  const interests = await run(
    'select category, skill_level from public.user_interests where user_id = $1 order by category',
    [users.grace]
  );
  assert.deepEqual(interests, [
    { category: 'running', skill_level: null },
    { category: 'tennis', skill_level: 3 },
  ]);
});

await test('a city that is not supported yet can be chosen in the profile', async () => {
  const save = (city, typedCity) =>
    as('grace', () =>
      run(`select public.update_profile('Grace H.', '', '{en}', $1, $2, '[]'::jsonb)`, [city, typedCity])
    );
  const cities = () =>
    run(
      `select p.home_city, pp.requested_city
         from public.profiles p join public.profile_private pp on pp.user_id = p.id
        where p.id = $1`,
      [users.grace]
    );
  await save(null, ' Narva ');
  assert.deepEqual((await cities())[0], { home_city: null, requested_city: 'Narva' });
  await save('tallinn', 'Narva');
  assert.deepEqual((await cities())[0], { home_city: 'tallinn', requested_city: null });
});

await test('a wrong list of hobbies leaves the profile as it was', async () => {
  await fails(
    as('grace', () =>
      run(`select public.update_profile('Changed', '', '{en}', 'tallinn', null, $1::jsonb)`, [
        JSON.stringify([{ category: 'skydiving' }]),
      ])
    ),
    /unknown_category/
  );
  const [grace] = await run('select display_name from public.profiles where id = $1', [users.grace]);
  assert.equal(grace.display_name, 'Grace H.');
});

await test('editing a profile changes only your own', async () => {
  await as('bob', () => run(`select public.update_profile('Bob', 'Hi', '{en,ru}', 'tallinn', null, '[]'::jsonb)`));
  const [bob] = await run('select bio from public.profiles where id = $1', [users.bob]);
  assert.equal(bob.bio, 'Hi');
  const [grace] = await run('select display_name, bio from public.profiles where id = $1', [users.grace]);
  assert.deepEqual(grace, { display_name: 'Grace H.', bio: '' });
});

await test('signed-out visitors cannot edit profiles', () =>
  asAnon(() => fails(run(`select public.update_profile('Anon')`), /permission denied/))
);

// Done by hand in the dashboard in real life.
await run('insert into public.admins (user_id) values ($1)', [users.dave]);
await run(`insert into public.user_bans (user_id, reason) values ($1, 'Spam')`, [users.erin]);

await test('a birth date cannot be changed after onboarding', () =>
  as('alice', () => fails(run(`update public.profile_private set birth_date = '2015-01-01'`), /permission denied/))
);

await test("nobody sees someone else's birth date", async () => {
  const rows = await as('bob', () => run('select user_id from public.profile_private'));
  assert.deepEqual(
    rows.map((row) => row.user_id),
    [users.bob]
  );
});

await test("users cannot edit someone else's profile", async () => {
  await as('bob', () => run(`update public.profiles set display_name = 'Hacked' where id = $1`, [users.alice]));
  const [alice] = await run('select display_name from public.profiles where id = $1', [users.alice]);
  assert.equal(alice.display_name, 'Alice');
});

await test('users cannot make themselves admins', () =>
  as('bob', () => fails(run('insert into public.admins (user_id) values ($1)', [users.bob]), /permission denied/))
);

console.log('\nListings and the feed');

// These tests check moderation as it works once it exists. The approval that stands in for it
// until then is switched off here and has tests of its own at the end.
await setAutoApprove(false);

let listing;

await test('a new listing waits for moderation and is hidden from others', async () => {
  [listing] = await as('alice', () => insertListing());
  assert.equal(listing.moderation_status, 'pending');
  const seenByBob = await as('bob', () => run('select id from public.listings where id = $1', [listing.id]));
  assert.equal(seenByBob.length, 0);
});

await test('authors cannot approve their own listing', () =>
  as('alice', () =>
    fails(
      run(`update public.listings set moderation_status = 'approved' where id = $1`, [listing.id]),
      /permission denied/
    )
  )
);

await test('only admins moderate', () =>
  as('bob', () =>
    fails(run(`select public.admin_moderate_listing($1, 'approved')`, [listing.id]), /not_admin/)
  )
);

await test('banned users cannot create listings', () =>
  as('erin', () => fails(insertListing(), /row-level security/))
);

await test("the create form sets the time in the meetup's city, who it is for and who comes along", async () => {
  const [{ id }] = await as('alice', () => createListing({ skill_level: 1 }));
  const [row] = await run(
    `select starts_at = ($2::date + time '18:30') at time zone 'Europe/Tallinn' as local_time,
            time_tbd, skill_level, already_going, group_max, description, place_name, moderation_status
       from public.listings where id = $1`,
    [id, inTwoDays]
  );
  assert.deepEqual(row, {
    local_time: true,
    time_tbd: false,
    skill_level: 1,
    already_going: 2,
    group_max: 6,
    description: 'Bring a friend',
    place_name: 'Telliskivi',
    moderation_status: 'pending',
  });
});

await test('a meetup whose time is agreed in the chat stays upcoming the whole day', async () => {
  const [{ id }] = await as('alice', () => createListing({ time: null }));
  const [row] = await run(
    `select time_tbd, starts_at = ($2::date + time '23:59') at time zone 'Europe/Tallinn' as end_of_day
       from public.listings where id = $1`,
    [id, inTwoDays]
  );
  assert.deepEqual(row, { time_tbd: true, end_of_day: true });
});

await test('a meetup needs at least one free spot', () =>
  as('alice', () => fails(createListing({ already_going: 4, group_max: 4 }), /no_free_spots/))
);

await test('a meetup is made only in a city from the list', () =>
  as('alice', () => fails(createListing({ city: 'paris' }), /unknown_city/))
);

await test('a meetup is for a level from 1 to 3 or for any level', () =>
  as('alice', () => fails(createListing({ skill_level: 4 }), /listings_skill_level_check/))
);

await test('banned users cannot make meetups with the form either', () =>
  as('erin', () => fails(createListing(), /row-level security/))
);

await test('an approved listing shows up in the feed of people nearby', async () => {
  await as('dave', () => run(`select public.admin_moderate_listing($1, 'approved')`, [listing.id]));
  const rows = await as('bob', () => feed());
  assert.deepEqual(
    rows.map((row) => row.id),
    [listing.id]
  );
  assert.equal(rows[0].spots_left, 2);
  assert.ok(rows[0].distance_km > 1.5 && rows[0].distance_km < 2.5, `distance ${rows[0].distance_km}`);
});

await test('authors do not get their own listings in the feed', async () => {
  assert.equal((await as('alice', () => feed())).length, 0);
});

await test('listings in another city are not in the feed', async () => {
  assert.equal((await as('bob', () => feed(HELSINKI))).length, 0);
});

await test('editing a listing sends it back to moderation', async () => {
  await as('alice', () =>
    run(`update public.listings set title = 'Table tennis by the sea' where id = $1`, [listing.id])
  );
  const [row] = await run('select moderation_status from public.listings where id = $1', [listing.id]);
  assert.equal(row.moderation_status, 'pending');
  await as('dave', () => run(`select public.admin_moderate_listing($1, 'approved')`, [listing.id]));
});

console.log('\nApplications and chats');

let bobApplication;
let chatId;

await test('authors cannot apply to their own listing', () =>
  as('alice', () =>
    fails(run('insert into public.applications (listing_id) values ($1)', [listing.id]), /row-level security/)
  )
);

await test('a right swipe sends an application that the author sees', async () => {
  await as('bob', () => run(`select public.swipe_listing($1, 'right', 'Hi! I play twice a week')`, [listing.id]));
  const rows = await as('alice', () =>
    run('select id, note, status from public.applications where listing_id = $1', [listing.id])
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, 'pending');
  assert.equal(rows[0].note, 'Hi! I play twice a week');
  bobApplication = rows[0].id;
});

await test('other people do not see the application', async () => {
  assert.equal((await as('carol', () => run('select id from public.applications'))).length, 0);
});

await test('a swiped listing leaves the feed', async () => {
  assert.equal((await as('bob', () => feed())).length, 0);
});

await test('only the author accepts applicants', () =>
  as('carol', () => fails(run('select public.accept_application($1)', [bobApplication]), /not_listing_author/))
);

await test('accepting an applicant opens a chat for both', async () => {
  await as('alice', () => run('select public.accept_application($1)', [bobApplication]));
  const [chat] = await as('bob', () => run('select id from public.chats where listing_id = $1', [listing.id]));
  chatId = chat.id;
  const members = await as('bob', () =>
    run('select user_id, role from public.chat_members where chat_id = $1 order by role', [chatId])
  );
  assert.deepEqual(members, [
    { user_id: users.alice, role: 'author' },
    { user_id: users.bob, role: 'member' },
  ]);
  const [row] = await run('select accepted_count from public.listings where id = $1', [listing.id]);
  assert.equal(row.accepted_count, 1);
});

await test('a full listing takes nobody else', async () => {
  const [chess] = await as('alice', () =>
    insertListing({ category: 'chess', title: 'Chess in the old town', group_max: 2 })
  );
  await as('dave', () => run(`select public.admin_moderate_listing($1, 'approved')`, [chess.id]));
  await as('bob', () => run(`select public.swipe_listing($1, 'right')`, [chess.id]));
  await as('carol', () => run(`select public.swipe_listing($1, 'right')`, [chess.id]));
  const applications = await as('alice', () =>
    run('select id, applicant_id from public.applications where listing_id = $1', [chess.id])
  );
  const byApplicant = Object.fromEntries(applications.map((row) => [row.applicant_id, row.id]));
  await as('alice', () => run('select public.accept_application($1)', [byApplicant[users.bob]]));
  await as('alice', () =>
    fails(run('select public.accept_application($1)', [byApplicant[users.carol]]), /listing_full/)
  );
});

await test('friends the author brings along take spots too', async () => {
  const [{ id }] = await as('alice', () =>
    createListing({ title: 'Board games with friends', already_going: 3, group_max: 4 })
  );
  await as('dave', () => run(`select public.admin_moderate_listing($1, 'approved')`, [id]));
  const offered = (await as('bob', () => feed())).find((row) => row.id === id);
  assert.equal(offered?.spots_left, 1);
  await as('bob', () => run(`select public.swipe_listing($1, 'right')`, [id]));
  await as('carol', () => run(`select public.swipe_listing($1, 'right')`, [id]));
  const applications = await as('alice', () =>
    run('select id, applicant_id from public.applications where listing_id = $1', [id])
  );
  const byApplicant = Object.fromEntries(applications.map((row) => [row.applicant_id, row.id]));
  await as('alice', () => run('select public.accept_application($1)', [byApplicant[users.bob]]));
  await as('alice', () =>
    fails(run('select public.accept_application($1)', [byApplicant[users.carol]]), /listing_full/)
  );
});

let bobMessage;

await test('chat members talk to each other', async () => {
  [{ id: bobMessage }] = await as('bob', () =>
    run(`insert into public.messages (chat_id, body) values ($1, 'See you at six!') returning id`, [chatId])
  );
  const rows = await as('alice', () => run('select body from public.messages where chat_id = $1', [chatId]));
  assert.deepEqual(
    rows.map((row) => row.body),
    ['See you at six!']
  );
});

await test('people outside a chat neither read nor write in it', async () => {
  assert.equal(
    (await as('carol', () => run('select id from public.messages where chat_id = $1', [chatId]))).length,
    0
  );
  await as('carol', () =>
    fails(
      run(`insert into public.messages (chat_id, body) values ($1, 'Hello?')`, [chatId]),
      /row-level security/
    )
  );
});

await test('unread counts cover messages from others since the last read', async () => {
  // Unread messages in this listing's chat, or null for someone outside it.
  const unread = async (user) => {
    const rows = await as(user, () => run('select listing_id, unread from public.chat_unread_counts()'));
    return rows.find((row) => row.listing_id === listing.id)?.unread ?? null;
  };
  assert.equal(await unread('alice'), 1);
  assert.equal(await unread('bob'), 0);
  await as('alice', () =>
    run('update public.chat_members set last_read_at = now() where chat_id = $1 and user_id = $2', [
      chatId,
      users.alice,
    ])
  );
  assert.equal(await unread('alice'), 0);
  assert.equal(await unread('carol'), null);
});

await test('members cannot mark a chat as read for someone else', async () => {
  await as('alice', () =>
    run(`update public.chat_members set last_read_at = 'infinity' where chat_id = $1 and user_id = $2`, [
      chatId,
      users.bob,
    ])
  );
  const [row] = await run('select last_read_at from public.chat_members where chat_id = $1 and user_id = $2', [
    chatId,
    users.bob,
  ]);
  assert.equal(row.last_read_at, null);
});

await test('a hidden message stays visible only to its sender', async () => {
  await as('dave', () => run(`select public.admin_hide_message($1, 'Rude')`, [bobMessage]));
  assert.equal(
    (await as('alice', () => run('select id from public.messages where id = $1', [bobMessage]))).length,
    0
  );
  const [own] = await as('bob', () => run('select hidden_reason from public.messages where id = $1', [bobMessage]));
  assert.equal(own.hidden_reason, 'Rude');
});

await test('withdrawing frees the spot and leaves the chat', async () => {
  await as('bob', () => run('select public.withdraw_application($1)', [bobApplication]));
  const [row] = await run('select accepted_count from public.listings where id = $1', [listing.id]);
  assert.equal(row.accepted_count, 0);
  const members = await run('select user_id from public.chat_members where chat_id = $1', [chatId]);
  assert.deepEqual(
    members.map((member) => member.user_id),
    [users.alice]
  );
});

console.log('\nSafety');

await test("a block hides the other person's meetups but not their profile", async () => {
  const seen = async () =>
    (await as('carol', () => run('select id from public.listings where id = $1', [listing.id]))).length;
  assert.equal(await seen(), 1);
  await as('alice', () => run('insert into public.blocks (blocked_id) values ($1)', [users.carol]));
  assert.equal(await seen(), 0);
  assert.equal(
    (await as('carol', () => run('select id from public.profiles where id = $1', [users.alice]))).length,
    1
  );
  assert.equal(
    (await as('alice', () => run('select id from public.profiles where id = $1', [users.carol]))).length,
    1
  );
});

await test('a report is seen only by the reporter and admins', async () => {
  await as('bob', () =>
    run(`insert into public.reports (target_listing_id, reason, details) values ($1, 'spam', 'Ads')`, [listing.id])
  );
  const [own] = await as('bob', () => run('select target_user_id, target_snapshot from public.reports'));
  assert.equal(own.target_user_id, users.alice);
  assert.equal(own.target_snapshot.type, 'listing');
  assert.equal((await as('alice', () => run('select id from public.reports'))).length, 0);
  assert.equal((await as('dave', () => run('select id from public.reports'))).length, 1);
});

await test('only admins resolve reports', async () => {
  await as('bob', () => run(`update public.reports set status = 'resolved'`));
  assert.equal((await run('select status from public.reports'))[0].status, 'open');
  await as('dave', () => run(`update public.reports set status = 'resolved', resolution_note = 'Removed'`));
  const [report] = await run('select status, resolved_by from public.reports');
  assert.equal(report.status, 'resolved');
  assert.equal(report.resolved_by, users.dave);
});

await test('beacons are private', async () => {
  await as('bob', () => run(`insert into public.beacons (category, city) values ('board_games', 'tallinn')`));
  assert.equal((await as('bob', () => run('select id from public.beacons'))).length, 1);
  assert.equal((await as('carol', () => run('select id from public.beacons'))).length, 0);
});

await test('a phone token moves to whoever signs in on that phone', async () => {
  await as('bob', () => run(`select public.register_push_token('ExponentPushToken[test]', 'android')`));
  await as('carol', () => run(`select public.register_push_token('ExponentPushToken[test]', 'android')`));
  assert.equal((await as('bob', () => run('select token from public.push_tokens'))).length, 0);
  assert.equal((await as('carol', () => run('select token from public.push_tokens'))).length, 1);
});

await test('signed-out visitors see only categories and cities', () =>
  asAnon(async () => {
    assert.equal((await run('select slug from public.categories')).length, 12);
    assert.equal((await run('select slug from public.cities')).length, 5);
    await fails(run('select id from public.profiles'), /permission denied/);
    await fails(run('select id from public.listings'), /permission denied/);
  })
);

console.log('\nProfile photos');

const photo = (user, file = 'photo.jpg') => `${users[user]}/${file}`;
const addPhoto = (name) => run(`insert into storage.objects (bucket_id, name) values ('avatars', $1)`, [name]);

await test('people add photos only to their own folder', async () => {
  await as('alice', () => addPhoto(photo('alice')));
  await as('bob', () => fails(addPhoto(photo('alice', 'fake.jpg')), /row-level security/));
});

await test('photos go straight into the folder, not into a folder inside it', () =>
  as('alice', () => fails(addPhoto(photo('alice', 'nested/photo.jpg')), /row-level security/))
);

await test('banned users cannot add photos', () =>
  as('erin', () => fails(addPhoto(photo('erin')), /row-level security/))
);

await test('signed-in people see photos, across a block too', async () => {
  const seen = async (user) =>
    (await as(user, () => run(`select name from storage.objects where bucket_id = 'avatars'`))).map((row) => row.name);
  assert.deepEqual(await seen('bob'), [photo('alice')]);
  // Alice blocked Carol in the safety tests above.
  assert.deepEqual(await seen('carol'), [photo('alice')]);
  assert.equal((await asAnon(() => run('select name from storage.objects'))).length, 0);
});

await test('a profile can only point at a photo in its own folder', async () => {
  await as('bob', () =>
    fails(
      run('update public.profiles set avatar_path = $1 where id = $2', [photo('alice'), users.bob]),
      /profiles_avatar_in_own_folder/
    )
  );
  await as('alice', () =>
    run('update public.profiles set avatar_path = $1 where id = $2', [photo('alice'), users.alice])
  );
  const [alice] = await run('select avatar_path from public.profiles where id = $1', [users.alice]);
  assert.equal(alice.avatar_path, photo('alice'));
});

await test('people remove only their own photos', async () => {
  const left = async () => (await run('select name from storage.objects where name = $1', [photo('alice')])).length;
  await as('bob', () => run('delete from storage.objects where name = $1', [photo('alice')]));
  assert.equal(await left(), 1);
  await as('alice', () => run('delete from storage.objects where name = $1', [photo('alice')]));
  assert.equal(await left(), 0);
});

console.log('\nServer');

await test('the server role reads and changes everything, including server-owned columns', async () => {
  await db.exec('set role service_role');
  try {
    assert.equal((await run('select count(*)::int as count from public.profiles'))[0].count, 7);
    await run(`update public.listings set moderation_status = 'rejected' where id = $1`, [listing.id]);
    await run('select private.is_admin()');
  } finally {
    await db.exec('reset role');
  }
});

await test('the API schema holds only the security definer functions the app calls', async () => {
  // Helpers used by the access rules live in the private schema, which the Data API does not expose.
  const rows = await run(`
    select p.proname
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prosecdef and p.prorettype <> 'trigger'::regtype
     order by p.proname`);
  assert.deepEqual(
    rows.map((row) => row.proname),
    [
      'accept_application',
      'admin_ban_user',
      'admin_hide_message',
      'admin_moderate_listing',
      'admin_unban_user',
      'blocked_in_group',
      'cancel_listing',
      'complete_onboarding',
      'decline_application',
      'delete_account',
      'register_push_token',
      'withdraw_application',
    ]
  );
});

console.log('\nUntil moderation exists');

let unmoderated;

await test('a new meetup is approved right away and others see it', async () => {
  await setAutoApprove(true);
  [{ id: unmoderated }] = await as('alice', () => createListing({ title: 'Chess in the park' }));
  const seenByBob = await as('bob', () =>
    run('select moderation_status from public.listings where id = $1', [unmoderated])
  );
  assert.deepEqual(seenByBob, [{ moderation_status: 'approved' }]);
});

await test('editing a meetup keeps it approved', async () => {
  await as('alice', () => run(`update public.listings set title = 'Chess by the sea' where id = $1`, [unmoderated]));
  const [row] = await run('select moderation_status from public.listings where id = $1', [unmoderated]);
  assert.equal(row.moderation_status, 'approved');
});

console.log('\nWhen meetups end');

/** Alice's meetup with Bob invited, so it has a chat, and Grace still waiting for an answer. */
async function meetupWithChat(title) {
  const [meetup] = await as('alice', () => insertListing({ title }));
  await as('dave', () => run(`select public.admin_moderate_listing($1, 'approved')`, [meetup.id]));
  await as('bob', () => run(`select public.swipe_listing($1, 'right')`, [meetup.id]));
  await as('grace', () => run(`select public.swipe_listing($1, 'right')`, [meetup.id]));
  const [{ id: request }] = await as('alice', () =>
    run('select id from public.applications where listing_id = $1 and applicant_id = $2', [meetup.id, users.bob])
  );
  await as('alice', () => run('select public.accept_application($1)', [request]));
  const [{ id: chat }] = await run('select id from public.chats where listing_id = $1', [meetup.id]);
  return { id: meetup.id, chat };
}

/** Sets a meetup for another moment, the way only the server can; the database works out the rest. */
const moveTo = (id, startsAt) => run('update public.listings set starts_at = $2 where id = $1', [id, startsAt]);
const daysAgo = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
const say = (user, chat, body) =>
  as(user, () => run('insert into public.messages (chat_id, body) values ($1, $2)', [chat, body]));

let ended;
let cancelled;

await test("a chat closes three days after the meetup's day and the meetup goes a month later", async () => {
  // Friday 24 October 2031 at 18:00 in Tallinn, two days before summer time ends there.
  const [{ id }] = await as('alice', () => insertListing({ title: 'Bowling', starts_at: '2031-10-24T15:00:00Z' }));
  const local = (column) => `to_char(${column} at time zone 'Europe/Tallinn', 'YYYY-MM-DD HH24:MI')`;
  const [row] = await run(
    `select ${local('chat_closes_at')} as closes, ${local('expires_at')} as expires from public.listings where id = $1`,
    [id]
  );
  assert.deepEqual(row, { closes: '2031-10-28 00:00', expires: '2031-11-28 00:00' });
});

await test('clients change neither those times nor the status', async () => {
  const [{ id }] = await as('alice', () => insertListing({ title: 'Darts' }));
  await as('alice', () =>
    fails(run(`update public.listings set chat_closes_at = 'infinity' where id = $1`, [id]), /permission denied/)
  );
  await as('alice', () =>
    fails(run(`update public.listings set status = 'cancelled' where id = $1`, [id]), /permission denied/)
  );
});

await test('members write until the chat closes, then only read', async () => {
  ended = await meetupWithChat('Escape room');
  await moveTo(ended.id, daysAgo(1));
  await say('bob', ended.chat, 'Thanks, that was fun!');
  await moveTo(ended.id, daysAgo(5));
  await fails(say('alice', ended.chat, 'Again next week?'), /row-level security/);
  const messages = await as('bob', () => run('select body from public.messages where chat_id = $1', [ended.chat]));
  assert.deepEqual(messages, [{ body: 'Thanks, that was fun!' }]);
});

await test('a cancelled meetup leaves the feed and its chat stays open for three more days', async () => {
  cancelled = await meetupWithChat('Karaoke');
  const inFeed = async () => (await as('dave', () => feed())).some((item) => item.id === cancelled.id);
  assert.equal(await inFeed(), true);
  const [{ cancel_listing: result }] = await as('alice', () => run('select public.cancel_listing($1)', [cancelled.id]));
  assert.equal(result, 'cancelled');
  const [row] = await run(
    `select status, cancelled_at is not null as dated,
            chat_closes_at between now() + interval '3 days' and now() + interval '4 days' as closes_in_time
       from public.listings where id = $1`,
    [cancelled.id]
  );
  assert.deepEqual(row, { status: 'cancelled', dated: true, closes_in_time: true });
  assert.equal(await inFeed(), false);
  await say('bob', cancelled.chat, 'Shame! Maybe next time');
});

await test('nobody joins a cancelled meetup any more', async () => {
  const [{ id: request }] = await as('alice', () =>
    run('select id from public.applications where listing_id = $1 and applicant_id = $2', [cancelled.id, users.grace])
  );
  await as('alice', () => fails(run('select public.accept_application($1)', [request]), /listing_closed/));
});

await test('only the organizer cancels, once and before the meetup starts', async () => {
  await as('bob', () => fails(run('select public.cancel_listing($1)', [cancelled.id]), /not_listing_author/));
  await as('alice', () => fails(run('select public.cancel_listing($1)', [cancelled.id]), /listing_closed/));
  await as('alice', () => fails(run('select public.cancel_listing($1)', [ended.id]), /listing_closed/));
});

await test('a meetup nobody has asked to join is deleted instead', async () => {
  const [{ id }] = await as('alice', () => insertListing({ title: 'Sauna evening' }));
  const [{ cancel_listing: result }] = await as('alice', () => run('select public.cancel_listing($1)', [id]));
  assert.equal(result, 'deleted');
  assert.equal((await run('select id from public.listings where id = $1', [id])).length, 0);
});

await test("a cancelled meetup's chat closes three days after the day it was cancelled", async () => {
  await run(`update public.listings set cancelled_at = now() - interval '5 days' where id = $1`, [cancelled.id]);
  await fails(say('bob', cancelled.chat, 'Anyone still here?'), /row-level security/);
});

await test('every hour, meetups whose chat closed a month ago go with their chats', async () => {
  const [job] = await run(`select schedule, command from cron.job where jobname = 'delete-expired-meetups'`);
  assert.deepEqual(job, { schedule: '0 * * * *', command: 'select private.delete_expired_listings()' });
  await moveTo(ended.id, daysAgo(40));
  const [{ delete_expired_listings: deleted }] = await run(job.command);
  assert.equal(deleted, 1);
  assert.equal((await run('select id from public.listings where id = $1', [ended.id])).length, 0);
  assert.equal((await run('select id from public.chats where id = $1', [ended.chat])).length, 0);
  assert.equal((await run('select id from public.listings where id = $1', [cancelled.id])).length, 1);
});

await test('people cannot delete expired meetups themselves', () =>
  as('alice', () => fails(run('select private.delete_expired_listings()'), /permission denied/))
);

console.log('\nDeleting an account');

let farewell;
let farewellChat;

await test('signed-out visitors cannot delete an account', () =>
  asAnon(() => fails(run('select public.delete_account()'), /permission denied/))
);

await test('an account stays while its photos are left', async () => {
  for (const name of ['ivy', 'jack']) {
    const displayName = name[0].toUpperCase() + name.slice(1);
    await as(name, () =>
      run(`select public.complete_onboarding($1, $2::date, '{en}', 'tallinn', 'en')`, [displayName, yearsAgo(30)])
    );
  }
  // Ivy's meetup with Jack accepted into it, so it has a chat.
  [farewell] = await as('ivy', () => insertListing({ title: 'Farewell table tennis' }));
  await as('dave', () => run(`select public.admin_moderate_listing($1, 'approved')`, [farewell.id]));
  await as('jack', () => run(`select public.swipe_listing($1, 'right')`, [farewell.id]));
  const [{ id: application }] = await as('ivy', () =>
    run('select id from public.applications where listing_id = $1', [farewell.id])
  );
  await as('ivy', () => run('select public.accept_application($1)', [application]));
  [{ id: farewellChat }] = await run('select id from public.chats where listing_id = $1', [farewell.id]);
  const [{ id: message }] = await as('jack', () =>
    run(`insert into public.messages (chat_id, body) values ($1, 'Bye, losers') returning id`, [farewellChat])
  );
  await as('ivy', () =>
    run(`insert into public.reports (target_message_id, reason) values ($1, 'harassment')`, [message])
  );

  await as('jack', () => addPhoto(photo('jack')));
  await as('jack', () => fails(run('select public.delete_account()'), /photos_left/));
  assert.equal((await run('select id from public.profiles where id = $1', [users.jack])).length, 1);
  await as('jack', () => run('delete from storage.objects where name = $1', [photo('jack')]));
});

await test('people delete their own account and nobody else', async () => {
  await as('jack', () => run('select public.delete_account()'));
  assert.equal((await run('select id from auth.users where id = $1', [users.jack])).length, 0);
  assert.equal((await run('select id from public.profiles where id = $1', [users.jack])).length, 0);
  assert.equal((await run('select id from public.profiles where id = $1', [users.ivy])).length, 1);
});

await test('a deleted account frees its spot and leaves the chat', async () => {
  const [listing] = await run('select accepted_count from public.listings where id = $1', [farewell.id]);
  assert.equal(listing.accepted_count, 0);
  const members = await run('select user_id from public.chat_members where chat_id = $1', [farewellChat]);
  assert.deepEqual(
    members.map((row) => row.user_id),
    [users.ivy]
  );
});

await test("a deleted account's messages stay in the chat without a sender and count as unread", async () => {
  const messages = await as('ivy', () =>
    run('select sender_id, body from public.messages where chat_id = $1', [farewellChat])
  );
  assert.deepEqual(messages, [{ sender_id: null, body: 'Bye, losers' }]);
  const counts = await as('ivy', () => run('select listing_id, unread from public.chat_unread_counts()'));
  assert.equal(counts.find((row) => row.listing_id === farewell.id)?.unread, 1);
});

await test('reports keep their copy of what a deleted account wrote', async () => {
  const [report] = await run(
    `select target_user_id, target_snapshot ->> 'body' as body from public.reports where reporter_id = $1`,
    [users.ivy]
  );
  assert.deepEqual(report, { target_user_id: null, body: 'Bye, losers' });
});

await test("an organizer's deleted account takes along the meetups nobody else is in", async () => {
  // Jack, the only one in Ivy's meetup, deleted his account above.
  await as('ivy', () => run('select public.delete_account()'));
  assert.equal((await run('select id from public.listings where id = $1', [farewell.id])).length, 0);
  assert.equal((await run('select id from public.chats where id = $1', [farewellChat])).length, 0);
});

await test("an organizer's deleted account cancels the meetups others are in and keeps their chats", async () => {
  await as('liam', () =>
    run(`select public.complete_onboarding('Liam', $1::date, '{en}', 'tallinn', 'en')`, [yearsAgo(30)])
  );
  const [meetup] = await as('liam', () => insertListing({ title: 'Last ping-pong' }));
  await as('dave', () => run(`select public.admin_moderate_listing($1, 'approved')`, [meetup.id]));
  await as('bob', () => run(`select public.swipe_listing($1, 'right')`, [meetup.id]));
  const [{ id: request }] = await as('liam', () =>
    run('select id from public.applications where listing_id = $1', [meetup.id])
  );
  await as('liam', () => run('select public.accept_application($1)', [request]));
  const [{ id: chat }] = await run('select id from public.chats where listing_id = $1', [meetup.id]);
  await say('liam', chat, 'Sorry, I have to move away');

  await as('liam', () => run('select public.delete_account()'));
  const [row] = await as('bob', () => run('select author_id, status from public.listings where id = $1', [meetup.id]));
  assert.deepEqual(row, { author_id: null, status: 'cancelled' });
  const messages = await as('bob', () =>
    run('select sender_id, body from public.messages where chat_id = $1', [chat])
  );
  assert.deepEqual(messages, [{ sender_id: null, body: 'Sorry, I have to move away' }]);
  await say('bob', chat, 'Good luck!');
});

console.log('\nBanned addresses');

const rememberedFor = (email) =>
  run('select user_id from private.banned_emails where email_hash = private.email_hash($1)', [email]);

await test('a ban remembers the address and an unban forgets it', async () => {
  // Erin was banned straight in the table, the way the dashboard does it.
  assert.deepEqual(await rememberedFor('erin@example.test'), [{ user_id: users.erin }]);
  await as('kate', () =>
    run(`select public.complete_onboarding('Kate', $1::date, '{en}', 'tallinn', 'en')`, [yearsAgo(30)])
  );
  await as('dave', () => run(`select public.admin_ban_user($1, 'Spam')`, [users.kate]));
  assert.deepEqual(await rememberedFor('kate@example.test'), [{ user_id: users.kate }]);
  await as('dave', () => run('select public.admin_unban_user($1)', [users.kate]));
  assert.deepEqual(await rememberedFor('kate@example.test'), []);
});

await test('a banned address stays remembered after its account is deleted', async () => {
  await as('dave', () => run(`select public.admin_ban_user($1, 'Spam')`, [users.kate]));
  await as('kate', () => run('select public.delete_account()'));
  assert.deepEqual(await rememberedFor('kate@example.test'), [{ user_id: null }]);
});

await test('a banned address cannot start a new profile, under an alias either', async () => {
  const onboard = () =>
    as('kate2', () =>
      run(`select public.complete_onboarding('Kate', $1::date, '{en}', 'tallinn', 'en')`, [yearsAgo(30)])
    );
  for (const email of ['kate@example.test', 'Kate+again@Example.test']) {
    await run('update auth.users set email = $2 where id = $1', [users.kate2, email]);
    await fails(onboard(), /email_banned/);
  }
  await run('update auth.users set email = $2 where id = $1', [users.kate2, 'kate.new@example.test']);
  await onboard();
});

await test('Gmail addresses match without dots, other addresses keep them', async () => {
  const [row] = await run(`
    select private.email_hash('J.Doe+spam@GoogleMail.com') = private.email_hash('jdoe@gmail.com') as gmail,
           private.email_hash('j.doe@example.test') = private.email_hash('jdoe@example.test') as other`);
  assert.deepEqual(row, { gmail: true, other: false });
});

await test('people cannot read banned addresses', () =>
  as('alice', () => fails(run('select email_hash from private.banned_emails'), /permission denied/))
);

console.log('\nBlocks');

/** A meetup the organizer creates, with the given people asking to join with a note and the accepted ones. */
async function meetupOf(organizer, title, notes, accepted = []) {
  const [meetup] = await as(organizer, () => insertListing({ title, group_max: 4 }));
  await as('dave', () => run(`select public.admin_moderate_listing($1, 'approved')`, [meetup.id]));
  for (const [user, note] of Object.entries(notes)) {
    await as(user, () => run(`select public.swipe_listing($1, 'right', $2)`, [meetup.id, note]));
  }
  for (const user of accepted) {
    const [{ id: request }] = await as(organizer, () =>
      run('select id from public.applications where listing_id = $1 and applicant_id = $2', [meetup.id, users[user]])
    );
    await as(organizer, () => run('select public.accept_application($1)', [request]));
  }
  const [chat] = await run('select id from public.chats where listing_id = $1', [meetup.id]);
  return { id: meetup.id, chat: chat?.id };
}

const requestStatus = async (meetup, user) =>
  (
    await run('select status from public.applications where listing_id = $1 and applicant_id = $2', [
      meetup.id,
      users[user],
    ])
  )[0].status;
const inChat = async (meetup, user) =>
  (await run('select 1 from public.chat_members where chat_id = $1 and user_id = $2', [meetup.chat, users[user]]))
    .length === 1;
const spotsTaken = async (meetup) =>
  (await run('select accepted_count from public.listings where id = $1', [meetup.id]))[0].accepted_count;
const sees = async (user, meetup) =>
  (await as(user, () => run('select id from public.listings where id = $1', [meetup.id]))).length === 1;
const requestsWith = async (user, other) =>
  (await as(user, () => run('select public.requests_with($1) as has', [users[other]])))[0].has;

let miaGoing; // Mia's upcoming meetup with Noah and Olive invited
let miaWaiting; // Mia's upcoming meetup where Noah waits for an answer
let miaPast; // Mia's past meetup with Noah and Olive in it
let noahGoing; // Noah's upcoming meetup with Mia invited
let noahWaiting; // Noah's upcoming meetup where Mia waits for an answer
let noahPast; // Noah's past meetup with Mia in it
let oliveGoing; // Olive's upcoming meetup with Noah invited

await test("people meet in each other's meetups before a block", async () => {
  for (const name of ['mia', 'noah', 'olive']) {
    const displayName = name[0].toUpperCase() + name.slice(1);
    await as(name, () =>
      run(`select public.complete_onboarding($1, $2::date, '{en}', 'tallinn', 'en')`, [displayName, yearsAgo(30)])
    );
  }
  miaGoing = await meetupOf('mia', 'Padel on Saturday', { noah: 'Can I bring a racket?', olive: '' }, ['noah', 'olive']);
  miaWaiting = await meetupOf('mia', 'Chess at the library', { noah: 'You will lose anyway' });
  miaPast = await meetupOf('mia', 'Bowling last week', { noah: 'See you there', olive: '' }, ['noah', 'olive']);
  noahGoing = await meetupOf('noah', 'Climbing at the gym', { mia: 'Count me in' }, ['mia']);
  noahWaiting = await meetupOf('noah', 'Karaoke night', { mia: '' });
  noahPast = await meetupOf('noah', 'Ping pong yesterday', { mia: '' }, ['mia']);
  oliveGoing = await meetupOf('olive', 'Board games at Olive', { noah: 'Hi from Noah' }, ['noah']);
  await moveTo(miaPast.id, daysAgo(1));
  await moveTo(noahPast.id, daysAgo(1));
  assert.equal(await requestsWith('mia', 'noah'), true);
  assert.equal(await requestsWith('noah', 'mia'), true);
});

await test('a block cancels the requests between the two for upcoming meetups', async () => {
  await as('mia', () => run('insert into public.blocks (blocked_id) values ($1)', [users.noah]));
  // Noah's requests to Mia's upcoming meetups are declined, and his spot frees up.
  assert.equal(await requestStatus(miaGoing, 'noah'), 'declined');
  assert.equal(await requestStatus(miaWaiting, 'noah'), 'declined');
  assert.equal(await spotsTaken(miaGoing), 1);
  assert.equal(await inChat(miaGoing, 'noah'), false);
  assert.equal(await inChat(miaGoing, 'olive'), true);
  // Mia's own requests to Noah's upcoming meetups are withdrawn.
  assert.equal(await requestStatus(noahGoing, 'mia'), 'withdrawn');
  assert.equal(await requestStatus(noahWaiting, 'mia'), 'withdrawn');
  assert.equal(await spotsTaken(noahGoing), 0);
  assert.equal(await inChat(noahGoing, 'mia'), false);
  // Past meetups and other people's meetups stay as they were.
  assert.equal(await requestStatus(miaPast, 'noah'), 'accepted');
  assert.equal(await requestStatus(noahPast, 'mia'), 'accepted');
  assert.equal(await inChat(miaPast, 'noah'), true);
  assert.equal(await inChat(noahPast, 'mia'), true);
  assert.equal(await requestStatus(oliveGoing, 'noah'), 'accepted');
  // Only requests for upcoming meetups count, and none are left.
  assert.equal(await requestsWith('mia', 'noah'), false);
  assert.equal(await requestsWith('noah', 'mia'), false);
});

await test("people still see each other's profile, hobbies and photo across a block", async () => {
  await as('noah', () => run(`insert into public.user_interests (category, skill_level) values ('chess', 2)`));
  await as('noah', () => addPhoto(photo('noah')));
  assert.equal((await as('mia', () => run('select id from public.profiles where id = $1', [users.noah]))).length, 1);
  assert.equal((await as('noah', () => run('select id from public.profiles where id = $1', [users.mia]))).length, 1);
  assert.deepEqual(
    await as('mia', () =>
      run('select category, skill_level from public.user_interests where user_id = $1', [users.noah])
    ),
    [{ category: 'chess', skill_level: 2 }]
  );
  assert.equal(
    (await as('mia', () => run('select name from storage.objects where name = $1', [photo('noah')]))).length,
    1
  );
});

await test("meetups either of them asked to join stay, the other's new ones are hidden", async () => {
  for (const meetup of [miaPast, noahPast, noahGoing, noahWaiting]) {
    assert.equal(await sees('mia', meetup), true);
  }
  for (const meetup of [miaGoing, miaWaiting, miaPast]) {
    assert.equal(await sees('noah', meetup), true);
  }
  const [noahLater] = await as('noah', () => insertListing({ title: 'Running after the block' }));
  const [miaLater] = await as('mia', () => insertListing({ title: 'Yoga after the block' }));
  await as('dave', () => run(`select public.admin_moderate_listing($1, 'approved')`, [noahLater.id]));
  await as('dave', () => run(`select public.admin_moderate_listing($1, 'approved')`, [miaLater.id]));
  assert.equal(await sees('mia', noahLater), false);
  assert.equal(await sees('noah', miaLater), false);
  const feedIds = async (user) => (await as(user, () => feed())).map((row) => row.id);
  const oliveFeed = await feedIds('olive');
  assert.ok(oliveFeed.includes(noahLater.id) && oliveFeed.includes(miaLater.id));
  assert.ok(!(await feedIds('mia')).includes(noahLater.id));
  assert.ok(!(await feedIds('noah')).includes(miaLater.id));
});

await test('both still read the chat of a past meetup they shared', async () => {
  await say('noah', miaPast.chat, 'Thanks for the game');
  await say('olive', miaPast.chat, 'Same time next week?');
  const read = async (user) =>
    (
      await as(user, () => run('select body from public.messages where chat_id = $1 order by created_at', [miaPast.chat]))
    ).map((row) => row.body);
  assert.deepEqual(await read('mia'), ['Thanks for the game', 'Same time next week?']);
  assert.deepEqual(await read('noah'), ['Thanks for the game', 'Same time next week?']);
});

await test('unread counts skip messages from someone the reader blocked', async () => {
  const unread = async (user) =>
    (await as(user, () => run('select listing_id, unread from public.chat_unread_counts()'))).find(
      (row) => row.listing_id === miaPast.id
    )?.unread;
  assert.equal(await unread('mia'), 1);
  assert.equal(await unread('noah'), 1);
  assert.equal(await unread('olive'), 1);
});

await test('the join warning knows only about invited people the caller blocked', async () => {
  const blockedInGroup = async (user, meetup) =>
    (await as(user, () => run('select public.blocked_in_group($1) as blocked', [meetup.id])))[0].blocked;
  assert.equal(await blockedInGroup('mia', oliveGoing), true);
  assert.equal(await blockedInGroup('olive', oliveGoing), false);
  const oliveWaiting = await meetupOf('olive', 'Darts with Noah waiting', { noah: '' });
  assert.equal(await blockedInGroup('mia', oliveWaiting), false);
  const oliveWithMia = await meetupOf('olive', 'Swimming with Mia', { mia: '' }, ['mia']);
  assert.equal(await blockedInGroup('noah', oliveWithMia), false);
});

await test("a report about a person keeps their notes to the reporter's meetups", async () => {
  await as('mia', () =>
    run(`insert into public.reports (target_user_id, reason) values ($1, 'harassment')`, [users.noah])
  );
  const [report] = await run(
    `select target_snapshot from public.reports
      where reporter_id = $1 and target_user_id = $2 and target_snapshot ->> 'type' = 'profile'`,
    [users.mia, users.noah]
  );
  assert.equal(report.target_snapshot.display_name, 'Noah');
  assert.deepEqual(
    report.target_snapshot.notes.map((note) => [note.listing_title, note.note]),
    [
      ['Padel on Saturday', 'Can I bring a racket?'],
      ['Chess at the library', 'You will lose anyway'],
      ['Bowling last week', 'See you there'],
    ]
  );
});

await test('a message from someone the reporter blocked can still be reported', async () => {
  const [{ id: message }] = await as('noah', () =>
    run(`insert into public.messages (chat_id, body) values ($1, 'Nobody likes you') returning id`, [miaPast.chat])
  );
  await as('mia', () =>
    run(`insert into public.reports (target_message_id, reason) values ($1, 'harassment')`, [message])
  );
  const [report] = await run('select target_user_id, target_snapshot from public.reports where target_message_id = $1', [
    message,
  ]);
  assert.equal(report.target_user_id, users.noah);
  assert.equal(report.target_snapshot.type, 'message');
  assert.equal(report.target_snapshot.body, 'Nobody likes you');
});

console.log('\nNotifications');

/** Runs fn as the server, the way the Edge Function reaches the database with the secret key. */
async function asServer(fn) {
  await db.exec('set role service_role');
  try {
    return await fn();
  } finally {
    await db.exec('reset role');
  }
}

const nameOf = (id) => Object.keys(users).find((name) => users[name] === id);
const notificationsOf = (user, meetup) =>
  run(
    `select id, kind, actor_id, request_count, read_at
       from public.notifications
      where user_id = $1 and ($2::uuid is null or listing_id = $2)
      order by created_at, id`,
    [users[user], meetup?.id ?? null]
  );
const kindsOf = async (user, meetup) => (await notificationsOf(user, meetup)).map((row) => row.kind);
const queuedFor = (user) =>
  run('select notification_id, message_id from private.push_queue where user_id = $1 order by id', [users[user]]);
/** Who waits for a push of which sender's message, as "recipient<-sender", sorted. */
const queuedMessages = async () =>
  (
    await run(
      `select q.user_id, m.sender_id from private.push_queue q join public.messages m on m.id = q.message_id`
    )
  )
    .map((row) => `${nameOf(row.user_id)}<-${nameOf(row.sender_id)}`)
    .sort();
const requestId = async (meetup, user) =>
  (
    await run('select id from public.applications where listing_id = $1 and applicant_id = $2', [
      meetup.id,
      users[user],
    ])
  )[0].id;
const mute = (user, settings) =>
  as(user, () =>
    run('update public.profile_private set muted_notifications = $2::text[] where user_id = $1', [
      users[user],
      `{${settings.join(',')}}`,
    ])
  );
const remind = async (now) =>
  (await run('select private.send_meetup_reminders($1) as count', [now]))[0].count;
const sentCalls = () => run('select url, headers, body from net.http_request_queue order by id');
const daysAhead = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

let volleyball; // Pat's meetup that Quinn, Ruby and Sam ask to join

await test('people see and mark only their own notifications, and never the queue', async () => {
  for (const name of ['pat', 'quinn', 'ruby', 'sam', 'uma', 'vic', 'wes']) {
    const displayName = name[0].toUpperCase() + name.slice(1);
    await as(name, () =>
      run(`select public.complete_onboarding($1, $2::date, '{en}', 'tallinn', 'en')`, [displayName, yearsAgo(30)])
    );
  }
  // Phones for everyone but Ruby, who uses the website, and Sam, who never allowed pushes.
  for (const name of ['pat', 'quinn', 'uma', 'vic', 'wes']) {
    await as(name, () => run(`select public.register_push_token($1, 'android')`, [`ExponentPushToken[${name}]`]));
  }
  await as('ruby', () => run(`select public.register_push_token('web-ruby', 'web')`));

  volleyball = await meetupOf('pat', 'Beach volleyball', { quinn: 'Hi!' });
  const [own] = await as('pat', () => run('select id, kind from public.notifications'));
  assert.equal(own.kind, 'requests');
  assert.deepEqual(await as('quinn', () => run('select id from public.notifications')), []);
  const marked = await as('quinn', () =>
    run('update public.notifications set read_at = now() where id = $1 returning id', [own.id])
  );
  assert.deepEqual(marked, []);
  await as('pat', () =>
    fails(run(`update public.notifications set kind = 'invited' where id = $1`, [own.id]), /permission denied/)
  );
  await as('pat', () =>
    fails(
      run(`insert into public.notifications (user_id, kind, listing_id) values ($1, 'invited', $2)`, [
        users.pat,
        volleyball.id,
      ]),
      /permission denied/
    )
  );
  await as('pat', () => fails(run('delete from public.notifications where id = $1', [own.id]), /permission denied/));
  await as('pat', () => fails(run('select * from private.push_queue'), /permission denied/));
  await as('pat', () => fails(run('select * from private.push_tickets'), /permission denied/));
  await asAnon(() => fails(run('select * from public.notifications'), /permission denied/));
});

await test('new requests to a meetup add up in one item until the list is opened', async () => {
  await as('ruby', () => run(`select public.swipe_listing($1, 'right')`, [volleyball.id]));
  assert.deepEqual(
    (await notificationsOf('pat', volleyball)).map((row) => [row.kind, row.request_count]),
    [['requests', 2]]
  );
  // Its push waits in the queue once.
  assert.equal((await queuedFor('pat')).length, 1);

  await as('pat', () => run('select public.mark_notifications_read()'));
  await as('sam', () => run(`select public.swipe_listing($1, 'right')`, [volleyball.id]));
  assert.deepEqual(
    (await notificationsOf('pat', volleyball)).map((row) => [row.kind, row.request_count, row.read_at === null]),
    [
      ['requests', 2, false],
      ['requests', 1, true],
    ]
  );
  assert.equal((await queuedFor('pat')).length, 2);
});

await test('an invitation and "Not this time" reach the person who asked', async () => {
  const quinnRequest = await requestId(volleyball, 'quinn');
  const rubyRequest = await requestId(volleyball, 'ruby');
  await as('pat', () => run('select public.accept_application($1)', [quinnRequest]));
  await as('pat', () => run('select public.decline_application($1)', [rubyRequest]));
  assert.deepEqual(await kindsOf('quinn', volleyball), ['invited']);
  assert.deepEqual(await kindsOf('ruby', volleyball), ['declined']);
  // Quinn has a phone; Ruby only the website, so no push waits for her.
  assert.equal((await queuedFor('quinn')).length, 1);
  assert.equal((await queuedFor('ruby')).length, 0);
});

await test('only an invited person withdrawing from an upcoming meetup tells the organizer', async () => {
  const samRequest = await requestId(volleyball, 'sam');
  await as('sam', () => run('select public.withdraw_application($1)', [samRequest]));
  assert.deepEqual(await kindsOf('pat', volleyball), ['requests', 'requests']);

  const quinnRequest = await requestId(volleyball, 'quinn');
  await as('quinn', () => run('select public.withdraw_application($1)', [quinnRequest]));
  assert.deepEqual(
    (await notificationsOf('pat', volleyball)).map((row) => [row.kind, nameOf(row.actor_id) ?? null]),
    [
      ['requests', null],
      ['requests', null],
      ['left', 'quinn'],
    ]
  );
});

await test('a cancelled meetup tells everyone invited or waiting, but not the organizer', async () => {
  const kayaking = await meetupOf('pat', 'Kayaking', { quinn: '', ruby: '' }, ['quinn']);
  await as('pat', () => run('select public.cancel_listing($1)', [kayaking.id]));
  assert.deepEqual(await kindsOf('quinn', kayaking), ['invited', 'cancelled']);
  assert.deepEqual(await kindsOf('ruby', kayaking), ['cancelled']);
  assert.deepEqual(await kindsOf('pat', kayaking), ['requests']);
  // Leaving a cancelled meetup opens no spot worth telling about.
  const quinnRequest = await requestId(kayaking, 'quinn');
  await as('quinn', () => run('select public.withdraw_application($1)', [quinnRequest]));
  assert.deepEqual(await kindsOf('pat', kayaking), ['requests']);
});

await test('a switched-off kind adds neither an item nor a push', async () => {
  await fails(mute('quinn', ['everything']), /check constraint/);
  await mute('quinn', ['answers', 'cancellations']);
  const queuedBefore = (await queuedFor('quinn')).length;
  const frisbee = await meetupOf('pat', 'Frisbee', { quinn: '' }, ['quinn']);
  await as('pat', () => run('select public.cancel_listing($1)', [frisbee.id]));
  assert.deepEqual(await kindsOf('quinn', frisbee), []);
  assert.equal((await queuedFor('quinn')).length, queuedBefore);
  await mute('quinn', []);

  await mute('pat', ['requests']);
  const chess = await meetupOf('pat', 'Chess by the sea', { ruby: '' }, ['ruby']);
  await as('ruby', async () => run('select public.withdraw_application($1)', [await requestId(chess, 'ruby')]));
  assert.deepEqual(await kindsOf('pat', chess), []);
  await mute('pat', []);
});

await test('requests a block cancels stay silent, and so do messages from someone blocked', async () => {
  const yoga = await meetupOf('uma', 'Yoga in the park', { vic: '' }); // Vic waits for an answer
  const running = await meetupOf('vic', 'Running club', { uma: '' }, ['uma']); // Uma is invited
  const picnic = await meetupOf('pat', 'Picnic', { uma: '', vic: '' }, ['uma', 'vic']);
  await as('uma', () => run('insert into public.blocks (blocked_id) values ($1)', [users.vic]));
  // Vic's request was declined and Uma's withdrawn, without a word to Vic.
  assert.equal(await requestStatus(yoga, 'vic'), 'declined');
  assert.equal(await requestStatus(running, 'uma'), 'withdrawn');
  assert.deepEqual(await kindsOf('vic', yoga), []);
  assert.deepEqual(await kindsOf('vic', running), ['requests']);

  // In Pat's meetup Uma gets no pushes of Vic's messages, while Vic still gets Uma's.
  await run('delete from private.push_queue');
  await say('vic', picnic.chat, 'Hi all');
  await say('uma', picnic.chat, 'Hello');
  assert.deepEqual(await queuedMessages(), ['pat<-uma', 'pat<-vic', 'vic<-uma']);
});

await test('a message is pushed to the other members with a phone, unless they switched messages off', async () => {
  const dinner = await meetupOf('pat', 'Dinner', { quinn: '', ruby: '', sam: '' }, ['quinn', 'ruby', 'sam']);
  await run('delete from private.push_queue');
  await say('pat', dinner.chat, 'Welcome!');
  // Ruby has only the website and Sam no phone at all.
  assert.deepEqual(await queuedMessages(), ['quinn<-pat']);

  await run('delete from private.push_queue');
  await mute('quinn', ['messages']);
  await say('ruby', dinner.chat, 'Thanks');
  assert.deepEqual(await queuedMessages(), ['pat<-ruby']);
  await mute('quinn', []);
});

await test('the list carries what its texts need', async () => {
  const rows = await as('quinn', () => run('select * from public.my_notifications()'));
  const invited = rows.find((row) => row.kind === 'invited' && row.listing_title === 'Dinner');
  assert.equal(invited.place_name, 'Kadriorg park');
  assert.equal(invited.timezone, 'Europe/Tallinn');
  assert.ok(invited.starts_at instanceof Date);
  assert.ok(invited.chat_closes_at instanceof Date);
  assert.equal(invited.in_chat, true);
  // Quinn left Beach volleyball, so its invitation no longer opens the chat.
  const left = rows.find((row) => row.kind === 'invited' && row.listing_title === 'Beach volleyball');
  assert.equal(left.in_chat, false);
  assert.deepEqual(
    await as('pat', () =>
      run(`select actor_name from public.my_notifications() where kind = 'left' and listing_id = $1`, [volleyball.id])
    ),
    [{ actor_name: 'Quinn' }]
  );
  // Nobody else's notifications.
  assert.ok(rows.every((row) => row.kind !== 'requests'));
});

await test("an invited person's deleted account tells nobody, and their name leaves the list", async () => {
  const bowling = await meetupOf('pat', 'Bowling', { sam: '' }, ['sam']);
  await meetupOf('pat', 'Tennis', { sam: '' }, ['sam']);
  const samRequest = await requestId(bowling, 'sam');
  await as('sam', () => run('select public.withdraw_application($1)', [samRequest]));
  const before = await kindsOf('pat');
  await as('sam', () => run('select public.delete_account()'));
  assert.deepEqual(await kindsOf('pat'), before);
  assert.deepEqual(
    await as('pat', () =>
      run(`select actor_name from public.my_notifications() where kind = 'left' and listing_id = $1`, [bowling.id])
    ),
    [{ actor_name: null }]
  );
});

await test("an organizer's deleted account tells the people invited or waiting", async () => {
  const quiz = await meetupOf('wes', 'Pub quiz', { quinn: '', ruby: '' }, ['quinn']);
  await as('wes', () => run('select public.delete_account()'));
  assert.deepEqual(await kindsOf('quinn', quiz), ['invited', 'cancelled']);
  assert.deepEqual(await kindsOf('ruby', quiz), ['cancelled']);
});

await test('a meetup with a time is reminded an hour before, once, and again after a new time', async () => {
  const day = daysAhead(5);
  const [{ id }] = await as('pat', () => createListing({ title: 'Sunrise run', day, time: '07:15' }));
  const sunrise = { id };
  await as('quinn', () => run(`select public.swipe_listing($1, 'right')`, [id]));
  await as('pat', async () => run('select public.accept_application($1)', [await requestId(sunrise, 'quinn')]));
  const [{ starts_at: startsAt }] = await run('select starts_at from public.listings where id = $1', [id]);
  const before = (minutes) => new Date(startsAt.getTime() - minutes * 60 * 1000).toISOString();

  assert.equal(await remind(before(65)), 0);
  assert.equal(await remind(before(55)), 1);
  assert.equal(await remind(before(50)), 0);
  assert.deepEqual(await kindsOf('pat', sunrise), ['requests', 'reminder']);
  assert.deepEqual(await kindsOf('quinn', sunrise), ['invited', 'reminder']);

  const later = new Date(startsAt.getTime() + 2 * 60 * 60 * 1000);
  await moveTo(id, later.toISOString());
  assert.equal(await remind(new Date(later.getTime() - 55 * 60 * 1000).toISOString()), 1);
  assert.deepEqual(await kindsOf('quinn', sunrise), ['invited', 'reminder', 'reminder']);
});

await test('no reminder for a meetup published within the hour, with nobody invited or cancelled', async () => {
  const day = daysAhead(5);
  const [{ id: late }] = await as('pat', () => createListing({ title: 'Last-minute padel', day, time: '12:00' }));
  await as('quinn', () => run(`select public.swipe_listing($1, 'right')`, [late]));
  await as('pat', async () => run('select public.accept_application($1)', [await requestId({ id: late }, 'quinn')]));
  await run(`update public.listings set created_at = starts_at - interval '30 minutes' where id = $1`, [late]);
  const [{ id: lonely }] = await as('pat', () => createListing({ title: 'Lonely padel', day, time: '12:00' }));
  await as('ruby', () => run(`select public.swipe_listing($1, 'right')`, [lonely]));
  const [{ id: off }] = await as('pat', () => createListing({ title: 'Cancelled padel', day, time: '12:00' }));
  await as('quinn', () => run(`select public.swipe_listing($1, 'right')`, [off]));
  await as('pat', async () => run('select public.accept_application($1)', [await requestId({ id: off }, 'quinn')]));
  await as('pat', () => run('select public.cancel_listing($1)', [off]));

  const [{ starts_at: startsAt }] = await run('select starts_at from public.listings where id = $1', [late]);
  assert.equal(await remind(new Date(startsAt.getTime() - 20 * 60 * 1000).toISOString()), 0);
});

await test('a meetup whose time is agreed in the chat is reminded at 19:00 the evening before', async () => {
  const day = daysAhead(6);
  const evening = async (time) =>
    (
      await run(`select ((($1::date - 1) + $2::time) at time zone 'Europe/Tallinn') as at`, [day, time])
    )[0].at.toISOString();
  const [{ id }] = await as('pat', () => createListing({ title: 'Board games, time to agree', day, time: null }));
  await as('quinn', () => run(`select public.swipe_listing($1, 'right')`, [id]));
  await as('pat', async () => run('select public.accept_application($1)', [await requestId({ id }, 'quinn')]));
  // Published after 19:00 the evening before: no reminder.
  const [{ id: late }] = await as('pat', () => createListing({ title: 'Karaoke, time to agree', day, time: null }));
  await as('quinn', () => run(`select public.swipe_listing($1, 'right')`, [late]));
  await as('pat', async () => run('select public.accept_application($1)', [await requestId({ id: late }, 'quinn')]));
  await run('update public.listings set created_at = $2 where id = $1', [late, await evening('19:30')]);

  assert.equal(await remind(await evening('18:55')), 0);
  assert.equal(await remind(await evening('19:00')), 1);
  assert.equal(await remind(await evening('20:00')), 0);
  assert.deepEqual(await kindsOf('quinn', { id }), ['invited', 'reminder']);
  assert.deepEqual(await kindsOf('quinn', { id: late }), ['invited']);
});

await test('only the server claims and finishes pushes', async () => {
  const calls = [
    'select * from public.claim_pushes()',
    `select public.finish_pushes('{}')`,
    'select * from public.due_push_tickets()',
    `select public.finish_push_receipts('{}')`,
  ];
  for (const call of calls) {
    await as('pat', () => fails(run(call), /permission denied/));
    await asAnon(() => fails(run(call), /permission denied/));
  }
});

await test('the sender gets each push once, with what its text needs', async () => {
  await run('delete from private.push_queue');
  const party = await meetupOf('pat', 'Garden party', { quinn: '' });
  await as('pat', async () => run('select public.accept_application($1)', [await requestId(party, 'quinn')]));
  const [{ id: chat }] = await run('select id from public.chats where listing_id = $1', [party.id]);
  await say('quinn', chat, 'First');
  await say('quinn', chat, 'Second');

  const claimed = await asServer(() => run('select * from public.claim_pushes()'));
  const byKind = Object.fromEntries(claimed.map((row) => [row.kind, row]));
  assert.deepEqual(Object.keys(byKind).sort(), ['invited', 'message', 'requests']);
  assert.deepEqual(byKind.requests.tokens, ['ExponentPushToken[pat]']);
  assert.equal(byKind.requests.language, 'en');
  assert.equal(byKind.requests.listing_title, 'Garden party');
  assert.equal(byKind.requests.request_count, 1);
  assert.equal(byKind.requests.timezone, 'Europe/Tallinn');
  assert.deepEqual(byKind.invited.tokens, ['ExponentPushToken[quinn]']);
  assert.equal(byKind.invited.in_chat, true);
  // Of Quinn's two messages only the newer goes to Pat, counting both as unread.
  assert.equal(byKind.message.message_body, 'Second');
  assert.equal(byKind.message.sender_name, 'Quinn');
  assert.equal(byKind.message.chat_id, chat);
  assert.equal(byKind.message.unread_count, 2);
  assert.deepEqual(await asServer(() => run('select * from public.claim_pushes()')), []);

  await asServer(() =>
    run(
      `select public.finish_pushes(array(select id from private.push_queue), $1::jsonb, array[$2])`,
      [JSON.stringify([{ id: 'ticket-pat', token: 'ExponentPushToken[pat]' }]), 'ExponentPushToken[quinn]']
    )
  );
  assert.deepEqual(await run('select id from private.push_queue'), []);
  assert.deepEqual(await run('select id, token from private.push_tickets'), [
    { id: 'ticket-pat', token: 'ExponentPushToken[pat]' },
  ]);
  assert.deepEqual(await run('select token from public.push_tokens where user_id = $1', [users.quinn]), []);
  await as('quinn', () => run(`select public.register_push_token('ExponentPushToken[quinn]', 'android')`));

  // A message read meanwhile is not pushed, and a push that failed three times is given up.
  await say('quinn', chat, 'Third');
  await as('pat', () =>
    run('update public.chat_members set last_read_at = now() where chat_id = $1 and user_id = $2', [chat, users.pat])
  );
  await run(
    `insert into private.push_queue (user_id, notification_id, claimed_at, attempts)
     select user_id, id, now() - interval '3 minutes', 3 from public.notifications where user_id = $1 limit 1`,
    [users.pat]
  );
  assert.deepEqual(await asServer(() => run('select * from public.claim_pushes()')), []);
  assert.deepEqual(await run('select id from private.push_queue'), []);
});

await test("Expo's receipts are checked after 15 minutes and drop the tokens that are gone", async () => {
  assert.deepEqual(await asServer(() => run('select id from public.due_push_tickets()')), []);
  await run(`update private.push_tickets set created_at = now() - interval '16 minutes'`);
  assert.deepEqual(await asServer(() => run('select id, token from public.due_push_tickets()')), [
    { id: 'ticket-pat', token: 'ExponentPushToken[pat]' },
  ]);
  await asServer(() =>
    run(`select public.finish_push_receipts(array['ticket-pat'], array['ExponentPushToken[pat]'])`)
  );
  assert.deepEqual(await run('select id from private.push_tickets'), []);
  assert.deepEqual(await run('select token from public.push_tokens where user_id = $1', [users.pat]), []);
  await as('pat', () => run(`select public.register_push_token('ExponentPushToken[pat]', 'android')`));
});

await test('queued pushes call send-push once per change, with the address and key from Vault', async () => {
  // Without the secrets nothing was called, and the pushes waited.
  assert.deepEqual(await sentCalls(), []);
  await run(`select vault.create_secret('http://kong:8000/', 'project_url')`);
  await run(`select vault.create_secret('test-secret-key', 'secret_key')`);

  const hike = await meetupOf('pat', 'Hike', { quinn: '', ruby: '' }, ['quinn']);
  // Quinn's request and invitation each called once; Ruby's request only added to Pat's item.
  assert.equal((await sentCalls()).length, 2);
  const [call] = await sentCalls();
  assert.equal(call.url, 'http://kong:8000/functions/v1/send-push');
  assert.equal(call.headers.apikey, 'test-secret-key');
  assert.deepEqual(call.body, { receipts: false });

  // One call for a cancellation that queues pushes for several people.
  await as('pat', () => run('select public.cancel_listing($1)', [hike.id]));
  assert.equal((await sentCalls()).length, 3);

  // The jobs call again while pushes wait and when receipts are due.
  await run('select private.retry_pushes()');
  assert.equal((await sentCalls()).length, 4);
  await run('delete from private.push_queue');
  await run('select private.retry_pushes()');
  assert.equal((await sentCalls()).length, 4);
  await run(`insert into private.push_tickets (id, token, created_at) values ('t', 'x', now() - interval '20 minutes')`);
  await run('select private.check_push_receipts()');
  const calls = await sentCalls();
  assert.equal(calls.length, 5);
  assert.deepEqual(calls[4].body, { receipts: true });

  const jobs = await run(`select jobname, schedule from cron.job where jobname = any($1) order by jobname`, [
    ['check-push-receipts', 'delete-old-notifications', 'remind-meetups', 'send-pushes'],
  ]);
  assert.deepEqual(
    jobs.map((job) => `${job.jobname} ${job.schedule}`),
    [
      'check-push-receipts */15 * * * *',
      'delete-old-notifications 30 3 * * *',
      'remind-meetups */5 * * * *',
      'send-pushes * * * * *',
    ]
  );
});

await test('the list keeps 30 days', async () => {
  const [oldest] = await notificationsOf('pat');
  await run(`update public.notifications set created_at = now() - interval '31 days' where id = $1`, [oldest.id]);
  await run('select private.delete_old_notifications()');
  assert.deepEqual(await run('select id from public.notifications where id = $1', [oldest.id]), []);
  assert.ok((await notificationsOf('pat')).length > 0);
});

console.log('\nConsistency with the app');

await test('categories match src/constants/categories.ts', async () => {
  const source = readFileSync(path.join(root, 'src', 'constants', 'categories.ts'), 'utf8');
  const inApp = [...source.matchAll(/slug: '([a-z_]+)', group: \{ min: (\d+), max: (\d+) \}/g)].map(
    ([, slug, min, max]) => `${slug} ${min}-${max}`
  );
  const inDatabase = (await run('select slug, min_group, max_group from public.categories order by sort_order')).map(
    (row) => `${row.slug} ${row.min_group}-${row.max_group}`
  );
  assert.ok(inApp.length > 0, 'no categories found in categories.ts');
  assert.deepEqual(inDatabase, inApp);
});

await test('cities match src/constants/cities.ts', async () => {
  const source = readFileSync(path.join(root, 'src', 'constants', 'cities.ts'), 'utf8');
  const inApp = [
    ...source.matchAll(/slug: '([a-z_]+)', country: '([A-Z]{2})', center: \{ lat: ([\d.]+), lng: ([\d.]+) \}/g),
  ].map(([, slug, country, lat, lng]) => `${slug} ${country} ${Number(lat)} ${Number(lng)}`);
  const inDatabase = (await run('select slug, country_code, lat, lng from public.cities order by sort_order')).map(
    (row) => `${row.slug} ${row.country_code} ${row.lat} ${row.lng}`
  );
  assert.ok(inApp.length > 0, 'no cities found in cities.ts');
  assert.deepEqual(inDatabase, inApp);
});

// --- Summary --------------------------------------------------------------------

const failed = results.filter((passed) => !passed).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
