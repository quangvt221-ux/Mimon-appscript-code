
## Batch 1 (Pilot) — `MV037 — Wet Ball` (2026-12-15)
- **Code:** Added Route Trail `R` support to `minimongame/js_timeline.html` (`tlParse` + `tlDraw`).
- **Proposed Sheet Config:** `VfxMode = tl`, `CastTime = 1`, `VfxTl = C=F108:1-6.1(0-2.5);P=F108:1-6.2/r(2-7.5);R=F108:1-6.3/r(2.5-8);T=F108:1-6.5(7-10);Dame=(7);Effect=(7.5)`.
- **Blocker:** Google Sheet write access is not available in this environment (read-only CSV).

## Batch 2A — Water / Ice Moves Without VFX (2026-12-15)
- **Scope:** 6 Moves (`MV132`, `MV133`, `MV168`, `SM010`, `SM009`, `MV179`).
- **Status:** `DESIGNED` (ready to paste into Google Sheet `Move` tab).

## Batch 2B — Fire / Electric Moves Without VFX (2026-12-15)
- **Scope:** 6 Moves (`MV136`, `MV175`, `MV180`, `MV167`, `MV174`, `MV178`).
- **Status:** `IMPLEMENTED` (written directly to Google Sheet `Move` tab; pending Gameplay/Gallery test).

## Batch 2C-1 — Physical Moves Without VFX (2026-12-15)
- **Scope:** 10 Moves (`MV118`, `MV146`, `MV119`, `MV163`, `MV143`, `MV111`, `MV137`, `MV138`, `MV164`, `MV177`).
- **Status:** `IMPLEMENTED` (written directly to Google Sheet `Move` tab; pending Gameplay/Gallery test).

## Batch 2C-2 — Physical Moves Without VFX (2026-12-15)
- **Scope:** 5 Moves (`MV106`, `MV144`, `MV145`, `MV160`, `MV166`).
- **Status:** `IMPLEMENTED` (written directly to Google Sheet `Move` tab; pending Gameplay/Gallery test).

## Batch 2C-3 — Physical Moves Without VFX (2026-12-15)
- **Scope:** 13 Moves (`MV128`, `MV129`, `MV141`, `SM005`, `MV110`, `MV165`, `MV172`, `MV122`, `MV130`, `MV131`, `MV121`, `MV200`, `MV203`).
- **Status:** `IMPLEMENTED` (written directly to Google Sheet `Move` tab; pending Gameplay/Gallery test).

## Batch 3A — Special Moves Without VFX (2026-12-15)
- **Scope:** 12 Moves (`MV153`, `MV186`, `MV151`, `MV152`, `MV181`, `MV134`, `MV135`, `SM006`, `MV185`, `MV162`, `SM007`, `MV107`).
- **Status:** `IMPLEMENTED` (written directly to Google Sheet `Move` tab; pending Gameplay/Gallery test).

## Batch 3B — Special Moves Without VFX (2026-12-15)
- **Scope:** 12 Moves (`MV169`, `MV187`, `MV184`, `MV139`, `MV140`, `MV188`, `MV142`, `MV147`, `MV150`, `MV173`, `MV171`, `MV182`).
- **Status:** `IMPLEMENTED` (written directly to Google Sheet `Move` tab; pending Gameplay/Gallery test).

## Batch 4 — Status Moves & New Asset Flagging (2026-12-15)
- **Implemented (20 Moves):** `MV148`, `MV156`, `SM008`, `MV183`, `MV155`, `MV176`, `MV157`, `MV154`, `MV159`, `MV161`, `MV170`, `MV191`, `MV192`, `MV149`, `MV120`, `MV158`, `MV193`, `MV194`, `MV195`, `MV199`.
- **Flagged for New VFX Assets (7 Moves):** `MV189`, `MV190`, `MV196`, `MV197`, `MV198`, `MV201`, `MV202`.

## Batch 5 — Clone & Summon Moves with `F109` (`vfxsm001`) (2026-12-15)
- **Implemented (7 Moves):** `MV189`, `MV196`, `MV197`, `MV198`, `MV201` (`VfxCast=F109:1-5.1` Clone), `MV190`, `MV202` (`VfxCast=F109:1-5.2` Summon).
- **Program Milestone:** All **210/210** Moves in `Move` sheet now have VFX configured!

## Batch 6A — Timeline Migration (10 Bug Moves) (2026-12-15)
- **Converted to `VfxMode=tl` + `VfxTl`:** `MV018`, `MV026`, `MV076`, `MV085`, `MV086`, `MV087`, `MV088`, `MV102`, `MV118`, `MV146` (existing Legacy columns preserved for RPG fallback).
- **Timeline Coverage:** `50 / 210` Moves.

## Batch 6B — Timeline Migration (15 Dark & Dragon Moves) (2026-12-15)
- **Converted to `VfxMode=tl` + `VfxTl`:** `MV049`, `MV052`, `MV055`, `MV058`, `MV097`, `MV119`, `MV148`, `MV156`, `SM008`, `MV183`, `MV024`, `MV025`, `MV072`, `MV073`, `MV074` (existing Legacy columns preserved for RPG fallback).
- **Timeline Coverage:** `65 / 210` Moves.

## Batch 6C — Timeline Migration (15 Dragon, Electric & Fairy Moves) (2026-12-15)
- **Converted to `VfxMode=tl` + `VfxTl`:** `MV134`, `MV007`, `MV008`, `MV043`, `MV044`, `MV083`, `MV113`, `MV136`, `MV039`, `MV040`, `MV041`, `MV081`, `MV082`, `MV090`, `MV096`.
- **Timeline Coverage:** `80 / 210` Moves.

## Batch 6D — Complete Timeline Migration (130 Remaining Moves) (2026-12-15)
- **Converted to `VfxMode=tl` + `VfxTl`:** All remaining 130 Moves (preserving Legacy columns for RPG fallback).
- **Verified Coverage:** **210 / 210 Moves** (`100%` Timeline coverage on `Move` sheet).
