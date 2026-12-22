-- RAID-03 (TASK-0024): Raid chỉ trả Xu + vật phẩm, và mỗi Minimon chỉ raid 1 lần mỗi ngày (giờ Việt Nam).
-- Chạy MỘT lần trong Supabase SQL Editor (dán toàn bộ file, bấm Run). Chạy lại lần nữa cũng an toàn.
-- Không xóa dữ liệu, không đổi dữ liệu có sẵn. Chỉ: thêm bảng raid_mon_daily, thay 2 hàm raid_start_once / raid_claim_once,
-- thêm 1 trigger giữ bản chụp đội (squad/seed/thời lượng) bất biến sau khi run được tạo.
-- Cần chạy raid-independence-migration.sql (RAID-02) trước hoặc sau đều được; hai file không đè nhau.

create table if not exists public.raid_mon_daily (
  player_id uuid not null references public.players(id) on delete cascade, game_day date not null, instance_id uuid not null, run_id uuid,
  primary key(player_id, game_day, instance_id)
);
alter table public.raid_mon_daily enable row level security;

-- Gỡ chữ ký cũ để không còn hai bản hàm cùng tên (bản cũ vẫn cộng XP).
drop function if exists public.raid_start_once(uuid,uuid,text,integer,integer,jsonb);
drop function if exists public.raid_claim_once(uuid,uuid,integer,integer,integer,text,date,jsonb,jsonb);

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
