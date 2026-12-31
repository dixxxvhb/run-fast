-- Run Fast: a small group's runs, goals and challenges. Lives inside figgg's Supabase project in its own
-- `runfast` schema (never exposed to PostgREST). The app reaches it only through public.runfast_* security-definer
-- functions that take the caller's secret device token. Never add tables to figgg's public schema.

create schema if not exists runfast;
create extension if not exists pgcrypto with schema extensions;

create table if not exists runfast.people (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 24),
  color text not null check (color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
create table if not exists runfast.tokens (
  token_hash text primary key,
  person_id uuid not null references runfast.people(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists runfast.link_codes (
  code text primary key,
  person_id uuid not null references runfast.people(id) on delete cascade,
  expires_at timestamptz not null
);
create table if not exists runfast.crews (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 30),
  code text not null unique,
  created_at timestamptz not null default now()
);
create table if not exists runfast.members (
  crew_id uuid not null references runfast.crews(id) on delete cascade,
  person_id uuid not null references runfast.people(id) on delete cascade,
  joined_at timestamptz not null default clock_timestamp(),
  primary key (crew_id, person_id)
);
create index if not exists members_person_idx on runfast.members (person_id);
create table if not exists runfast.activities (
  id uuid primary key,
  person_id uuid not null references runfast.people(id) on delete cascade,
  sport text not null check (sport in ('run','walk','gym','yoga','pilates','dance','bike','hike','swim','other')),
  day date not null,
  minutes numeric(6,2) not null check (minutes between 1 and 1440),
  miles numeric(6,2) check (miles is null or (miles > 0 and miles <= 300)),
  effort int check (effort between 1 and 10),
  note text check (length(note) <= 280),
  private boolean not null default false,
  created_at timestamptz not null default now()
);
-- 12-29: running only (Kaley), so time is kept to the second (28:42 is 28.70). `sport` stays, always 'run' from the app.
alter table runfast.activities alter column minutes type numeric(6,2);
alter table runfast.activities add column if not exists title text check (length(title) <= 60), add column if not exists started_at timestamptz,
  add column if not exists elapsed int check (elapsed between 0 and 864000), add column if not exists gain int check (gain between 0 and 60000), add column if not exists high int check (high between -2000 and 30000),
  add column if not exists steps int check (steps between 0 and 500000), add column if not exists bests jsonb check (jsonb_typeof(bests) = 'object' and length(bests::text) <= 1000),
  add column if not exists mini text check (length(mini) <= 1200 and mini ~ '^[ML0-9 .-]*$'),
  add column if not exists mine text check (length(mine) <= 1200 and mine ~ '^[ML0-9 .-]*$'); -- the whole shape, start and all: only its runner gets it
drop function if exists runfast.act_json(runfast.activities);
-- The map and charts of a run, apart from the row so lists stay light. `line` is the whole route and only its runner ever gets it.
create table if not exists runfast.tracks (
  activity_id uuid primary key references runfast.activities(id) on delete cascade,
  data jsonb not null
);
drop function if exists public.runfast_save(text, uuid, text, date, int, numeric, int, text, boolean);
drop function if exists public.runfast_update_me(text, text, text);
alter table runfast.people add column if not exists photo text check (length(photo) <= 24000 and photo ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$');
create index if not exists activities_person_day_idx on runfast.activities (person_id, day);
create table if not exists runfast.cheers (
  activity_id uuid not null references runfast.activities(id) on delete cascade,
  person_id uuid not null references runfast.people(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (activity_id, person_id)
);
create table if not exists runfast.comments (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references runfast.activities(id) on delete cascade,
  person_id uuid not null references runfast.people(id) on delete cascade,
  body text not null check (length(body) between 1 and 280),
  created_at timestamptz not null default now()
);
create index if not exists comments_activity_idx on runfast.comments (activity_id);
-- A weekly goal. Changing one ends the old row, so a past week keeps the goal it was run under.
create table if not exists runfast.goals (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references runfast.people(id) on delete cascade,
  metric text not null check (metric in ('times','minutes','miles')),
  sport text check (sport in ('run','walk','gym','yoga','pilates','dance','bike','hike','swim','other')),
  target numeric(7,1) not null check (target > 0 and target <= 10000),
  started_on date not null,
  ended_on date
);
create index if not exists goals_person_idx on runfast.goals (person_id);
create table if not exists runfast.challenges (
  id uuid primary key default gen_random_uuid(),
  crew_id uuid not null references runfast.crews(id) on delete cascade,
  created_by uuid references runfast.people(id) on delete set null,
  name text not null check (length(name) between 1 and 40),
  kind text not null check (kind in ('together','most')),
  metric text not null check (metric in ('times','minutes','miles')),
  sport text check (sport in ('run','walk','gym','yoga','pilates','dance','bike','hike','swim','other')),
  target numeric(8,1) check (target > 0),
  starts date not null,
  ends date not null,
  created_at timestamptz not null default now(),
  check (ends >= starts and ends - starts <= 62),
  check (kind = 'most' or target is not null)
);
create index if not exists challenges_crew_idx on runfast.challenges (crew_id);

-- Notes to Dixon about the app itself: what's broken, what would be better. Only the writer and Dixon see them.
create table if not exists runfast.notes (
  id uuid primary key,
  n int generated always as identity unique,
  person_id uuid not null references runfast.people(id) on delete cascade,
  words text not null check (length(words) between 1 and 2000),
  place text not null check (length(place) <= 80),
  info jsonb not null default '{}' check (length(info::text) <= 2000),
  stage text not null default 'sent' check (stage in ('sent','working','question','live','aside')),
  reply text check (length(reply) <= 1000),
  options jsonb not null default '[]',
  answer text check (length(answer) <= 1000),
  created_at timestamptz not null default now(),
  desk_at timestamptz,
  seen_at timestamptz
);
create index if not exists notes_person_idx on runfast.notes (person_id);

-- 12-31: the coach (Kaley). One race plan a person: what they told the coach and what they changed. The weeks are worked out on the phone (src/lib/coach.ts).
-- Friends see the race, its day and when training started. Never the rest: being sick or hurt is theirs.
create table if not exists runfast.plans (
  person_id uuid primary key references runfast.people(id) on delete cascade,
  race text not null check (race in ('5k','10k')),
  race_day date not null,
  starts date not null,
  data jsonb not null check (jsonb_typeof(data) = 'object' and length(data::text) <= 12000),
  updated_at timestamptz not null default now(),
  check (race_day > starts and race_day - starts <= 200)
);

revoke all on schema runfast from public, anon, authenticated;
revoke all on all tables in schema runfast from public, anon, authenticated;

-- ---------- helpers ----------
create or replace function runfast.who(p_token text) returns uuid
language plpgsql security definer set search_path = runfast, extensions, public as $$
declare v uuid;
begin
  if p_token is null or length(p_token) < 20 then raise exception 'not signed in'; end if;
  select person_id into v from runfast.tokens where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if v is null then raise exception 'not signed in'; end if;
  update runfast.people set last_seen = now() where id = v and last_seen < now() - interval '5 minutes';
  return v;
end $$;

create or replace function runfast.new_token(p_person uuid) returns text
language plpgsql security definer set search_path = runfast, extensions, public as $$
declare tok text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  insert into runfast.tokens (token_hash, person_id) values (encode(extensions.digest(tok, 'sha256'), 'hex'), p_person);
  return tok;
end $$;

create or replace function runfast.rand_code() returns text
language sql volatile set search_path = extensions, public as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + (get_byte(extensions.gen_random_bytes(1), 0) % 32), 1), '') from generate_series(1, 6)
$$;

create or replace function runfast.is_member(p_crew uuid, p_person uuid) returns boolean
language sql stable security definer set search_path = runfast as $$
  select exists (select 1 from runfast.members where crew_id = p_crew and person_id = p_person)
$$;

create or replace function runfast.share_crew(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = runfast as $$
  select a = b or exists (select 1 from runfast.members x join runfast.members y on x.crew_id = y.crew_id where x.person_id = a and y.person_id = b)
$$;

create or replace function runfast.can_see(p_act uuid, p_me uuid) returns boolean
language sql stable security definer set search_path = runfast as $$
  select exists (select 1 from runfast.activities a where a.id = p_act
    and (a.person_id = p_me or (not a.private and runfast.share_crew(a.person_id, p_me))))
$$;

-- The phone's own date, kept honest to a day either side of the server's.
create or replace function runfast.today(p date) returns date
language sql stable as $$ select greatest(least(coalesce(p, current_date), current_date + 1), current_date - 1) $$;

create or replace function runfast.person_json(p runfast.people) returns jsonb
language sql stable as $$ select jsonb_build_object('id', p.id, 'name', p.name, 'color', p.color, 'photo', p.photo) $$;

create or replace function runfast.act_json(a runfast.activities, me uuid) returns jsonb
language sql stable security definer set search_path = runfast as $$
  select jsonb_build_object('id', a.id, 'who', a.person_id, 'sport', a.sport, 'day', a.day, 'minutes', a.minutes, 'miles', a.miles,
    'effort', a.effort, 'note', a.note, 'private', a.private, 'at', a.created_at, 'title', a.title, 'started', a.started_at, 'elapsed', a.elapsed, 'gain', a.gain, 'high', a.high, 'steps', a.steps, 'bests', a.bests, 'mini', case when a.person_id = me then coalesce(a.mine, a.mini) else a.mini end,
    'cheers', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name) order by c.created_at), '[]')
                 from runfast.cheers c join runfast.people p on p.id = c.person_id where c.activity_id = a.id),
    'comments', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'who', p.id, 'name', p.name, 'body', c.body, 'at', c.created_at) order by c.created_at), '[]')
                 from runfast.comments c join runfast.people p on p.id = c.person_id where c.activity_id = a.id))
$$;

create or replace function runfast.goal_json(g runfast.goals) returns jsonb
language sql stable as $$
  select jsonb_build_object('id', g.id, 'metric', g.metric, 'sport', g.sport, 'target', g.target, 'started', g.started_on, 'ended', g.ended_on)
$$;

create or replace function runfast.race_json(p uuid) returns jsonb
language sql stable security definer set search_path = runfast as $$
  select jsonb_build_object('race', race, 'day', race_day, 'starts', starts) from runfast.plans where person_id = p
$$;

create or replace function runfast.crew_json(c runfast.crews) returns jsonb
language sql stable security definer set search_path = runfast as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'code', c.code,
    'size', (select count(*) from runfast.members m where m.crew_id = c.id))
$$;

-- ---------- signing in ----------
create or replace function public.runfast_signup(p_name text, p_color text, p_times int, p_today date) returns jsonb
language plpgsql security definer set search_path = runfast, extensions, public as $$
declare p runfast.people;
begin
  if (select count(*) from runfast.people) >= 100 then raise exception 'Run Fast is full right now'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Add your name first'; end if;
  insert into runfast.people (name, color) values (left(trim(p_name), 24), p_color) returning * into p;
  insert into runfast.goals (person_id, metric, target, started_on)
    values (p.id, 'times', greatest(1, least(14, coalesce(p_times, 3))), runfast.today(p_today));
  return jsonb_build_object('token', runfast.new_token(p.id), 'me', runfast.person_json(p));
end $$;

create or replace function public.runfast_link_code(p_token text) returns text
language plpgsql security definer set search_path = runfast, public as $$
declare me uuid := runfast.who(p_token); c text;
begin
  delete from runfast.link_codes where expires_at < now() or person_id = me;
  loop c := runfast.rand_code(); exit when not exists (select 1 from runfast.link_codes where code = c); end loop;
  insert into runfast.link_codes (code, person_id, expires_at) values (c, me, now() + interval '30 minutes');
  return c;
end $$;

create or replace function public.runfast_redeem_code(p_code text) returns jsonb
language plpgsql security definer set search_path = runfast, public as $$
declare v uuid;
begin
  delete from runfast.link_codes where code = upper(trim(p_code)) and expires_at > now() returning person_id into v;
  if v is null then perform pg_sleep(1); raise exception 'That code did not work. Codes last 30 minutes.'; end if;
  return jsonb_build_object('token', runfast.new_token(v));
end $$;

create or replace function public.runfast_update_me(p_token text, p_name text, p_color text, p_photo text) returns jsonb
language plpgsql security definer set search_path = runfast, public as $$
declare me uuid := runfast.who(p_token); p runfast.people;
begin
  update runfast.people set name = coalesce(nullif(left(trim(p_name), 24), ''), name), color = coalesce(nullif(p_color, ''), color),
    photo = case when p_photo is null then photo else nullif(p_photo, '') end
   where id = me returning * into p;
  return runfast.person_json(p);
end $$;

create or replace function public.runfast_delete_me(p_token text) returns void
language plpgsql security definer set search_path = runfast, public as $$
declare me uuid := runfast.who(p_token);
begin
  delete from runfast.people where id = me;
  delete from runfast.crews c where not exists (select 1 from runfast.members m where m.crew_id = c.id);
end $$;

-- ---------- crews ----------
create or replace function public.runfast_crew_new(p_token text, p_name text) returns jsonb
language plpgsql security definer set search_path = runfast, public as $$
declare me uuid := runfast.who(p_token); c runfast.crews; k text;
begin
  if (select count(*) from runfast.crews) >= 60 then raise exception 'Run Fast is full right now'; end if;
  if (select count(*) from runfast.members where person_id = me) >= 6 then raise exception 'Six crews is the most'; end if;
  loop k := runfast.rand_code(); exit when not exists (select 1 from runfast.crews where code = k); end loop;
  insert into runfast.crews (name, code) values (left(coalesce(nullif(trim(p_name), ''), 'Our crew'), 30), k) returning * into c;
  insert into runfast.members (crew_id, person_id) values (c.id, me);
  return runfast.crew_json(c);
end $$;

create or replace function public.runfast_peek(p_code text) returns jsonb
language plpgsql security definer set search_path = runfast, public as $$
declare c runfast.crews;
begin
  select * into c from runfast.crews where code = upper(trim(p_code));
  if c.id is null then perform pg_sleep(1); raise exception 'That invite did not match a crew'; end if;
  return jsonb_build_object('name', c.name, 'people', (select coalesce(jsonb_agg(runfast.person_json(p) order by m.joined_at), '[]')
    from runfast.members m join runfast.people p on p.id = m.person_id where m.crew_id = c.id));
end $$;

create or replace function public.runfast_join(p_token text, p_code text) returns jsonb
language plpgsql security definer set search_path = runfast, public as $$
declare me uuid := runfast.who(p_token); c runfast.crews;
begin
  select * into c from runfast.crews where code = upper(trim(p_code)) for update;
  if c.id is null then perform pg_sleep(1); raise exception 'That invite did not match a crew'; end if;
  if not runfast.is_member(c.id, me) then
    if (select count(*) from runfast.members where crew_id = c.id) >= 10 then raise exception 'That crew is full (10 people)'; end if;
    insert into runfast.members (crew_id, person_id) values (c.id, me);
  end if;
  return runfast.crew_json(c);
end $$;

create or replace function public.runfast_crew_rename(p_token text, p_crew uuid, p_name text) returns jsonb
language plpgsql security definer set search_path = runfast, public as $$
declare me uuid := runfast.who(p_token); c runfast.crews;
begin
  if not runfast.is_member(p_crew, me) then raise exception 'not in this crew'; end if;
  update runfast.crews set name = coalesce(nullif(left(trim(p_name), 30), ''), name) where id = p_crew returning * into c;
  return runfast.crew_json(c);
end $$;

create or replace function public.runfast_leave(p_token text, p_crew uuid) returns void
language plpgsql security definer set search_path = runfast, public as $$
declare me uuid := runfast.who(p_token);
begin
  delete from runfast.members where crew_id = p_crew and person_id = me;
  delete from runfast.crews c where c.id = p_crew and not exists (select 1 from runfast.members m where m.crew_id = c.id);
end $$;

-- ---------- reading ----------
create or replace function public.runfast_home(p_token text, p_crew uuid, p_today date) returns jsonb
language plpgsql security definer set search_path = runfast, public as $$
declare me uuid := runfast.who(p_token); p runfast.people; c runfast.crews; t date := runfast.today(p_today); since date;
begin
  select * into p from runfast.people where id = me;
  select cr.* into c from runfast.crews cr join runfast.members m on m.crew_id = cr.id and m.person_id = me
   order by (cr.id = p_crew) desc nulls last, m.joined_at desc limit 1;
  since := least(date_trunc('month', t)::date, date_trunc('week', t)::date, t - 13,
    (select min(starts) from runfast.challenges where crew_id = c.id and ends >= t - 7));
  return jsonb_build_object(
    'me', runfast.person_json(p),
    'plan', (select x.data from runfast.plans x where x.person_id = me),
    -- my own runs since training started, just the numbers: the coach reads them all, and the list below only goes back a few weeks
    'log', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'day', a.day, 'minutes', a.minutes, 'miles', a.miles, 'effort', a.effort) order by a.day), '[]')
              from runfast.activities a join runfast.plans x on x.person_id = me where a.person_id = me and a.day >= least(x.starts, t - 28)),
    'news', (select count(*) from runfast.notes n where n.person_id = me and n.desk_at > coalesce(n.seen_at, '-infinity')),
    'crews', (select coalesce(jsonb_agg(runfast.crew_json(cr) order by m.joined_at), '[]')
                from runfast.crews cr join runfast.members m on m.crew_id = cr.id and m.person_id = me),
    'crew', case when c.id is null then null else runfast.crew_json(c) end,
    'people', (select coalesce(jsonb_agg(runfast.person_json(x) || jsonb_build_object('race', runfast.race_json(x.id), 'goals',
                  (select coalesce(jsonb_agg(runfast.goal_json(g) order by g.started_on, g.id), '[]') from runfast.goals g
                    where g.person_id = x.id and (g.ended_on is null or g.ended_on >= since))) order by (x.id <> me), x.created_at), '[]')
                from runfast.people x where x.id = me or exists (select 1 from runfast.members m where m.crew_id = c.id and m.person_id = x.id)),
    'activities', (select coalesce(jsonb_agg(runfast.act_json(a, me) order by a.day desc, a.created_at desc), '[]') from runfast.activities a
                where a.day >= since and (a.person_id = me
                   or (not a.private and exists (select 1 from runfast.members m where m.crew_id = c.id and m.person_id = a.person_id)))),
    'challenges', (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'by', h.created_by, 'name', h.name, 'kind', h.kind, 'metric', h.metric,
                  'sport', h.sport, 'target', h.target, 'starts', h.starts, 'ends', h.ends) order by h.ends, h.created_at), '[]')
                from runfast.challenges h where h.crew_id = c.id and h.ends >= t - 7)
  );
end $$;

create or replace function public.runfast_person(p_token text, p_person uuid) returns jsonb
language plpgsql security definer set search_path = runfast, public as $$
declare me uuid := runfast.who(p_token); p runfast.people;
begin
  if not runfast.share_crew(p_person, me) then raise exception 'not in your crew'; end if;
  select * into p from runfast.people where id = p_person;
  return runfast.person_json(p) || jsonb_build_object('race', runfast.race_json(p.id),
    'goals', (select coalesce(jsonb_agg(runfast.goal_json(g) order by g.started_on, g.id), '[]') from runfast.goals g where g.person_id = p.id),
    'activities', (select coalesce(jsonb_agg(runfast.act_json(a, me) order by a.day desc, a.created_at desc), '[]') from runfast.activities a
                    where a.person_id = p.id and (p.id = me or not a.private)));
end $$;

-- ---------- logging ----------
-- Safe to repeat: the phone makes the id, so a save retried on bad signal lands once. Also edits, and undoes a delete.
-- An edit comes without the track and keeps the one it has. Out of room for maps: the run still lands, without its map.
create or replace function public.runfast_save(p_token text, p_id uuid, p_run jsonb) returns void
language plpgsql security definer set search_path = runfast, public as $$
declare me uuid := runfast.who(p_token); hit uuid; v_day date := (p_run->>'day')::date; tr jsonb := p_run->'track';
begin
  if v_day > current_date + 1 or v_day < current_date - 3653 then raise exception 'Pick a day in the last ten years'; end if;
  if (select count(*) from runfast.activities where person_id = me) >= 5000 then raise exception 'That is a lot of runs. The log is full.'; end if;
  insert into runfast.activities (id, person_id, sport, day, minutes, miles, effort, note, private, title, started_at, elapsed, gain, high, steps, bests, mini, mine)
  values (p_id, me, 'run', v_day, (p_run->>'minutes')::numeric, (p_run->>'miles')::numeric, (p_run->>'effort')::int, nullif(left(trim(p_run->>'note'), 280), ''), coalesce((p_run->>'private')::boolean, false),
    nullif(left(trim(p_run->>'title'), 60), ''), (p_run->>'started')::timestamptz, (p_run->>'elapsed')::int, (p_run->>'gain')::int, (p_run->>'high')::int, (p_run->>'steps')::int,
    nullif(p_run->'bests', 'null'), nullif(p_run->>'mini', ''), nullif(p_run->>'mine', ''))
  on conflict (id) do update set day = excluded.day, minutes = excluded.minutes, miles = excluded.miles, effort = excluded.effort, note = excluded.note, private = excluded.private,
    title = excluded.title, started_at = excluded.started_at, elapsed = excluded.elapsed, gain = excluded.gain, high = excluded.high, steps = excluded.steps, bests = excluded.bests, mini = coalesce(excluded.mini, runfast.activities.mini), mine = coalesce(excluded.mine, runfast.activities.mine)
    where runfast.activities.person_id = me
  returning id into hit;
  if hit is null then raise exception 'not yours'; end if;
  if jsonb_typeof(tr) = 'object' and length(tr::text) <= 250000 and pg_total_relation_size('runfast.tracks') < 80 * 1024 * 1024 then
    insert into runfast.tracks (activity_id, data) values (p_id, tr) on conflict (activity_id) do update set data = excluded.data;
  end if;
end $$;

-- One run with its map, splits and charts. A friend gets the shared route: nothing near where it started or ended.
create or replace function public.runfast_run(p_token text, p_id uuid) returns jsonb
language plpgsql security definer set search_path = runfast, public as $$
declare me uuid := runfast.who(p_token); a runfast.activities; tr jsonb;
begin
  if not runfast.can_see(p_id, me) then raise exception 'That run is gone, or only they can see it'; end if;
  select * into a from runfast.activities where id = p_id;
  select data into tr from runfast.tracks where activity_id = p_id;
  if a.person_id <> me then tr := tr - 'line' - 'marks'; end if;
  return runfast.act_json(a, me) || jsonb_build_object('track', tr, 'person', (select runfast.person_json(p) from runfast.people p where p.id = a.person_id));
end $$;

create or replace function public.runfast_delete(p_token text, p_id uuid) returns void
language plpgsql security definer set search_path = runfast, public as $$
declare me uuid := runfast.who(p_token);
begin delete from runfast.activities where id = p_id and person_id = me; end $$;

create or replace function public.runfast_cheer(p_token text, p_id uuid, p_on boolean) returns void
language plpgsql security definer set search_path = runfast, public as $$
declare me uuid := runfast.who(p_token);
begin
  if not runfast.can_see(p_id, me) then raise exception 'not in your crew'; end if;
  if p_on then insert into runfast.cheers (activity_id, person_id) values (p_id, me) on conflict do nothing;
  else delete from runfast.cheers where activity_id = p_id and person_id = me; end if;
end $$;

create or replace function public.runfast_comment(p_token text, p_id uuid, p_body text) returns void
language plpgsql security definer set search_path = runfast, public as $$
declare me uuid := runfast.who(p_token);
begin
  if not runfast.can_see(p_id, me) then raise exception 'not in your crew'; end if;
  if (select count(*) from runfast.comments where activity_id = p_id) >= 100 then raise exception 'That is plenty of comments'; end if;
  insert into runfast.comments (activity_id, person_id, body) values (p_id, me, left(trim(p_body), 280));
end $$;

create or replace function public.runfast_comment_delete(p_token text, p_id uuid) returns void
language plpgsql security definer set search_path = runfast, public as $$
declare me uuid := runfast.who(p_token);
begin delete from runfast.comments where id = p_id and person_id = me; end $$;

-- ---------- goals ----------
create or replace function public.runfast_goal_set(p_token text, p_id uuid, p_metric text, p_sport text, p_target numeric, p_today date) returns void
language plpgsql security definer set search_path = runfast, public as $$
declare me uuid := runfast.who(p_token); t date := runfast.today(p_today); g runfast.goals;
begin
  if p_id is not null then
    select * into g from runfast.goals where id = p_id and person_id = me and ended_on is null;
    if g.id is null then raise exception 'That goal is gone'; end if;
    if g.started_on >= date_trunc('week', t)::date then
      update runfast.goals set metric = p_metric, sport = p_sport, target = p_target where id = g.id;
      return;
    end if;
    update runfast.goals set ended_on = t where id = g.id;
  elsif (select count(*) from runfast.goals where person_id = me and ended_on is null) >= 3 then
    raise exception 'Three goals is the most';
  end if;
  insert into runfast.goals (person_id, metric, sport, target, started_on) values (me, p_metric, p_sport, p_target, t);
end $$;

create or replace function public.runfast_goal_end(p_token text, p_id uuid, p_today date) returns void
language plpgsql security definer set search_path = runfast, public as $$
declare me uuid := runfast.who(p_token);
begin
  if (select count(*) from runfast.goals where person_id = me and ended_on is null) <= 1 then raise exception 'Keep one goal so your lane has somewhere to go'; end if;
  update runfast.goals set ended_on = runfast.today(p_today) where id = p_id and person_id = me and ended_on is null;
end $$;

-- ---------- the coach ----------
-- Null takes the plan down.
create or replace function public.runfast_plan_set(p_token text, p_plan jsonb) returns void
language plpgsql security definer set search_path = runfast, public as $$
declare me uuid := runfast.who(p_token);
begin
  if p_plan is null or jsonb_typeof(p_plan) = 'null' then delete from runfast.plans where person_id = me; return; end if;
  insert into runfast.plans (person_id, race, race_day, starts, data) values (me, p_plan->>'race', (p_plan->>'day')::date, (p_plan->>'starts')::date, p_plan)
  on conflict (person_id) do update set race = excluded.race, race_day = excluded.race_day, starts = excluded.starts, data = excluded.data, updated_at = now();
end $$;

-- ---------- challenges ----------
create or replace function public.runfast_challenge_new(p_token text, p_crew uuid, p_name text, p_kind text, p_metric text, p_sport text, p_target numeric, p_starts date, p_ends date)
returns void language plpgsql security definer set search_path = runfast, public as $$
declare me uuid := runfast.who(p_token);
begin
  if not runfast.is_member(p_crew, me) then raise exception 'not in this crew'; end if;
  if p_starts < current_date - 31 or p_ends < current_date - 1 then raise exception 'Pick an end date that is still ahead'; end if;
  if (select count(*) from runfast.challenges where crew_id = p_crew and ends >= current_date) >= 3 then raise exception 'Three challenges at once is the most'; end if;
  insert into runfast.challenges (crew_id, created_by, name, kind, metric, sport, target, starts, ends)
  values (p_crew, me, left(trim(p_name), 40), p_kind, p_metric, p_sport, case when p_kind = 'together' then p_target end, p_starts, p_ends);
end $$;

create or replace function public.runfast_challenge_delete(p_token text, p_id uuid) returns void
language plpgsql security definer set search_path = runfast, public as $$
declare me uuid := runfast.who(p_token);
begin
  delete from runfast.challenges where id = p_id and created_by = me;
  if not found then raise exception 'Only the person who started it can take it down'; end if;
end $$;

-- ---------- notes to Dixon ----------
-- Safe to repeat, like a workout. Words can still be changed until someone starts on the note.
create or replace function public.runfast_note_send(p_token text, p_id uuid, p_words text, p_place text, p_info jsonb) returns void
language plpgsql security definer set search_path = runfast, public as $$
declare me uuid := runfast.who(p_token); hit uuid;
begin
  if not exists (select 1 from runfast.notes where id = p_id) and (select count(*) from runfast.notes where person_id = me) >= 300 then raise exception 'That is a lot of notes. Tell Dixon in person.'; end if;
  insert into runfast.notes (id, person_id, words, place, info) values (p_id, me, left(trim(p_words), 2000), left(coalesce(p_place, ''), 80), coalesce(p_info, '{}'))
  on conflict (id) do update set words = excluded.words where runfast.notes.person_id = me and (runfast.notes.stage = 'sent' or runfast.notes.words = excluded.words)
  returning id into hit;
  if hit is null then raise exception 'Dixon already started on that one. Add another note instead.'; end if;
end $$;

create or replace function public.runfast_note_remove(p_token text, p_id uuid) returns void
language plpgsql security definer set search_path = runfast, public as $$
declare me uuid := runfast.who(p_token);
begin
  delete from runfast.notes where id = p_id and person_id = me and stage = 'sent';
  if not found and exists (select 1 from runfast.notes where id = p_id and person_id = me) then raise exception 'Dixon already started on that one'; end if;
end $$;

create or replace function public.runfast_note_answer(p_token text, p_id uuid, p_answer text) returns void
language plpgsql security definer set search_path = runfast, public as $$
declare me uuid := runfast.who(p_token);
begin
  update runfast.notes set answer = left(trim(p_answer), 1000), stage = 'sent', seen_at = now()
   where id = p_id and person_id = me and stage = 'question' and trim(p_answer) <> '';
  if not found then raise exception 'That question is already answered'; end if;
end $$;

-- What I sent and where each one stands. Reading the list marks the answers seen; `fresh` says which were new.
create or replace function public.runfast_notes(p_token text) returns jsonb
language plpgsql security definer set search_path = runfast, public as $$
declare me uuid := runfast.who(p_token); out jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'words', n.words, 'place', n.place, 'stage', n.stage, 'reply', n.reply, 'options', n.options,
    'answer', n.answer, 'at', n.created_at, 'fresh', n.desk_at > coalesce(n.seen_at, '-infinity')) order by n.created_at desc), '[]') into out
    from runfast.notes n where n.person_id = me;
  update runfast.notes set seen_at = now() where person_id = me and desk_at > coalesce(seen_at, '-infinity');
  return out;
end $$;

-- Only the public functions can be called from outside.
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'runfast' or (n.nspname = 'public' and p.proname like 'runfast\_%') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.nspname = 'public' then execute format('grant execute on function %s to anon, authenticated', f.sig); end if;
  end loop;
end $$;

-- For Lenny only (service_role): notes waiting on Dixon, so he can be told. Named without the underscore on purpose:
-- the loop above opens every public.runfast_* function to the app, and this one must never be. ZZ people are the tests.
create or replace function public.runfastdesk() returns jsonb
language sql security definer set search_path = runfast, public as $$
  select coalesce(jsonb_agg(jsonb_build_object('n', n.n, 'who', p.name, 'place', n.place, 'words', left(n.words, 300), 'answer', left(n.answer, 300),
    'at', case when n.answer is null then n.created_at else n.seen_at end, 'error', n.info ? 'error') order by n.n), '[]')
    from runfast.notes n join runfast.people p on p.id = n.person_id
   where n.stage = 'sent' and p.name not like 'ZZ%';
$$;
revoke all on function public.runfastdesk() from public, anon, authenticated;
grant execute on function public.runfastdesk() to service_role;
