-- Run once in the Supabase SQL Editor, after 002_authoritative.sql (safe to run again).
-- 002 refused any position more than 15 m from the last one, so a player who loaded a
-- save far away stayed frozen for everyone else. A jump is now accepted, but that
-- player cannot attack for the next 5 seconds.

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
  jumped boolean;
begin
  select * into p from public.etheria_players
    where user_id = p_user_id and room_id = p_room_id for update;
  if not found then
    return jsonb_build_object('error_code', 'NOT_IN_ROOM');
  end if;
  elapsed := greatest(0.05, extract(epoch from (now() - coalesce(p.last_move_at, now() - interval '1 second'))));
  p_x := greatest(-600, least(600, p_x));
  p_z := greatest(-600, least(600, p_z));
  jumped := sqrt(power(p_x - p.x, 2) + power(p_z - p.z, 2)) > least(15, elapsed * 7.5 + 0.25);
  update public.etheria_players set
    x = p_x, z = p_z, facing = p_facing,
    last_attack_at = case when jumped then now() + interval '5 seconds' else p.last_attack_at end,
    revision = p.revision + 1,
    last_move_at = now(), updated_at = now()
    where user_id = p_user_id;
  return jsonb_build_object(
    'player', jsonb_build_object(
      'user_id', p_user_id, 'room_id', p_room_id, 'x', p_x, 'z', p_z,
      'facing', p_facing, 'revision', p.revision + 1
    )
  );
end $$;

revoke all on function public.etheria_move(uuid,text,double precision,double precision,double precision) from public, anon, authenticated;
grant execute on function public.etheria_move(uuid,text,double precision,double precision,double precision) to service_role;
