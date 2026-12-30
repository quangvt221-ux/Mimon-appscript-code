/* =====================================================================
 *  THÁP THỦ (TOWER DEFENSE) - MÁY CHỦ
 *  tdStatus(token)               : cooldown, số vé, danh sách màn (sheet TD), ván đang dở (nếu có)
 *  tdStart(token, stageId, useTicket): vào ván: bốc 5 Minimon ngẫu nhiên từ kho, cho 200 TD
 *  tdFinish(token, report)       : trình duyệt tự chạy cả ván, cuối ván gửi báo cáo từng wave; máy chủ chặn số liệu vô lý rồi cộng xu / XP / kẹo / vật phẩm một lần.
 *  Không lưu tiến trình giữa wave (tải lại trang: trình duyệt tự gửi báo cáo các wave đã qua). Config thêm: TdMinWaveSec 3 | TdReserveMul 6 | TdMaxRewardWave 60 (chỉ tính xu / XP tới wave này, 0 = không giới hạn)
 *
 *  Sheet TD (dòng 1 là tiêu đề; cột A = tên màn, cột B = bản đồ; các cột sau tìm theo TÊN cột, trống = mặc định):
 *    Ten | Map | Lives (mạng) | StartTD | CreepMul (số creep) | LvMul (level creep) | HpMul (máu creep) | TdMul (TD rơi) | RewardMul (xu/XP thưởng) | Pool (ID loài creep cách nhau dấu phẩy) | SpeedMul | GhiChu
 *  Bản đồ: mỗi hàng 1 dòng, ký tự B (block) W (đường đi) M (chỗ đặt Minimon) S (xuất phát) E (đích). Tối đa 10x10.
 *
 *  Config (đều có mặc định): TdCooldownMin 60 | TdStartTd 200 | TdPlaceCost 100 | TdPoolSize 5 | TdPoolStep 10 | TdPoolAdd 5 | TdUpBase 10 | TdUpPow 1.5
 *    Creep: TdCreepBase 8 | TdCreepPerWave 1.2 | TdMaxCreeps 40 | TdCreepHp 0.3 | TdHpScale 0.75 (nhân thêm HP creep/elite) | TdBossHpScale 0.6 (nhân thêm HP boss) | TdBaseLv 1 | TdLvPerWave 0.5 | TdHpWave 0.06 | TdEliteFrom/Step/Max/Hp/Td | TdBoss(Every/Hp/Td/Lives/LvAdd/Cut/Speed)
 *    Thời gian thực: TdSpawnSec 1 | TdStatusSec 2 | TdMaxSec 300 | TdMoveMul 0.7 | TdCdMul 1 | TdBaseCd 4.5 (giây hồi chiêu khi sheet Move không có Cooldown) | TdDmgMul 3
 *    Thưởng: TdWaveGold 2 (xu = giá trị x số wave, chia đều creep) | TdBossGoldMul 2.5 | TdEndGoldPerWave 1 | TdXpPerGold 3 | TdRewardMul 1 | TdDropWave 5 | TdKillTdBase/PerLv
 *  Thời gian thực: trình duyệt chạy trực tiếp cả ván, máy chủ chỉ nhận báo cáo cuối ván (tdFinish).
 *  Vật phẩm vé: ID "TdTicket" (sheet Item): dùng 1 cái để vào ván khi đang cooldown (không reset cooldown).
 *  NguoiChoi cột M TdReadyAt: mốc (ms) được vào ván miễn phí tiếp theo.
 * ===================================================================== */

var TD_SHEET = 'TD', TD_READY_COL = 13, TD_TTL = 21600, TD_TICKET = 'tdticket';
var TD_MEMO_ = {};

function tdCfg_() {
  if (TD_MEMO_.cfg) return TD_MEMO_.cfg;
  var m = configRaw_();
  function n(k, d, mn) { var v = parseFloat(String(m[k] === undefined ? '' : m[k]).replace(',', '.')); return isFinite(v) && v >= mn ? v : d; }
  return TD_MEMO_.cfg = {
    cooldownMin: n('TdCooldownMin', 60, 0), startTd: Math.round(n('TdStartTd', 200, 0)), placeCost: Math.round(n('TdPlaceCost', 100, 0)),
    poolSize: Math.round(n('TdPoolSize', 5, 1)), poolStep: Math.round(n('TdPoolStep', 10, 1)), poolAdd: Math.round(n('TdPoolAdd', 5, 0)),
    upBase: n('TdUpBase', 10, 1), upPow: n('TdUpPow', 1.5, 0),
    creepHp: n('TdCreepHp', 0.3, 0.05) * n('TdHpScale', 0.75, 0.05), creepBase: n('TdCreepBase', 8, 1), creepPerWave: n('TdCreepPerWave', 1.2, 0), maxCreeps: Math.round(n('TdMaxCreeps', 40, 1)), baseLv: n('TdBaseLv', 1, 1), lvPerWave: n('TdLvPerWave', 0.5, 0),
    hpWave: n('TdHpWave', 0.06, 0), eliteFrom: Math.round(n('TdEliteFrom', 6, 1)), eliteStep: n('TdEliteStep', 0.04, 0), eliteMax: n('TdEliteMax', 0.5, 0), eliteHp: n('TdEliteHp', 1.6, 0.1), eliteTd: n('TdEliteTd', 2, 0),
    bossEvery: Math.round(n('TdBossEvery', 10, 0)), bossHp: n('TdBossHp', 6, 0.1) * n('TdBossHpScale', 0.6, 0.05), bossTd: n('TdBossTd', 8, 0), bossLives: Math.round(n('TdBossLives', 5, 1)), bossLvAdd: Math.round(n('TdBossLvAdd', 3, 0)),
    bossCut: Math.min(0.99, n('TdBossCut', 0.9, 0)), bossSpeed: n('TdBossSpeed', 0.7, 0.1), killTdBase: n('TdKillTdBase', 4, 0), killTdPerLv: n('TdKillTdPerLv', 1.5, 0),
    speedDiv: n('TdSpeedDiv', 60, 1), speedMin: n('TdSpeedMin', 0.5, 0.1), speedMax: n('TdSpeedMax', 1.4, 0.2), cdSec: n('TdCdSec', 5, 0.5), dmgMul: n('TdDmgMul', 3, 0.1),
    spawnSec: n('TdSpawnSec', 1, 0.25), statusSec: n('TdStatusSec', 2, 0.5), maxSec: n('TdMaxSec', 300, 30), moveMul: n('TdMoveMul', 0.7, 0.05), cdMul: n('TdCdMul', 1, 0.1), baseCd: n('TdBaseCd', 4.5, 0.5), maxActs: 400, minWaveSec: n('TdMinWaveSec', 3, 0), reserveMul: Math.round(n('TdReserveMul', 6, 1)),
    monChance: Math.min(1, n('TdMonChance', 0.3, 0)), monCap: Math.round(n('TdMonCap', 7, 0)), carHp: n('TdCarHp', 60, 1), carStat: n('TdCarStat', 50, 1), carSpe: n('TdCarSpe', 40, 1), carGrow: n('TdCarGrow', 3, 0), carSpeed: n('TdCarSpeed', 0.9, 0.1), carTd: n('TdCarTd', 0.5, 0),
    waveGold: n('TdWaveGold', 2, 0), bossGoldMul: n('TdBossGoldMul', 2.5, 0), endGoldPerWave: n('TdEndGoldPerWave', 1, 0), xpPerGold: n('TdXpPerGold', 3, 0), rewardMul: n('TdRewardMul', 1, 0), dropWave: Math.round(n('TdDropWave', 5, 1)), maxRewardWave: Math.round(n('TdMaxRewardWave', 60, 0))
  };
}

/* ---------------- Sheet TD ---------------- */
function tdStagesRead_() {
  var sh; try { sh = sheet_(TD_SHEET); } catch (e) { return []; }
  if (!sh || sh.getLastRow() < 2) return [];
  var last = Math.max(2, sh.getLastColumn());
  var head = sh.getRange(1, 1, 1, last).getValues()[0].map(function (h) { return str_(h).toLowerCase().replace(/[\s_\-]/g, ''); });
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, last).getValues(), out = [];
  function idx(names, def) { for (var i = 0; i < names.length; i++) { var k = head.indexOf(names[i]); if (k >= 0) return k; } return def; }
  var cL = idx(['lives', 'mang', 'soMang'], 2), cS = idx(['starttd', 'tddau', 'td'], 3), cC = idx(['creepmul', 'hesocreep', 'creep'], 4), cV = idx(['lvmul', 'levelmul', 'hesolevel'], 5),
      cH = idx(['hpmul', 'hesomau'], 6), cT = idx(['tdmul', 'hesotd'], 7), cR = idx(['rewardmul', 'hesothuong', 'thuong'], 8), cP = idx(['pool', 'creeppool'], 9), cK = idx(['speedmul', 'hesotocdo'], 10), cN = idx(['ghichu', 'note'], 11),
      cW = idx(['weather', 'tho tiet'], -1), cWO = idx(['weatheron', 'tho tiet bat'], -1), cWF = idx(['weatheroff', 'tho tiet tat'], -1);
  function f(r, c, d, mn) { var v = c >= 0 && c < r.length ? parseFloat(String(r[c]).replace(',', '.')) : NaN; return isFinite(v) && v >= mn ? v : d; }
  rows.forEach(function (r, i) {
    var ten = str_(r[0]), mc = str_(r[1]); if (!ten || !mc) return;
    var m = tdParseMap(mc), id = 'TD' + (i + 2);
    if (m.err) { out.push({ id: id, ten: ten, err: m.err }); return; }
    out.push({ id: id, ten: ten, rows: m.rows, cols: m.cols, cells: m.cells, path: m.path, slots: m.slots,
      lives: Math.round(f(r, cL, 10, 1)), startTd: Math.round(f(r, cS, -1, 0)), creepMul: f(r, cC, 1, 0.1), lvMul: f(r, cV, 1, 0.1), hpMul: f(r, cH, 1, 0.1), tdMul: f(r, cT, 1, 0.1),
      rewardMul: f(r, cR, 1, 0), speedMul: f(r, cK, 1, 0.2), pool: str_(cP < r.length ? r[cP] : '').split(/[,;\s]+/).filter(Boolean), note: cN < r.length ? str_(r[cN]) : '',
      weather: str_(cW >= 0 && cW < r.length ? r[cW] : ''), weatherOn: f(r, cWO, 10, 1), weatherOff: f(r, cWF, 10, 1) });
  });
  return out;
}
function tdStageList_() { return memo_('tdst', CACHE_TTL, tdStagesRead_); }
function tdStageFind_(id) {
  var l = tdStageList_(); for (var i = 0; i < l.length; i++) if (l[i].id === String(id)) return l[i];
  throw new Error('Không tìm thấy màn Tháp thủ.');
}
function tdStageInfo_(s) {
  if (s.err) return { id: s.id, ten: s.ten, err: s.err };
  return { id: s.id, ten: s.ten, rows: s.rows, cols: s.cols, cells: s.cells, path: s.path, slots: s.slots.length, lives: s.lives, startTd: s.startTd, creepMul: s.creepMul, lvMul: s.lvMul, hpMul: s.hpMul,
    tdMul: s.tdMul, rewardMul: s.rewardMul, note: s.note, weather: s.weather, weatherOn: s.weatherOn, weatherOff: s.weatherOff };
}

/* ---------------- Cooldown / vé ---------------- */
function tdReadyGet_(pid) {
  var row = findRow_(SH.PLAYER, 1, pid); if (row < 0) return 0;
  var sh = sheet_(SH.PLAYER); if (sh.getMaxColumns() < TD_READY_COL) return 0;
  return num_(sh.getRange(row, TD_READY_COL).getValue(), 0);
}
function tdReadySet_(pid, ms) {
  var row = findRow_(SH.PLAYER, 1, pid); if (row < 0) return;
  var sh = sheet_(SH.PLAYER);
  if (sh.getMaxColumns() < TD_READY_COL) sh.insertColumnsAfter(sh.getMaxColumns(), TD_READY_COL - sh.getMaxColumns());
  if (!str_(sh.getRange(1, TD_READY_COL).getValue())) sh.getRange(1, TD_READY_COL).setValue('TdReadyAt');
  sh.getRange(row, TD_READY_COL).setValue(ms);
}
function tdTicketId_() {
  if (TD_MEMO_.tid !== undefined) return TD_MEMO_.tid;
  var id = ''; itemList_().forEach(function (i) { if (String(i.id).toLowerCase() === TD_TICKET) id = i.id; });
  return TD_MEMO_.tid = id;
}

/* ---------------- Dữ liệu cho engine ---------------- */
function tdData_() {
  var d = tsData_({ id: 'td', ten: 'td', doKho: 1, vangThuong: 0, tsMap: '', enemyPool: [], w1_count: 1, w1_lv: 1, w2_count: 1, w2_lv: 1, w3_count: 1, w3_lv: 1 });
  var tc = tdCfg_(), cfg = {};
  Object.keys(d.cfg).forEach(function (k) { cfg[k] = d.cfg[k]; });
  cfg.hpMul = 1; cfg.cdSec = tc.cdSec; cfg.dmgMul = tc.dmgMul;
  return { moves: d.moves, mons: d.mons, chart: d.chart, weather: d.weather || [], cfg: cfg, td: tc };
}
function tdRun_(pid) {
  var raw = CacheService.getScriptCache().get('td_' + pid); if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}
function tdRunSave_(pid, run) { CacheService.getScriptCache().put('td_' + pid, JSON.stringify(run), TD_TTL); }

/** Bốc n Minimon ngẫu nhiên từ kho (ưu tiên khác loài, không trùng id). exclude = {iid:1} */
function tdDraw_(inv, n, exclude) {
  var pool = inv.filter(function (i) { return !(exclude && exclude[i.instanceId]); }), seen = {}, out = [], rest = [];
  for (var i = pool.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
  (exclude ? Object.keys(exclude) : []).forEach(function (k) { var it = inv.filter(function (x) { return x.instanceId === k; })[0]; if (it) seen[it.minimonId] = 1; });
  pool.forEach(function (it) { if (out.length < n && !seen[it.minimonId]) { seen[it.minimonId] = 1; out.push(it.instanceId); } else rest.push(it); });
  rest.forEach(function (it) { if (out.length < n) out.push(it.instanceId); });
  return out;
}

/* ---------------- Dựng tháp từ kho ---------------- */
function tdStats_(i, lv) {
  return abApplyStats_(holdApply_(rpgScaled({ hp: i.hp, atk: i.atk, def: i.def, satk: i.satk, sdef: i.sdef, spe: i.spe, crit: i.crit, grow: i.grow, gd: i.gd }, lv), i.holdItem), i, 'td');
}
/** Thông số mô phỏng của từng Minimon trong pool: bảng chỉ số theo cấp TD 1..cap (đã gồm đan / vật phẩm cầm / ability), chiêu, ability. */
function tdPoolSpecs_(run, inv, mons) {
  var byId = {}, monMap = {}, evo = evoTable_(), out = [];
  inv.forEach(function (i) { byId[i.instanceId] = i; });
  mons.forEach(function (m) { monMap[m.id] = m; });
  run.pool.forEach(function (iid) {
    var it = byId[iid]; if (!it) return;
    var chain = tdLineage(it.minimonId, evo), cap = Math.max(1, it.level), keys = Object.keys(tdStats_(it, 1)), rows = [], l, k, st, r;
    for (l = 1; l <= cap; l++) { st = tdStats_(it, l); r = []; for (k = 0; k < keys.length; k++) r.push(st[keys[k]]); rows.push(r); }
    out.push({ iid: iid, sid: it.minimonId, lin: chain.map(function (id) { return { sid: id, ev: (monMap[id] && monMap[id].evoLev) || 0 }; }), cap: cap, tk: keys, tr: rows, move1: it.move1, move2: it.move2, hd: holdDame_(it.holdItem), ab: abUnit_(it, 'td') });
  });
  return out;
}
/** Dữ liệu hiển thị của ván cho trình duyệt. */
function tdView_(run, inv, mons, simIds) {
  var byId = {}, monMap = {}, evo = evoTable_(), c = tdCfg_();
  inv.forEach(function (i) { byId[i.instanceId] = i; });
  mons.forEach(function (m) { monMap[m.id] = m; });
  var pool = [];
  run.pool.forEach(function (iid) {
    var it = byId[iid], tw = run.tw[iid]; if (!it || !tw) return;
    var chain = tdLineage(it.minimonId, evo);
    pool.push({ iid: iid, sid: it.minimonId, shown: tdShownSid(chain, monMap, tw.tl), lin: chain.map(function (id) { return { sid: id, ev: (monMap[id] && monMap[id].evoLev) || 0 }; }), cap: it.level, tl: tw.tl, cell: tw.cell, pr: tw.pr, nick: it.nickname, ab: it.ability || '' });
  });
  if (simIds) {      // thông số mô phỏng chỉ gửi cho Minimon mới (hoặc tất cả khi simIds === true)
    tdPoolSpecs_(run, inv, mons).forEach(function (sp) { if (simIds === true || simIds[sp.iid]) { pool.forEach(function (p) { if (p.iid === sp.iid) p.sim = sp; }); } });
  }
  var S = run.S, wv = run.wave, nn = Math.min(c.maxCreeps, Math.max(1, Math.round((c.creepBase + c.creepPerWave * (wv - 1)) * S.creepMul))), isBoss = c.bossEvery > 0 && wv % c.bossEvery === 0;
  var nx = { n: isBoss ? Math.max(1, Math.round(nn * 0.5)) + 1 : nn, lv: Math.max(1, Math.round((c.baseLv + c.lvPerWave * (wv - 1)) * S.lvMul)) + (S.lvAdd || 0), boss: isBoss, elite: wv >= c.eliteFrom };
  return { nx: nx, S: run.S, stage: tdStageInfo_(run.S), wave: run.wave, td: run.td, lives: run.lives, lives0: run.S.lives, pool: pool, seed: run.seed, kills: run.kills || 0, nextPool: run.poolStep ? (run.poolStep - ((run.wave - 1) % run.poolStep)) : 0, boss: c.bossEvery > 0 && run.wave % c.bossEvery === 0 };
}
function tdCfgPublic_(c) {
  return { eng: TD_ENG, placeCost: c.placeCost, upBase: c.upBase, upPow: c.upPow, poolStep: c.poolStep, poolAdd: c.poolAdd, bossEvery: c.bossEvery, tileSheet: (typeof tsCfg_ === 'function' ? tsCfg_().tileSheet : ''), tileMap: (typeof tsCfg_ === 'function' ? tsCfg_().tileMap : ''), cooldownMin: c.cooldownMin, cdSec: c.cdSec, bossCut: c.bossCut, eliteFrom: c.eliteFrom };
}

function tdStatus(token) {
  return run_(function () {
    var pid = auth_(token), c = tdCfg_(), now = Date.now(), tid = tdTicketId_(), mine = myItems_(pid);
    return { success: true, eng: TD_ENG, data: null, serverNow: now, readyAt: tdReadyGet_(pid), tickets: tid ? (mine[tid] || 0) : 0, ticketId: tid, cfg: tdCfgPublic_(c),
      stages: tdStageList_().map(tdStageInfo_), run: null };
  });
}

function tdStart(token, stageId, useTicket) {
  return run_(function () {
    var pid = auth_(token), S = tdStageFind_(stageId);
    return withLock_(function () {
      if (S.err) throw new Error('Màn này đang lỗi: ' + S.err);
      var mons = minimonList_(), inv = inventoryList_(pid, mons), c = tdCfg_();
      if (!inv.length) throw new Error('Kho trống, chưa có Minimon để vào Tháp thủ.');
      var now = Date.now(), ready = tdReadyGet_(pid), tid = tdTicketId_(), used = false, mine = myItems_(pid);
      if (now < ready) {
        if (!useTicket) throw new Error('Chưa hết cooldown, còn ' + Math.ceil((ready - now) / 60000) + ' phút. Dùng vé Tháp thủ để chơi ngay.');
        if (!tid || (mine[tid] || 0) < 1) throw new Error('Bạn không có vé Tháp thủ.');
        setItemCount_(pid, tid, mine[tid] - 1); mine[tid]--; used = true;
      } else { ready = now + c.cooldownMin * 60000; tdReadySet_(pid, ready); }
      var pool = tdDraw_(inv, c.poolSize), tw = {};
      pool.forEach(function (iid) { tw[iid] = { tl: 1, cell: -1, pr: 'first' }; });
      S = JSON.parse(JSON.stringify(S)); S.lvAdd = 0;      // TD không cộng level creep theo level kho: tháp luôn bắt đầu từ cấp 1 trong ván
      var rsv = tdDraw_(inv, Math.min(Math.max(0, inv.length - pool.length), c.poolAdd * c.reserveMul), (function () { var e = {}; pool.forEach(function (k) { e[k] = 1; }); return e; })()), allow = pool.concat(rsv);
      rsv.forEach(function (iid) { tw[iid] = { tl: 1, cell: -1, pr: 'first' }; });
      var run = { v: TD_ENG, allow: allow, S: S, wave: 1, td: S.startTd >= 0 ? S.startTd : c.startTd, lives: S.lives, seed: Math.floor(Math.random() * 4294967296), t0: now, pool: pool, tw: tw, kills: 0, poolStep: c.poolStep,
        gold: 0, xp: 0, waves: 0 };
      tdRunSave_(pid, { v: run.v, S: run.S, t0: run.t0, allow: allow, poolStep: run.poolStep, wave: 1 });
      var view = tdView_(run, inv, mons, true), rv = tdView_({ S: run.S, wave: 1, td: run.td, lives: run.lives, seed: run.seed, pool: rsv, tw: tw, kills: 0, poolStep: run.poolStep }, inv, mons, true).pool;
      return { success: true, run: view, reserve: rv, data: tdData_(), cfg: tdCfgPublic_(c), serverNow: now, readyAt: ready, ticketUsed: used, tickets: tid ? (mine[tid] || 0) : 0, myItems: mine };
    });
  });
}

/** Chốt ván từ báo cáo của trình duyệt (trình duyệt tự chạy cả ván). report = { waves: [{ k, kn, bk, dd:{iid:sát thương}, pl:[iid đang đặt], o:1 nếu là wave thua }] }.
 *  Máy chủ chỉ chặn số liệu vô lý (số wave theo thời gian chơi, số creep tối đa mỗi wave, chỉ Minimon thuộc ván) rồi tính xu / XP / kẹo / vật phẩm một lần. */
function tdFinish(token, report) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      var run = tdRun_(pid), cache = CacheService.getScriptCache();
      if (!run) {
        var prev = cache.get('tdr_' + pid);
        if (prev) { try { var po = JSON.parse(prev); po.duplicate = true; return po; } catch (e) { /* rơi xuống lỗi dưới */ } }
        throw new Error('Ván không còn (đã kết thúc hoặc hết hạn).');
      }
      var c = tdCfg_(), mons = minimonList_(), inv = inventoryList_(pid, mons), S = run.S, byId = {}, allow = {};
      inv.forEach(function (i) { byId[i.instanceId] = i; }); (run.allow || []).forEach(function (k) { allow[k] = 1; });
      var ws = Array.isArray(report && report.waves) ? report.waves.slice(0, 500) : [];
      var maxW = c.minWaveSec > 0 ? Math.floor((Date.now() - run.t0) / (c.minWaveSec * 1000)) + 1 : 500;      // không thể vượt nhiều wave hơn thời gian đã chơi
      if (ws.length > maxW) ws = ws.slice(0, maxW);
      var lostAt = -1; ws.forEach(function (e, i) { if (lostAt < 0 && e && e.o) lostAt = i; });
      if (lostAt >= 0) ws = ws.slice(0, lostAt + 1);
      var gf = 0, goldSum = 0, kills = 0, W = 0, xpBy = {}, lastPl = [];
      ws.forEach(function (e, idx) {
        e = e || {}; var wave = idx + 1;
        var nn = Math.min(c.maxCreeps, Math.max(1, Math.round((c.creepBase + c.creepPerWave * (wave - 1)) * S.creepMul))), boss = c.bossEvery > 0 && wave % c.bossEvery === 0;
        if (boss) nn = Math.max(1, Math.round(nn * 0.5));
        var nNorm = nn, kn = Math.max(0, Math.min(nNorm, Math.floor(Number(e.kn) || 0))), bk = boss && e.bk ? 1 : 0, kk = Math.max(kn + bk, Math.min(nNorm + (boss ? 1 : 0), Math.floor(Number(e.k) || 0)));
        var dd = {}, pl = [];
        Object.keys(e.dd || {}).forEach(function (k) { var v = Number(e.dd[k]); if (allow[k] && byId[k] && isFinite(v) && v > 0) dd[k] = Math.min(v, 1e9); });
        (Array.isArray(e.pl) ? e.pl : []).forEach(function (k) { if (allow[k] && byId[k] && pl.indexOf(k) < 0) pl.push(k); });
        var part = Object.keys(dd).concat(pl.filter(function (k) { return !dd[k]; }));
        if (!part.length) pl = [];
        var abG = abGoldMul_(part.map(function (k) { return byId[k]; }), 'td'), perWave = c.waveGold * wave * S.rewardMul * abG;
        var paid = !(c.maxRewardWave > 0 && wave > c.maxRewardWave);      // quá trần: vẫn tính số wave / creep, không cộng xu / XP
        var gEarn = paid ? (nNorm > 0 ? perWave * kn / nNorm : 0) + (bk ? perWave * c.bossGoldMul : 0) : 0, xpPool = Math.round(gEarn * c.xpPerGold), dmgSum = 0;
        part.forEach(function (k) { dmgSum += dd[k] || 0; });
        part.forEach(function (k) {
          var share = dmgSum > 0 ? (dd[k] || 0) / dmgSum : 1 / Math.max(1, part.length);
          xpBy[k] = (xpBy[k] || 0) + Math.round(xpPool * share * abXpMul_(byId[k], 'td'));
        });
        kills += kk; lastPl = pl;
        if (!e.o) { W++; gf += gEarn; var wg = Math.floor(gf + 1e-9); gf -= wg; goldSum += wg; }
      });
      if (hubOn_()) {                                 // Trung tâm: ghi 1 dòng log, thưởng cộng khi người chơi bấm Nhận
        var placedH = lastPl.map(function (k) { return byId[k]; }).filter(function (x) { return !!x; });
        var endGoldH = Math.round(c.endGoldPerWave * tdPaidWaves_(c, W) * S.rewardMul * abGoldMul_(placedH, 'td')), xpT = 0, xpsH = [];
        Object.keys(xpBy).forEach(function (k) { var x = Math.max(0, Math.floor(xpBy[k])); if (x > 0 && byId[k]) { xpT += x; xpsH.push({ iid: k, xpGain: x }); } else delete xpBy[k]; });
        var dropH = W >= c.dropWave ? rollDrop_(itemList_(), W >= c.dropWave * 2) : null, totH = goldSum + endGoldH;
        var endH = { waves: W, endGold: endGoldH, totalGold: totH, totalXp: xpT, kills: kills, drop: dropH ? { id: dropH.id, ten: dropH.ten } : null, newGold: num_(getPlayer_(pid).v[3], 0) };
        var logId = hubLog_(pid, 'td', String(run.t0), 'Tháp thủ: ' + W + ' wave', { gold: totH, xp: xpBy, drops: dropH ? [{ id: dropH.id, ten: dropH.ten }] : [] }, { waves: W, kills: kills, gold: totH, xpTotal: xpT, drop: endH.drop, units: xpsH });
        cache.remove('td_' + pid);
        var outH = { success: true, over: true, pending: true, logId: logId, end: endH, xps: xpsH, xpTotal: xpT, candy: 0, newGold: endH.newGold, serverNow: Date.now() };
        try { cache.put('tdr_' + pid, JSON.stringify(outH), 600); } catch (e3) { /* bỏ qua */ }
        return outH;
      }
      var xps = [], xpTotal = 0;
      Object.keys(xpBy).forEach(function (k) {
        var xa = awardXp_(pid, k, xpBy[k]);
        if (xa) { xpTotal += xa.xp; xps.push({ iid: k, xpGain: xa.xp, level: xa.level, levelsGained: xa.gained }); }
      });
      var candy = candyFromXp_(pid, xpTotal), p = getPlayer_(pid), gold = num_(p.v[3], 0) + goldSum;
      var placed = lastPl.map(function (k) { return byId[k]; }).filter(function (x) { return !!x; });
      run.gold = goldSum; run.xp = xpTotal; run.kills = kills; run.wave = W + 1;
      var end = tdSettle_(pid, run, c, placed, abGoldMul_(placed, 'td'), p, gold);
      var out = { success: true, over: true, end: end, xps: xps, xpTotal: xpTotal, candy: candy.candy, newGold: end.newGold, myItems: myItems_(pid), serverNow: Date.now() };
      try { cache.put('tdr_' + pid, JSON.stringify(out), 600); } catch (e2) { /* bỏ qua */ }
      return out;
    });
  });
}

/** Số wave được tính thưởng (trần TdMaxRewardWave). */
function tdPaidWaves_(c, W) { return c.maxRewardWave > 0 ? Math.min(W, c.maxRewardWave) : W; }

/** Chốt ván: thưởng cuối ván theo số wave đã vượt, xóa ván. gold = ví hiện tại (đã cộng thưởng wave). */
function tdSettle_(pid, run, c, placed, abG, p, gold) {
  var W = Math.max(0, run.wave - 1);
  var endGold = Math.round(c.endGoldPerWave * tdPaidWaves_(c, W) * run.S.rewardMul * abG);
  gold += endGold;
  setGold_(p, gold, 'Thưởng Tháp thủ');
  var mine = myItems_(pid), drop = W >= c.dropWave ? rollDrop_(itemList_(), W >= c.dropWave * 2) : null;
  if (drop) { mine[drop.id] = (mine[drop.id] || 0) + 1; setItemCount_(pid, drop.id, mine[drop.id]); }
  CacheService.getScriptCache().remove('td_' + pid);
  return { waves: W, endGold: endGold, totalGold: (run.gold || 0) + endGold, totalXp: run.xp || 0, kills: run.kills, drop: drop ? { id: drop.id, ten: drop.ten } : null, newGold: gold };
}

/** Giữ để tương thích: kết thúc ván không có báo cáo (không thưởng). */
function tdQuit(token) { return tdFinish(token, { waves: [] }); }