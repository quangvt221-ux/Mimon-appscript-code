-- RPG / Static / TD persistence on the existing Supabase Free project.
-- Additive only: reuses arena_runs and player_minimon; no test database or preview branch.

create table if not exists public.game_mode_profiles (
  player_id uuid primary key references public.players(id) on delete cascade,
  ts_main_id uuid,
  ts_ready_at_ms bigint not null default 0,
  td_ready_at_ms bigint not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.game_mode_profiles enable row level security;
grant all privileges on table public.game_mode_profiles to service_role;

create or replace function public.game_mode_start_once(
  p_player_id uuid,
  p_run_id uuid,
  p_mode text,
  p_stage_id text,
  p_team_ids uuid[],
  p_item_use jsonb,
  p_snapshot jsonb,
  p_profile_patch jsonb default '{}'::jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_player public.players%rowtype;
  v_item record;
  v_qty integer;
  v_count integer;
  v_profile public.game_mode_profiles%rowtype;
  v_active_mode text;
  v_now_ms bigint := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  if p_mode not in ('ts', 'td') then raise exception 'Mode không hợp lệ.'; end if;
  select * into v_player from public.players where id = p_player_id for update;
  if not found then raise exception 'Không tìm thấy người chơi.'; end if;

  insert into public.game_mode_profiles(player_id) values (p_player_id) on conflict (player_id) do nothing;
  select * into v_profile from public.game_mode_profiles where player_id = p_player_id for update;

  select snapshot->>'mode' into v_active_mode from public.arena_runs
    where player_id = p_player_id and status = 'Active' for update;
  if found and v_active_mode is distinct from p_mode then
    raise exception 'Bạn còn một lượt mode khác chưa kết thúc.';
  end if;

  select count(*) into v_count
  from unnest(coalesce(p_team_ids, '{}'::uuid[])) ids(id)
  join public.player_minimon m on m.instance_id = ids.id and m.player_id = p_player_id;
  if v_count <> cardinality(coalesce(p_team_ids, '{}'::uuid[])) then
    raise exception 'Có Minimon không thuộc kho của bạn.';
  end if;

  -- Replacing a run of the same mode is atomic with ticket consumption and cooldown.
  update public.arena_runs set status = 'Abandoned'
    where player_id = p_player_id and status = 'Active' and snapshot->>'mode' = p_mode;

  for v_item in
    select key, value from jsonb_each_text(coalesce(p_item_use, '{}'::jsonb))
  loop
    select quantity into v_qty from public.player_items
      where player_id = p_player_id and item_id = v_item.key for update;
    if coalesce(v_qty, 0) < greatest(0, v_item.value::integer) then
      raise exception 'Không đủ vật phẩm %.', v_item.key;
    end if;
  end loop;

  insert into public.arena_runs(run_id, player_id, stage_id, status, snapshot)
    values (p_run_id, p_player_id, p_stage_id, 'Active', coalesce(p_snapshot, '{}'::jsonb));

  for v_item in
    select key, value from jsonb_each_text(coalesce(p_item_use, '{}'::jsonb))
  loop
    v_qty := greatest(0, v_item.value::integer);
    if v_qty > 0 then
      update public.player_items
        set quantity = quantity - v_qty
        where player_id = p_player_id and item_id = v_item.key;
      delete from public.player_items
        where player_id = p_player_id and item_id = v_item.key and quantity <= 0;
    end if;
  end loop;

  update public.game_mode_profiles set
    ts_main_id = case when coalesce(p_profile_patch, '{}'::jsonb) ? 'ts_main_id'
      then nullif(p_profile_patch->>'ts_main_id', '')::uuid else ts_main_id end,
    ts_ready_at_ms = case when coalesce(p_profile_patch, '{}'::jsonb) ? 'ts_ready_at_ms'
      then greatest(0, coalesce((p_profile_patch->>'ts_ready_at_ms')::bigint, 0)) else ts_ready_at_ms end,
    td_ready_at_ms = case when coalesce(p_profile_patch, '{}'::jsonb) ? 'td_ready_at_ms'
      then greatest(0, coalesce((p_profile_patch->>'td_ready_at_ms')::bigint, 0)) else td_ready_at_ms end,
    updated_at = clock_timestamp()
  where player_id = p_player_id;

  return jsonb_build_object('success', true, 'runId', p_run_id, 'serverNow', v_now_ms);
end;
$$;
revoke all on function public.game_mode_start_once(uuid, uuid, text, text, uuid[], jsonb, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.game_mode_start_once(uuid, uuid, text, text, uuid[], jsonb, jsonb, jsonb)
  to service_role;

create or replace function public.rpg_start_once(
  p_player_id uuid,
  p_run_id uuid,
  p_instance_id uuid,
  p_snapshot jsonb,
  p_item_use jsonb,
  p_initial_state jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_player public.players%rowtype;
  v_mon public.player_minimon%rowtype;
  v_item record;
  v_qty integer;
  v_active_run public.arena_runs%rowtype;
  v_active_mode text;
  v_active_at bigint;
  v_now_ms bigint := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  -- Serialize start requests per player. A retry/concurrent open must resume the
  -- active RPG instead of abandoning it and consuming the same buffs a second time.
  select * into v_player from public.players where id = p_player_id for update;
  if not found then raise exception 'Không tìm thấy người chơi.'; end if;

  select * into v_active_run from public.arena_runs
    where player_id = p_player_id and status = 'Active'
    order by started_at desc
    limit 1
    for update;
  if found then
    v_active_mode := v_active_run.snapshot->>'mode';
    if v_active_mode is distinct from 'rpg' then
      raise exception 'Bạn còn một lượt mode khác chưa kết thúc.';
    end if;

    v_active_at := case
      when coalesce(
        nullif(v_active_run.snapshot->>'lastActivityAt', ''),
        nullif(v_active_run.snapshot->>'startedAt', '')
      ) ~ '^[0-9]+$'
      then coalesce(
        nullif(v_active_run.snapshot->>'lastActivityAt', ''),
        nullif(v_active_run.snapshot->>'startedAt', '')
      )::bigint
      else floor(extract(epoch from v_active_run.started_at) * 1000)::bigint
    end;

    if (v_active_run.snapshot ? 'state')
      and v_active_at > 0
      and v_now_ms - v_active_at < 21600000 then
      return jsonb_build_object(
        'success', true,
        'resumed', true,
        'runId', v_active_run.run_id,
        'snapshot', v_active_run.snapshot,
        'serverNow', v_now_ms
      );
    end if;

    update public.arena_runs set status = 'Abandoned'
      where run_id = v_active_run.run_id and status = 'Active';
  end if;

  select * into v_mon from public.player_minimon
    where player_id = p_player_id and instance_id = p_instance_id for update;
  if not found then raise exception 'Không tìm thấy Minimon trong kho.'; end if;

  for v_item in select key, value from jsonb_each_text(coalesce(p_item_use, '{}'::jsonb)) loop
    select quantity into v_qty from public.player_items
      where player_id = p_player_id and item_id = v_item.key for update;
    if coalesce(v_qty, 0) < greatest(0, v_item.value::integer) then
      raise exception 'Không đủ vật phẩm %.', v_item.key;
    end if;
  end loop;

  insert into public.arena_runs(run_id, player_id, stage_id, status, snapshot)
    values (p_run_id, p_player_id, 'RPG', 'Active', coalesce(p_snapshot, '{}'::jsonb));

  for v_item in select key, value from jsonb_each_text(coalesce(p_item_use, '{}'::jsonb)) loop
    v_qty := greatest(0, v_item.value::integer);
    if v_qty > 0 then
      update public.player_items set quantity = quantity - v_qty
        where player_id = p_player_id and item_id = v_item.key;
      delete from public.player_items
        where player_id = p_player_id and item_id = v_item.key and quantity <= 0;
    end if;
  end loop;

  update public.player_minimon
    set state = coalesce(state, '{}'::jsonb) || coalesce(p_initial_state, '{}'::jsonb)
    where player_id = p_player_id and instance_id = p_instance_id;

  return jsonb_build_object('success', true, 'runId', p_run_id, 'serverNow', v_now_ms);
end;
$$;

revoke all on function public.rpg_start_once(uuid, uuid, uuid, jsonb, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.rpg_start_once(uuid, uuid, uuid, jsonb, jsonb, jsonb)
  to service_role;

create or replace function public.rpg_action_once(
  p_player_id uuid,
  p_run_id uuid,
  p_expected_n integer,
  p_snapshot jsonb,
  p_mon_update jsonb,
  p_gold_delta integer,
  p_drop_ids jsonb,
  p_finalize boolean,
  p_end_xp integer,
  p_xp_charge integer,
  p_candy_id text,
  p_response jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_player public.players%rowtype;
  v_run public.arena_runs%rowtype;
  v_mon_id uuid;
  v_items jsonb;
  v_candy integer := 0;
  v_pool integer;
  v_rem integer;
  v_gold integer;
  v_drop jsonb;
  v_old_n integer;
  v_response jsonb;
  v_now_ms bigint := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  select * into v_player from public.players where id = p_player_id for update;
  if not found then raise exception 'Không tìm thấy người chơi.'; end if;
  select * into v_run from public.arena_runs
    where run_id = p_run_id and player_id = p_player_id for update;
  if not found then raise exception 'Lượt Phiêu lưu không còn.'; end if;

  if v_run.status <> 'Active' then
    if v_run.finish_response is not null then
      return v_run.finish_response || jsonb_build_object('duplicate', true);
    end if;
    raise exception 'Lượt Phiêu lưu đã kết thúc.';
  end if;

  v_old_n := greatest(0, coalesce((v_run.snapshot#>>'{state,n}')::integer, 0));
  if v_old_n <> coalesce(p_expected_n, -1) then
    return jsonb_build_object('success', true, 'resync', true,
      'state', v_run.snapshot->'state', 'n', v_old_n,
      'serverNow', v_now_ms);
  end if;

  if p_mon_update is not null and jsonb_typeof(p_mon_update) = 'object' then
    v_mon_id := nullif(p_mon_update->>'iid', '')::uuid;
    if v_mon_id is null then raise exception 'Thiếu mã Minimon trong đồng bộ.'; end if;
    update public.player_minimon
      set level = coalesce((p_mon_update->>'level')::integer, level),
          experience = coalesce((p_mon_update->>'experience')::integer, experience),
          state = coalesce(state, '{}'::jsonb) || coalesce(p_mon_update->'state', '{}'::jsonb)
      where player_id = p_player_id and instance_id = v_mon_id;
    if not found then raise exception 'Không tìm thấy Minimon trong kho.'; end if;
  end if;

  v_gold := v_player.gold + greatest(0, coalesce(p_gold_delta, 0));
  update public.players set gold = v_gold where id = p_player_id;
  if v_gold > v_player.gold then
    insert into public.player_gold_log(player_id, delta, balance, reason)
      values (p_player_id, v_gold - v_player.gold, v_gold, 'Thưởng Phiêu lưu');
  end if;

  if jsonb_typeof(coalesce(p_drop_ids, '[]'::jsonb)) = 'array' then
    for v_drop in select value from jsonb_array_elements(coalesce(p_drop_ids, '[]'::jsonb)) loop
      if coalesce(v_drop->>'id', '') = '' then continue; end if;
      insert into public.player_items(player_id, item_id, quantity)
        values (p_player_id, v_drop->>'id', 1)
        on conflict (player_id, item_id)
        do update set quantity = public.player_items.quantity + 1;
    end loop;
  end if;

  select coalesce(jsonb_object_agg(item_id, quantity), '{}'::jsonb)
    into v_items from public.player_items where player_id = p_player_id;
  v_response := coalesce(p_response, '{}'::jsonb)
    || jsonb_build_object('success', coalesce((p_response->>'success')::boolean, true),
      'newGold', v_gold, 'serverNow', v_now_ms, 'myItems', v_items);

  if coalesce(p_finalize, false) then
    v_pool := greatest(0, coalesce(v_player.xp_remainder, 0) + greatest(0, coalesce(p_end_xp, 0)));
    v_candy := floor(v_pool::numeric / greatest(1, coalesce(p_xp_charge, 200)))::integer;
    v_rem := v_pool - v_candy * greatest(1, coalesce(p_xp_charge, 200));
    update public.players set xp_remainder = v_rem where id = p_player_id;
    if v_candy > 0 then
      insert into public.player_items(player_id, item_id, quantity)
        values (p_player_id, coalesce(nullif(p_candy_id, ''), 'LVUP'), v_candy)
        on conflict (player_id, item_id)
        do update set quantity = public.player_items.quantity + excluded.quantity;
    end if;
    select coalesce(jsonb_object_agg(item_id, quantity), '{}'::jsonb)
      into v_items from public.player_items where player_id = p_player_id;
    v_response := v_response || jsonb_build_object('candy', v_candy,
      'xpTotal', greatest(0, coalesce(p_end_xp, 0)),
      'xpCharge', greatest(1, coalesce(p_xp_charge, 200)), 'myItems', v_items);
    update public.arena_runs set status = 'Finished', snapshot = coalesce(p_snapshot, snapshot),
      finish_response = v_response where run_id = p_run_id and player_id = p_player_id;
  else
    update public.arena_runs set snapshot = coalesce(p_snapshot, snapshot)
      where run_id = p_run_id and player_id = p_player_id;
  end if;

  return v_response;
end;
$$;
revoke all on function public.rpg_action_once(uuid, uuid, integer, jsonb, jsonb, integer, jsonb, boolean, integer, integer, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.rpg_action_once(uuid, uuid, integer, jsonb, jsonb, integer, jsonb, boolean, integer, integer, text, jsonb)
  to service_role;
