-- Chạy một lần trong Supabase SQL Editor cho project Vercel hiện có.
alter table public.players add column if not exists inventory_capacity integer not null default 16;

create table if not exists public.player_gold_log (
  id bigint generated always as identity primary key,
  player_id uuid not null references public.players(id) on delete cascade,
  delta integer not null,
  balance integer not null,
  reason text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists player_gold_log_recent_idx on public.player_gold_log(player_id, created_at desc);

alter table public.player_gold_log enable row level security;
grant all privileges on table public.player_gold_log to service_role;
grant usage, select on sequence public.player_gold_log_id_seq to service_role;

-- Lưu kết quả Gacha theo mã yêu cầu để retry cùng mã không trừ vé / trao Minimon lần hai.
create table if not exists public.player_action_requests (
  player_id uuid not null references public.players(id) on delete cascade,
  action text not null,
  request_id text not null,
  response jsonb,
  created_at timestamptz not null default now(),
  primary key (player_id, action, request_id)
);

alter table public.player_action_requests enable row level security;
grant all privileges on table public.player_action_requests to service_role;

create or replace function public.gacha_roll_once(
  p_player_id uuid,
  p_request_id text,
  p_ticket_id text,
  p_instance_id uuid,
  p_minimon_id text,
  p_level integer,
  p_state jsonb,
  p_nickname text,
  p_response jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rows integer;
  v_saved_response jsonb;
  v_capacity integer;
  v_count integer;
  v_tickets integer;
  v_items jsonb;
begin
  insert into public.player_action_requests(player_id, action, request_id)
  values (p_player_id, 'gachaRoll', p_request_id)
  on conflict do nothing;
  get diagnostics v_rows = row_count;

  if v_rows = 0 then
    select response into v_saved_response
    from public.player_action_requests
    where player_id = p_player_id and action = 'gachaRoll' and request_id = p_request_id;
    if v_saved_response is null then
      raise exception 'Yêu cầu quay trước đang được xử lý, hãy thử lại.';
    end if;
    return v_saved_response;
  end if;

  select inventory_capacity into v_capacity
  from public.players where id = p_player_id for update;
  if not found then raise exception 'Không tìm thấy người chơi.'; end if;

  select count(*) into v_count from public.player_minimon where player_id = p_player_id;
  if v_count >= v_capacity then raise exception 'Kho đã đầy (%/%). Hãy mở rộng kho trước khi quay.', v_count, v_capacity; end if;

  select quantity into v_tickets
  from public.player_items where player_id = p_player_id and item_id = p_ticket_id for update;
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

  update public.player_action_requests
  set response = v_saved_response
  where player_id = p_player_id and action = 'gachaRoll' and request_id = p_request_id;
  return v_saved_response;
end;
$$;

revoke all on function public.gacha_roll_once(uuid, text, text, uuid, text, integer, jsonb, text, jsonb) from public, anon, authenticated;
grant execute on function public.gacha_roll_once(uuid, text, text, uuid, text, integer, jsonb, text, jsonb) to service_role;
