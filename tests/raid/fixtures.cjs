'use strict';
// SYNTHETIC TEST FIXTURES for RaidEngine.
// These are NOT game data and NOT balance proposals. They exist only to drive the legacy engine
// deterministically in tests. No value here may be copied into Sheets/Config or used as a game rule.

/** Legacy 4-sheet shape consumed by RaidEngine.parseSheets (row 1 = header). */
function legacySheets(over) {
  const s = {
    config: [['key', 'value'], ['eventIntervalSec', '60'], ['maxDurationSec', '3600']],
    events: [
      ['Id', 'Type', 'Weight', 'Enabled', 'Params', 'Text', 'Name'],
      ['T_ENEMY', 'enemy', '10', 1, 'count=1', '', 'Enemy'],
      ['T_ITEM', 'item', '5', 1, 'pool=drop;rolls=1', '', 'Item'],
      ['T_HEAL', 'heal', '3', 1, 'pct=10', '', 'Heal'],
      ['T_TRAP', 'damage', '2', 1, 'pct=10;cankill=0', '', 'Trap'],
      ['T_BUFF', 'buff', '2', 1, 'stat=loot;mult=1.5;steps=2', '', 'Buff'],
      ['T_QUIET', 'nothing', '4', 1, '', '', 'Quiet'],
      ['T_OFF', 'enemy', '999', 0, '', '', 'Disabled'],
    ],
    items: [['Pool', 'ItemId', 'Name', 'Weight', 'QtyMin', 'QtyMax', 'DailyCap'], ['drop', 'TEST_ITEM_A', 'Test Item A', 1, 1, 2, 0], ['drop', 'TEST_ITEM_B', 'Test Item B', 1, 1, 1, 0]],
    enemies: [['Pool', 'Name', 'LvMin', 'LvMax'], ['default', 'TestFoe', 1, 999]],
  };
  return Object.assign(s, over || {});
}
function squad(n) {
  const base = [
    { id: 'u1', name: 'Alpha', level: 10, maxHp: 400, atk: 60, def: 30 },
    { id: 'u2', name: 'Bravo', level: 8, maxHp: 350, atk: 50, def: 25 },
    { id: 'u3', name: 'Charlie', level: 12, maxHp: 450, atk: 70, def: 35 },
  ];
  return base.slice(0, n || 3).map((u) => Object.assign({}, u));
}
function opts(seed, extra) {
  return Object.assign({ seed: String(seed), squad: squad(3), durationSec: 3600, elapsedSec: 1e9 }, extra || {});
}
/** Seeds used for "many-seed" checks (fixed list, so tests are reproducible). */
const SEEDS = Array.from({ length: 40 }, (_, i) => 'seed-' + i);

module.exports = { legacySheets, squad, opts, SEEDS };
