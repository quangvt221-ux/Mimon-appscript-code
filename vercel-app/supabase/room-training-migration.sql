-- Migration riêng cho chế độ Phòng tập của Minimon trên Supabase.
-- An toàn để chạy lại: tạo bảng nếu thiếu và cập nhật các hàm bằng CREATE OR REPLACE.
create table if not exists public.training_rooms (
  player_id uuid not null references public.players(id) on delete cascade, room_no integer not null,
  level integer not null default 1, slots jsonb not null default '[null,null,null]'::jsonb, furniture text[] not null default '{}',
  transport jsonb not null default '[]'::jsonb, robot jsonb, damage jsonb not null default '{}'::jsonb,
  primary key(player_id,room_no)
);
alter table public.training_rooms enable row level security;
grant all privileges on table public.training_rooms to service_role;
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
  if exists(select 1 from public.raid_runs r,jsonb_array_elements(r.squad) u where r.player_id=p_player_id and r.status='Active' and u->>'id'=p_instance_id::text)
    or exists(select 1 from public.arena_runs where player_id=p_player_id and status='Active') then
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
declare v_room public.training_rooms%rowtype; v_slot integer; v_slots jsonb; v_entry jsonb;
begin
  perform 1 from public.players where id=p_player_id for update;
  if not found then raise exception 'Không tìm thấy người chơi.'; end if;
  for v_room in select * from public.training_rooms where player_id=p_player_id order by room_no for update loop
    v_slots:=coalesce(v_room.slots,'[null,null,null]'::jsonb);
    for v_slot in 0..2 loop
      if v_slots->v_slot->>'iid'=p_instance_id::text then
        v_entry:=v_slots->v_slot;
        update public.training_rooms set slots=jsonb_set(v_slots,array[v_slot::text],'null'::jsonb),
          transport=coalesce(v_room.transport,'[]'::jsonb)||jsonb_build_array(jsonb_build_object('i',p_instance_id,'s',v_entry->'since',
          'l',(extract(epoch from clock_timestamp())*1000)::bigint,'lv',v_room.level))
          where player_id=p_player_id and room_no=v_room.room_no;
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
