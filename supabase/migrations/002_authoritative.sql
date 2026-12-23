-- Etheria authoritative multiplayer. Run after 001_saves.sql.

create table if not exists public.etheria_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Player',
  avatar text not null default 'hero',
  updated_at timestamptz not null default now()
);

create table if not exists public.etheria_characters (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  level integer not null default 1,
  xp integer not null default 0,
  stats jsonb not null default '{}'::jsonb,
  inventory jsonb not null default '{}'::jsonb,
  equipment jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.etheria_players (
  user_id uuid primary key references auth.users(id) on delete cascade,
  room_id text not null default 'world',
  name text not null default 'Player',
  x double precision not null default 0,
  z double precision not null default 0,
  facing double precision not null default 0,
  hp integer not null default 100,
  stamina integer not null default 100,
  session_id text not null default gen_random_uuid()::text,
  revision bigint not null default 1,
  last_move_at timestamptz,
  last_attack_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.etheria_sessions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  room_id text not null,
  session_id text not null,
  connected_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create table if not exists public.etheria_combat_logs (
  id uuid primary key default gen_random_uuid(),
  attacker_id uuid not null,
  target_id uuid not null,
  room_id text not null,
  damage integer not null,
  accepted boolean not null,
  reason text,
  created_at timestamptz not null default now()
);

create table if not exists public.etheria_attack_requests (
  request_id text primary key,
  attacker_id uuid not null,
  target_id uuid not null,
  room_id text not null,
  damage integer not null,
  target_hp integer not null,
  created_at timestamptz not null default now()
);

create table if not exists public.etheria_chat_messages (
  id uuid primary key default gen_random_uuid(),
  room_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  message text not null check (char_length(message) between 1 and 500),
  created_at timestamptz not null default now()
);

create table if not exists public.etheria_parties (
  id uuid primary key default gen_random_uuid(),
  room_id text not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.etheria_party_members (
  party_id uuid not null references public.etheria_parties(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member',
  joined_at timestamptz not null default now(),
  primary key (party_id, user_id)
);

create table if not exists public.etheria_guilds (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.etheria_guild_members (
  guild_id uuid not null references public.etheria_guilds(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member',
  joined_at timestamptz not null default now(),
  primary key (guild_id, user_id)
);

create table if not exists public.etheria_world_entities (
  id text primary key,
  room_id text not null,
  kind text not null,
  x double precision not null,
  z double precision not null,
  hp integer not null default 0,
  state jsonb not null default '{}'::jsonb,
  revision bigint not null default 1,
  updated_at timestamptz not null default now()
);

create table if not exists public.etheria_player_buildings (
  id text primary key,
  room_id text not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  x double precision not null,
  z double precision not null,
  rotation double precision not null default 0,
  hp integer not null default 100,
  state jsonb not null default '{}'::jsonb,
  revision bigint not null default 1,
  updated_at timestamptz not null default now()
);

create table if not exists public.etheria_inventories (
  user_id uuid primary key references auth.users(id) on delete cascade,
  slots jsonb not null default '[]'::jsonb,
  equipment jsonb not null default '{}'::jsonb,
  revision bigint not null default 1,
  updated_at timestamptz not null default now()
);

create table if not exists public.etheria_items (
  id text primary key,
  name text not null,
  rarity text not null,
  stack integer not null default 50,
  data jsonb not null default '{}'::jsonb
);

create table if not exists public.etheria_resources (
  room_id text not null,
  resource_id text not null,
  state jsonb not null default '{}'::jsonb,
  revision bigint not null default 1,
  updated_at timestamptz not null default now(),
  primary key (room_id, resource_id)
);

create table if not exists public.etheria_player_stats (
  user_id uuid primary key references auth.users(id) on delete cascade,
  level integer not null default 1,
  xp integer not null default 0,
  points integer not null default 0,
  stats jsonb not null default '{}'::jsonb,
  spells jsonb not null default '{}'::jsonb
);

create table if not exists public.etheria_player_positions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  room_id text not null,
  x double precision not null,
  z double precision not null,
  facing double precision not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.etheria_game_sessions (
  id uuid primary key default gen_random_uuid(),
  room_id text not null,
  host_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'open',
  created_at timestamptz not null default now()
);

create or replace function public.etheria_touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'etheria_profiles','etheria_characters','etheria_players','etheria_world_entities',
    'etheria_player_buildings','etheria_inventories','etheria_resources','etheria_player_positions'
  ] loop
    execute format('drop trigger if exists %I_touch on public.%I', t, t);
    execute format('create trigger %I_touch before update on public.%I for each row execute function public.etheria_touch_updated_at()', t, t);
  end loop;
end $$;

alter table public.etheria_profiles enable row level security;
alter table public.etheria_characters enable row level security;
alter table public.etheria_players enable row level security;
alter table public.etheria_sessions enable row level security;
alter table public.etheria_combat_logs enable row level security;
alter table public.etheria_attack_requests enable row level security;
alter table public.etheria_chat_messages enable row level security;
alter table public.etheria_parties enable row level security;
alter table public.etheria_party_members enable row level security;
alter table public.etheria_guilds enable row level security;
alter table public.etheria_guild_members enable row level security;
alter table public.etheria_world_entities enable row level security;
alter table public.etheria_player_buildings enable row level security;
alter table public.etheria_inventories enable row level security;
alter table public.etheria_items enable row level security;
alter table public.etheria_resources enable row level security;
alter table public.etheria_player_stats enable row level security;
alter table public.etheria_player_positions enable row level security;
alter table public.etheria_game_sessions enable row level security;

revoke all on all tables in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant select on all tables in schema public to authenticated;
grant insert, update on public.saves to authenticated;
grant select, insert, update on public.etheria_profiles to authenticated;
grant select, insert, update on public.etheria_characters to authenticated;
grant select, insert, update on public.etheria_inventories to authenticated;
grant select, insert, update on public.etheria_player_stats to authenticated;

drop policy if exists "read own profile" on public.etheria_profiles;
create policy "read own profile" on public.etheria_profiles for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "write own profile" on public.etheria_profiles;
create policy "write own profile" on public.etheria_profiles for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "read own character" on public.etheria_characters;
create policy "read own character" on public.etheria_characters for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "write own character" on public.etheria_characters;
create policy "write own character" on public.etheria_characters for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "read own inventory" on public.etheria_inventories;
create policy "read own inventory" on public.etheria_inventories for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "write own inventory" on public.etheria_inventories;
create policy "write own inventory" on public.etheria_inventories for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "read own stats" on public.etheria_player_stats;
create policy "read own stats" on public.etheria_player_stats for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "write own stats" on public.etheria_player_stats;
create policy "write own stats" on public.etheria_player_stats for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create or replace function public.etheria_move(
  p_user_id uuid,
  p_room_id text,
  p_x double precision,
  p_z double precision,
  p_facing double precision
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  p public.etheria_players%rowtype;
  elapsed double precision;
  distance double precision;
  max_distance double precision;
begin
  select * into p from public.etheria_players
    where user_id = p_user_id and room_id = p_room_id;
  if not found then
    return jsonb_build_object('error_code', 'NOT_IN_ROOM');
  end if;
  elapsed := greatest(0.05, extract(epoch from (now() - coalesce(p.last_move_at, now() - interval '1 second'))));
  distance := sqrt(power(p_x - p.x, 2) + power(p_z - p.z, 2));
  max_distance := least(15, elapsed * 7.5 + 0.25);
  if distance > max_distance then
    return jsonb_build_object('error_code', 'TOO_FAR');
  end if;
  p_x := greatest(-600, least(600, p_x));
  p_z := greatest(-600, least(600, p_z));
  update public.etheria_players set
    x = p_x, z = p_z, facing = p_facing,
    revision = p.revision + 1,
    last_move_at = now(), updated_at = now()
    where user_id = p_user_id and room_id = p_room_id;
  return jsonb_build_object(
    'player', jsonb_build_object(
      'user_id', p_user_id, 'room_id', p_room_id, 'x', p_x, 'z', p_z,
      'facing', p_facing, 'revision', p.revision + 1
    )
  );
end $$;

create or replace function public.etheria_attack(
  p_attacker_id uuid,
  p_room_id text,
  p_target_id uuid,
  p_weapon text,
  p_request_id text,
  p_damage integer
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  attacker public.etheria_players%rowtype;
  target public.etheria_players%rowtype;
  duplicate public.etheria_attack_requests%rowtype;
  target_hp integer;
begin
  select * into duplicate from public.etheria_attack_requests where request_id = p_request_id;
  if found then
    return jsonb_build_object(
      'accepted', true, 'duplicate', true,
      'damage', duplicate.damage, 'target_hp', duplicate.target_hp
    );
  end if;
  select * into attacker from public.etheria_players
    where user_id = p_attacker_id and room_id = p_room_id;
  if not found then return jsonb_build_object('error_code', 'NOT_IN_ROOM'); end if;
  if p_attacker_id = p_target_id then
    return jsonb_build_object('error_code', 'TARGET_NOT_FOUND');
  end if;
  select * into target from public.etheria_players
    where user_id = p_target_id and room_id = p_room_id;
  if not found then return jsonb_build_object('error_code', 'TARGET_NOT_FOUND'); end if;
  if target.hp <= 0 then return jsonb_build_object('error_code', 'TARGET_DEAD'); end if;
  if attacker.last_attack_at is not null
    and extract(epoch from (now() - attacker.last_attack_at)) * 1000 < 450 then
    return jsonb_build_object('error_code', 'COOLDOWN');
  end if;
  if sqrt(power(target.x - attacker.x, 2) + power(target.z - attacker.z, 2)) > 2.8 then
    return jsonb_build_object('error_code', 'TOO_FAR');
  end if;
  target_hp := greatest(0, target.hp - p_damage);
  update public.etheria_players set hp = target_hp, revision = target.revision + 1, updated_at = now()
    where user_id = p_target_id and room_id = p_room_id;
  update public.etheria_players set last_attack_at = now(), updated_at = now()
    where user_id = p_attacker_id and room_id = p_room_id;
  insert into public.etheria_attack_requests(request_id, attacker_id, target_id, room_id, damage, target_hp)
    values (p_request_id, p_attacker_id, p_target_id, p_room_id, p_damage, target_hp);
  insert into public.etheria_combat_logs(attacker_id, target_id, room_id, damage, accepted)
    values (p_attacker_id, p_target_id, p_room_id, p_damage, true);
  return jsonb_build_object(
    'accepted', true, 'damage', p_damage, 'target_id', p_target_id, 'target_hp', target_hp
  );
end $$;

revoke all on function public.etheria_move(uuid,text,double precision,double precision,double precision) from public, anon, authenticated;
revoke all on function public.etheria_attack(uuid,text,uuid,text,text,integer) from public, anon, authenticated;
grant execute on function public.etheria_move(uuid,text,double precision,double precision,double precision) to service_role;
grant execute on function public.etheria_attack(uuid,text,uuid,text,text,integer) to service_role;
