-- Reward Hub migration for Vercel.
-- Keeps rewards pending until the player claims them. All reward application is atomic.

create table if not exists public.reward_hub (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  mode text not null,
  run_key text not null,
  created_at timestamptz not null default now(),
  status text not null default 'Pending' check (status in ('Pending','Claimed')),
  title text not null,
  bundle jsonb not null default '{"gold":0,"xp":{},"drops":[]}'::jsonb,
  view jsonb not null default '{}'::jsonb,
  claimed_at timestamptz,
  xp_instance_ids uuid[] not null default '{}'::uuid[],
  unique (player_id, mode, run_key)
);

create index if not exists reward_hub_player_status_created_idx
  on public.reward_hub (player_id, status, created_at desc);
create index if not exists reward_hub_xp_instance_ids_gin
  on public.reward_hub using gin (xp_instance_ids);

alter table public.reward_hub enable row level security;
revoke all on table public.reward_hub from public, anon, authenticated;
grant all on table public.reward_hub to service_role;

create or replace function public.arena_finish_hub_once(
  p_player_id uuid,
  p_run_id uuid,
  p_mode text,
  p_title text,
  p_units jsonb,
  p_bundle jsonb,
  p_view jsonb,
  p_response jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_player public.players%rowtype;
  v_run public.arena_runs%rowtype;
  v_unit jsonb;
  v_iid uuid;
  v_hub_id uuid;
  v_response jsonb;
  v_gc_pool_id uuid;
  v_cleared integer;
  v_best integer;
  v_new_best boolean;
  v_hour bigint;
  v_hour_key bigint;
  v_hour_fights integer;
  v_counted boolean := false;
begin
  select * into v_player from public.players where id = p_player_id for update;
  if not found then raise exception 'Không tìm thấy người chơi.'; end if;

  select * into v_run from public.arena_runs
  where run_id = p_run_id and player_id = p_player_id
  for update;
  if not found then raise exception 'Lượt chơi không tồn tại.'; end if;

  if v_run.status <> 'Active' then
    if v_run.finish_response is not null then
      return v_run.finish_response || jsonb_build_object('duplicate', true);
    end if;
    raise exception 'Lượt chơi đã kết thúc.';
  end if;

  -- Queue-only mode still persists non-reward battle state, such as recovery timers.
  for v_unit in
    select value from jsonb_array_elements(coalesce(p_units, '[]'::jsonb))
  loop
    v_iid := nullif(v_unit->>'iid', '')::uuid;
    if v_iid is null then raise exception 'Thiếu mã Minimon trong kết quả trận.'; end if;

    update public.player_minimon
      set state = coalesce(state, '{}'::jsonb) || coalesce(v_unit->'state', '{}'::jsonb)
    where player_id = p_player_id and instance_id = v_iid;
    if not found then raise exception 'Không tìm thấy Minimon trong đội.'; end if;
  end loop;

  v_response := coalesce(p_response, '{}'::jsonb)
    || jsonb_build_object('success', true, 'pending', true, 'newGold', v_player.gold);

  -- Keep Global Champion pool accounting and fight idempotency in the same transaction.
  if coalesce((p_response->>'endless')::boolean, false) then
    v_cleared := greatest(0, coalesce((p_response->>'cleared')::integer, 0));
    select best_wave into v_best from public.endless_profiles
      where player_id = p_player_id for update;
    v_new_best := v_cleared > coalesce(v_best, 0);
    update public.endless_profiles set
      best_wave = greatest(best_wave, v_cleared),
      best_at = case when v_new_best then now() else best_at end
    where player_id = p_player_id;
    v_response := v_response || jsonb_build_object(
      'best', greatest(coalesce(v_best, 0), v_cleared), 'newBest', v_new_best
    );
  end if;

  if p_mode = 'gc' or coalesce((p_response->>'gc')::boolean, false) then
    v_gc_pool_id := nullif(v_run.snapshot#>>'{opponent,poolId}', '')::uuid;
    if v_gc_pool_id is not null then
      select hour_key, hour_fights
        into v_hour_key, v_hour_fights
      from public.gc_pool
      where pool_id = v_gc_pool_id and status = 'Active'
      for update;

      if found then
        v_hour := floor(extract(epoch from now()) / 3600)::bigint;
        v_hour_fights := case when v_hour_key = v_hour then v_hour_fights else 0 end;
        v_counted := v_hour_fights < greatest(1, coalesce((p_response->>'gcHourCap')::integer, 6));

        update public.gc_pool set
          fights = fights + 1,
          losses = losses + case when p_response->>'result' = 'win' then 0 else 1 end,
          wins = wins + case when p_response->>'result' = 'win' then 1 else 0 end,
          gold_acc = gold_acc + case when v_counted then coalesce((p_response->>'ownerGold')::integer, 0) else 0 end,
          xp_acc = xp_acc + case when v_counted then coalesce((p_response->>'ownerXp')::integer, 0) else 0 end,
          hour_key = v_hour,
          hour_fights = v_hour_fights + case when v_counted then 1 else 0 end
        where pool_id = v_gc_pool_id and status = 'Active';
      end if;
    end if;
    v_response := v_response || jsonb_build_object('counted', v_counted);
  end if;

  insert into public.reward_hub (
    player_id, mode, run_key, title, bundle, view, xp_instance_ids
  ) values (
    p_player_id,
    coalesce(nullif(p_mode, ''), 'arena'),
    p_run_id::text,
    coalesce(nullif(p_title, ''), 'Phần thưởng trận đấu'),
    coalesce(p_bundle, '{"gold":0,"xp":{},"drops":[]}'::jsonb),
    coalesce(p_view, '{}'::jsonb),
    coalesce(array(
      select key::uuid
      from jsonb_each(coalesce(p_bundle->'xp', '{}'::jsonb)) as xp(key, value)
      where key ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    ), '{}'::uuid[])
  )
  on conflict (player_id, mode, run_key) do nothing
  returning id into v_hub_id;

  if v_hub_id is null then
    select id into v_hub_id from public.reward_hub
    where player_id = p_player_id and mode = coalesce(nullif(p_mode, ''), 'arena') and run_key = p_run_id::text;
  end if;

  v_response := v_response || jsonb_build_object(
    'logId', v_hub_id,
    'serverNow', floor(extract(epoch from clock_timestamp()) * 1000)::bigint
  );

  if p_mode = 'gc' or coalesce((p_response->>'gc')::boolean, false) then
    update public.gc_fights
      set result = p_response->>'result', response = v_response
    where fight_id = p_run_id and player_id = p_player_id and result = 'Pending';
    if not found then raise exception 'Trận Global Champion đã được chốt.'; end if;
  end if;

  update public.arena_runs
    set status = 'Finished', finish_response = v_response
  where run_id = p_run_id and player_id = p_player_id;

  return v_response;
end;
$$;

revoke all on function public.arena_finish_hub_once(uuid, uuid, text, text, jsonb, jsonb, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.arena_finish_hub_once(uuid, uuid, text, text, jsonb, jsonb, jsonb, jsonb)
  to service_role;

create or replace function public.gc_withdraw_hub_once(
  p_player_id uuid,
  p_pool_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_player public.players%rowtype;
  v_pool public.gc_pool%rowtype;
  v_mon public.player_minimon%rowtype;
  v_has_mon boolean := false;
  v_gold integer;
  v_xp integer;
  v_back boolean;
  v_xp_map jsonb := '{}'::jsonb;
  v_drops jsonb := '[]'::jsonb;
  v_bundle jsonb;
  v_view jsonb;
  v_response jsonb;
  v_hub_id uuid;
  v_queue boolean;
  v_items jsonb;
begin
  select * into v_player from public.players where id = p_player_id for update;
  if not found then raise exception 'Không tìm thấy người chơi.'; end if;

  select * into v_pool from public.gc_pool
  where pool_id = p_pool_id and owner_id = p_player_id
  for update;
  if not found then raise exception 'Không thấy Minimon này trong pool.'; end if;

  if v_pool.status <> 'Active' then
    if v_pool.withdraw_response is not null then
      return v_pool.withdraw_response || jsonb_build_object('duplicate', true);
    end if;
    raise exception 'Minimon này đã được gỡ khỏi pool.';
  end if;

  select * into v_mon from public.player_minimon
  where player_id = p_player_id and instance_id = v_pool.instance_id
  for update;
  v_has_mon := found;

  v_gold := greatest(0, coalesce(v_pool.gold_acc, 0));
  v_xp := case when v_has_mon then greatest(0, coalesce(v_pool.xp_acc, 0)) else 0 end;
  v_back := coalesce(v_pool.buff_item_id, '') <> '' and not v_pool.buff_used;

  if v_has_mon and v_xp > 0 then
    v_xp_map := jsonb_build_object(v_mon.instance_id::text, v_xp);
  end if;
  if v_back then
    v_drops := jsonb_build_array(jsonb_build_object('id', v_pool.buff_item_id));
  end if;

  v_bundle := jsonb_build_object('gold', v_gold, 'xp', v_xp_map, 'drops', v_drops);
  v_view := jsonb_build_object(
    'xpTotal', v_xp,
    'units', case when v_has_mon and v_xp > 0
      then jsonb_build_array(jsonb_build_object('iid', v_mon.instance_id, 'xpGain', v_xp))
      else '[]'::jsonb end,
    'gold', v_gold,
    'buffBack', v_back
  );
  v_queue := v_gold > 0 or v_xp > 0 or v_back;

  v_response := jsonb_build_object(
    'success', true, 'gold', v_gold, 'xp', v_xp, 'buffBack', v_back,
    'fights', v_pool.fights, 'wins', v_pool.wins, 'losses', v_pool.losses,
    'pending', v_queue, 'newGold', v_player.gold
  );

  if v_queue then
    insert into public.reward_hub (
      player_id, mode, run_key, title, bundle, view, xp_instance_ids
    ) values (
      p_player_id, 'gc', 'withdraw:' || p_pool_id::text,
      'Global Champion: gỡ Minimon (' || v_pool.fights || ' trận: ' || v_pool.wins || ' thắng)',
      v_bundle, v_view,
      case when v_has_mon and v_xp > 0 then array[v_mon.instance_id]::uuid[] else '{}'::uuid[] end
    )
    on conflict (player_id, mode, run_key) do nothing
    returning id into v_hub_id;

    if v_hub_id is null then
      select id into v_hub_id from public.reward_hub
      where player_id = p_player_id and mode = 'gc' and run_key = 'withdraw:' || p_pool_id::text;
    end if;
    v_response := v_response || jsonb_build_object('logId', v_hub_id);
  end if;

  select coalesce(jsonb_object_agg(item_id, quantity), '{}'::jsonb)
    into v_items from public.player_items where player_id = p_player_id;
  v_response := v_response || jsonb_build_object('myItems', v_items);

  update public.gc_pool
    set status = 'Withdrawn', withdraw_response = v_response
  where pool_id = p_pool_id and owner_id = p_player_id and status = 'Active';

  return v_response;
end;
$$;

revoke all on function public.gc_withdraw_hub_once(uuid, uuid) from public, anon, authenticated;
grant execute on function public.gc_withdraw_hub_once(uuid, uuid) to service_role;

create or replace function public.hub_claim_once(
  p_player_id uuid,
  p_ids uuid[],
  p_xp_config jsonb,
  p_base_stats jsonb,
  p_xp_charge integer,
  p_candy_id text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_player public.players%rowtype;
  v_log public.reward_hub%rowtype;
  v_mon public.player_minimon%rowtype;
  v_claimed_ids uuid[] := '{}'::uuid[];
  v_xp_map jsonb := '{}'::jsonb;
  v_drops jsonb := '[]'::jsonb;
  v_kv record;
  v_xp_pair record;
  v_drop jsonb;
  v_key text;
  v_iid uuid;
  v_amount numeric;
  v_gold_added integer := 0;
  v_gold integer;
  v_xp_gain integer;
  v_xp_total integer := 0;
  v_charge integer := greatest(1, coalesce(p_xp_charge, 200));
  v_pool integer;
  v_candy integer;
  v_rem integer;
  v_from integer;
  v_from_exp integer;
  v_level integer;
  v_exp integer;
  v_need integer;
  v_lv integer;
  v_max integer;
  v_random_gain integer;
  v_levels integer;
  v_start_level integer := greatest(1, coalesce((p_xp_config->>'startLevel')::integer, 5));
  v_max_level integer := greatest(1, coalesce((p_xp_config->>'maxLevel')::integer, 50));
  v_xp_base numeric := greatest(1, coalesce((p_xp_config->>'xpBase')::numeric, 100));
  v_xp_growth numeric := greatest(0, coalesce((p_xp_config->>'xpGrowth')::numeric, 30));
  v_bonus jsonb := coalesce(p_xp_config->'levelBonus', '{}'::jsonb);
  v_gains jsonb;
  v_stats jsonb;
  v_state jsonb;
  v_gain numeric;
  v_base numeric;
  v_any_gain boolean;
  v_units jsonb := '[]'::jsonb;
  v_items jsonb;
  v_now bigint;
  v_result jsonb;
begin
  select * into v_player from public.players where id = p_player_id for update;
  if not found then raise exception 'Không tìm thấy người chơi.'; end if;

  for v_log in
    select * from public.reward_hub
    where player_id = p_player_id and status = 'Pending'
      and (p_ids is null or id = any(p_ids))
    order by created_at, id
    for update
  loop
    v_claimed_ids := array_append(v_claimed_ids, v_log.id);
    v_gold_added := v_gold_added + greatest(0, round(coalesce((v_log.bundle->>'gold')::numeric, 0)))::integer;

    for v_kv in
      select key, value from jsonb_each(coalesce(v_log.bundle->'xp', '{}'::jsonb))
    loop
      v_amount := greatest(0, coalesce((v_kv.value #>> '{}')::numeric, 0));
      v_xp_map := jsonb_set(
        v_xp_map,
        array[v_kv.key],
        to_jsonb(coalesce((v_xp_map->>v_kv.key)::numeric, 0) + v_amount),
        true
      );
    end loop;

    if jsonb_typeof(v_log.bundle->'drops') = 'array' then
      v_drops := v_drops || (v_log.bundle->'drops');
    end if;

    update public.reward_hub
      set status = 'Claimed', claimed_at = clock_timestamp()
    where id = v_log.id and player_id = p_player_id and status = 'Pending';
  end loop;

  if cardinality(v_claimed_ids) = 0 then
    return jsonb_build_object(
      'success', true, 'claimed', 0, 'ids', '[]'::jsonb,
      'serverNow', floor(extract(epoch from clock_timestamp()) * 1000)::bigint
    );
  end if;

  -- Apply per-Minimon XP using the same level curve and random level bonuses as GAS.
  for v_xp_pair in select key, value from jsonb_each(v_xp_map)
  loop
    if v_xp_pair.key !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      continue;
    end if;

    v_iid := v_xp_pair.key::uuid;
    select * into v_mon from public.player_minimon
    where player_id = p_player_id and instance_id = v_iid
    for update;
    if not found then
      -- GAS awardXp_ returns null for a Minimon no longer present in the inventory.
      continue;
    end if;

    v_xp_gain := greatest(0, floor(coalesce((v_xp_pair.value #>> '{}')::numeric, 0)))::integer;
    v_from := greatest(1, coalesce(v_mon.level, v_start_level));
    v_from_exp := greatest(0, coalesce(v_mon.experience, 0));
    v_level := v_from;
    v_exp := v_from_exp + v_xp_gain;
    v_levels := 0;

    while v_level < v_max_level loop
      v_need := greatest(1, round(v_xp_base * power(1 + v_xp_growth / 100, greatest(0, v_level - v_start_level)))::integer);
      exit when v_exp < v_need;
      v_exp := v_exp - v_need;
      v_level := v_level + 1;
      v_levels := v_levels + 1;
    end loop;
    if v_level >= v_max_level then v_exp := 0; end if;

    v_gains := '{"hp":0,"atk":0,"def":0,"satk":0,"sdef":0,"spe":0}'::jsonb;
    v_stats := '{}'::jsonb;
    v_state := coalesce(v_mon.state, '{}'::jsonb);
    v_any_gain := false;

    foreach v_key in array array['hp','atk','def','satk','sdef','spe']
    loop
      for v_lv in (v_from + 1)..v_level loop
        v_max := case
          when v_lv <= coalesce((v_bonus->>'start')::integer, 20) then 1
          else 2 + floor((v_lv - coalesce((v_bonus->>'start')::integer, 20) - 1)::numeric
                         / greatest(1, coalesce((v_bonus->>'step')::integer, 10)))::integer
        end;
        v_random_gain := floor(random() * (v_max + 1))::integer;
        v_gains := jsonb_set(v_gains, array[v_key],
          to_jsonb(coalesce((v_gains->>v_key)::numeric, 0) + v_random_gain), true);
      end loop;

      v_gain := coalesce((v_gains->>v_key)::numeric, 0);
      if v_key = 'hp' then v_gain := v_gain * coalesce((v_bonus->>'hpMul')::numeric, 10); end if;
      v_gain := v_gain * coalesce((v_bonus->>'mul')::numeric, 1);

      v_base := coalesce(
        (v_state->>v_key)::numeric,
        (p_base_stats -> v_iid::text ->> v_key)::numeric,
        0
      );

      if v_key = 'hp' then
        v_base := round(v_base + v_gain);
      else
        v_base := round((v_base + v_gain) * 1000000) / 1000000;
      end if;

      v_stats := jsonb_set(v_stats, array[v_key], to_jsonb(v_base), true);
      if v_gain <> 0 then
        v_state := jsonb_set(v_state, array[v_key], to_jsonb(v_base), true);
        v_any_gain := true;
      end if;
    end loop;

    update public.player_minimon
      set level = v_level, experience = v_exp, state = v_state
    where player_id = p_player_id and instance_id = v_iid;

    v_units := v_units || jsonb_build_array(jsonb_build_object(
      'iid', v_iid, 'xpGain', v_xp_gain, 'level', v_level, 'exp', v_exp,
      'from', jsonb_build_object('level', v_from, 'exp', v_from_exp),
      'levelsGained', v_levels, 'gains', v_gains,
      'stats', case when v_any_gain then v_stats else 'null'::jsonb end
    ));
    v_xp_total := v_xp_total + v_xp_gain;
  end loop;

  -- Shared XP remainder -> level-up candy.
  v_pool := greatest(0, coalesce(v_player.xp_remainder, 0)) + v_xp_total;
  v_candy := floor(v_pool::numeric / v_charge)::integer;
  v_rem := v_pool - v_candy * v_charge;
  update public.players set xp_remainder = v_rem where id = p_player_id;

  if v_candy > 0 then
    insert into public.player_items(player_id, item_id, quantity)
    values (p_player_id, p_candy_id, v_candy)
    on conflict (player_id, item_id)
    do update set quantity = public.player_items.quantity + excluded.quantity;
  end if;

  -- Drops are one item per entry, including repeated item IDs.
  for v_drop in select value from jsonb_array_elements(v_drops)
  loop
    if coalesce(v_drop->>'id', '') = '' then continue; end if;
    insert into public.player_items(player_id, item_id, quantity)
    values (p_player_id, v_drop->>'id', 1)
    on conflict (player_id, item_id)
    do update set quantity = public.player_items.quantity + 1;
  end loop;

  v_gold := v_player.gold + v_gold_added;
  update public.players set gold = v_gold where id = p_player_id;
  if v_gold_added > 0 then
    insert into public.player_gold_log(player_id, delta, balance, reason)
    values (p_player_id, v_gold_added, v_gold, 'Thu thập thưởng Trung tâm');
  end if;

  select coalesce(jsonb_object_agg(item_id, quantity), '{}'::jsonb)
    into v_items from public.player_items where player_id = p_player_id;

  v_result := jsonb_build_object(
    'gold', v_gold,
    'goldAdded', v_gold_added,
    'units', v_units,
    'xpTotal', v_xp_total,
    'candy', v_candy,
    'xpRem', v_rem,
    'xpCharge', v_charge,
    'candyId', p_candy_id,
    'drops', v_drops,
    'myItems', v_items
  );
  v_now := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;

  return jsonb_build_object(
    'success', true,
    'claimed', cardinality(v_claimed_ids),
    'ids', to_jsonb(v_claimed_ids),
    'result', v_result,
    'newGold', v_gold,
    'myItems', v_items,
    'serverNow', v_now
  );
end;
$$;

revoke all on function public.hub_claim_once(uuid, uuid[], jsonb, jsonb, integer, text)
  from public, anon, authenticated;
grant execute on function public.hub_claim_once(uuid, uuid[], jsonb, jsonb, integer, text)
  to service_role;
