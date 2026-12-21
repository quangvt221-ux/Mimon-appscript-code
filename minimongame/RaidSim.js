/**
 * RAID-06 — Công cụ MÔ PHỎNG cân bằng Raid. CHỈ ĐỌC: không ghi Sheet, không đổi gameplay, không tự điền số cân bằng.
 * Chạy N lượt Raid giả (seed cố định theo tiền tố) bằng đúng RaidEngine + combat thật + dữ liệu Sheet hiện hành, rồi tổng hợp tỉ lệ gục toàn đội,
 * HP mất, Xu/vật phẩm trung bình… để Owner nhìn số rồi tự chỉnh RaidConfig / Raid (Weight, Enabled). Kết quả in ra Logger (Xem → Nhật ký).
 *  - Phần thuần (RaidSim.simulate / summarize): không phụ thuộc Apps Script, chạy được trong Node (test).
 *  - raidSimulate(scenario) / raidSimulateDefault(): vỏ Apps Script dùng dữ liệu thật (cần Raid.js + Raidengine.js + RaidCombat.js).
 */
var RaidSim = (function () {
  function pct(a, p) { if (!a.length) return 0; var s = a.slice().sort(function (x, y) { return x - y; }), k = Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1)))); return s[k]; }
  function mean(a) { var t = 0; a.forEach(function (x) { t += x; }); return a.length ? t / a.length : 0; }
  function r2(x) { return Math.round(x * 100) / 100; }
  /** o = { engine, data, squad:[{id,name,level,maxHp,atk,def,types?,stats?,moves?}], combat?, durationSec, autoRecallHpPct?, runs, seedPrefix? } */
  function simulate(o) {
    var runs = Math.max(1, Math.round(o.runs || 50)), prefix = String(o.seedPrefix || 'sim'), rows = [], i;
    for (i = 0; i < runs; i++) {
      var squad = o.squad.map(function (u) { return Object.assign({}, u); });
      var r = o.engine.run(o.data, { seed: prefix + ':' + i, squad: squad, durationSec: o.durationSec, elapsedSec: 1e9, autoRecallHpPct: o.autoRecallHpPct || 0, combat: o.combat || null });
      var hp = 0, mx = 0, gold = 0, items = 0, fights = 0, wins = 0, wipesInFight = 0, skipped = 0;
      r.squad.forEach(function (u) { hp += u.hp; mx += u.maxHp; });
      r.lootList.forEach(function (l) { if (l.id === 'GOLD') gold += l.qty; else items += l.qty; });
      r.log.forEach(function (l) { if (l.combat) { if (l.combat.skipped) skipped++; else { fights++; if (l.combat.outcome === 'win') wins++; if (l.combat.outcome === 'wipe') wipesInFight++; } } });
      rows.push({ wipe: r.endReason === 'wipe', recall: r.endReason === 'recall', hpLostPct: mx ? 100 * (1 - hp / mx) : 0, alive: r.squad.filter(function (u) { return u.alive; }).length, gold: gold, items: items, fights: fights, wins: wins, skipped: skipped, steps: r.log.length });
    }
    return summarize(rows, { runs: runs, squadSize: o.squad.length });
  }
  function summarize(rows, meta) {
    var n = rows.length;
    function col(k) { return rows.map(function (x) { return x[k]; }); }
    function rate(k) { return n ? rows.filter(function (x) { return x[k]; }).length / n : 0; }
    var fights = col('fights'), wins = col('wins'), tf = 0, tw = 0; fights.forEach(function (x) { tf += x; }); wins.forEach(function (x) { tw += x; });
    return { runs: n, squadSize: meta && meta.squadSize, wipeRate: r2(rate('wipe')), recallRate: r2(rate('recall')), fightWinRate: tf ? r2(tw / tf) : null, avgFights: r2(mean(fights)), skippedCombat: col('skipped').reduce(function (a, b) { return a + b; }, 0),
      avgSurvivors: r2(mean(col('alive'))), hpLostPct: { mean: r2(mean(col('hpLostPct'))), p10: r2(pct(col('hpLostPct'), 0.1)), p50: r2(pct(col('hpLostPct'), 0.5)), p90: r2(pct(col('hpLostPct'), 0.9)) },
      gold: { mean: r2(mean(col('gold'))), p10: pct(col('gold'), 0.1), p50: pct(col('gold'), 0.5), p90: pct(col('gold'), 0.9) }, items: { mean: r2(mean(col('items'))), p50: pct(col('items'), 0.5), p90: pct(col('items'), 0.9) }, avgSteps: r2(mean(col('steps'))) };
  }
  return { simulate: simulate, summarize: summarize };
})();
if (typeof module !== 'undefined') module.exports = RaidSim;

/* ---------- Vỏ Apps Script (chỉ dùng khi chạy trong GAS; dữ liệu thật từ Sheet, KHÔNG ghi gì) ---------- */
/** scenario = { squad:[{minimonId,level}], durationSec, autoPct, runs }. Thiếu → kịch bản mặc định (3 loài đầu danh sách, level 10/20/30, đi 30 phút nếu twoLeg). */
function raidSimulate(scenario) {
  var sc = scenario || {}, d = raidData_(), c = raidCfg_(), mons = minimonList_(), byId = {}, mv = {};
  mons.forEach(function (m) { byId[m.id] = m; }); moveList_().forEach(function (m) { mv[m.id] = m; });
  var list = (sc.squad && sc.squad.length ? sc.squad : mons.slice(0, c.squad).map(function (m, i) { return { minimonId: m.id, level: 10 * (i + 1) }; }));
  var squad = list.map(function (e, i) {
    var sp = byId[e.minimonId]; if (!sp) throw new Error('Không có loài ' + e.minimonId);
    var lv = Math.max(1, Math.min(CFG.MAX_LEVEL, Math.round(num_(e.level, 1)))), it = { move1: sp.move1, move2: sp.move2 };
    var st = rpgScaled({ hp: sp.hp_base, atk: sp.atk_base, def: sp.def_base, satk: sp.satk_base, sdef: sp.sdef_base, spe: sp.spe_base, crit: sp.crit_base, grow: sp.grow }, lv);
    return { id: 'SIM' + i, sid: sp.id, name: sp.ten || sp.id, level: lv, maxHp: Math.max(1, Math.round(st.hp * c.hpMul)), atk: Math.max(1, Math.round((st.atk + st.satk) / 2 * c.atkMul)), def: Math.max(0, Math.round((st.def + st.sdef) / 2 * c.defMul)),
      types: [sp.he, sp.he2].filter(Boolean), stats: { atk: st.atk, def: st.def, satk: st.satk, sdef: st.sdef, spe: st.spe, crit: st.crit }, moves: raidSnapMoves_(it, mv) };
  });
  var dur = Math.round(num_(sc.durationSec, c.twoLeg ? (c.outboundMin[0] || 10) * 120 : 3600));
  var res = RaidSim.simulate({ engine: RaidEngine, data: d, squad: squad, combat: raidCombatCtx_(), durationSec: dur, autoRecallHpPct: num_(sc.autoPct, 0), runs: Math.min(300, Math.round(num_(sc.runs, 40))), seedPrefix: 'sim' });
  var out = { scenario: { squad: squad.map(function (u) { return u.name + ' Lv' + u.level; }), durationSec: dur, autoPct: num_(sc.autoPct, 0), twoLeg: c.twoLeg, intervalSec: c.intervalSec }, result: res };
  Logger.log(JSON.stringify(out, null, 1)); return out;
}
function raidSimulateDefault() { return raidSimulate({}); }
