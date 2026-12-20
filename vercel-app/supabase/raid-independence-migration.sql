-- RAID-02 (TASK-0024): Raid độc lập với Phòng huấn luyện.
-- Chạy MỘT LẦN trong Supabase SQL Editor của dự án đang chạy. An toàn khi chạy lại (create or replace).
-- Thay đổi duy nhất: room_enter_once không còn từ chối Minimon đang nằm trong đội Raid đang chạy.
-- Giữ nguyên các quy tắc khác: Minimon đã ở trong phòng/đang vận chuyển, và đang có trận Arena Active.
-- Không đụng bảng, không đụng dữ liệu, không đụng raid_start_once / raid_recall_once / raid_claim_once.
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
