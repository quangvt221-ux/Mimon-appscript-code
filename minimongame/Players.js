/* =====================================================================
 *  NGƯỜI CHƠI
 *  NguoiChoi: A ID | B MatKhau(hash) | C Ten | D Vang | E Salt | F Cap | G DoiHinh(JSON) | H NgayTao | I KhoGioiHan
 * ===================================================================== */

function getPlayer_(pid) {
  var sh = sheet_(SH.PLAYER), key = String(pid).trim().toLowerCase(), ck = 'rw_' + SH.PLAYER + '_1_' + key, hit = rowHint_(ck);
  if (hit > 1 && hit <= sh.getLastRow()) {        // đường nhanh: đọc đúng 1 dòng, 1 lần gọi
    var v0 = sh.getRange(hit, 1, 1, 10).getValues()[0];
    if (String(v0[0]).trim().toLowerCase() === key) return { sh: sh, row: hit, v: v0 };
  }
  var row = findRow_(SH.PLAYER, 1, pid);
  if (row < 0) throw new Error('Không tìm thấy người chơi.');
  return { sh: sh, row: row, v: sh.getRange(row, 1, 1, 10).getValues()[0] };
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
      cfg: { stageLvBase: stageLvBase_(), stageLvRate: stageLvRate_(), arenaCreepOff: arenaCfg_().creepOff, arenaBossTop: arenaCfg_().bossTop, arenaBossOff: arenaCfg_().bossOff, arenaStageStep: arenaCfg_().step, arenaLvRamp: arenaCfg_().ramp, foeSpeMul: Math.max(0.2, Math.min(2, num_(configGet_('ArenaFoeSpeMul'), 0.85))), waveHeal: Math.max(0, Math.min(1, num_(configGet_('ArenaWaveHeal'), 0.2))), tackleSec: Math.max(0.2, num_(configGet_('ArenaTackleSec'), 0.9)), foeTackleSec: Math.max(0.2, num_(configGet_('ArenaFoeTackleSec'), 1)), moveCdMul: Math.max(0.1, num_(configGet_('ArenaMoveCdMul'), 0.6)), actionTackleSec: Math.max(1, Math.min(2, num_(configGet_('ActionTackleSec'), 1.5))), actionMoveCdMul: Math.max(0.1, Math.min(1, num_(configGet_('ActionMoveCdMul'), 0.35))), speRef: Math.max(1, num_(configGet_('ArenaSpeRef'), 50)), speTop: Math.max(2, num_(configGet_('ArenaSpeTop'), 430)), speMinCd: Math.max(0.1, Math.min(0.95, num_(configGet_('ArenaSpeMinCd'), 0.6))), speMaxCd: Math.max(1.05, Math.min(5, num_(configGet_('ArenaSpeMaxCd'), 1.6))), moveRef: Math.max(10, num_(configGet_('ArenaMoveRef'), 110)), moveMin: Math.max(10, num_(configGet_('ArenaMoveMin'), 60)), moveMax: Math.max(20, num_(configGet_('ArenaMoveMax'), 170)), meleeRange: Math.max(0, num_(configGet_('ArenaMeleeRange'), 25)), chaseMul: Math.max(0.5, Math.min(3, num_(configGet_('ArenaChaseMul'), 1.25))), kiteMul: Math.max(0.1, Math.min(1.5, num_(configGet_('ArenaKiteMul'), 0.7))), kiteCap: Math.max(0.1, Math.min(1.5, num_(configGet_('ArenaKiteCap'), 0.85))), kiteSec: Math.max(0.2, num_(configGet_('ArenaKiteSec'), 2)), kiteRest: Math.max(0.1, num_(configGet_('ArenaKiteRest'), 1.5)), pushMul: Math.max(0.1, num_(configGet_('PushMul'), 2)), maxLevel: CFG.MAX_LEVEL, startLevel: CFG.START_LEVEL, xpBase: xpCfg_().base, xpGrowth: xpCfg_().growth, levelItem: CFG.LEVELUP_ITEM, invCapMax: CFG.INV_CAP_MAX, invBox: CFG.INV_BOX, invBoxPrice: CFG.INV_BOX_PRICE, invBoxStep: CFG.INV_BOX_STEP, invBase: CFG.INV_CAP },
      typeIcons: typeIcons_(),
      assets: assetMap_(),
      evolutions: evoList_(mons),
      evoBonus: evoBonus_(),
      evoHeri: evoHeriCfg_(),
      movePool: movePoolMap_(),
      learnCost: learnCosts_(),
      roomIids: (function () { var r = []; try { r = roomIids_(pid); } catch (e) { r = []; } try { r = r.concat(gcIids_(pid)); } catch (e2) { /* chưa có GC */ } try { r = r.concat(raidIids_(pid)); } catch (e3) { /* chưa có Raid */ } return r; })(),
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
  return { MV: n('LearnCostMV', 200), SM: n('LearnCostSM', 600), UL: n('LearnCostUL', 1500) };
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