/* =====================================================================
 *  NGƯỜI CHƠI
 *  NguoiChoi: A ID | B MatKhau(hash) | C Ten | D Vang | E Salt | F Cap | G DoiHinh(JSON) | H NgayTao | I KhoGioiHan
 * ===================================================================== */

function getPlayer_(pid) {
  var sh = sheet_(SH.PLAYER), key = String(pid).trim().toLowerCase(), ck = 'rw_' + SH.PLAYER + '_1_' + key, hit = rowHint_(ck);
  ensureActionCols_(sh);
  if (hit > 1 && hit <= sh.getLastRow()) {        // đường nhanh: đọc đúng 1 dòng, 1 lần gọi
    var v0 = sh.getRange(hit, 1, 1, 20).getValues()[0];
    if (String(v0[0]).trim().toLowerCase() === key) return { sh: sh, row: hit, v: v0 };
  }
  var row = findRow_(SH.PLAYER, 1, pid);
  if (row < 0) throw new Error('Không tìm thấy người chơi.');
  return { sh: sh, row: row, v: sh.getRange(row, 1, 1, 20).getValues()[0] };
}

function ensureActionCols_(sh) {
  var labels = ['ActionTickets', 'ActionTicketAt', 'ActionRun', 'ActionRunAt', 'ActionTier', 'ActionLastRun', 'ActionLastResult', 'ActionLastReward', 'ActionRunInstance'];
  if (sh.getMaxColumns() < 20) sh.insertColumnsAfter(sh.getMaxColumns(), 20 - sh.getMaxColumns());
  var head = sh.getRange(1, 12, 1, labels.length).getValues()[0];
  labels.forEach(function (name, i) { if (!String(head[i] || '').trim()) sh.getRange(1, 12 + i).setValue(name); });
}

var ACTION_MAX_TICKETS = 5, ACTION_REGEN_MS = 7200000;
var ACTION_MON_LOCK_MS = 86400000, ACTION_RUN_TIMEOUT_MS = 600000, ACTION_LOCK_SHEET = 'ActionLock';
var ACTION_TIERS = { easy: { rarity: 'Common', reward: 20 }, medium: { rarity: 'Rare', reward: 50 }, hard: { rarity: 'Ultra', reward: 100 }, terror: { rarity: 'Legend', reward: 150 } };
function actionLockSheet_() {
  var ss = getPS_(), sh = ss.getSheetByName(ACTION_LOCK_SHEET);
  if (!sh) { sh = ss.insertSheet(ACTION_LOCK_SHEET); sh.getRange(1, 1, 1, 4).setValues([['PlayerID', 'InstanceID', 'LockedUntil', 'UpdatedAt']]); }
  return sh;
}
function actionCooldowns_(pid) {
  var sh = actionLockSheet_(), last = sh.getLastRow(), now = Date.now(), out = [];
  if (last < 2) return out;
  sh.getRange(2, 1, last - 1, 4).getValues().forEach(function (r) {
    var until = num_(r[2], 0);
    if (String(r[0]).trim().toLowerCase() === String(pid).trim().toLowerCase() && until > now) out.push({ iid: String(r[1]), until: until });
  });
  return out;
}
function actionCooldownUntil_(pid, instanceId) {
  var id = String(instanceId), found = 0;
  actionCooldowns_(pid).forEach(function (x) { if (x.iid === id) found = x.until; });
  return found;
}
function actionLockMon_(pid, instanceId, now) {
  var sh = actionLockSheet_(), last = sh.getLastRow(), pkey = String(pid).trim().toLowerCase(), iid = String(instanceId), row = 0;
  if (last >= 2) {
    var vals = sh.getRange(2, 1, last - 1, 2).getValues();
    for (var i = 0; i < vals.length; i++) if (String(vals[i][0]).trim().toLowerCase() === pkey && String(vals[i][1]) === iid) { row = i + 2; break; }
  }
  if (row) sh.getRange(row, 3, 1, 2).setValues([[now + ACTION_MON_LOCK_MS, now]]);
  else sh.appendRow([pid, iid, now + ACTION_MON_LOCK_MS, now]);
  return now + ACTION_MON_LOCK_MS;
}
function actionTicketState_(p, consume) {
  var now = Date.now(), sh = p.sh, tickets = p.v[11] === '' || p.v[11] == null ? ACTION_MAX_TICKETS : clamp_(Math.floor(num_(p.v[11], ACTION_MAX_TICKETS)), 0, ACTION_MAX_TICKETS), anchor = num_(p.v[12], now);
  if (tickets < ACTION_MAX_TICKETS) {
    var gained = Math.floor(Math.max(0, now - anchor) / ACTION_REGEN_MS);
    if (gained) { tickets = Math.min(ACTION_MAX_TICKETS, tickets + gained); anchor = tickets === ACTION_MAX_TICKETS ? now : anchor + gained * ACTION_REGEN_MS; }
  } else anchor = now;
  if (consume) { if (tickets < 1) throw new Error('Bạn đã hết lượt 1vs1. Lượt tiếp theo sẽ hồi sau.'); if (tickets === ACTION_MAX_TICKETS) anchor = now; tickets--; }
  p.v[11] = tickets; p.v[12] = anchor;
  sh.getRange(p.row, 12, 1, 2).setValues([[tickets, anchor]]);
  return { tickets: tickets, maxTickets: ACTION_MAX_TICKETS, regenMs: ACTION_REGEN_MS, nextAt: tickets < ACTION_MAX_TICKETS ? anchor + ACTION_REGEN_MS : 0, serverNow: now };
}

/** Trận hòa: trả lại lượt đã trừ (không vượt tối đa). */
function actionRefund_(p) {
  var st = actionTicketState_(p, false);
  if (st.tickets < ACTION_MAX_TICKETS) {
    st.tickets++; p.v[11] = st.tickets; p.sh.getRange(p.row, 12).setValue(st.tickets);
    if (st.tickets === ACTION_MAX_TICKETS) st.nextAt = 0;
  }
  return st;
}

function actionInfo(token) {
  return run_(function () { var pid = auth_(token); return withLock_(function () { var p = getPlayer_(pid); return Object.assign({ success: true, cooldowns: actionCooldowns_(pid) }, actionTicketState_(p, false)); }); });
}

function actionStart(token, instanceId, tierKey, requestId) {
  return run_(function () {
    var pid = auth_(token), tier = ACTION_TIERS[String(tierKey || '')]; if (!tier) throw new Error('Mức đấu không hợp lệ.');
    return withLock_(function () {
      var p = getPlayer_(pid), mons = minimonList_(), inv = inventoryList_(pid, mons), own = inv.filter(function (x) { return x.instanceId === String(instanceId) && x.status === 'Live'; })[0];
      if (!own) throw new Error('Không tìm thấy Minimon trong kho của bạn.');
      var activeRun = String(p.v[13] || ''), now = Date.now();
      /* Gửi lặp cùng mã yêu cầu (mất phản hồi): trả lại đúng trận đã tạo, không trừ thêm lượt */
      var reqKey = requestId ? 'act_' + String(pid).toLowerCase() + '_' + String(requestId) : '', cache = CacheService.getScriptCache();
      var prev = reqKey ? cache.get(reqKey) : null;
      if (prev) { var old = JSON.parse(prev); if (old.runId === activeRun) return old; }
      if (activeRun && now - num_(p.v[14], now) < ACTION_RUN_TIMEOUT_MS) throw new Error('Bạn đang có trận 1vs1 chưa kết thúc.');
      if (activeRun) {
        if (p.v[19]) actionLockMon_(pid, p.v[19], now);
        p.sh.getRange(p.row, 17, 1, 3).setValues([[activeRun, 'quit', 0]]);
        p.sh.getRange(p.row, 14, 1, 3).clearContent(); p.sh.getRange(p.row, 20).clearContent();
        p.v[13] = p.v[14] = p.v[15] = ''; p.v[16] = activeRun; p.v[17] = 'quit'; p.v[18] = 0; p.v[19] = '';
      }
      var lockUntil = actionCooldownUntil_(pid, own.instanceId);
      if (lockUntil > now) throw new Error('Minimon đang hồi sau trận 1vs1. Có thể đấu lại sau ' + Math.ceil((lockUntil - now) / 60000) + ' phút.');
      var candidates = mons.filter(function (m) { return String(m.doHiem || '').toLowerCase() === tier.rarity.toLowerCase(); });
      if (!candidates.length) throw new Error('Chưa có đối thủ hạng ' + tier.rarity + ' trong catalog.');
      var foe = candidates[Math.floor(Math.random() * candidates.length)], state = actionTicketState_(p, true), runId = Utilities.getUuid().replace(/-/g, '');
      p.sh.getRange(p.row, 14, 1, 3).setValues([[runId, Date.now(), String(tierKey)]]);
      p.sh.getRange(p.row, 20).setValue(own.instanceId);
      var out = Object.assign({ success: true, runId: runId, foeId: foe.id, tier: tierKey, reward: tier.reward, playerLevel: own.level, cooldowns: actionCooldowns_(pid) }, state);
      if (reqKey) cache.put(reqKey, JSON.stringify(out), 600);
      return out;
    });
  });
}

function actionFinish(token, runId, outcome) {
  return run_(function () {
    var pid = auth_(token), result = String(outcome || '').toLowerCase(); if (['win', 'lose', 'draw', 'quit'].indexOf(result) < 0) throw new Error('Kết quả trận không hợp lệ.');
    return withLock_(function () {
      var p = getPlayer_(pid), id = String(runId || '');
      if (String(p.v[16] || '') === id && id) return { success: true, duplicate: true, result: String(p.v[17] || ''), reward: num_(p.v[18], 0), newGold: num_(p.v[3], 0), cooldowns: actionCooldowns_(pid) };
      if (!id || String(p.v[13] || '') !== id) throw new Error('Trận 1vs1 không tồn tại hoặc đã kết thúc.');
      var tier = ACTION_TIERS[String(p.v[15] || '')], reward = result === 'win' && tier ? tier.reward : 0, gold = num_(p.v[3], 0);
      var iid = String(p.v[19] || ''), cooldownUntil = iid ? actionLockMon_(pid, iid, Date.now()) : 0;
      if (reward) gold = setGold_(p, gold + reward, 'Thưởng thắng 1vs1 (' + tier.rarity + ')');
      p.sh.getRange(p.row, 17, 1, 3).setValues([[id, result, reward]]);
      p.sh.getRange(p.row, 14, 1, 3).clearContent();
      p.sh.getRange(p.row, 20).clearContent();
      p.v[13] = p.v[14] = p.v[15] = ''; p.v[16] = id; p.v[17] = result; p.v[18] = reward; p.v[19] = '';
      var state = result === 'draw' ? actionRefund_(p) : actionTicketState_(p, false);
      return Object.assign({ success: true, duplicate: false, result: result, refunded: result === 'draw', reward: reward, newGold: gold, iid: iid, cooldownUntil: cooldownUntil, cooldowns: actionCooldowns_(pid) }, state);
    });
  });
}

function invCap_(v) { return clamp_(Math.floor(num_(v, CFG.INV_CAP)), CFG.INV_CAP, CFG.INV_CAP_MAX); }
/** Giá hộp mở rộng kế tiếp theo sức chứa hiện tại: 500, 750, 1000, ... */
function boxPrice_(cap) { return CFG.INV_BOX_PRICE + CFG.INV_BOX_STEP * Math.max(0, Math.round((cap - CFG.INV_CAP) / CFG.INV_BOX)); }

function playerInfo_(pid, p0) {
  var p = p0 || getPlayer_(pid);
  return { id: str_(p.v[0]), ten: str_(p.v[2], str_(p.v[0])), vang: num_(p.v[3], 0), cap: num_(p.v[5], 1), invCap: invCap_(p.v[8]), admin: isAdmin_(pid) };
}

function loginOk_(pid) {
  return { success: true, token: newToken_(pid), player: playerInfo_(pid) };
}

function register(id, password, name) {
  return run_(function () {
    id = str_(id);
    password = String(password == null ? '' : password);
    name = str_(name, id);
    if (!/^[A-Za-z0-9_]{3,20}$/.test(id)) throw new Error('ID chỉ gồm chữ, số, gạch dưới (3-20 ký tự).');
    if (password.length < 4) throw new Error('Mật khẩu tối thiểu 4 ký tự.');
    if (name.length > 24) name = name.substring(0, 24);
    return withLock_(function () {
      if (findRow_(SH.PLAYER, 1, id) > 0) throw new Error('ID đã tồn tại.');
      var salt = newSalt_();
      sheet_(SH.PLAYER).appendRow([id, hash_(salt, password), name, CFG.START_GOLD, salt, 1, '[]', new Date(), CFG.INV_CAP, 0]);
      var mons = minimonList_(), team = [];
      CFG.STARTERS.forEach(function (mid) {
        for (var i = 0; i < mons.length; i++) {
          if (mons[i].id === mid) { team.push(addInstance_(id, mons[i]).instanceId); break; }
        }
      });
      var p = getPlayer_(id);
      writeTeam_(p, team);
      var props = PropertiesService.getScriptProperties();
      if (!str_(props.getProperty('ADMIN_IDS'))) props.setProperty('ADMIN_IDS', id);
      return loginOk_(id);
    });
  });
}

function login(id, password) {
  return run_(function () {
    id = str_(id);
    password = String(password == null ? '' : password);
    if (!id || !password) throw new Error('Nhập ID và mật khẩu.');
    var row = findRow_(SH.PLAYER, 1, id);
    if (row < 0) throw new Error('Sai ID hoặc mật khẩu.');
    var sh = sheet_(SH.PLAYER);
    var v = sh.getRange(row, 1, 1, 8).getValues()[0];
    var stored = str_(v[1]), salt = str_(v[4]), ok = false;
    if (salt) {
      ok = hash_(salt, password) === stored;
    } else if (stored === password) {          // tài khoản cũ lưu mật khẩu thô: nâng cấp sang hash
      ok = true;
      withLock_(function () {
        var s = newSalt_();
        sh.getRange(row, 2).setValue(hash_(s, password));
        sh.getRange(row, 5).setValue(s);
      });
    }
    if (!ok) throw new Error('Sai ID hoặc mật khẩu.');
    return loginOk_(str_(v[0]));
  });
}

function logout(token) {
  return run_(function () {
    if (token) CacheService.getScriptCache().remove('s_' + token);
    return { success: true };
  });
}

/** Một lần gọi lấy toàn bộ dữ liệu cần cho client. */
function bootstrap(token) {
  return run_(function () {
    var pid = auth_(token);
    var mons = minimonList_();
    var inv = abFill_(pid, inventoryList_(pid, mons), mons);
    var p = getPlayer_(pid);
    var trainingIids = [], gcLocks = [], hubLocks = [];
    try { trainingIids = roomIids_(pid); } catch (e0) {}
    try { gcLocks = gcIids_(pid); } catch (e1) {}
    try { hubLocks = hubPendingIids_(pid); } catch (e3) {}
    var busyIids = trainingIids.concat(gcLocks, hubLocks).map(String).filter(function (id, i, all) { return id && all.indexOf(id) === i; });
    return {
      success: true,
      player: playerInfo_(pid, p),
      minimon: mons,
      moves: moveList_(),
      typeChart: typeChart_(),
      stages: stageList_(),
      inventory: inv,
      team: resolveTeam_(p.v[6], inv),
      items: itemList_(),
      myItems: myItems_(pid),
      serverNow: Date.now(),
      cfg: { stageLvBase: stageLvBase_(), stageLvRate: stageLvRate_(), arenaCreepOff: arenaCfg_().creepOff, arenaBossTop: arenaCfg_().bossTop, arenaBossOff: arenaCfg_().bossOff, arenaStageStep: arenaCfg_().step, arenaLvRamp: arenaCfg_().ramp, damageFormulaDivisor: Math.max(0.000001, num_(configGet_('DamageFormulaDivisor'), 3)), damageLevelCoefficient: Math.max(0, num_(configGet_('DamageLevelCoefficient'), 2)), foeSpeMul: Math.max(0.2, Math.min(2, num_(configGet_('ArenaFoeSpeMul'), 0.85))), waveHeal: Math.max(0, Math.min(1, num_(configGet_('ArenaWaveHeal'), 0.2))), summonStatRate: (function () { var v = num_(configGet_('SummonStatRate'), 0.5); return v > 0 ? v : 0.5; })(), tackleSec: Math.max(0.2, num_(configGet_('ArenaTackleSec'), 0.9)), foeTackleSec: Math.max(0.2, num_(configGet_('ArenaFoeTackleSec'), 1)), moveCdMul: Math.max(0.1, num_(configGet_('ArenaMoveCdMul'), 0.6)), actionTackleSec: Math.max(1, Math.min(2, num_(configGet_('ActionTackleSec'), 1.5))), actionMoveCdMul: Math.max(0.1, Math.min(1, num_(configGet_('ActionMoveCdMul'), 0.35))), actionPhaseSec: Math.max(1, num_(configGet_('GcPhaseSec'), 10)), speRef: Math.max(1, num_(configGet_('ArenaSpeRef'), 50)), speTop: Math.max(2, num_(configGet_('ArenaSpeTop'), 430)), speMinCd: Math.max(0.1, Math.min(0.95, num_(configGet_('ArenaSpeMinCd'), 0.6))), speMaxCd: Math.max(1.05, Math.min(5, num_(configGet_('ArenaSpeMaxCd'), 1.6))), moveRef: Math.max(10, num_(configGet_('ArenaMoveRef'), 110)), moveMin: Math.max(10, num_(configGet_('ArenaMoveMin'), 60)), moveMax: Math.max(20, num_(configGet_('ArenaMoveMax'), 170)), meleeRange: Math.max(0, num_(configGet_('ArenaMeleeRange'), 25)), chaseMul: Math.max(0.5, Math.min(3, num_(configGet_('ArenaChaseMul'), 1.25))), kiteMul: Math.max(0.1, Math.min(1.5, num_(configGet_('ArenaKiteMul'), 0.7))), kiteCap: Math.max(0.1, Math.min(1.5, num_(configGet_('ArenaKiteCap'), 0.85))), kiteSec: Math.max(0.2, num_(configGet_('ArenaKiteSec'), 2)), kiteRest: Math.max(0.1, num_(configGet_('ArenaKiteRest'), 1.5)), pushMul: Math.max(0.1, num_(configGet_('PushMul'), 2)), maxLevel: CFG.MAX_LEVEL, startLevel: CFG.START_LEVEL, xpBase: xpCfg_().base, xpGrowth: xpCfg_().growth, levelItem: CFG.LEVELUP_ITEM, invCapMax: CFG.INV_CAP_MAX, invBox: CFG.INV_BOX, invBoxPrice: CFG.INV_BOX_PRICE, invBoxStep: CFG.INV_BOX_STEP, invBase: CFG.INV_CAP },
      typeIcons: typeIcons_(),
      assets: assetMap_(),
      evolutions: evoList_(mons),
      evoBonus: evoBonus_(),
      evoHeri: evoHeriCfg_(),
      movePool: movePoolMap_(),
      moveLearnLevels: moveLearnsetMap_().levels,
      hasMovesheet: moveLearnsetMap_().hasMovesheet,
      learnCost: learnCosts_(),
      roomIids: busyIids, trainingIids: trainingIids, gcIids: gcLocks, hubIids: hubLocks,
      ivCost: Math.max(0, Math.round(num_(configGet_('IvChangeCost'), 500))),
      danCfg: danCfg_(),
      abilities: abilityList_(),
      weather: weatherList_(),
      rpgCfg: rpgCfg_(),
      rpgActive: (function () { var r = rpgRun_(pid); return r && r.st && !r.st.over ? r.iid : null; })()
    };
  });
}


function learnCosts_() {
  function n(k, d) { var v = parseFloat(String(configGet_(k)).replace(',', '.')); return isFinite(v) && v >= 0 ? Math.round(v) : d; }
  return { MV: n('LearnCostMV', 200), SM: n('LearnCostSM', 600), UL: n('LearnCostUL', 1500), perLevel: n('Movecostperlevel', 0) };
}
function learnCostOf_(moveId, costs) {
  var p = String(moveId).substr(0, 2).toUpperCase();
  return costs[p] !== undefined ? costs[p] : costs.MV;
}
/* ===================== LOG VÀNG: 50 dòng tăng/giảm gần nhất của từng người chơi =====================
 * Lưu trong cột 11 (GoldLog) của sheet người chơi dưới dạng JSON [[thờiGianMs, +/-vàng, sốDưSau, lýDo], ...] (cũ -> mới).
 * MỌI chỗ ghi vàng phải gọi setGold_ thay vì ghi thẳng cột 4. Lỗi ghi log không bao giờ làm hỏng giao dịch. */
var GOLD_LOG_COL = 11, GOLD_LOG_MAX = 50;
function setGold_(p, newGold, reason) {
  var old = num_(p.v[3], 0), nv = num_(newGold, old), d = Math.round((nv - old) * 100) / 100, sh = p.sh;
  sh.getRange(p.row, 4).setValue(nv);
  p.v[3] = nv;                                  // các lần ghi tiếp theo trong cùng yêu cầu tính chênh lệch đúng
  if (!d) return nv;
  try {
    var mc = sh.getMaxColumns();
    if (mc < GOLD_LOG_COL) sh.insertColumnsAfter(mc, GOLD_LOG_COL - mc);
    var cell = sh.getRange(p.row, GOLD_LOG_COL), arr = [];
    try { arr = JSON.parse(String(cell.getValue() || '[]')); if (!Array.isArray(arr)) arr = []; } catch (e0) { arr = []; }
    arr.push([Date.now(), d, nv, String(reason || '').substring(0, 60)]);
    if (arr.length > GOLD_LOG_MAX) arr = arr.slice(arr.length - GOLD_LOG_MAX);
    cell.setValue(JSON.stringify(arr));
    if (arr.length === 1 && !String(sh.getRange(1, GOLD_LOG_COL).getValue())) sh.getRange(1, GOLD_LOG_COL).setValue('GoldLog');
  } catch (e) { /* bỏ qua: log không quan trọng bằng giao dịch */ }
  return nv;
}
/** Client: lấy log vàng (mới nhất trước). */
function goldLog(token) {
  return run_(function () {
    var pid = auth_(token), p = getPlayer_(pid), arr = [];
    try { if (p.sh.getMaxColumns() >= GOLD_LOG_COL) arr = JSON.parse(String(p.sh.getRange(p.row, GOLD_LOG_COL).getValue() || '[]')); } catch (e) { arr = []; }
    if (!Array.isArray(arr)) arr = [];
    return { success: true, gold: num_(p.v[3], 0), serverNow: Date.now(), log: arr.slice(-GOLD_LOG_MAX).reverse().map(function (x) { return { t: x[0], d: x[1], b: x[2], r: x[3] }; }) };
  });
}
