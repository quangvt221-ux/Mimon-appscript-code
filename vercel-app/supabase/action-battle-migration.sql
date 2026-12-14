-- Vercel 1vs1: schema + idempotent start/finish RPCs.
-- Apply only after owner approval to the target Supabase project.

alter table public.players
  add column if not exists action_tickets smallint not null default 5
    check (action_tickets between 0 and 5),
  add column if not exists action_ticket_at timestamptz not null default now();

create table if not exists public.action_battles (
  run_id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  instance_id uuid not null references public.player_minimon(instance_id),
  tier text not null check (tier in ('easy','medium','hard','terror')),
  foe_minimon_id text not null,
  reward integer not null check (reward in (20,50,100,150)),
  status text not null default 'active' check (status in ('active','win','lose','quit')),
  request_id uuid,
  started_at timestamptz not null default now(),
  ended_at timestamptz
);

alter table public.action_battles
  add column if not exists request_id uuid;

create index if not exists action_battles_player_recent_idx
  on public.action_battles(player_id, started_at desc);
create unique index if not exists action_battles_player_request_uidx
  on public.action_battles(player_id, request_id)
  where request_id is not null;

alter table public.action_battles enable row level security;
revoke all on table public.action_battles from public, anon, authenticated;
grant all privileges on table public.action_battles to service_role;

-- Replace the old 4-argument start RPC with the idempotent 5-argument form.
drop function if exists public.action_battle_start(uuid,uuid,text,text);

create or replace function public.action_battle_start(
  p_player_id uuid,
  p_instance_id uuid,
  p_tier text,
  p_foe_minimon_id text,
  p_request_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_tickets integer;
  v_anchor timestamptz;
  v_gained integer;
  v_reward integer;
  v_level integer;
  v_run_id uuid;
  v_existing public.action_battles%rowtype;
begin
  if p_request_id is null then
    raise exception 'Thiếu mã yêu cầu bắt đầu trận.';
  end if;
  if p_tier not in ('easy','medium','hard','terror') then
    raise exception 'Mức đấu không hợp lệ.';
  end if;

  v_reward := case p_tier
    when 'easy' then 20
    when 'medium' then 50
    when 'hard' then 100
    else 150
  end;

  -- Serialize starts for one player before checking the idempotency key.
  select p.action_tickets, p.action_ticket_at
    into v_tickets, v_anchor
    from public.players p
    where p.id = p_player_id
    for update;
  if not found then
    raise exception 'Không tìm thấy người chơi.';
  end if;

  select b.* into v_existing
    from public.action_battles b
    where b.player_id = p_player_id
      and b.request_id = p_request_id;
  if found then
    if v_existing.instance_id <> p_instance_id or v_existing.tier <> p_tier then
      raise exception 'Mã yêu cầu đã được sử dụng cho trận đấu khác.';
    end if;

    v_anchor := coalesce(v_anchor, v_now);
    if v_tickets < 5 then
      v_gained := greatest(0, floor(extract(epoch from (v_now - v_anchor)) / 7200)::integer);
      if v_gained > 0 then
        v_tickets := least(5, v_tickets + v_gained);
        if v_tickets = 5 then
          v_anchor := v_now;
        else
          v_anchor := v_anchor + make_interval(secs => v_gained * 7200);
        end if;
        update public.players
          set action_tickets = v_tickets, action_ticket_at = v_anchor
          where id = p_player_id;
      end if;
    else
      v_anchor := v_now;
    end if;

    select pm.level into v_level
      from public.player_minimon pm
      where pm.instance_id = v_existing.instance_id
        and pm.player_id = p_player_id;

    return jsonb_build_object(
      'success', true, 'duplicate', true,
      'runId', v_existing.run_id, 'tier', v_existing.tier,
      'reward', v_existing.reward, 'foeId', v_existing.foe_minimon_id,
      'status', v_existing.status, 'tickets', v_tickets,
      'maxTickets', 5, 'regenMs', 7200000,
      'nextAt', case when v_tickets < 5
        then (extract(epoch from v_anchor) * 1000)::bigint + 7200000
        else 0 end,
      'serverNow', (extract(epoch from v_now) * 1000)::bigint,
      'playerLevel', v_level
    );
  end if;

  select pm.level into v_level
    from public.player_minimon pm
    where pm.player_id = p_player_id
      and pm.instance_id = p_instance_id;
  if not found then
    raise exception 'Minimon không có trong kho của bạn.';
  end if;

  v_anchor := coalesce(v_anchor, v_now);
  if v_tickets < 5 then
    v_gained := greatest(0, floor(extract(epoch from (v_now - v_anchor)) / 7200)::integer);
    if v_gained > 0 then
      v_tickets := least(5, v_tickets + v_gained);
      if v_tickets = 5 then
        v_anchor := v_now;
      else
        v_anchor := v_anchor + make_interval(secs => v_gained * 7200);
      end if;
    end if;
  else
    v_anchor := v_now;
  end if;

  if v_tickets < 1 then
    raise exception 'Bạn đã hết lượt 1vs1. Lượt tiếp theo sẽ hồi sau.';
  end if;
  if v_tickets = 5 then
    v_anchor := v_now;
  end if;

  update public.players
    set action_tickets = v_tickets - 1, action_ticket_at = v_anchor
    where id = p_player_id;

  update public.action_battles
    set status = 'quit', ended_at = v_now
    where player_id = p_player_id and status = 'active';

  insert into public.action_battles(
    player_id, instance_id, tier, foe_minimon_id, reward, request_id, started_at
  ) values (
    p_player_id, p_instance_id, p_tier, p_foe_minimon_id, v_reward, p_request_id, v_now
  ) returning run_id into v_run_id;

  return jsonb_build_object(
    'success', true, 'duplicate', false,
    'runId', v_run_id, 'tier', p_tier, 'reward', v_reward,
    'foeId', p_foe_minimon_id, 'status', 'active',
    'tickets', v_tickets - 1, 'maxTickets', 5, 'regenMs', 7200000,
    'nextAt', case when v_tickets - 1 < 5
      then (extract(epoch from v_anchor) * 1000)::bigint + 7200000
      else 0 end,
    'serverNow', (extract(epoch from v_now) * 1000)::bigint,
    'playerLevel', v_level
  );
end;
$$;

revoke all on function public.action_battle_start(uuid,uuid,text,text,uuid)
  from public, anon, authenticated;
grant execute on function public.action_battle_start(uuid,uuid,text,text,uuid)
  to service_role;

create or replace function public.action_battle_finish(
  p_player_id uuid,
  p_run_id uuid,
  p_outcome text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_run public.action_battles%rowtype;
  v_gold integer;
  v_reward integer := 0;
begin
  if p_outcome not in ('win','lose','quit') then
    raise exception 'Kết quả trận không hợp lệ.';
  end if;

  select b.* into v_run
    from public.action_battles b
    where b.run_id = p_run_id and b.player_id = p_player_id
    for update;
  if not found then
    raise exception 'Trận 1vs1 không tồn tại.';
  end if;

  if v_run.status <> 'active' then
    select p.gold into v_gold from public.players p where p.id = p_player_id;
    return jsonb_build_object(
      'success', true, 'duplicate', true, 'result', v_run.status,
      'reward', case when v_run.status = 'win' then v_run.reward else 0 end,
      'newGold', v_gold
    );
  end if;

  -- Deliberately retains client-reported outcome under owner-approved option B.
  if p_outcome = 'win' then
    v_reward := v_run.reward;
    update public.players p
      set gold = p.gold + v_reward
      where p.id = p_player_id
      returning p.gold into v_gold;
    insert into public.player_gold_log(player_id, delta, balance, reason)
      values (p_player_id, v_reward, v_gold, 'Thưởng thắng 1vs1');
  else
    select p.gold into v_gold from public.players p where p.id = p_player_id;
  end if;

  update public.action_battles
    set status = p_outcome, ended_at = clock_timestamp()
    where run_id = p_run_id and player_id = p_player_id;

  return jsonb_build_object(
    'success', true, 'duplicate', false,
    'result', p_outcome, 'reward', v_reward, 'newGold', v_gold
  );
end;
$$;

revoke all on function public.action_battle_finish(uuid,uuid,text)
  from public, anon, authenticated;
grant execute on function public.action_battle_finish(uuid,uuid,text)
  to service_role;
