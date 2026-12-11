-- Chạy một lần trong Supabase SQL Editor cho project Vercel hiện có.
alter table public.players
  add column if not exists action_tickets smallint not null default 5 check (action_tickets between 0 and 5),
  add column if not exists action_ticket_at timestamptz not null default now();

create table if not exists public.action_battles (
  run_id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  instance_id uuid not null references public.player_minimon(instance_id),
  tier text not null check (tier in ('easy','medium','hard','terror')),
  foe_minimon_id text not null,
  reward integer not null check (reward in (20,50,100,150)),
  status text not null default 'active' check (status in ('active','win','lose','quit')),
  started_at timestamptz not null default now(),
  ended_at timestamptz
);
create index if not exists action_battles_player_recent_idx on public.action_battles(player_id, started_at desc);
alter table public.action_battles enable row level security;
grant all privileges on table public.action_battles to service_role;

create or replace function public.action_battle_start(
  p_player_id uuid, p_instance_id uuid, p_tier text, p_foe_minimon_id text
) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_tickets integer;
  v_anchor timestamptz;
  v_gained integer;
  v_reward integer;
  v_level integer;
  v_run_id uuid;
begin
  if p_tier not in ('easy','medium','hard','terror') then raise exception 'Mức đấu không hợp lệ.'; end if;
  v_reward := case p_tier when 'easy' then 20 when 'medium' then 50 when 'hard' then 100 else 150 end;
  select action_tickets, action_ticket_at into v_tickets, v_anchor
    from public.players where id = p_player_id for update;
  if not found then raise exception 'Không tìm thấy người chơi.'; end if;
  if not exists (select 1 from public.player_minimon where player_id = p_player_id and instance_id = p_instance_id) then
    raise exception 'Minimon không có trong kho của bạn.';
  end if;
  select level into v_level from public.player_minimon where player_id = p_player_id and instance_id = p_instance_id;
  v_anchor := coalesce(v_anchor, v_now);
  if v_tickets < 5 then
    v_gained := greatest(0, floor(extract(epoch from (v_now - v_anchor)) / 7200)::integer);
    if v_gained > 0 then
      v_tickets := least(5, v_tickets + v_gained);
      if v_tickets = 5 then v_anchor := v_now; else v_anchor := v_anchor + make_interval(secs => v_gained * 7200); end if;
    end if;
  else
    v_anchor := v_now;
  end if;
  if v_tickets < 1 then raise exception 'Bạn đã hết lượt 1vs1. Lượt tiếp theo sẽ hồi sau.'; end if;
  if v_tickets = 5 then v_anchor := v_now; end if;
  update public.players set action_tickets = v_tickets - 1, action_ticket_at = v_anchor where id = p_player_id;
  update public.action_battles set status = 'quit', ended_at = v_now where player_id = p_player_id and status = 'active';
  insert into public.action_battles(player_id, instance_id, tier, foe_minimon_id, reward, started_at)
    values (p_player_id, p_instance_id, p_tier, p_foe_minimon_id, v_reward, v_now) returning run_id into v_run_id;
  return jsonb_build_object('success',true,'runId',v_run_id,'tier',p_tier,'reward',v_reward,
    'tickets',v_tickets - 1,'maxTickets',5,'regenMs',7200000,
    'nextAt',case when v_tickets - 1 < 5 then (extract(epoch from v_anchor) * 1000)::bigint + 7200000 else 0 end,
    'serverNow',(extract(epoch from v_now) * 1000)::bigint,'playerLevel',v_level);
end;
$$;
revoke all on function public.action_battle_start(uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.action_battle_start(uuid,uuid,text,text) to service_role;

create or replace function public.action_battle_finish(p_player_id uuid, p_run_id uuid, p_outcome text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_run public.action_battles%rowtype;
  v_gold integer;
  v_reward integer := 0;
begin
  if p_outcome not in ('win','lose','quit') then raise exception 'Kết quả trận không hợp lệ.'; end if;
  select * into v_run from public.action_battles where run_id = p_run_id and player_id = p_player_id for update;
  if not found then raise exception 'Trận 1vs1 không tồn tại.'; end if;
  if v_run.status <> 'active' then
    select gold into v_gold from public.players where id = p_player_id;
    return jsonb_build_object('success',true,'duplicate',true,'result',v_run.status,'reward',case when v_run.status='win' then v_run.reward else 0 end,'newGold',v_gold);
  end if;
  if p_outcome = 'win' then
    v_reward := v_run.reward;
    update public.players set gold = gold + v_reward where id = p_player_id returning gold into v_gold;
    insert into public.player_gold_log(player_id, delta, balance, reason)
      values (p_player_id, v_reward, v_gold, 'Thưởng thắng 1vs1');
  else
    select gold into v_gold from public.players where id = p_player_id;
  end if;
  update public.action_battles set status = p_outcome, ended_at = clock_timestamp()
    where run_id = p_run_id and player_id = p_player_id;
  return jsonb_build_object('success',true,'duplicate',false,'result',p_outcome,'reward',v_reward,'newGold',v_gold);
end;
$$;
revoke all on function public.action_battle_finish(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.action_battle_finish(uuid,uuid,text) to service_role;
