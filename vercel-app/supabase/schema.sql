-- Database player mới cho bản Vercel. Catalog Minimon vẫn lấy từ Google Sheets.
create extension if not exists pgcrypto;

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  player_id text not null unique check (player_id ~ '^[A-Za-z0-9_]{3,20}$'),
  display_name text not null,
  password_salt text not null,
  password_hash text not null,
  gold integer not null default 300 check (gold >= 0),
  xp_remainder integer not null default 0 check (xp_remainder >= 0),
  action_tickets smallint not null default 5 check (action_tickets between 0 and 5),
  action_ticket_at timestamptz not null default now(),
  inventory_capacity integer not null default 16,
  created_at timestamptz not null default now()
);

create table if not exists public.player_minimon (
  instance_id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  minimon_id text not null,
  level integer not null default 5 check (level between 1 and 50),
  experience integer not null default 0 check (experience >= 0),
  nickname text,
  state jsonb not null default '{}'::jsonb,
  acquired_at timestamptz not null default now()
);

create index if not exists player_minimon_owner_idx on public.player_minimon(player_id);

create table if not exists public.player_team (
  player_id uuid not null references public.players(id) on delete cascade,
  instance_id uuid not null references public.player_minimon(instance_id) on delete cascade,
  slot smallint not null check (slot between 1 and 6),
  primary key (player_id, slot),
  unique (player_id, instance_id)
);

create table if not exists public.player_sessions (
  token_hash text primary key,
  player_id uuid not null references public.players(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists player_sessions_expiry_idx on public.player_sessions(expires_at);

create table if not exists public.player_items (
  player_id uuid not null references public.players(id) on delete cascade,
  item_id text not null,
  quantity integer not null default 0 check (quantity >= 0),
  primary key (player_id, item_id)
);

create table if not exists public.player_gold_log (
  id bigint generated always as identity primary key,
  player_id uuid not null references public.players(id) on delete cascade,
  delta integer not null,
  balance integer not null,
  reason text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists player_gold_log_recent_idx on public.player_gold_log(player_id, created_at desc);

create table if not exists public.player_action_requests (
  player_id uuid not null references public.players(id) on delete cascade,
  action text not null,
  request_id text not null,
  response jsonb,
  created_at timestamptz not null default now(),
  primary key (player_id, action, request_id)
);

create table if not exists public.dungeon_runs (
  run_id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  instance_id uuid not null references public.player_minimon(instance_id),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  status text not null default 'Active',
  floor integer not null default 0,
  kills integer not null default 0,
  coins integer not null default 0 check (coins >= 0)
);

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

create index if not exists dungeon_runs_daily_idx on public.dungeon_runs(player_id, started_at);

create table if not exists public.raid_runs (
  run_id uuid primary key default gen_random_uuid(), player_id uuid not null references public.players(id) on delete cascade,
  seed text not null, started_at timestamptz not null default now(), duration_sec integer not null, auto_pct integer not null default 0,
  squad jsonb not null default '[]'::jsonb, recall_at timestamptz, status text not null default 'Active' check (status in ('Active','Claimed')),
  finish_response jsonb
);
create unique index if not exists raid_runs_one_active_idx on public.raid_runs(player_id) where status='Active';
create table if not exists public.raid_daily_items (
  player_id uuid not null references public.players(id) on delete cascade, game_day date not null, item_id text not null,
  quantity integer not null default 0 check (quantity >= 0), primary key(player_id,game_day,item_id)
);
create table if not exists public.raid_mon_daily (
  player_id uuid not null references public.players(id) on delete cascade, game_day date not null, instance_id uuid not null, run_id uuid,
  primary key(player_id, game_day, instance_id)
);
create table if not exists public.training_rooms (
  player_id uuid not null references public.players(id) on delete cascade, room_no integer not null,
  level integer not null default 1, slots jsonb not null default '[null,null,null]'::jsonb, furniture text[] not null default '{}',
  transport jsonb not null default '[]'::jsonb, robot jsonb, damage jsonb not null default '{}'::jsonb,
  primary key(player_id,room_no)
);

create table if not exists public.arena_runs (
  run_id uuid primary key default gen_random_uuid(), player_id uuid not null references public.players(id) on delete cascade,
  stage_id text not null, started_at timestamptz not null default now(), status text not null default 'Active',
  snapshot jsonb not null default '{}'::jsonb, finish_response jsonb
);
create unique index if not exists arena_runs_one_active_idx on public.arena_runs(player_id) where status = 'Active';
create index if not exists arena_runs_player_recent_idx on public.arena_runs(player_id, started_at desc);
create table if not exists public.endless_profiles (
  player_id uuid primary key references public.players(id) on delete cascade,
  last_start timestamptz not null default now(), best_wave integer not null default 0,
  runs integer not null default 0, best_at timestamptz
);
create table if not exists public.gc_pool (
  pool_id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.players(id) on delete cascade,
  instance_id uuid not null references public.player_minimon(instance_id) on delete cascade,
  minimon_id text not null, level integer not null, style text not null default 'atk' check (style in ('atk','run','spell')),
  buff_item_id text, buff_used boolean not null default false, joined_at timestamptz not null default now(),
  status text not null default 'Active', fights integer not null default 0, wins integer not null default 0,
  losses integer not null default 0, gold_acc integer not null default 0, xp_acc integer not null default 0,
  hour_key bigint not null default 0, hour_fights integer not null default 0, nickname text, withdraw_response jsonb
);
create unique index if not exists gc_pool_active_instance_idx on public.gc_pool(owner_id, instance_id) where status = 'Active';
create index if not exists gc_pool_active_level_idx on public.gc_pool(status, level);
create table if not exists public.gc_fights (
  fight_id uuid primary key default gen_random_uuid(), player_id uuid not null references public.players(id) on delete cascade,
  pool_id uuid references public.gc_pool(pool_id) on delete set null, instance_id uuid not null references public.player_minimon(instance_id) on delete cascade,
  started_at timestamptz not null default now(), result text not null default 'Pending', opponent jsonb not null default '{}'::jsonb,
  response jsonb
);
create index if not exists gc_fights_player_recent_idx on public.gc_fights(player_id, started_at desc);
create unique index if not exists gc_fights_one_pending_idx on public.gc_fights(player_id) where result = 'Pending';

alter table public.players enable row level security;
alter table public.player_sessions enable row level security;
alter table public.player_minimon enable row level security;
alter table public.player_team enable row level security;
alter table public.player_items enable row level security;
alter table public.dungeon_runs enable row level security;
alter table public.arena_runs enable row level security;
alter table public.endless_profiles enable row level security;
alter table public.gc_pool enable row level security;
alter table public.gc_fights enable row level security;
alter table public.raid_runs enable row level security;
alter table public.raid_daily_items enable row level security;
alter table public.raid_mon_daily enable row level security;
alter table public.training_rooms enable row level security;
alter table public.player_gold_log enable row level security;
alter table public.player_action_requests enable row level security;

-- API server dùng khóa Secret/service_role; RLS vẫn bật cho các vai trò client.
grant usage on schema public to service_role;
grant all privileges on table public.players, public.player_minimon, public.player_team,
  public.player_sessions, public.player_items, public.dungeon_runs, public.raid_runs, public.raid_daily_items, public.raid_mon_daily, public.training_rooms, public.arena_runs, public.endless_profiles, public.gc_pool, public.gc_fights, public.player_gold_log,
  public.player_action_requests to service_role;
grant usage, select on sequence public.player_gold_log_id_seq to service_role;

create or replace function public.arena_start_once(p_player_id uuid, p_run_id uuid, p_stage_id text,
  p_snapshot jsonb, p_item_use jsonb, p_rest_updates jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_item record; v_rest record; v_quantity integer; v_team_count integer;
begin
  perform 1 from public.players where id = p_player_id for update;
  if not found then raise exception 'Không tìm thấy người chơi.'; end if;
  update public.arena_runs set status = 'Abandoned' where player_id = p_player_id and status = 'Active';
  select count(*) into v_team_count
  from jsonb_array_elements_text(p_snapshot->'team') ids(value)
  join public.player_minimon m on m.instance_id = ids.value::uuid and m.player_id = p_player_id;
  if v_team_count < 1 or v_team_count <> jsonb_array_length(p_snapshot->'team') then
    raise exception 'Đội hình có Minimon không thuộc kho của bạn.';
  end if;
  for v_item in select key, value from jsonb_each_text(coalesce(p_item_use, '{}'::jsonb)) loop
    select quantity into v_quantity from public.player_items where player_id = p_player_id and item_id = v_item.key for update;
    if coalesce(v_quantity, 0) < v_item.value::integer then raise exception 'Không đủ vật phẩm buff.'; end if;
  end loop;
  insert into public.arena_runs(run_id, player_id, stage_id, status, snapshot)
  values (p_run_id, p_player_id, p_stage_id, 'Active', p_snapshot);
  if p_stage_id = 'ENDLESS' then
    insert into public.endless_profiles(player_id, last_start, best_wave, runs) values (p_player_id, now(), 0, 1)
    on conflict (player_id) do update set last_start = now(), runs = public.endless_profiles.runs + 1;
  end if;
  for v_item in select key, value from jsonb_each_text(coalesce(p_item_use, '{}'::jsonb)) loop
    v_quantity := v_item.value::integer;
    if v_quantity = (select quantity from public.player_items where player_id = p_player_id and item_id = v_item.key) then
      delete from public.player_items where player_id = p_player_id and item_id = v_item.key;
    else update public.player_items set quantity = quantity - v_quantity where player_id = p_player_id and item_id = v_item.key;
    end if;
  end loop;
  for v_rest in select key, value from jsonb_each(coalesce(p_rest_updates, '{}'::jsonb)) loop
    update public.player_minimon set state = coalesce(state, '{}'::jsonb) || v_rest.value
      where player_id = p_player_id and instance_id = v_rest.key::uuid;
    if not found then raise exception 'Không tìm thấy Minimon trong đội.'; end if;
  end loop;
  return p_run_id;
end; $$;
revoke all on function public.arena_start_once(uuid, uuid, text, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.arena_start_once(uuid, uuid, text, jsonb, jsonb, jsonb) to service_role;

create or replace function public.raid_start_once(p_player_id uuid,p_run_id uuid,p_seed text,p_duration_sec integer,p_auto_pct integer,p_squad jsonb,p_game_day date) returns uuid
language plpgsql security definer set search_path=public as $$
declare v_member jsonb; v_iid uuid;
begin
  perform 1 from public.players where id=p_player_id for update;
  if not found then raise exception 'Không tìm thấy người chơi.'; end if;
  if exists(select 1 from public.raid_runs where player_id=p_player_id and status='Active') then raise exception 'Bạn đang có một chuyến raid chưa nhận thưởng.'; end if;
  if jsonb_typeof(p_squad)<>'array' or jsonb_array_length(p_squad)<1 then raise exception 'Hãy chọn Minimon cho chuyến raid.'; end if;
  for v_member in select value from jsonb_array_elements(p_squad) loop
    v_iid:=(v_member->>'id')::uuid;
    if not exists(select 1 from public.player_minimon where player_id=p_player_id and instance_id=v_iid) then raise exception 'Minimon không có trong kho của bạn.'; end if;
    if exists(select 1 from public.raid_mon_daily where player_id=p_player_id and game_day=p_game_day and instance_id=v_iid) then
      raise exception '% đã raid hôm nay, hãy chọn Minimon khác.', coalesce(v_member->>'name','Minimon');
    end if;
  end loop;
  insert into public.raid_runs(run_id,player_id,seed,duration_sec,auto_pct,squad) values(p_run_id,p_player_id,p_seed,p_duration_sec,p_auto_pct,p_squad);
  for v_member in select value from jsonb_array_elements(p_squad) loop
    insert into public.raid_mon_daily(player_id,game_day,instance_id,run_id) values(p_player_id,p_game_day,(v_member->>'id')::uuid,p_run_id);
  end loop;
  return p_run_id;
end; $$;
revoke all on function public.raid_start_once(uuid,uuid,text,integer,integer,jsonb,date) from public,anon,authenticated;
grant execute on function public.raid_start_once(uuid,uuid,text,integer,integer,jsonb,date) to service_role;

create or replace function public.raid_recall_once(p_player_id uuid,p_run_id uuid) returns timestamptz
language plpgsql security definer set search_path=public as $$
declare v_recall timestamptz;
begin
  select recall_at into v_recall from public.raid_runs where run_id=p_run_id and player_id=p_player_id and status='Active' for update;
  if not found then raise exception 'Không có chuyến raid nào đang chạy.'; end if;
  if v_recall is null then update public.raid_runs set recall_at=now() where run_id=p_run_id returning recall_at into v_recall; end if;
  return v_recall;
end; $$;
revoke all on function public.raid_recall_once(uuid,uuid) from public,anon,authenticated;
grant execute on function public.raid_recall_once(uuid,uuid) to service_role;

create or replace function public.raid_claim_once(p_player_id uuid,p_run_id uuid,p_gold integer,p_game_day date,p_caps jsonb,p_response jsonb) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_player public.players%rowtype; v_run public.raid_runs%rowtype; v_loot jsonb; v_item jsonb; v_items jsonb:='[]'::jsonb;
  v_quantity integer; v_room integer; v_cap integer; v_lost integer; v_gold integer; v_balance integer; v_inv jsonb; v_saved jsonb;
begin
  select * into v_player from public.players where id=p_player_id for update;
  if not found then raise exception 'Không tìm thấy người chơi.'; end if;
  select * into v_run from public.raid_runs where run_id=p_run_id and player_id=p_player_id for update;
  if not found then raise exception 'Không tìm thấy chuyến raid.'; end if;
  if v_run.status='Claimed' then
    if v_run.finish_response is not null then return v_run.finish_response || jsonb_build_object('duplicate',true); end if;
    raise exception 'Chuyến raid đã nhận thưởng.';
  end if;
  v_gold:=greatest(0,p_gold);
  for v_loot in select value from jsonb_array_elements(coalesce(p_response->'lootList','[]'::jsonb)) loop
    if coalesce(v_loot->>'id','')='' or v_loot->>'id'='GOLD' then continue; end if;
    v_quantity:=greatest(0,coalesce((v_loot->>'qty')::integer,0)); v_cap:=coalesce((p_caps->>(v_loot->>'id'))::integer,0); v_lost:=0;
    if v_cap>0 then
      select quantity into v_room from public.raid_daily_items where player_id=p_player_id and game_day=p_game_day and item_id=v_loot->>'id' for update;
      v_room:=greatest(0,v_cap-coalesce(v_room,0));
      if v_quantity>v_room then v_lost:=v_quantity-v_room; v_quantity:=v_room; end if;
      if v_quantity>0 then
        insert into public.raid_daily_items(player_id,game_day,item_id,quantity) values(p_player_id,p_game_day,v_loot->>'id',v_quantity)
        on conflict(player_id,game_day,item_id) do update set quantity=public.raid_daily_items.quantity+excluded.quantity;
      end if;
    end if;
    if v_quantity>0 then
      insert into public.player_items(player_id,item_id,quantity) values(p_player_id,v_loot->>'id',v_quantity)
      on conflict(player_id,item_id) do update set quantity=public.player_items.quantity+excluded.quantity;
    end if;
    v_item:=jsonb_build_object('id',v_loot->>'id','name',coalesce(v_loot->>'name',v_loot->>'id'),'qty',v_quantity,'lost',v_lost,'capped',v_lost>0);
    v_items:=v_items||jsonb_build_array(v_item);
  end loop;
  v_balance:=v_player.gold+v_gold;
  update public.players set gold=v_balance where id=p_player_id;
  if v_gold>0 then insert into public.player_gold_log(player_id,delta,balance,reason) values(p_player_id,v_gold,v_balance,'Thưởng Raid'); end if;
  select coalesce(jsonb_object_agg(item_id,quantity),'{}'::jsonb) into v_inv from public.player_items where player_id=p_player_id;
  v_saved:=p_response||jsonb_build_object('success',true,'serverNow',(extract(epoch from clock_timestamp())*1000)::bigint,
    'gold',v_gold,'items',v_items,'newGold',v_balance,'myItems',v_inv);
  update public.raid_runs set status='Claimed',finish_response=v_saved where run_id=p_run_id and player_id=p_player_id and status='Active';
  return v_saved;
end; $$;
revoke all on function public.raid_claim_once(uuid,uuid,integer,date,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.raid_claim_once(uuid,uuid,integer,date,jsonb,jsonb) to service_role;

create or replace function public.room_ensure_once(p_player_id uuid) returns void
language plpgsql security definer set search_path=public as $$
begin
  perform 1 from public.players where id=p_player_id for update;
  if not found then raise exception 'Không tìm thấy người chơi.'; end if;
  insert into public.training_rooms(player_id,room_no) values(p_player_id,1) on conflict(player_id,room_no) do nothing;
end; $$;
revoke all on function public.room_ensure_once(uuid) from public,anon,authenticated;
grant execute on function public.room_ensure_once(uuid) to service_role;

create or replace function public.room_buy_once(p_player_id uuid,p_base integer,p_step integer) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_count integer; v_cost integer; v_gold integer;
begin
  select gold into v_gold from public.players where id=p_player_id for update;
  if not found then raise exception 'Không tìm thấy người chơi.'; end if;
  insert into public.training_rooms(player_id,room_no) values(p_player_id,1) on conflict(player_id,room_no) do nothing;
  select count(*) into v_count from public.training_rooms where player_id=p_player_id;
  v_cost:=round(p_base+p_step*v_count);
  if v_gold<v_cost then raise exception 'Không đủ xu: cần %, đang có %.',v_cost,v_gold; end if;
  insert into public.training_rooms(player_id,room_no) values(p_player_id,v_count+1);
  update public.players set gold=gold-v_cost where id=p_player_id returning gold into v_gold;
  insert into public.player_gold_log(player_id,delta,balance,reason) values(p_player_id,-v_cost,v_gold,'Mua phòng tập');
  return jsonb_build_object('success',true,'roomNo',v_count+1,'gold',v_gold,'cost',v_cost);
end; $$;
revoke all on function public.room_buy_once(uuid,integer,integer) from public,anon,authenticated;
grant execute on function public.room_buy_once(uuid,integer,integer) to service_role;

create or replace function public.room_upgrade_once(p_player_id uuid,p_room_no integer,p_up_base integer,p_up_step integer,p_max_level integer) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_room public.training_rooms%rowtype; v_gold integer; v_cost integer;
begin
  select gold into v_gold from public.players where id=p_player_id for update;
  if not found then raise exception 'Không tìm thấy người chơi.'; end if;
  select * into v_room from public.training_rooms where player_id=p_player_id and room_no=p_room_no for update;
  if not found then raise exception 'Không tìm thấy phòng.'; end if;
  if v_room.level>=p_max_level then raise exception 'Phòng đã đạt cấp tối đa.'; end if;
  v_cost:=round(p_up_base+p_up_step*(v_room.level-1));
  if v_gold<v_cost then raise exception 'Không đủ xu: cần %, đang có %.',v_cost,v_gold; end if;
  update public.training_rooms set level=level+1 where player_id=p_player_id and room_no=p_room_no;
  update public.players set gold=gold-v_cost where id=p_player_id returning gold into v_gold;
  insert into public.player_gold_log(player_id,delta,balance,reason) values(p_player_id,-v_cost,v_gold,'Nâng cấp phòng tập');
  return jsonb_build_object('success',true,'level',v_room.level+1,'gold',v_gold,'cost',v_cost);
end; $$;
revoke all on function public.room_upgrade_once(uuid,integer,integer,integer,integer) from public,anon,authenticated;
grant execute on function public.room_upgrade_once(uuid,integer,integer,integer,integer) to service_role;

create or replace function public.room_buy_furn_once(p_player_id uuid,p_room_no integer,p_furn_id text,p_price integer) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_furniture text[]; v_gold integer;
begin
  select gold into v_gold from public.players where id=p_player_id for update;
  if not found then raise exception 'Không tìm thấy người chơi.'; end if;
  select furniture into v_furniture from public.training_rooms where player_id=p_player_id and room_no=p_room_no for update;
  if not found then raise exception 'Không tìm thấy phòng.'; end if;
  if p_furn_id=any(v_furniture) then raise exception 'Phòng này đã có nội thất đó.'; end if;
  if v_gold<p_price then raise exception 'Không đủ xu: cần %, đang có %.',p_price,v_gold; end if;
  update public.training_rooms set furniture=array_append(furniture,p_furn_id) where player_id=p_player_id and room_no=p_room_no;
  update public.players set gold=gold-p_price where id=p_player_id returning gold into v_gold;
  insert into public.player_gold_log(player_id,delta,balance,reason) values(p_player_id,-p_price,v_gold,'Lắp đồ nội thất phòng tập');
  return jsonb_build_object('success',true,'gold',v_gold,'furniture',to_jsonb(array_append(v_furniture,p_furn_id)));
end; $$;
revoke all on function public.room_buy_furn_once(uuid,integer,text,integer) from public,anon,authenticated;
grant execute on function public.room_buy_furn_once(uuid,integer,text,integer) to service_role;

create or replace function public.room_enter_once(p_player_id uuid,p_room_no integer,p_instance_id uuid,p_slot3_level integer,p_pps numeric) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_room public.training_rooms%rowtype; v_slot integer; v_slots jsonb; v_allowed integer;
begin
  perform 1 from public.players where id=p_player_id for update;
  if not found then raise exception 'Không tìm thấy người chơi.'; end if;
  perform 1 from public.player_minimon where player_id=p_player_id and instance_id=p_instance_id for update;
  if not found then raise exception 'Không tìm thấy Minimon trong kho.'; end if;
  if exists(select 1 from public.training_rooms where player_id=p_player_id and
    (exists(select 1 from jsonb_array_elements(slots) as s(value) where value->>'iid'=p_instance_id::text) or
     exists(select 1 from jsonb_array_elements(transport) as t(value) where value->>'i'=p_instance_id::text))) then
    raise exception 'Minimon này đang ở trong phòng hoặc đang vận chuyển.';
  end if;
  if exists(select 1 from public.arena_runs where player_id=p_player_id and status='Active') then
    raise exception 'Minimon đang tham gia một chế độ khác.';
  end if;
  select * into v_room from public.training_rooms where player_id=p_player_id and room_no=p_room_no for update;
  if not found then raise exception 'Không tìm thấy phòng.'; end if;
  v_slots:=coalesce(v_room.slots,'[null,null,null]'::jsonb);
  v_allowed:=case when v_room.level>=p_slot3_level then 3 else 2 end;
  for v_slot in 0..v_allowed-1 loop
    if v_slots->v_slot='null'::jsonb then
      v_slots:=jsonb_set(v_slots,array[v_slot::text],jsonb_build_object('iid',p_instance_id,'since',(extract(epoch from clock_timestamp())*1000)::bigint,'pps',greatest(0,p_pps)));
      update public.training_rooms set slots=v_slots where player_id=p_player_id and room_no=p_room_no;
      return jsonb_build_object('success',true,'slot',v_slot);
    end if;
  end loop;
  raise exception 'Phòng đã đầy.';
end; $$;
revoke all on function public.room_enter_once(uuid,integer,uuid,integer,numeric) from public,anon,authenticated;
grant execute on function public.room_enter_once(uuid,integer,uuid,integer,numeric) to service_role;

create or replace function public.room_leave_once(p_player_id uuid,p_instance_id uuid) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_room public.training_rooms%rowtype; v_slot integer; v_slots jsonb; v_entry jsonb; v_transport jsonb;
begin
  perform 1 from public.players where id=p_player_id for update;
  if not found then raise exception 'Không tìm thấy người chơi.'; end if;
  for v_room in select * from public.training_rooms where player_id=p_player_id order by room_no for update loop
    v_slots:=coalesce(v_room.slots,'[null,null,null]'::jsonb);
    for v_slot in 0..2 loop
      if v_slots->v_slot->>'iid'=p_instance_id::text then
        v_entry:=v_slots->v_slot;
        v_transport:=coalesce(v_room.transport,'[]'::jsonb)||jsonb_build_array(jsonb_build_object('i',p_instance_id,'s',v_entry->'since',
          'l',(extract(epoch from clock_timestamp())*1000)::bigint,'lv',v_room.level));
        v_slots:=jsonb_set(v_slots,array[v_slot::text],'null'::jsonb);
        update public.training_rooms set slots=v_slots,transport=v_transport where player_id=p_player_id and room_no=v_room.room_no;
        return jsonb_build_object('success',true,'roomNo',v_room.room_no);
      end if;
    end loop;
  end loop;
  raise exception 'Minimon này không ở trong phòng nào.';
end; $$;
revoke all on function public.room_leave_once(uuid,uuid) from public,anon,authenticated;
grant execute on function public.room_leave_once(uuid,uuid) to service_role;

create or replace function public.room_prepare_once(p_player_id uuid,p_sums jsonb) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_room public.training_rooms%rowtype; v_entry jsonb; v_candidate jsonb; v_out jsonb; v_saved integer:=0;
begin
  perform 1 from public.players where id=p_player_id for update;
  if not found then raise exception 'Không tìm thấy người chơi.'; end if;
  for v_room in select * from public.training_rooms where player_id=p_player_id order by room_no for update loop
    v_out:='[]'::jsonb;
    for v_entry in select value from jsonb_array_elements(coalesce(v_room.transport,'[]'::jsonb)) loop
      if v_entry->'sum' is null or v_entry->'sum'='null'::jsonb then
        select s.value->'sum' into v_candidate
          from jsonb_array_elements(coalesce(p_sums,'[]'::jsonb)) s(value) where s.value->>'i'=v_entry->>'i' limit 1;
        if found then v_entry:=v_entry||jsonb_build_object('sum',v_candidate); v_saved:=v_saved+1; end if;
      end if;
      v_out:=v_out||jsonb_build_array(v_entry);
    end loop;
    update public.training_rooms set transport=v_out where player_id=p_player_id and room_no=v_room.room_no;
  end loop;
  return jsonb_build_object('success',true,'prepared',v_saved);
end; $$;
revoke all on function public.room_prepare_once(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.room_prepare_once(uuid,jsonb) to service_role;

create or replace function public.room_collect_once(p_player_id uuid,p_xp_base integer,p_xp_growth numeric,p_start_level integer,p_max_level integer,p_bonus jsonb,p_base_stats jsonb) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_player public.players%rowtype; v_room public.training_rooms%rowtype; v_entry jsonb; v_sum jsonb; v_award jsonb; v_stats jsonb;
  v_state jsonb; v_items jsonb:='[]'::jsonb; v_summaries jsonb:='[]'::jsonb; v_awards jsonb; v_item jsonb;
  v_iid uuid; v_rec_iid uuid; v_minimon_id text; v_xp integer; v_gold integer:=0; v_balance integer; v_level integer; v_exp integer; v_from integer; v_from_exp integer; v_need integer; v_bonus_level integer; v_gained integer;
  v_gain jsonb; v_key text; v_max integer; v_value numeric; v_base numeric; v_bonus_start integer; v_bonus_step integer; v_bonus_hp numeric; v_bonus_mul numeric; v_stats_out jsonb;
begin
  select * into v_player from public.players where id=p_player_id for update;
  if not found then raise exception 'Không tìm thấy người chơi.'; end if;
  v_bonus_start:=greatest(1,coalesce((p_bonus->>'start')::integer,20)); v_bonus_step:=greatest(1,coalesce((p_bonus->>'step')::integer,10));
  v_bonus_hp:=coalesce((p_bonus->>'hpMul')::numeric,10); v_bonus_mul:=coalesce((p_bonus->>'mul')::numeric,1);
  for v_room in select * from public.training_rooms where player_id=p_player_id order by room_no for update loop
    for v_entry in select value from jsonb_array_elements(coalesce(v_room.transport,'[]'::jsonb)) loop
      if v_entry->'sum' is null or v_entry->'sum'='null'::jsonb then raise exception 'Thu hoạch đang được chuẩn bị, hãy thử lại.'; end if;
      v_sum:=v_entry->'sum'; v_iid:=nullif(v_entry->>'i','')::uuid; v_rec_iid:=v_iid;
      v_awards:=coalesce(v_sum->'awards','[]'::jsonb);
      for v_award in select value from jsonb_array_elements(v_awards) loop
        v_iid:=nullif(v_award->>'iid','')::uuid;
        select coalesce(state,'{}'::jsonb) into v_state from public.player_minimon where player_id=p_player_id and instance_id=v_iid for update;
        if not found then raise exception 'Không tìm thấy Minimon cần nhận XP.'; end if;
        v_state:=v_state||case when jsonb_typeof(v_award->'stats')='object' then v_award->'stats' else '{}'::jsonb end;
        update public.player_minimon set level=greatest(1,coalesce((v_award->>'level')::integer,level)),
          experience=greatest(0,coalesce((v_award->>'exp')::integer,experience)),state=v_state
          where player_id=p_player_id and instance_id=v_iid;
      end loop;
      if jsonb_typeof(v_sum->'recovery')='object' then
        update public.player_minimon set state=coalesce(state,'{}'::jsonb)||(v_sum->'recovery')
          where player_id=p_player_id and instance_id=v_rec_iid;
        if not found then raise exception 'Không tìm thấy Minimon cần hồi phục.'; end if;
      end if;
      if jsonb_typeof(v_sum->'furn')='array' and jsonb_array_length(v_sum->'furn')>0 then
        v_stats:='{}'::jsonb;
        for v_item in select value from jsonb_array_elements(v_sum->'furn') loop
          for v_key in select jsonb_array_elements_text(coalesce(v_item->'stats','[]'::jsonb)) loop
            if v_key=any(array['hp','atk','def','satk','sdef','spe']) then
              v_value:=coalesce((v_stats->>v_key)::numeric,0)+coalesce((v_sum->>'furnPct')::numeric,0);
              v_stats:=jsonb_set(v_stats,array[v_key],to_jsonb(v_value));
            end if;
          end loop;
        end loop;
        if v_stats<>'{}'::jsonb then
          update public.player_minimon set state=jsonb_set(coalesce(state,'{}'::jsonb),'{trainBuff}',jsonb_build_object('s',v_stats,'a',1,'r',1))
            where player_id=p_player_id and instance_id=v_rec_iid;
        end if;
      end if;
      for v_item in select value from jsonb_array_elements(coalesce(v_sum->'items','[]'::jsonb)) loop
        if coalesce(v_item->>'id','')<>'' and coalesce((v_item->>'n')::integer,0)>0 then
          insert into public.player_items(player_id,item_id,quantity) values(p_player_id,v_item->>'id',(v_item->>'n')::integer)
          on conflict(player_id,item_id) do update set quantity=public.player_items.quantity+excluded.quantity;
          v_items:=v_items||jsonb_build_array(v_item);
        end if;
      end loop;
      v_gold:=v_gold+greatest(0,coalesce((v_sum->>'gold')::integer,0));
      v_balance:=v_player.gold+v_gold;
      v_sum:=jsonb_set(v_sum,'{awards}',v_awards,true);
      v_sum:=jsonb_set(v_sum,'{goldTotal}',to_jsonb(v_balance),true);
      v_summaries:=v_summaries||jsonb_build_array(v_sum);
    end loop;
    update public.training_rooms set transport='[]'::jsonb where player_id=p_player_id and room_no=v_room.room_no;
  end loop;
  if v_gold>0 then
    update public.players set gold=gold+v_gold where id=p_player_id returning gold into v_balance;
    insert into public.player_gold_log(player_id,delta,balance,reason) values(p_player_id,v_gold,v_balance,'Thưởng giờ huấn luyện');
  else v_balance:=v_player.gold; end if;
  select coalesce(jsonb_object_agg(item_id,quantity),'{}'::jsonb) into v_items from public.player_items where player_id=p_player_id;
  return jsonb_build_object('success',true,'summaries',v_summaries,'gold',v_balance,'myItems',v_items);
end; $$;
revoke all on function public.room_collect_once(uuid,integer,numeric,integer,integer,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.room_collect_once(uuid,integer,numeric,integer,integer,jsonb,jsonb) to service_role;

create or replace function public.room_buy_robot_once(p_player_id uuid,p_room_no integer,p_price integer,p_hp integer,p_level integer) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_gold integer; v_room public.training_rooms%rowtype; v_now bigint;
begin
  select gold into v_gold from public.players where id=p_player_id for update;
  if not found then raise exception 'Không tìm thấy người chơi.'; end if;
  select * into v_room from public.training_rooms where player_id=p_player_id and room_no=p_room_no for update;
  if not found then raise exception 'Không tìm thấy phòng.'; end if;
  if v_room.robot is not null then raise exception 'Phòng này đã có Robot luyện tập.'; end if;
  if v_gold<p_price then raise exception 'Không đủ xu: cần %, đang có %.',p_price,v_gold; end if;
  v_now:=(extract(epoch from clock_timestamp())*1000)::bigint;
  update public.training_rooms set robot=jsonb_build_object('hp',p_hp,'max',p_hp,'since',v_now,'lv',p_level),damage='{}'::jsonb
    where player_id=p_player_id and room_no=p_room_no;
  update public.players set gold=gold-p_price where id=p_player_id returning gold into v_gold;
  insert into public.player_gold_log(player_id,delta,balance,reason) values(p_player_id,-p_price,v_gold,'Lắp Robot luyện tập');
  return jsonb_build_object('success',true,'gold',v_gold,'hp',p_hp,'now',v_now);
end; $$;
revoke all on function public.room_buy_robot_once(uuid,integer,integer,integer,integer) from public,anon,authenticated;
grant execute on function public.room_buy_robot_once(uuid,integer,integer,integer,integer) to service_role;

create or replace function public.room_robot_sync_once(p_player_id uuid,p_events jsonb) returns jsonb
language plpgsql security definer set search_path=public as $$
declare v_player public.players%rowtype; v_event jsonb; v_room public.training_rooms%rowtype; v_award jsonb; v_state jsonb;
  v_gold integer:=0; v_balance integer; v_awards jsonb:='[]'::jsonb; v_reports jsonb:='[]'::jsonb; v_iid uuid;
begin
  select * into v_player from public.players where id=p_player_id for update;
  if not found then raise exception 'Không tìm thấy người chơi.'; end if;
  for v_event in select value from jsonb_array_elements(coalesce(p_events,'[]'::jsonb)) loop
    select * into v_room from public.training_rooms where player_id=p_player_id and room_no=(v_event->>'roomNo')::integer for update;
    if not found then continue; end if;
    if v_room.robot is null then continue; end if;
    if coalesce((v_room.robot->>'since')::numeric,0)<>coalesce((v_event->>'expectedSince')::numeric,0)
      or coalesce((v_room.robot->>'hp')::numeric,0)<>coalesce((v_event->>'expectedHp')::numeric,0) then continue; end if;
    if jsonb_typeof(v_event->'slots')='array' then
      update public.training_rooms set slots=v_event->'slots',robot=case when v_event->'robot'='null'::jsonb then null else v_event->'robot' end,
        damage=coalesce(v_event->'damage','{}'::jsonb) where player_id=p_player_id and room_no=v_room.room_no;
    else
      update public.training_rooms set robot=case when v_event->'robot'='null'::jsonb then null else v_event->'robot' end,
        damage=coalesce(v_event->'damage','{}'::jsonb) where player_id=p_player_id and room_no=v_room.room_no;
    end if;
    for v_award in select value from jsonb_array_elements(coalesce(v_event->'awards','[]'::jsonb)) loop
      v_iid:=nullif(v_award->>'iid','')::uuid;
      select coalesce(state,'{}'::jsonb) into v_state from public.player_minimon where player_id=p_player_id and instance_id=v_iid for update;
      if not found then raise exception 'Không tìm thấy Minimon được Robot huấn luyện.'; end if;
      v_state:=v_state||case when jsonb_typeof(v_award->'stats')='object' then v_award->'stats' else '{}'::jsonb end;
      update public.player_minimon set level=greatest(1,coalesce((v_award->>'level')::integer,level)),
        experience=greatest(0,coalesce((v_award->>'exp')::integer,experience)),state=v_state where player_id=p_player_id and instance_id=v_iid;
      v_awards:=v_awards||jsonb_build_array(v_award);
    end loop;
    v_gold:=v_gold+greatest(0,coalesce((v_event->>'gold')::integer,0));
    if jsonb_typeof(v_event->'report')='object' then v_reports:=v_reports||jsonb_build_array(v_event->'report'); end if;
  end loop;
  if v_gold>0 then
    update public.players set gold=gold+v_gold where id=p_player_id returning gold into v_balance;
    insert into public.player_gold_log(player_id,delta,balance,reason) values(p_player_id,v_gold,v_balance,'Robot phòng tập hỏng: thưởng');
  else v_balance:=v_player.gold; end if;
  return jsonb_build_object('success',true,'robotReports',v_reports,'awards',v_awards,'gold',v_balance);
end; $$;
revoke all on function public.room_robot_sync_once(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.room_robot_sync_once(uuid,jsonb) to service_role;

create or replace function public.arena_finish_once(p_player_id uuid, p_run_id uuid, p_gold_delta integer,
  p_xp_total integer, p_xp_charge integer, p_candy_id text, p_drop_id text, p_response jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_run public.arena_runs%rowtype; v_player public.players%rowtype; v_unit jsonb; v_state jsonb;
  v_pool integer; v_candy integer; v_rem integer; v_gold integer; v_items jsonb; v_response jsonb; v_cleared integer; v_best integer;
  v_gc_pool_id uuid; v_hour bigint; v_hour_key bigint; v_hour_fights integer; v_counted boolean := false;
begin
  select * into v_player from public.players where id = p_player_id for update;
  if not found then raise exception 'Không tìm thấy người chơi.'; end if;
  select * into v_run from public.arena_runs where run_id = p_run_id and player_id = p_player_id for update;
  if not found then raise exception 'Lượt Đấu trường không tồn tại.'; end if;
  if v_run.status <> 'Active' then
    if v_run.finish_response is not null then return v_run.finish_response || jsonb_build_object('duplicate', true); end if;
    raise exception 'Lượt Đấu trường đã kết thúc.';
  end if;
  for v_unit in select value from jsonb_array_elements(coalesce(p_response->'units', '[]'::jsonb)) loop
    v_state := coalesce(v_unit->'state', '{}'::jsonb);
    update public.player_minimon set level = (v_unit->>'level')::integer, experience = (v_unit->>'exp')::integer,
      state = coalesce(state, '{}'::jsonb) || v_state
      where player_id = p_player_id and instance_id = (v_unit->>'iid')::uuid;
    if not found then raise exception 'Không tìm thấy Minimon trong đội.'; end if;
  end loop;
  v_pool := greatest(0, coalesce(v_player.xp_remainder, 0) + greatest(0, p_xp_total));
  v_candy := floor(v_pool::numeric / greatest(1, p_xp_charge))::integer;
  v_rem := v_pool - v_candy * greatest(1, p_xp_charge);
  if v_candy > 0 then
    insert into public.player_items(player_id, item_id, quantity) values (p_player_id, p_candy_id, v_candy)
    on conflict (player_id, item_id) do update set quantity = public.player_items.quantity + excluded.quantity;
  end if;
  if jsonb_typeof(p_response->'drops') = 'array' then
    for v_unit in select value from jsonb_array_elements(p_response->'drops') loop
      if coalesce(v_unit->>'id', '') <> '' then
        insert into public.player_items(player_id, item_id, quantity) values (p_player_id, v_unit->>'id', 1)
        on conflict (player_id, item_id) do update set quantity = public.player_items.quantity + 1;
      end if;
    end loop;
  elsif coalesce(p_drop_id, '') <> '' then
    insert into public.player_items(player_id, item_id, quantity) values (p_player_id, p_drop_id, 1)
    on conflict (player_id, item_id) do update set quantity = public.player_items.quantity + 1;
  end if;
  v_gold := v_player.gold + greatest(0, p_gold_delta);
  update public.players set gold = v_gold, xp_remainder = v_rem where id = p_player_id;
  if p_gold_delta > 0 then
    insert into public.player_gold_log(player_id, delta, balance, reason) values (p_player_id, p_gold_delta, v_gold,
      case when coalesce((p_response->>'gc')::boolean, false) then 'Thưởng Global Champion' else 'Thưởng Đấu trường' end);
  end if;
  select coalesce(jsonb_object_agg(item_id, quantity), '{}'::jsonb) into v_items from public.player_items where player_id = p_player_id;
  v_response := p_response || jsonb_build_object('newGold', v_gold, 'xpTotal', greatest(0, p_xp_total),
    'xpCharge', greatest(1, p_xp_charge), 'candy', v_candy, 'xpRem', v_rem, 'candyId', p_candy_id, 'myItems', v_items);
  if coalesce((p_response->>'endless')::boolean, false) then
    v_cleared := greatest(0, coalesce((p_response->>'cleared')::integer, 0));
    select best_wave into v_best from public.endless_profiles where player_id = p_player_id for update;
    v_response := v_response || jsonb_build_object('best', greatest(coalesce(v_best, 0), v_cleared), 'newBest', v_cleared > coalesce(v_best, 0));
    update public.endless_profiles set best_wave = greatest(best_wave, v_cleared),
      best_at = case when v_cleared > best_wave then now() else best_at end where player_id = p_player_id;
  end if;
  if coalesce((p_response->>'gc')::boolean, false) then
    v_gc_pool_id := nullif(v_run.snapshot#>>'{opponent,poolId}', '')::uuid;
    if v_gc_pool_id is not null then
      select hour_key, hour_fights into v_hour_key, v_hour_fights from public.gc_pool where pool_id = v_gc_pool_id and status = 'Active' for update;
      if found then
        v_hour := floor(extract(epoch from now()) / 3600)::bigint;
        v_hour_fights := case when v_hour_key = v_hour then v_hour_fights else 0 end;
        v_counted := v_hour_fights < greatest(1, coalesce((p_response->>'gcHourCap')::integer, 6));
        update public.gc_pool set fights = fights + 1,
          losses = losses + case when p_response->>'result' = 'win' then 0 else 1 end,
          wins = wins + case when p_response->>'result' = 'win' then 1 else 0 end,
          gold_acc = gold_acc + case when v_counted then coalesce((p_response->>'ownerGold')::integer, 0) else 0 end,
          xp_acc = xp_acc + case when v_counted then coalesce((p_response->>'ownerXp')::integer, 0) else 0 end,
          hour_key = v_hour, hour_fights = v_hour_fights + case when v_counted then 1 else 0 end
          where pool_id = v_gc_pool_id and status = 'Active';
      end if;
    end if;
    v_response := v_response || jsonb_build_object('counted', v_counted);
    update public.gc_fights set result = p_response->>'result', response = v_response where fight_id = p_run_id and player_id = p_player_id and result = 'Pending';
    if not found then raise exception 'Trận Global Champion đã được chốt.'; end if;
  end if;
  update public.arena_runs set status = 'Finished', finish_response = v_response where run_id = p_run_id and player_id = p_player_id;
  return v_response;
end; $$;
revoke all on function public.arena_finish_once(uuid, uuid, integer, integer, integer, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.arena_finish_once(uuid, uuid, integer, integer, integer, text, text, jsonb) to service_role;

create or replace function public.gc_join_once(p_pool_id uuid, p_player_id uuid, p_instance_id uuid, p_minimon_id text,
  p_level integer, p_style text, p_buff_id text, p_nickname text, p_max_pool integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_count integer; v_quantity integer;
begin
  perform 1 from public.players where id = p_player_id for update;
  if not found then raise exception 'Không tìm thấy người chơi.'; end if;
  if not exists (select 1 from public.player_minimon where player_id = p_player_id and instance_id = p_instance_id) then
    raise exception 'Không tìm thấy Minimon trong kho.';
  end if;
  select count(*) into v_count from public.gc_pool where owner_id = p_player_id and status = 'Active';
  if v_count >= p_max_pool then raise exception 'Đã đủ số Minimon tối đa trong pool.'; end if;
  if exists (select 1 from public.gc_pool where owner_id = p_player_id and instance_id = p_instance_id and status = 'Active') then
    raise exception 'Minimon này đã ở trong pool.';
  end if;
  if coalesce(p_buff_id, '') <> '' then
    select quantity into v_quantity from public.player_items where player_id = p_player_id and item_id = p_buff_id for update;
    if coalesce(v_quantity, 0) < 1 then raise exception 'Bạn không có vật phẩm BUFF này.'; end if;
    if v_quantity = 1 then delete from public.player_items where player_id = p_player_id and item_id = p_buff_id;
    else update public.player_items set quantity = quantity - 1 where player_id = p_player_id and item_id = p_buff_id;
    end if;
  end if;
  insert into public.gc_pool(pool_id, owner_id, instance_id, minimon_id, level, style, buff_item_id, nickname)
  values (p_pool_id, p_player_id, p_instance_id, p_minimon_id, p_level, p_style, nullif(p_buff_id, ''), p_nickname);
  return jsonb_build_object('success', true, 'poolId', p_pool_id);
end; $$;
revoke all on function public.gc_join_once(uuid, uuid, uuid, text, integer, text, text, text, integer) from public, anon, authenticated;
grant execute on function public.gc_join_once(uuid, uuid, uuid, text, integer, text, text, text, integer) to service_role;

create or replace function public.gc_start_once(p_player_id uuid, p_run_id uuid, p_instance_id uuid, p_pool_id uuid,
  p_snapshot jsonb, p_cd_min integer, p_limit_sec integer, p_use_buff boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_now timestamptz := now(); v_last timestamptz; v_pool public.gc_pool%rowtype; v_ready timestamptz;
begin
  perform 1 from public.players where id = p_player_id for update;
  if not found then raise exception 'Không tìm thấy người chơi.'; end if;
  if not exists (select 1 from public.player_minimon where player_id = p_player_id and instance_id = p_instance_id) then raise exception 'Không tìm thấy Minimon.'; end if;
  if exists (select 1 from public.gc_pool where owner_id = p_player_id and instance_id = p_instance_id and status = 'Active') then raise exception 'Minimon này đang ở trong pool Global Champion.'; end if;
  if exists (select 1 from public.arena_runs where player_id = p_player_id and status = 'Active' and stage_id <> 'GC') then raise exception 'Hãy kết thúc trận đang chơi trước.'; end if;
  select started_at into v_last from public.gc_fights where player_id = p_player_id order by started_at desc limit 1;
  v_ready := coalesce(v_last, '-infinity'::timestamptz) + make_interval(mins => greatest(0, p_cd_min));
  if v_now < v_ready then raise exception 'Mỗi % phút chỉ đánh được 1 trận. Còn % phút.', p_cd_min, ceil(extract(epoch from (v_ready-v_now))/60); end if;
  if p_pool_id is not null then
    select * into v_pool from public.gc_pool where pool_id = p_pool_id and status = 'Active' and owner_id <> p_player_id for update;
    if not found then raise exception 'Đối thủ đã rời pool.'; end if;
    if p_use_buff then
      if v_pool.buff_used or coalesce(v_pool.buff_item_id, '') = '' then raise exception 'BUFF đối thủ đã được dùng hoặc không còn.'; end if;
      update public.gc_pool set buff_used = true where pool_id = p_pool_id;
    end if;
  elsif p_use_buff then raise exception 'NPC không có BUFF.';
  end if;
  update public.gc_fights set result = 'Abandoned' where player_id = p_player_id and result = 'Pending';
  update public.arena_runs set status = 'Abandoned' where player_id = p_player_id and status = 'Active' and stage_id = 'GC';
  insert into public.gc_fights(fight_id, player_id, pool_id, instance_id, result, opponent)
  values (p_run_id, p_player_id, p_pool_id, p_instance_id, 'Pending', p_snapshot->'opponent');
  insert into public.arena_runs(run_id, player_id, stage_id, status, snapshot)
  values (p_run_id, p_player_id, 'GC', 'Active', p_snapshot);
  return jsonb_build_object('success', true, 'runId', p_run_id, 'serverNow', (extract(epoch from v_now)*1000)::bigint,
    'readyAt', (extract(epoch from (v_now + make_interval(mins => greatest(0,p_cd_min))))*1000)::bigint, 'limitSec', p_limit_sec);
end; $$;
revoke all on function public.gc_start_once(uuid, uuid, uuid, uuid, jsonb, integer, integer, boolean) from public, anon, authenticated;
grant execute on function public.gc_start_once(uuid, uuid, uuid, uuid, jsonb, integer, integer, boolean) to service_role;

create or replace function public.gc_withdraw_once(p_player_id uuid, p_pool_id uuid, p_xp_base integer, p_xp_growth numeric,
  p_start_level integer, p_max_level integer, p_bonus jsonb, p_base_stats jsonb, p_xp_charge integer, p_candy_id text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_pool public.gc_pool%rowtype; v_player public.players%rowtype; v_mon public.player_minimon%rowtype;
  v_gold integer; v_xp integer; v_from integer; v_from_exp integer; v_level integer; v_exp integer; v_need integer; v_levels integer := 0;
  v_gains jsonb := '{"hp":0,"atk":0,"def":0,"satk":0,"sdef":0,"spe":0}'::jsonb;
  v_state jsonb; v_stats jsonb := '{}'::jsonb; v_key text; v_base numeric; v_gain numeric; v_max integer; v_bonus jsonb;
  v_back boolean; v_pool_xp integer; v_candy integer; v_rem integer; v_items jsonb; v_units jsonb := '[]'::jsonb; v_response jsonb;
begin
  select * into v_player from public.players where id = p_player_id for update;
  if not found then raise exception 'Không tìm thấy người chơi.'; end if;
  select * into v_pool from public.gc_pool where pool_id = p_pool_id and owner_id = p_player_id for update;
  if not found then raise exception 'Không thấy Minimon này trong pool.'; end if;
  if v_pool.status <> 'Active' then
    if v_pool.withdraw_response is not null then return v_pool.withdraw_response || jsonb_build_object('duplicate',true); end if;
    raise exception 'Minimon này đã được gỡ khỏi pool.';
  end if;
  select * into v_mon from public.player_minimon where player_id = p_player_id and instance_id = v_pool.instance_id for update;
  v_gold := greatest(0, v_pool.gold_acc);
  v_xp := case when found then greatest(0, v_pool.xp_acc) else 0 end;
  v_back := coalesce(v_pool.buff_item_id, '') <> '' and not v_pool.buff_used;
  if found and v_xp > 0 then
    v_from := greatest(1, v_mon.level); v_from_exp := greatest(0, v_mon.experience); v_level := v_from; v_exp := v_from_exp + v_xp;
    while v_level < greatest(1, p_max_level) loop
      v_need := greatest(1, round(greatest(1,p_xp_base) * power(1 + greatest(0,p_xp_growth)/100, greatest(0,v_level-greatest(1,p_start_level))))::integer);
      exit when v_exp < v_need;
      v_exp := v_exp - v_need; v_level := v_level + 1; v_levels := v_levels + 1;
    end loop;
    if v_level >= greatest(1,p_max_level) then v_exp := 0; end if;
    v_bonus := coalesce(p_bonus, '{}'::jsonb);
    foreach v_key in array array['hp','atk','def','satk','sdef','spe'] loop
      for v_need in (v_from + 1)..v_level loop
        v_max := case when v_need <= coalesce((v_bonus->>'start')::integer,20) then 1 else
          2 + floor((v_need - coalesce((v_bonus->>'start')::integer,20) - 1)::numeric / greatest(1,coalesce((v_bonus->>'step')::integer,10)))::integer end;
        v_gains := jsonb_set(v_gains, array[v_key], to_jsonb((v_gains->>v_key)::numeric + floor(random()*(v_max+1))));
      end loop;
      v_gain := (v_gains->>v_key)::numeric;
      if v_key = 'hp' then v_gain := v_gain * coalesce((v_bonus->>'hpMul')::numeric,10); end if;
      v_gain := v_gain * coalesce((v_bonus->>'mul')::numeric,1);
      v_base := coalesce((v_mon.state->>v_key)::numeric, (p_base_stats->>v_key)::numeric, 0);
      v_base := case when v_key = 'hp' then round(v_base + v_gain) else round((v_base + v_gain)*1000000)/1000000 end;
      v_stats := jsonb_set(v_stats, array[v_key], to_jsonb(v_base));
      if v_gain <> 0 then v_mon.state := jsonb_set(coalesce(v_mon.state,'{}'::jsonb), array[v_key], to_jsonb(v_base)); end if;
    end loop;
    update public.player_minimon set level=v_level, experience=v_exp, state=coalesce(v_mon.state,'{}'::jsonb) where instance_id=v_mon.instance_id and player_id=p_player_id;
    v_units := jsonb_build_array(jsonb_build_object('iid',v_mon.instance_id,'xpGain',v_xp,'level',v_level,'exp',v_exp,
      'from',jsonb_build_object('level',v_from,'exp',v_from_exp),'levelsGained',v_levels,'gains',v_gains,'stats',v_stats));
  end if;
  if v_back then
    insert into public.player_items(player_id,item_id,quantity) values(p_player_id,v_pool.buff_item_id,1)
    on conflict(player_id,item_id) do update set quantity=public.player_items.quantity+1;
  end if;
  v_pool_xp := greatest(0, coalesce(v_player.xp_remainder,0) + v_xp);
  v_candy := floor(v_pool_xp::numeric / greatest(1,p_xp_charge))::integer;
  v_rem := v_pool_xp - v_candy*greatest(1,p_xp_charge);
  if v_candy>0 then
    insert into public.player_items(player_id,item_id,quantity) values(p_player_id,p_candy_id,v_candy)
    on conflict(player_id,item_id) do update set quantity=public.player_items.quantity+excluded.quantity;
  end if;
  update public.players set gold=gold+v_gold,xp_remainder=v_rem where id=p_player_id returning * into v_player;
  if v_gold>0 then insert into public.player_gold_log(player_id,delta,balance,reason) values(p_player_id,v_gold,v_player.gold,'Thưởng Global Champion'); end if;
  select coalesce(jsonb_object_agg(item_id,quantity),'{}'::jsonb) into v_items from public.player_items where player_id=p_player_id;
  v_response := jsonb_build_object('success',true,'gold',v_gold,'xp',v_xp,'buffBack',v_back,'fights',v_pool.fights,'wins',v_pool.wins,
    'losses',v_pool.losses,'newGold',v_player.gold,'myItems',v_items,'units',v_units,'candy',v_candy,'xpRem',v_rem);
  update public.gc_pool set status='Withdrawn',withdraw_response=v_response where pool_id=p_pool_id and owner_id=p_player_id and status='Active';
  return v_response;
end; $$;
revoke all on function public.gc_withdraw_once(uuid, uuid, integer, numeric, integer, integer, jsonb, jsonb, integer, text) from public, anon, authenticated;
grant execute on function public.gc_withdraw_once(uuid, uuid, integer, numeric, integer, integer, jsonb, jsonb, integer, text) to service_role;

create or replace function public.gacha_roll_once(
  p_player_id uuid, p_request_id text, p_ticket_id text, p_instance_id uuid, p_minimon_id text,
  p_level integer, p_state jsonb, p_nickname text, p_response jsonb
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_rows integer;
  v_saved_response jsonb;
  v_capacity integer;
  v_count integer;
  v_tickets integer;
  v_items jsonb;
begin
  insert into public.player_action_requests(player_id, action, request_id)
  values (p_player_id, 'gachaRoll', p_request_id) on conflict do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    select response into v_saved_response from public.player_action_requests
    where player_id = p_player_id and action = 'gachaRoll' and request_id = p_request_id;
    if v_saved_response is null then raise exception 'Yêu cầu quay trước đang được xử lý, hãy thử lại.'; end if;
    return v_saved_response;
  end if;

  select inventory_capacity into v_capacity from public.players where id = p_player_id for update;
  if not found then raise exception 'Không tìm thấy người chơi.'; end if;
  select count(*) into v_count from public.player_minimon where player_id = p_player_id;
  if v_count >= v_capacity then raise exception 'Kho đã đầy (%/%). Hãy mở rộng kho trước khi quay.', v_count, v_capacity; end if;
  select quantity into v_tickets from public.player_items where player_id = p_player_id and item_id = p_ticket_id for update;
  if coalesce(v_tickets, 0) < 1 then raise exception 'Bạn không có Vé gacha.'; end if;
  if v_tickets = 1 then
    delete from public.player_items where player_id = p_player_id and item_id = p_ticket_id;
  else
    update public.player_items set quantity = v_tickets - 1 where player_id = p_player_id and item_id = p_ticket_id;
  end if;
  insert into public.player_minimon(instance_id, player_id, minimon_id, level, experience, nickname, state)
  values (p_instance_id, p_player_id, p_minimon_id, p_level, 0, p_nickname, p_state);
  select coalesce(jsonb_object_agg(item_id, quantity), '{}'::jsonb) into v_items
  from public.player_items where player_id = p_player_id;
  v_saved_response := jsonb_set(jsonb_set(p_response, '{tickets}', to_jsonb(v_tickets - 1), true), '{myItems}', v_items, true);
  update public.player_action_requests set response = v_saved_response
  where player_id = p_player_id and action = 'gachaRoll' and request_id = p_request_id;
  return v_saved_response;
end;
$$;

revoke all on function public.gacha_roll_once(uuid, text, text, uuid, text, integer, jsonb, text, jsonb) from public, anon, authenticated;
grant execute on function public.gacha_roll_once(uuid, text, text, uuid, text, integer, jsonb, text, jsonb) to service_role;

-- Bản chụp đội bất biến: sau khi run được tạo, không ai (kể cả code lỗi) được sửa squad/seed/thời lượng/auto_pct/started_at.
create or replace function public.raid_runs_snapshot_immutable() returns trigger language plpgsql as $$
begin
  if new.squad is distinct from old.squad or new.seed is distinct from old.seed or new.duration_sec is distinct from old.duration_sec
     or new.auto_pct is distinct from old.auto_pct or new.started_at is distinct from old.started_at or new.player_id is distinct from old.player_id then
    raise exception 'Bản chụp đội Raid không được sửa sau khi bắt đầu.';
  end if;
  return new;
end; $$;
drop trigger if exists raid_runs_snapshot_immutable on public.raid_runs;
create trigger raid_runs_snapshot_immutable before update on public.raid_runs for each row execute function public.raid_runs_snapshot_immutable();
