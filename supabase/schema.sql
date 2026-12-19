-- Time Crystal: profile + leaderboard schema.
-- Run this once in the Supabase project's SQL editor (Database > SQL Editor > New query).

create table if not exists profiles (
  id text primary key,                 -- 7-digit numeric string, e.g. "0481923"
  nickname text unique not null,
  password_hash text not null,
  avatar_color text not null,          -- hex color for the plain-color-bar avatar
  created_at timestamptz not null default now()
);

create table if not exists best_runs (
  profile_id text not null references profiles(id) on delete cascade,
  level_id int not null,
  time_ms int not null,
  kills int not null default 0,
  secrets int not null default 0,
  completed_at timestamptz not null default now(),
  primary key (profile_id, level_id)
);

create index if not exists best_runs_level_time_idx on best_runs (level_id, time_ms asc);

-- Gacha collection (run this once on an existing project too — it is safe to re-run).
-- emerald_shards: currency found hidden in levels. owned_characters: gacha heroes the player has unlocked.
alter table profiles add column if not exists emerald_shards int not null default 0;
alter table profiles add column if not exists owned_characters text[] not null default '{}';

-- Hero levelling (signed-in players; safe to re-run).
-- aizodon: currency earned by finishing levels quickly. character_levels: { heroId: level }.
-- aizodon_claimed_at: when the last run reward was paid, used to reject forged rapid claims.
alter table profiles add column if not exists aizodon int not null default 0;
alter table profiles add column if not exists character_levels jsonb not null default '{}';
alter table profiles add column if not exists aizodon_claimed_at timestamptz;

-- Avatars and richer profiles (safe to re-run).
-- avatar_pixels: 1024 characters for a 32x32 pixel avatar (null = show the player's initial).
-- last_seen_at: when they were last online. recent_characters: heroes they picked most recently.
alter table profiles add column if not exists avatar_pixels text;
alter table profiles add column if not exists last_seen_at timestamptz;
alter table profiles add column if not exists recent_characters text[] not null default '{}';

-- Skills bought with Aizodon (safe to re-run). { "owned": [skillId], "equipped": { heroId: skillId } }
alter table profiles add column if not exists skills jsonb not null default '{}';

-- Public levels made in the level builder (safe to re-run).
-- data: { rows, dark, start, enemies, crystalPath } in the same text format as the built-in 3D maps.
create table if not exists custom_levels (
  id bigserial primary key,
  author_id text not null references profiles(id) on delete cascade,
  name text not null,
  mode text not null check (mode in ('2d', '3d')),
  data jsonb not null,
  plays int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists custom_levels_created_idx on custom_levels (created_at desc);
create index if not exists custom_levels_author_idx on custom_levels (author_id);

-- Update 10: public level verification (safe to re-run).
-- A new public level stays hidden until its creator beats it once; verified_at is when they did,
-- verify_time_ms their clear time. Each verified level also gets its own World's Best list in best_runs
-- (level_id = 100000 + the level's id).
alter table custom_levels add column if not exists verified_at timestamptz;
alter table custom_levels add column if not exists verify_time_ms int;
create index if not exists custom_levels_verified_idx on custom_levels (verified_at);

-- Update 10: display names (safe to re-run). nickname stays the permanent username used to log in;
-- display_name is what everyone sees (null = show the username). It can change once every 5 days.
alter table profiles add column if not exists display_name text;
alter table profiles add column if not exists display_name_changed_at timestamptz;

-- Update 10.5.0 (safe to re-run).
-- notifications: messages shown to a player next time they open the site (e.g. a warning for a rejected run).
create table if not exists notifications (
  id bigserial primary key,
  profile_id text not null references public.profiles(id) on delete cascade,
  kind text not null default 'info',
  title text not null,
  message text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists notifications_unread_idx on notifications (profile_id, read_at);
-- hero_cards: card gacha progress, { heroId: cards collected }.
alter table public.profiles add column if not exists hero_cards jsonb not null default '{}';
-- craze_scores: best Multienemy Craze score per player and round length (minutes).
create table if not exists craze_scores (
  profile_id text not null references public.profiles(id) on delete cascade,
  minutes int not null,
  kills int not null,
  duration_ms int not null,
  achieved_at timestamptz not null default now(),
  primary key (profile_id, minutes)
);
create index if not exists craze_scores_rank_idx on craze_scores (minutes, kills desc);

-- Admins and chat (safe to re-run).
-- is_admin: can use /admin (fix records, warn players, make admins) and the Admin chat.
alter table public.profiles add column if not exists is_admin boolean not null default false;
create table if not exists admin_log (
  id bigserial primary key,
  admin_id text not null references public.profiles(id) on delete cascade,
  target_id text,
  action text not null,
  detail text,
  created_at timestamptz not null default now()
);
create index if not exists admin_log_target_idx on admin_log (target_id, created_at desc);
-- chat_messages: the World chat (everyone) and the Admin chat (admins only).
create table if not exists chat_messages (
  id bigserial primary key,
  channel text not null check (channel in ('world', 'admin', 'island')),
  profile_id text not null references public.profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists chat_messages_channel_idx on chat_messages (channel, id desc);
create index if not exists chat_messages_author_idx on chat_messages (profile_id, created_at desc);

-- Cheat catcher (safe to re-run).
-- cheat_reports: runs the catcher refused ('open') or records that look suspicious ('review'), with the replay
-- so admins can watch how it was done; admins mark them 'confirmed' or 'cleared'.
create table if not exists cheat_reports (
  id bigserial primary key,
  profile_id text not null references public.profiles(id) on delete cascade,
  level_id int not null,
  level_name text not null,
  time_ms int not null,
  reason text not null,
  status text not null default 'open' check (status in ('open', 'review', 'confirmed', 'cleared')),
  replay jsonb,
  level_snapshot jsonb,
  created_at timestamptz not null default now(),
  reviewed_by text,
  reviewed_at timestamptz
);
create index if not exists cheat_reports_status_idx on cheat_reports (status, created_at desc);
create index if not exists cheat_reports_player_idx on cheat_reports (profile_id, level_id, created_at desc);
-- run_replays: the replay of each player's best run on each level, so any record can be watched.
create table if not exists run_replays (
  profile_id text not null references public.profiles(id) on delete cascade,
  level_id int not null,
  time_ms int not null,
  replay jsonb,
  created_at timestamptz not null default now(),
  primary key (profile_id, level_id)
);

-- Email linking, tryouts on the profile, daily rewards, trading (safe to re-run).
-- email: optional and private (only the player sees it). trials: { heroId: ends at } (admins can give tryouts).
-- daily: { day, spun, progress, claimed } for the daily wheel and quests.
alter table public.profiles add column if not exists email text;
create unique index if not exists profiles_email_idx on public.profiles (lower(email)) where email is not null;
alter table public.profiles add column if not exists trials jsonb not null default '{}';
alter table public.profiles add column if not exists daily jsonb not null default '{}';
-- trades: an offer of shards and hero cards for shards and hero cards.
create table if not exists trades (
  id bigserial primary key,
  from_id text not null references public.profiles(id) on delete cascade,
  to_id text not null references public.profiles(id) on delete cascade,
  give jsonb not null default '{}',
  want jsonb not null default '{}',
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists trades_to_idx on trades (to_id, status);
create index if not exists trades_from_idx on trades (from_id, status);
-- accept_trade: checks both players still have what they're trading and swaps it all in one go.
create or replace function accept_trade(p_trade bigint, p_by text) returns text
language plpgsql as $$
declare
  t trades%rowtype;
  a public.profiles%rowtype;
  b public.profiles%rowtype;
  k text;
  v int;
  gs int;
  ws int;
begin
  select * into t from trades where id = p_trade for update;
  if not found then return 'That trade doesn''t exist.'; end if;
  if t.status <> 'pending' then return 'That trade is already finished.'; end if;
  if t.to_id <> p_by then return 'This offer isn''t for you.'; end if;
  select * into a from public.profiles where id = t.from_id for update;
  select * into b from public.profiles where id = t.to_id for update;
  gs := coalesce((t.give->>'shards')::int, 0);
  ws := coalesce((t.want->>'shards')::int, 0);
  if a.emerald_shards < gs then return 'They don''t have the shards they offered any more.'; end if;
  if b.emerald_shards < ws then return 'You don''t have enough Emerald Shards.'; end if;
  for k, v in select key, value::int from jsonb_each_text(coalesce(t.give->'cards', '{}')) loop
    if k = any(a.owned_characters) then return 'They own that hero now, so those cards can''t be traded.'; end if;
    if coalesce((a.hero_cards->>k)::int, 0) < v then return 'They don''t have those cards any more.'; end if;
  end loop;
  for k, v in select key, value::int from jsonb_each_text(coalesce(t.want->'cards', '{}')) loop
    if k = any(b.owned_characters) then return 'You own that hero, so those cards can''t be traded.'; end if;
    if coalesce((b.hero_cards->>k)::int, 0) < v then return 'You don''t have those cards.'; end if;
  end loop;
  for k, v in select key, value::int from jsonb_each_text(coalesce(t.give->'cards', '{}')) loop
    a.hero_cards := jsonb_set(a.hero_cards, array[k], to_jsonb(coalesce((a.hero_cards->>k)::int, 0) - v));
    b.hero_cards := jsonb_set(b.hero_cards, array[k], to_jsonb(coalesce((b.hero_cards->>k)::int, 0) + v));
  end loop;
  for k, v in select key, value::int from jsonb_each_text(coalesce(t.want->'cards', '{}')) loop
    b.hero_cards := jsonb_set(b.hero_cards, array[k], to_jsonb(coalesce((b.hero_cards->>k)::int, 0) - v));
    a.hero_cards := jsonb_set(a.hero_cards, array[k], to_jsonb(coalesce((a.hero_cards->>k)::int, 0) + v));
  end loop;
  update public.profiles set emerald_shards = a.emerald_shards - gs + ws, hero_cards = a.hero_cards where id = a.id;
  update public.profiles set emerald_shards = b.emerald_shards - ws + gs, hero_cards = b.hero_cards where id = b.id;
  update trades set status = 'accepted', decided_at = now() where id = t.id;
  return 'ok';
end;
$$;

-- PvP races (safe to re-run).
-- pvp_rating: Elo-style rating (start 1000). pvp_matches: a race against a ghost (a recorded run) or a live player.
alter table public.profiles add column if not exists pvp_rating int not null default 1000;
alter table public.profiles add column if not exists pvp_wins int not null default 0;
alter table public.profiles add column if not exists pvp_losses int not null default 0;
create table if not exists pvp_matches (
  id bigserial primary key,
  mode text not null check (mode in ('ghost', 'live')),
  level_id int not null,
  a_id text not null references public.profiles(id) on delete cascade,
  b_id text references public.profiles(id) on delete cascade,
  status text not null default 'waiting' check (status in ('waiting', 'ready', 'done', 'cancelled')),
  start_at timestamptz,
  a_pos jsonb,
  b_pos jsonb,
  a_time_ms int,
  b_time_ms int,
  winner_id text,
  a_change int,
  b_change int,
  reward int not null default 0,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists pvp_matches_waiting_idx on pvp_matches (status, mode, created_at);
create index if not exists pvp_matches_player_idx on pvp_matches (a_id, mode, finished_at desc);
create index if not exists profiles_pvp_rating_idx on public.profiles (pvp_rating desc);

-- PvP arena fights and challenges (safe to re-run).
-- kind: a live match is either a 'race' or an 'arena' fight (arena rows use level_id 0).
-- invite: a challenge sent to one player (b_id is set from the start), not a queue match.
alter table pvp_matches add column if not exists kind text not null default 'race';
alter table pvp_matches add column if not exists invite boolean not null default false;
do $$ begin
  alter table pvp_matches add constraint pvp_matches_kind_check check (kind in ('race', 'arena'));
exception when duplicate_object then null; end $$;
create index if not exists pvp_matches_invite_idx on pvp_matches (b_id, status) where invite;

-- Admin tiers (safe to re-run). 11 admin spots: 1 godly (lavatatorr), 1 co, 3 ultra, 4 super, 2 admin.
alter table public.profiles add column if not exists admin_tier text;
do $$ begin
  alter table public.profiles add constraint profiles_admin_tier_check check (admin_tier is null or admin_tier in ('admin', 'super', 'ultra', 'co', 'godly'));
exception when duplicate_object then null; end $$;
update public.profiles set admin_tier = 'admin' where is_admin = true and admin_tier is null;
update public.profiles set is_admin = true, admin_tier = 'godly' where lower(nickname) = 'lavatatorr';

-- World Tour event (safe to re-run). world_tour: { cards: { heroId: n }, day, today: { heroId: n }, used: [run start times] }.
alter table public.profiles add column if not exists world_tour jsonb not null default '{}';
alter table public.profiles add column if not exists world_tour_rev int not null default 0;

-- Top 3 hero vote (safe to re-run). hero_votes: [first, second, third] hero ids, or [] before voting.
alter table public.profiles add column if not exists hero_votes jsonb not null default '[]';

-- Kerbe Der Vija Copa, the Cup of Unity (safe to re-run).
-- profiles.kdv: the player's squad, redraws and league season. Tournaments between players have their own tables.
alter table public.profiles add column if not exists kdv jsonb not null default '{}';
alter table public.profiles add column if not exists kdv_rev int not null default 0;
create table if not exists kdv_tournaments (
  id bigserial primary key,
  name text not null,
  status text not null default 'signup' check (status in ('signup', 'running', 'finished')),
  created_by text,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);
create table if not exists kdv_entries (
  tournament_id bigint not null references kdv_tournaments(id) on delete cascade,
  profile_id text not null references public.profiles(id) on delete cascade,
  team jsonb not null,
  joined_at timestamptz not null default now(),
  primary key (tournament_id, profile_id)
);
create table if not exists kdv_matches (
  id bigserial primary key,
  tournament_id bigint not null references kdv_tournaments(id) on delete cascade,
  a_id text not null references public.profiles(id) on delete cascade,
  b_id text not null references public.profiles(id) on delete cascade,
  status text not null default 'waiting' check (status in ('waiting', 'live', 'done')),
  state jsonb,
  orders jsonb not null default '{}',
  round_started_at timestamptz,
  winner_id text,
  a_kos int not null default 0,
  b_kos int not null default 0,
  rev int not null default 0,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

-- Feedback to the admins (safe to re-run).
create table if not exists feedback (
  id bigserial primary key,
  profile_id text not null references public.profiles(id) on delete cascade,
  kind text not null default 'idea' check (kind in ('idea', 'bug', 'report', 'other')),
  message text not null,
  status text not null default 'open' check (status in ('open', 'done')),
  reply text,
  replied_by text,
  created_at timestamptz not null default now()
);
create index if not exists feedback_status_idx on feedback (status, id desc);
create index if not exists feedback_player_idx on feedback (profile_id, id desc);

-- Tournament settings, rounds and live matchups (safe to re-run).
alter table kdv_tournaments add column if not exists settings jsonb not null default '{}';
alter table kdv_tournaments add column if not exists plan jsonb;
alter table kdv_tournaments add column if not exists rev int not null default 0;
alter table kdv_tournaments add column if not exists champion text;
alter table kdv_tournaments add column if not exists champion_id text;
alter table kdv_matches add column if not exists round int not null default 0;
alter table kdv_matches add column if not exists stage text not null default 'league';
alter table kdv_matches add column if not exists group_no int not null default 0;
alter table kdv_matches add column if not exists leg int not null default 1;
alter table kdv_matches add column if not exists deadline timestamptz;
alter table kdv_matches add column if not exists a_here boolean not null default false;
alter table kdv_matches add column if not exists b_here boolean not null default false;
alter table kdv_matches add column if not exists forfeit text;
-- computer teams ('ai:...') can play, and two teams can meet more than once (two legs, then the knockout)
alter table kdv_matches drop constraint if exists kdv_matches_a_id_fkey;
alter table kdv_matches drop constraint if exists kdv_matches_b_id_fkey;
drop index if exists kdv_matches_pair_idx;
create unique index if not exists kdv_matches_round_idx on kdv_matches (tournament_id, round, a_id, b_id);
create index if not exists kdv_matches_a_idx on kdv_matches (a_id, status);
create index if not exists kdv_matches_b_idx on kdv_matches (b_id, status);

-- Main-game leagues (safe to re-run).
create table if not exists league_seasons (
  id bigserial primary key,
  number int not null,
  status text not null default 'running' check (status in ('running', 'finals', 'done')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  modes jsonb not null default '{}',
  finals jsonb,
  rev int not null default 0
);
-- only one season runs at a time
create unique index if not exists league_one_running_idx on league_seasons (status) where status = 'running';
create table if not exists league_members (
  season_id bigint not null references league_seasons(id) on delete cascade,
  profile_id text not null references public.profiles(id) on delete cascade,
  tier int not null,
  joined_at timestamptz not null default now(),
  primary key (season_id, profile_id)
);
create table if not exists league_times (
  season_id bigint not null references league_seasons(id) on delete cascade,
  stage text not null default 'season' check (stage in ('season', 'semi', 'final')),
  profile_id text not null references public.profiles(id) on delete cascade,
  level_id int not null,
  time_ms int not null,
  set_at timestamptz not null default now(),
  primary key (season_id, stage, profile_id, level_id)
);

-- Rift Run (safe to re-run).
create table if not exists rift_runs (
  id bigserial primary key,
  profile_id text not null references public.profiles(id) on delete cascade,
  hero_id text not null,
  seed int not null,
  floor int not null default 0,
  status text not null default 'active' check (status in ('active', 'over')),
  boons jsonb not null default '[]',
  offered jsonb,
  in_floor boolean not null default false,
  floor_started_at timestamptz,
  rev int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists rift_runs_player_idx on rift_runs (profile_id, status, id desc);
create table if not exists rift_players (
  profile_id text primary key references public.profiles(id) on delete cascade,
  best_floor int not null default 0,
  best_hero text,
  best_at timestamptz,
  day text,
  day_shards int not null default 0
);
create index if not exists rift_best_idx on rift_players (best_floor desc, best_at);

-- Lock the new tables to the game's server (it uses the service role key, which isn't affected). Safe to re-run.
alter table kdv_tournaments enable row level security;
alter table kdv_entries enable row level security;
alter table kdv_matches enable row level security;
alter table feedback enable row level security;
alter table league_seasons enable row level security;
alter table league_members enable row level security;
alter table league_times enable row level security;
alter table rift_runs enable row level security;
alter table rift_players enable row level security;

-- Rank quests (safe to re-run). quests: the ids of the quests a player has solved.
alter table public.profiles add column if not exists quests jsonb not null default '[]';

-- Divisions: everyone is in one, and points are counted a new way (safe to re-run).
-- system 2 = divisions. Any older race or PvP league season is closed automatically the first time divisions start.
alter table league_seasons add column if not exists system int not null default 1;

-- The open world (the Island): the XP a player has earned there (safe to re-run).
alter table public.profiles add column if not exists world jsonb not null default '{}';

-- Crystal Stack world rank (safe to re-run). Scores are checked by replaying the taps on the server.
create table if not exists stack_scores (
  profile_id text primary key references public.profiles(id) on delete cascade,
  best int not null default 0,
  best_at timestamptz
);
create index if not exists stack_best_idx on stack_scores (best desc, best_at);
create table if not exists stack_runs (
  id bigserial primary key,
  profile_id text not null references public.profiles(id) on delete cascade,
  score int not null,
  at timestamptz not null default now()
);
create index if not exists stack_runs_at_idx on stack_runs (at);
alter table stack_scores enable row level security;
alter table stack_runs enable row level security;

-- Divisions: everyone is told once which division they are in.
alter table league_seasons add column if not exists pinged boolean not null default false;

-- The open world: one shared world for everyone (safe to re-run).
create table if not exists world_players (
  profile_id text primary key references public.profiles(id) on delete cascade,
  name text not null default '',
  hero text not null default 'wanderer',
  x real not null default 0,
  z real not null default 0,
  yaw real not null default 0,
  hp int not null default 100,
  max_hp int not null default 100,
  level int not null default 1,
  pvp boolean not null default false,
  effects jsonb not null default '{}',
  pending int not null default 0,
  last_hit_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists world_players_seen_idx on world_players (updated_at);
-- every chest can be picked up once
create table if not exists world_claims (
  spawn_key text primary key,
  profile_id text not null,
  item_id text not null,
  at timestamptz not null default now()
);
-- who owns which item card (each card has a limit on owners)
create table if not exists world_item_owners (
  item_id text not null,
  profile_id text not null references public.profiles(id) on delete cascade,
  at timestamptz not null default now(),
  primary key (item_id, profile_id)
);
-- one house each
create table if not exists world_houses (
  house_id text primary key,
  profile_id text unique references public.profiles(id) on delete cascade,
  name text not null default '',
  at timestamptz not null default now()
);
alter table world_players enable row level security;
alter table world_claims enable row level security;
alter table world_item_owners enable row level security;
alter table world_houses enable row level security;

-- The world, part 2: avatars and smoother movement (safe to re-run).
alter table world_players add column if not exists vx real not null default 0;
alter table world_players add column if not exists vz real not null default 0;
alter table world_players add column if not exists look jsonb;

-- World items: they lie out on the islands and move about; every card has a few uses (safe to re-run).
create table if not exists world_spawns (
  id bigserial primary key,
  item_id text not null,
  x real not null,
  z real not null,
  expires_at timestamptz not null
);
create index if not exists world_spawns_expiry_idx on world_spawns (expires_at);
alter table world_item_owners add column if not exists uses int;
alter table world_spawns enable row level security;

-- The island chat (inside the 3D island world) gets its own channel (safe to re-run).
alter table chat_messages drop constraint if exists chat_messages_channel_check;
alter table chat_messages add constraint chat_messages_channel_check check (channel in ('world', 'admin', 'island'));

-- Boss raids: one shared health bar per raid boss, fought by everyone together (safe to re-run).
create table if not exists world_raids (
  id text primary key,
  hp bigint not null,
  max_hp bigint not null,
  round int not null default 1,
  defeated_at timestamptz,
  damage jsonb not null default '{}'::jsonb
);
alter table world_raids enable row level security;

-- Update 33: the Island is invite-only, Teams Battle, guestbooks (safe to re-run).
create table if not exists world_access (
  profile_id text primary key references public.profiles(id) on delete cascade,
  granted_by text,
  at timestamptz not null default now()
);
create table if not exists world_settings (
  id text primary key,
  data jsonb not null default '{}'::jsonb
);
create table if not exists world_teams (
  profile_id text primary key references public.profiles(id) on delete cascade,
  team text not null,
  points int not null default 0,
  season int not null default 1,
  name text not null default ''
);
create table if not exists world_visits (
  sign_id text not null,
  profile_id text not null references public.profiles(id) on delete cascade,
  name text not null default '',
  at timestamptz not null default now(),
  primary key (sign_id, profile_id)
);
alter table world_access enable row level security;
alter table world_settings enable row level security;
alter table world_teams enable row level security;
alter table world_visits enable row level security;

-- Nations: a shared map game.
create table if not exists nations_players (
  profile_id text primary key references public.profiles(id) on delete cascade,
  name text not null default '',
  nation text not null,
  day int not null default 0,
  used int not null default 0,
  deeds int not null default 0,
  festival_day int not null default -1,
  joined_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
create table if not exists nations_state (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  v int not null default 1
);
create table if not exists nations_feed (
  id bigserial primary key,
  profile_id text,
  name text not null default '',
  nation text not null default '',
  kind text not null default '',
  text text not null,
  at timestamptz not null default now()
);
create index if not exists nations_feed_recent on nations_feed (id desc);
alter table nations_players enable row level security;
alter table nations_state enable row level security;
alter table nations_feed enable row level security;

-- Regnum: rule a kingdom (safe to re-run).
create table if not exists regnum_kingdoms (
  profile_id text primary key references public.profiles(id) on delete cascade,
  name text not null default '',
  data jsonb not null default '{}'::jsonb,
  power int not null default 0,
  alliance text,
  v int not null default 1,
  updated_at timestamptz not null default now()
);
create index if not exists regnum_kingdoms_power on regnum_kingdoms (power desc);
create table if not exists regnum_alliances (
  id text primary key,
  name text not null,
  banner text not null default '🦁',
  leader text not null,
  data jsonb not null default '{}'::jsonb,
  v int not null default 1,
  created_at timestamptz not null default now()
);
create table if not exists regnum_glory (
  id bigserial primary key,
  profile_id text not null references public.profiles(id) on delete cascade,
  glory int not null,
  at timestamptz not null default now()
);
create index if not exists regnum_glory_at on regnum_glory (at);
alter table regnum_kingdoms enable row level security;
alter table regnum_alliances enable row level security;
alter table regnum_glory enable row level security;

-- Rank quests are only ever added, in one step (so two checks at once can't wipe out quests). Safe to re-run.
create or replace function public.add_quests(pid text, ids jsonb) returns jsonb
language sql as $$
  update public.profiles
  set quests = (select coalesce(jsonb_agg(distinct q), '[]'::jsonb) from jsonb_array_elements_text(coalesce(quests, '[]'::jsonb) || ids) as q)
  where id = pid
  returning quests;
$$;

-- Update 19.6: phone and computer notifications (Web Push). One row per browser that said yes.
create table if not exists push_subscriptions (
  endpoint text primary key,
  profile_id text not null references public.profiles(id) on delete cascade,
  p256dh text,
  auth text,
  prefs jsonb not null default '{}',
  site text,
  chat_at timestamptz,
  last_title text,
  last_body text,
  last_url text,
  last_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_profile_idx on push_subscriptions (profile_id);
alter table push_subscriptions enable row level security;

-- Update 19.6: Daisanshinkan Academy
create table if not exists academy_students (
  profile_id text primary key references public.profiles(id) on delete cascade,
  house text not null,
  credits int not null default 0,
  best jsonb not null default '{}',
  graduated boolean not null default false,
  rev int not null default 0,
  joined_at timestamptz not null default now()
);
create index if not exists academy_students_credits_idx on academy_students (credits desc);
create table if not exists academy_lessons (
  id bigserial primary key,
  profile_id text not null references public.profiles(id) on delete cascade,
  house text not null,
  class_id text not null,
  score real not null,
  grade text not null,
  credits int not null,
  at timestamptz not null default now()
);
create index if not exists academy_lessons_at_idx on academy_lessons (at);
alter table academy_students enable row level security;
alter table academy_lessons enable row level security;

-- Update 19.7: Crystal Royale (battle royale rooms, joined with a code). Safe to re-run.
create table if not exists royale_rooms (
  code text primary key,
  host_id text not null,
  status text not null default 'lobby', -- lobby, playing, done
  pick_mode text not null default 'vote', -- vote (everyone) or host
  host_stage text,
  stage text,
  tied int not null default 0, -- how many stages shared the most votes
  round int not null default 0,
  starters int not null default 0, -- 1 = practice on your own
  ring jsonb,
  starts_at timestamptz,
  winner_id text,
  feed jsonb not null default '[]',
  created_at timestamptz not null default now(),
  touched_at timestamptz not null default now()
);
create table if not exists royale_players (
  code text not null references royale_rooms(code) on delete cascade,
  profile_id text not null references public.profiles(id) on delete cascade,
  name text not null,
  hero text not null,
  weapon text not null default 'rifle',
  vote text,
  seat int not null default 0,
  playing boolean not null default false, -- in the match being played (not just waiting in the room)
  hp real not null default 100,
  lives int not null default 3,
  kills int not null default 0,
  wins int not null default 0,
  place int,
  safe_until timestamptz,
  hit_at timestamptz,
  state jsonb not null default '{}', -- where they are and what they just fired, for everyone else to draw
  ticked_at timestamptz,
  seen_at timestamptz not null default now(),
  joined_at timestamptz not null default now(),
  primary key (code, profile_id)
);
alter table royale_rooms enable row level security;
alter table royale_players enable row level security;

-- One player is hurt. Used only by royale_tick, which holds the room's lock.
create or replace function royale_hurt(p_code text, p_victim text, p_by text, p_with text, p_damage real, p_now timestamptz) returns void language plpgsql as $$
declare
  v royale_players;
  alive int;
begin
  select * into v from royale_players where code = p_code and profile_id = p_victim for update;
  if not found or not v.playing or v.lives <= 0 or p_damage <= 0 or (v.safe_until is not null and v.safe_until > p_now) then return; end if;
  if v.hp - p_damage > 0 then
    update royale_players set hp = v.hp - p_damage, hit_at = p_now where code = p_code and profile_id = p_victim;
    return;
  end if;
  select count(*) into alive from royale_players where code = p_code and playing and lives > 0;
  update royale_players set
    lives = v.lives - 1,
    hp = case when v.lives > 1 then 100 else 0 end,
    hit_at = null,
    safe_until = p_now + interval '3 seconds',
    place = case when v.lives > 1 then null else alive end
  where code = p_code and profile_id = p_victim;
  if p_by is not null and p_by <> p_victim then
    update royale_players set kills = kills + 1 where code = p_code and profile_id = p_by;
  end if;
  -- the last few knockouts, newest last
  update royale_rooms r set feed = (
    select coalesce(jsonb_agg(e order by o), '[]'::jsonb) from (
      select e, o from jsonb_array_elements(r.feed || jsonb_build_array(jsonb_build_object(
        'n', coalesce((r.feed -> -1 ->> 'n')::int, 0) + 1, 'by', p_by, 'who', p_victim, 'with', p_with, 'out', v.lives <= 1))) with ordinality as t(e, o)
      order by o desc limit 6) last
  ) where r.code = p_code;
end $$;

-- One beat of a match: saves where you are, applies the hits you landed, the ring, healing, and who has won, all at
-- once (the room is locked meanwhile, so two people's hits can never overwrite each other). Returns everyone.
create or replace function royale_tick(p_code text, p_me text, p_state jsonb, p_hits jsonb, p_round int) returns jsonb language plpgsql as $$
declare
  r royale_rooms;
  me royale_players;
  h jsonb;
  p record;
  t timestamptz := clock_timestamp();
  ms double precision;
  radius double precision;
  dt double precision;
  alive int;
  champion text;
begin
  select * into r from royale_rooms where code = p_code for update;
  if not found then return null; end if;
  select * into me from royale_players where code = p_code and profile_id = p_me;
  if not found then return null; end if;
  t := clock_timestamp(); -- (after waiting for the lock)

  if r.status = 'playing' and p_round = r.round then
    ms := extract(epoch from (t - r.starts_at)) * 1000;
    dt := least(1.5, greatest(0, extract(epoch from (t - coalesce(me.ticked_at, t)))));
    update royale_players set state = coalesce(p_state, state), seen_at = t, ticked_at = t where code = p_code and profile_id = p_me;
    if ms >= 0 and me.playing and me.lives > 0 then
      -- hits you landed
      for h in select * from jsonb_array_elements(coalesce(p_hits, '[]'::jsonb)) loop
        perform royale_hurt(p_code, h ->> 't', p_me, h ->> 'w', (h ->> 'd')::real, t);
      end loop;
      -- the ring, or getting better
      radius := (r.ring ->> 'r0')::float8 * (1 - greatest(0, least(1, (ms - (r.ring ->> 't0')::float8) / ((r.ring ->> 't1')::float8 - (r.ring ->> 't0')::float8))));
      if sqrt(power(coalesce((p_state ->> 'x')::float8, 0), 2) + power(coalesce((p_state ->> 'z')::float8, 0), 2)) > radius then
        perform royale_hurt(p_code, p_me, null, 'ring', ((r.ring ->> 'dps')::float8 * dt)::real, t);
      else
        update royale_players set hp = least(100, hp + 12 * dt)
          where code = p_code and profile_id = p_me and lives > 0 and hp < 100 and (hit_at is null or hit_at < t - interval '5 seconds');
      end if;
    end if;
    -- anyone who has gone quiet is out
    if ms >= 0 then
      for p in select profile_id from royale_players where code = p_code and playing and lives > 0 and seen_at < t - interval '20 seconds' order by profile_id loop
        select count(*) into alive from royale_players where code = p_code and playing and lives > 0;
        update royale_players set lives = 0, hp = 0, place = alive where code = p_code and profile_id = p.profile_id;
      end loop;
    end if;
    -- the last one standing wins (on your own it's practice, and goes on until you're out)
    select count(*), min(profile_id) into alive, champion from royale_players where code = p_code and playing and lives > 0;
    if alive = 0 or (alive = 1 and r.starters > 1) then
      update royale_rooms set status = 'done', winner_id = case when r.starters > 1 then champion end where code = p_code;
      if r.starters > 1 and champion is not null then
        update royale_players set place = 1, wins = wins + 1 where code = p_code and profile_id = champion;
      end if;
    end if;
    update royale_rooms set touched_at = t where code = p_code and touched_at < t - interval '30 seconds';
  else
    update royale_players set seen_at = t where code = p_code and profile_id = p_me;
  end if;

  select * into r from royale_rooms where code = p_code;
  return jsonb_build_object(
    'now', floor(extract(epoch from t) * 1000),
    'status', r.status, 'round', r.round, 'stage', r.stage, 'ring', r.ring, 'starters', r.starters, 'winner', r.winner_id, 'feed', r.feed,
    'startsAt', floor(extract(epoch from r.starts_at) * 1000),
    'players', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', profile_id, 'name', name, 'hero', hero, 'weapon', weapon, 'seat', seat, 'playing', playing, 'hp', round(hp), 'lives', lives, 'kills', kills, 'place', place,
      'safe', safe_until is not null and safe_until > t, 'at', floor(extract(epoch from coalesce(ticked_at, seen_at)) * 1000), 's', state) order by seat), '[]'::jsonb)
      from royale_players where code = p_code));
end $$;
-- only the game's own server may call these
revoke all on function royale_hurt(text, text, text, text, real, timestamptz) from public, anon, authenticated;
revoke all on function royale_tick(text, text, jsonb, jsonb, int) from public, anon, authenticated;
grant execute on function royale_hurt(text, text, text, text, real, timestamptz) to service_role;
grant execute on function royale_tick(text, text, jsonb, jsonb, int) to service_role;
