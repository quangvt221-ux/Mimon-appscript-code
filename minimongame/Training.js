/* =====================================================================
 *  HUẤN LUYỆN: dạy Minimon các Move trong Move Pool (xem movePoolMap_ trong Code.gs)
 *  - Mỗi Minimon có 2 ô chiêu (Move1, Move2). Học chiêu = đặt chiêu vào 1 trong 2 ô, thay chiêu đang có.
 *  - Chiêu được học: Movesheet ghi x (không khóa cấp) hoặc số nguyên dương (chỉ đủ điều kiện từ cấp đó). Số không tự học chiêu.
 *    Nếu không có Movesheet, tương thích sheet Move Pool cũ và LvR trong Move.
 *  - Chiêu cơ bản của loài và của các bản tiến hóa trước: luôn đặt lại được, miễn phí.
 *  - Chiêu trong Pool: trả xu MỘT LẦN cho mỗi Minimon (lưu ở cột Learned), sau đó đổi qua lại miễn phí.
 *  - x: giá cố định theo mã chiêu trong Config (LearnCostMV/SM/UL; mã khác mặc định MV).
 *  - Số nguyên dương trong Movesheet: giá = level mở khóa × Config.Movecostperlevel.
 *  KhoNguoiChoi: AC (cột 29) Learned = danh sách Move ID đã học, cách nhau dấu phẩy.
 * ===================================================================== */

var LEARN_COL = 29;

function learnCosts_() {
  function n(k, d) { var v = parseFloat(String(configGet_(k)).replace(',', '.')); return isFinite(v) && v >= 0 ? Math.round(v) : d; }
  return { MV: n('LearnCostMV', 200), SM: n('LearnCostSM', 600), UL: n('LearnCostUL', 1500), perLevel: n('Movecostperlevel', 0) };
}
function learnCostOf_(moveId, costs) {
  var p = String(moveId).substr(0, 2).toUpperCase();
  return costs[p] !== undefined ? costs[p] : costs.MV;
}
/** Numeric Learn RequiredLevel gates use level × Movecostperlevel; x and legacy pools keep fixed prices. */
function learnCostForMove_(moveId, needLevel, hasMovesheet, costs) {
  if (hasMovesheet && needLevel > 0) {
    var rate = Number(costs && costs.perLevel);
    if (!(isFinite(rate) && rate > 0)) throw new Error('Chưa cấu hình Movecostperlevel trong sheet Config.');
    return Math.round(needLevel * rate);
  }
  return learnCostOf_(moveId, costs);
}
function learnedSet_(raw) {
  var o = {};
  String(raw == null ? '' : raw).split(/[,;\s]+/).forEach(function (m) { if (m) o[m] = true; });
  return o;
}
/** Chiêu cơ bản của loài và của mọi bản tiến hóa trước (đi ngược sheet Evolution). */
function freeMoves_(sid, monMap) {
  var out = {}, cur = sid, guard = 0, evo = evoTable_();
  while (cur && guard++ < 10) {
    var m = monMap[cur];
    if (m) { if (m.move1) out[m.move1] = true; if (m.move2) out[m.move2] = true; }
    var par = evo.filter(function (e) { return e.to === cur; })[0];
    cur = par ? par.from : '';
  }
  return out;
}

/** slot = 1 hoặc 2. Trả instance mới, số xu còn lại. */
function learnMove(token, instanceId, moveId, slot) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      moveId = str_(moveId); slot = Math.floor(Number(slot));
      if (slot !== 1 && slot !== 2) throw new Error('Ô chiêu không hợp lệ.');
      var row = findInstRow_(pid, instanceId);
      if (row < 0) throw new Error('Không tìm thấy Minimon trong kho.');
      var sh = sheet_(SH.INV), v = sh.getRange(row, 1, 1, LEARN_COL).getValues()[0];
      if (str_(v[14], 'Live') !== 'Live') throw new Error('Minimon này không còn trong kho.');
      if (rpgBusy_(pid, instanceId)) throw new Error('Minimon đang trong lượt Phiêu lưu, kết thúc lượt đó trước.');
      assertNotInRoom_(pid, instanceId);
      if (hubPendingFor_(pid, instanceId)) throw new Error('Minimon còn thưởng chờ nhận ở Trung tâm vận chuyển. Hãy nhận thưởng trước.');
      var mons = minimonList_(), monMap = {};
      mons.forEach(function (m) { monMap[m.id] = m; });
      var sid = str_(v[2]), sp = monMap[sid];
      if (!sp) throw new Error('Không tìm thấy loài Minimon.');
      var mv = moveList_().filter(function (m) { return m.id === moveId; })[0];
      if (!mv) throw new Error('Chiêu "' + moveId + '" không có trong sheet Move.');
      var cur1 = str_(v[10], sp.move1), cur2 = str_(v[11], sp.move2);
      if (moveId === cur1 || moveId === cur2) throw new Error('Minimon đang dùng chiêu này rồi.');
      var lv = num_(v[3], CFG.START_LEVEL), free = freeMoves_(sid, monMap), learned = learnedSet_(v[LEARN_COL - 1]);
      var pool = (movePoolMap_()[sid] || []), inPool = pool.indexOf(moveId) >= 0;
      if (!free[moveId] && !learned[moveId] && !inPool) throw new Error(sp.ten + ' không thể học ' + mv.ten + '.');
      var learnset = moveLearnsetMap_();
      var needLv = learnset.hasMovesheet
        ? num_((learnset.levels[sid] || {})[moveId], 0)
        : num_(mv.lvr, 0);
      if (!free[moveId] && !learned[moveId] && lv < needLv) throw new Error('Cần đạt Lv' + needLv + ' để học ' + mv.ten + ' (đang Lv' + lv + ').');
      var cost = 0, gold = null;
      if (!free[moveId] && !learned[moveId]) {
        cost = learnCostForMove_(moveId, needLv, learnset.hasMovesheet, learnCosts_());
        var p = getPlayer_(pid), have = num_(p.v[3], 0);
        if (have < cost) throw new Error('Không đủ xu: cần ' + cost + ', đang có ' + have + '.');
        gold = have - cost;
        setGold_(p, gold, 'Học chiêu');
        learned[moveId] = true;
        sh.getRange(row, LEARN_COL).setValue(Object.keys(learned).join(','));
      }
      sh.getRange(row, 10 + slot).setValue(moveId);
      sh.getRange(row, 24, 1, 3).clearContent();   // PP Phiêu lưu của chiêu làm lại từ đầy
      var inst = inventoryList_(pid, mons).filter(function (x) { return x.instanceId === String(instanceId); })[0];
      return { success: true, instance: inst, gold: gold, cost: cost, message: sp.ten + ' đã học ' + mv.ten + (cost ? ' (-' + cost + ' xu)' : ' (miễn phí)') + '.' };
    });
  });
}

/* =====================================================================
 *  ĐỔI ĐẶC TÍNH (IV): chọn lại NGẪU NHIÊN 2 chỉ số được tăng thêm (CRIT +10 điểm, chỉ số khác +20%).
 *  - Huấn luyện (trả xu, Config IvChangeCost): 100% ngẫu nhiên, 2 trong 7 chỉ số, có thể trùng cặp cũ.
 *  - Item Train_IV (kind iv): ngẫu nhiên nhưng CHẮC CHẮN ra 2 chỉ số khác cả 2 chỉ số hiện tại.
 *  Gỡ đúng phần đã cộng của cặp cũ (÷1.2, CRIT -10) rồi cộng cho cặp mới (x1.2, CRIT +10),
 *  nên chỉ số luôn khớp với đặc tính đang có, không bị lệch dù đổi bao nhiêu lần. Điểm thưởng lên cấp nằm trong chỉ số lưu nên tính theo cùng quy tắc.
 *  Cột lưu (1-based) trong KhoNguoiChoi: HP 6, ATK 7, DEF 8, SPE 9, CRIT 10, SATK 27, SDEF 28, IV 19.
 * ===================================================================== */
var IV_COLS = { hp: 6, atk: 7, def: 8, spe: 9, crit: 10, satk: 27, sdef: 28 };

/** Chọn cặp mới. forceNew = true: cả 2 chỉ số phải khác cặp cũ (chọn trong 5 chỉ số còn lại). */
function ivPick_(oldIv, forceNew) {
  var pool = STAT_KEYS.filter(function (k) { return !forceNew || oldIv.indexOf(k) < 0; }), out = [];
  while (out.length < 2 && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  return out;
}
/** Ghi chỉ số mới + cột IV. v = hàng đã đọc (>= 28 cột). */
function ivSwap_(sh, row, v, oldIv, pair) {
  var cv = {};
  STAT_KEYS.forEach(function (k) { var x = v[IV_COLS[k] - 1]; if ((k === 'satk' || k === 'sdef') && (x === '' || x == null)) x = v[k === 'satk' ? 6 : 7]; cv[k] = num_(x, 0); });
  // Đan dược cộng phẳng vào chỉ số: tách ra trước khi gỡ/cộng IV (IV nhân 1,2 nên nếu không tách thì đan bị nhân lây), xong cộng lại
  danEnsureCol_(sh);
  var mon = minimonList_().filter(function (m) { return m.id === str_(v[2]); })[0], dan = danParse_(sh.getRange(row, DAN_COL).getValue());
  var db = mon ? danBonus_(dan, mon, danCfg_()) : {};
  STAT_KEYS.forEach(function (k) { cv[k] -= (db[k] || 0); });
  oldIv.forEach(function (k) { cv[k] = ivApply_(k, cv[k], -1); });
  pair.forEach(function (k) { cv[k] = ivApply_(k, cv[k], 1); });
  STAT_KEYS.forEach(function (k) { cv[k] += (db[k] || 0); });
  STAT_KEYS.forEach(function (k) { sh.getRange(row, IV_COLS[k]).setValue(Math.round(cv[k] * 1e6) / 1e6); });
  sh.getRange(row, 19).setValue(pair.join(','));
}

function changeIv(token, instanceId) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      var row = findInstRow_(pid, instanceId);
      if (row < 0) throw new Error('Không tìm thấy Minimon trong kho.');
      var sh = sheet_(SH.INV), v = sh.getRange(row, 1, 1, 28).getValues()[0];
      if (str_(v[14], 'Live') !== 'Live') throw new Error('Minimon này không còn trong kho.');
      if (rpgBusy_(pid, instanceId)) throw new Error('Minimon đang trong lượt Phiêu lưu, kết thúc lượt đó trước.');
      assertNotInRoom_(pid, instanceId);
      if (hubPendingFor_(pid, instanceId)) throw new Error('Minimon còn thưởng chờ nhận ở Trung tâm vận chuyển. Hãy nhận thưởng trước.');
      var oldIv = str_(v[18]).split(',').filter(function (x) { return x; });
      if (oldIv.length !== 2) throw new Error('Minimon này chưa có đặc tính để đổi.');
      var cost = Math.max(0, Math.round(num_(configGet_('IvChangeCost'), 500)));
      var p = getPlayer_(pid), have = num_(p.v[3], 0);
      if (have < cost) throw new Error('Không đủ xu: cần ' + cost + ', đang có ' + have + '.');
      var pair = ivPick_(oldIv, false);
      ivSwap_(sh, row, v, oldIv, pair);
      var gold = have - cost;
      if (cost) setGold_(p, gold, 'Đổi đặc tính');
      var inst = inventoryList_(pid, minimonList_()).filter(function (x) { return x.instanceId === String(instanceId); })[0];
      var same = pair.every(function (k) { return oldIv.indexOf(k) >= 0; });
      return { success: true, instance: inst, gold: gold, cost: cost, iv: pair, oldIv: oldIv,
        message: 'Đặc tính mới: ' + pair.join(' + ').toUpperCase() + (same ? ' (trùng cặp cũ)' : '') + (cost ? ' (-' + cost + ' xu)' : '') + '.' };
    });
  });
}