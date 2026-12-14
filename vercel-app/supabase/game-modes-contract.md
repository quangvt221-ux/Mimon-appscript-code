# Vercel game-mode storage contract

Status: verified against the connected Supabase project on 2026-12-14.  
Project ref: `myhexvgbhjypkmmxhbyp` (Minimon).  
Applied migration history includes `20261214081517 / vercel_rpg_ts_td_modes`.

This document records the contract observed in the live database. It is not an executable migration.

## Tables

### `public.game_mode_runs`

- `run_id uuid` primary key
- `player_id uuid` references `players.id`
- `mode text`, constrained to `rpg`, `ts`, `td`
- `stage_id text`, nullable
- `status text`, constrained to `Active`, `Finished`, `Abandoned`
- `revision integer`, default 0
- `snapshot jsonb`
- `started_at timestamptz`
- `updated_at timestamptz`
- `finished_at timestamptz`, nullable
- `finish_response jsonb`, nullable

A partial unique index enforces one active run per player and mode. It does not prohibit different modes from being active at the same time.

### `public.player_mode_profiles`

Composite primary key: `(player_id, mode)`.

- `player_id uuid`
- `mode text`, constrained to `ts`, `td`
- `ready_at timestamptz`
- `data jsonb`
- `updated_at timestamptz`

The current TS team selection is stored in `data.mainId`. Cooldown timestamps are stored in `ready_at`.

## RPCs

### `game_mode_start_once`

Identity arguments:

```text
p_player_id uuid,
p_mode text,
p_stage_id text,
p_snapshot jsonb,
p_item_deductions jsonb default [],
p_state_units jsonb default [],
p_profile jsonb default null
```

- Locks the player row.
- Reuses an existing active run for the same player and mode, returning `{ success: true, reused: true, run }`.
- Otherwise applies item deductions and Minimon state updates, optionally upserts the TS/TD profile, then creates the run.
- Item deductions use an array of `{ id, quantity }`.
- State updates use an array of `{ iid, state }`.
- Profile uses `{ mode, readyAt, data }`, where `readyAt` is an ISO timestamp.

### `game_mode_step_once`

Identity arguments:

```text
p_player_id uuid,
p_run_id uuid,
p_expected_revision integer,
p_snapshot jsonb,
p_state_units jsonb default [],
p_xp_units jsonb default [],
p_gold_delta integer default 0,
p_drops jsonb default [],
p_xp_total integer default 0,
p_xp_charge integer default 200,
p_candy_id text default 'LVUP',
p_finish boolean default false,
p_response jsonb default {}
```

- Locks the player and run rows.
- Uses optimistic concurrency through `p_expected_revision`; mismatch returns `resync: true` with the stored snapshot.
- `p_state_units` items use `{ iid, state }`.
- `p_xp_units` items use `{ iid, level, exp, state }`.
- `p_drops` items use `{ id, quantity }`.
- Applies gold, item drops, Minimon XP/levels and shared XP remainder/candy atomically.
- When `p_finish` is true, marks the run Finished and saves `finish_response`.

### `game_mode_finish_hub_once`

Identity arguments:

```text
p_player_id uuid,
p_run_id uuid,
p_state_units jsonb,
p_bundle jsonb,
p_view jsonb,
p_response jsonb
```

- Locks and finishes the active `game_mode_runs` row.
- Queues the reward in `reward_hub` idempotently.
- Reads the reward title from `p_view.title`.
- Returns a pending response with the reward log ID.

## Migration guard

The previous draft `game-modes-migration.sql` used `arena_runs`, `game_mode_profiles`, `rpg_start_once` and `rpg_action_once`. Those are not the live game-mode contract. That draft has been retired and intentionally contains no executable SQL.

No schema changes were applied during this code adaptation. Any future DDL requires a new review and owner approval.
