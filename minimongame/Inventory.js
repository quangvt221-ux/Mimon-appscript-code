/* =====================================================================
 *  KHO
 *  KhoNguoiChoi: A PlayerID | B InstanceID | C MinimonID | D Level | E Exp | F HP | G ATK | H DEF | I SPE | J CRIT
 *                K Move1 | L Move2 | M HoldItem | N Nickname | O Status | P NgayNhan | Q Grow | R EvoLev | S IV
 *                T RestUntil (ms, giờ máy chủ) | U RestSev (1 = nghỉ 1h / giảm 50%, 2 = nghỉ 2h / giảm 75%)
 *                V CurHP | W CurHPAt | X CurPP1 | Y CurPP2 | Z CurPPAt | AA SATK | AB SDEF
 *  Chỉ số lưu là chỉ số BASE đã cộng IV (+20% vào 2 trong 7 chỉ số); client tự nhân theo Level + Grow.
 * ===================================================================== */

function inventoryList_(pid, mons) {
  var monMap = {};
  (mons || minimonList_()).forEach(function (m) { monMap[m.id] = m; });
  var rows = playerRows_(SH.INV, pid), list = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i].v;
    if (str_(r[14], 'Live') === 'Gone') continue;
    var mon = monMap[str_(r[2])];
    if (!mon) continue;
    list.push({
      playerId: str_(r[0]),
      instanceId: str_(r[1]),
      minimonId: str_(r[2]),
      level: num_(r[3], CFG.START_LEVEL),
      exp: num_(r[4], 0),
      hp: num_(r[5], mon.hp_base),
      atk: num_(r[6], mon.atk_base),
      def: num_(r[7], mon.def_base),
      satk: num_(r[26], mon.satk_base),
      sdef: num_(r[27], mon.sdef_base),
      spe: num_(r[8], mon.spe_base),
      crit: num_(r[9], mon.crit_base),
      move1: str_(r[10], mon.move1),
      move2: str_(r[11], mon.move2),
      holdItem: str_(r[12]),
      nickname: str_(r[13], mon.ten),
      status: 'Live',
      grow: num_(r[16], mon.grow),
      evoLev: num_(r[17], mon.evoLev),
      iv: str_(r[18]),
      restUntil: num_(r[19], 0),
      restSev: num_(r[20], 1),
      curHp: (r[21] === '' || r[21] === undefined) ? null : num_(r[21], 0),
      curHpAt: num_(r[22], 0),
      curPp1: (r[23] === '' || r[23] === undefined) ? null : num_(r[23], 0),
      curPp2: (r[24] === '' || r[24] === undefined) ? null : num_(r[24], 0),
      curPpAt: num_(r[25], 0),
      learned: str_(r[28]),
      trainBuff: str_(r[29]),
      dan: str_(r[30]),
      ability: str_(r[31])
    });
  }
  return list;
}

/** Đặc tính (IV): CRIT +10 điểm, các chỉ số còn lại +20%. dir = 1 cộng, -1 gỡ (gỡ đúng bằng phần đã cộng nên đổi qua lại không lệch). */
function ivApply_(k, v, dir) {
  if (k === 'crit') return v + 10 * dir;
  return dir > 0 ? v * 1.2 : v / 1.2;
}
/** Tạo Minimon mới cho người chơi: +20% (CRIT +10 điểm) ngẫu nhiên vào 2 trong 7 chỉ số base. */
function addInstance_(pid, mon) {
  var base = { hp: mon.hp_base, atk: mon.atk_base, def: mon.def_base, satk: mon.satk_base, sdef: mon.sdef_base, spe: mon.spe_base, crit: mon.crit_base };
  var n = STAT_KEYS.length, a = Math.floor(Math.random() * n);
  var b = (a + 1 + Math.floor(Math.random() * (n - 1))) % n;
  var ivs = [STAT_KEYS[a], STAT_KEYS[b]];
  ivs.forEach(function (k) { base[k] = ivApply_(k, base[k], 1); });
  base.hp = Math.round(base.hp);
  ['atk', 'def', 'satk', 'sdef', 'spe', 'crit'].forEach(function (k) { base[k] = Math.round(base[k] * 10) / 10; });
  var iid = pid + '_' + mon.id + '_' + Utilities.getUuid().substring(0, 6);
  var abId = abRoll_(mon, '');
  sheet_(SH.INV).appendRow([pid, iid, mon.id, CFG.START_LEVEL, 0,
    base.hp, base.atk, base.def, base.spe, base.crit,
    mon.move1, mon.move2, '', mon.ten, 'Live', new Date(), mon.grow, mon.evoLev, ivs.join(','), 0, 1,
    '', '', '', '', '', base.satk, base.sdef, '', '', '', abId]);
  return { playerId: pid, instanceId: iid, minimonId: mon.id, level: CFG.START_LEVEL, exp: 0,
    hp: base.hp, atk: base.atk, def: base.def, satk: base.satk, sdef: base.sdef, spe: base.spe, crit: base.crit,
    move1: mon.move1, move2: mon.move2, holdItem: '', nickname: mon.ten, status: 'Live',
    grow: mon.grow, evoLev: mon.evoLev, iv: ivs.join(','), restUntil: 0, restSev: 1, ability: abId };
}

function resolveTeam_(raw, inv) {
  var ids = [];
  try { ids = JSON.parse(String(raw || '[]')); } catch (e) { ids = []; }
  if (!Array.isArray(ids)) ids = [];
  var live = {}, seen = {}, team = [];
  inv.forEach(function (i) { live[i.instanceId] = true; });
  ids.forEach(function (id) {
    if (live[id] && !seen[id] && team.length < CFG.TEAM_MAX) { team.push(id); seen[id] = true; }
  });
  if (!team.length) inv.slice(0, CFG.TEAM_MAX).forEach(function (i) { team.push(i.instanceId); });
  return team;
}

function writeTeam_(p, ids) {
  p.sh.getRange(p.row, 7).setValue(JSON.stringify(ids));
}

/** Chống ghi trùng: cùng một mã giao dịch (reqId) gửi lại thì trả đúng kết quả lần đầu, không trừ xu lần nữa. Gọi bên trong withLock_. */
function dedup_(pid, reqId, fn) {
  if (!reqId) return fn();
  var cache = CacheService.getScriptCache(), key = 'dd_' + pid + '_' + String(reqId).replace(/[^A-Za-z0-9_-]/g, '').substring(0, 40);
  var hit = cache.get(key);
  if (hit) { try { var old = JSON.parse(hit); old.duplicate = true; return old; } catch (e) { /* bỏ qua, chạy lại */ } }
  var res = fn();
  try { cache.put(key, JSON.stringify(res), 600); } catch (e) { /* bộ nhớ đệm đầy: chấp nhận */ }
  return res;
}

function buyMinimon(token, minimonId, reqId) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      return dedup_(pid, reqId, function () {
      var mons = minimonList_(), mon = null;
      for (var i = 0; i < mons.length; i++) if (mons[i].id === String(minimonId)) { mon = mons[i]; break; }
      if (!mon || mon.gia <= 0 || mon.doHiem === 'Creep') throw new Error('Minimon này không bán trong cửa hàng.');
      var p = getPlayer_(pid), gold = num_(p.v[3], 0), cap = invCap_(p.v[8]);
      if (inventoryList_(pid, mons).length >= cap) throw new Error('Kho đã đầy (' + cap + '/' + cap + '). Hãy thả bớt hoặc mở rộng kho.');
      if (gold < mon.gia) throw new Error('Không đủ vàng (cần ' + mon.gia + ').');
      var inst = addInstance_(pid, mon);
      setGold_(p, gold - mon.gia, 'Mua Minimon ' + mon.ten);
      var inv = inventoryList_(pid, mons);
      var team = resolveTeam_(p.v[6], inv.filter(function (x) { return x.instanceId !== inst.instanceId; }));
      if (team.length < CFG.TEAM_MAX) team.push(inst.instanceId);
      writeTeam_(p, team);
      return { success: true, message: 'Đã mua ' + mon.ten + ' (đặc tính tăng thêm: ' + inst.iv.split(',').join(' và ').toUpperCase() + ')',
        newGold: gold - mon.gia, instance: inst, team: team };
      });
    });
  });
}

/** Mở rộng kho thêm 1 hộp (16 ô). Giá 500, 750, 1000, ... (tăng 250 mỗi hộp). */
function expandInventory(token) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      var p = getPlayer_(pid), cap = invCap_(p.v[8]), gold = num_(p.v[3], 0);
      if (cap >= CFG.INV_CAP_MAX) throw new Error('Kho đã đạt sức chứa tối đa (' + CFG.INV_CAP_MAX + ').');
      var cost = boxPrice_(cap);
      if (gold < cost) throw new Error('Không đủ vàng (cần ' + cost + ').');
      var ncap = Math.min(CFG.INV_CAP_MAX, cap + CFG.INV_BOX);
      setGold_(p, gold - cost, 'Mở rộng kho');
      p.sh.getRange(p.row, 9).setValue(ncap);
      return { success: true, newGold: gold - cost, invCap: ncap, cost: cost,
        nextCost: ncap >= CFG.INV_CAP_MAX ? 0 : boxPrice_(ncap),
        message: 'Mở thêm hộp: kho ' + ncap + ' ô (-' + cost + ' xu).' };
    });
  });
}

function releaseMinimon(token, instanceId) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      hubGuard_(pid, instanceId);
      assertNotInRoom_(pid, instanceId);
      var sh = sheet_(SH.INV), last = sh.getLastRow();
      if (last < 2) throw new Error('Kho trống.');
      var data = sh.getRange(2, 1, last - 1, 3).getValues(), row = -1, mid = '';
      for (var i = 0; i < data.length; i++) {
        if (String(data[i][0]).trim().toLowerCase() === String(pid).toLowerCase() && String(data[i][1]) === String(instanceId)) {
          row = i + 2; mid = String(data[i][2]); break;
        }
      }
      if (row < 0) throw new Error('Không tìm thấy Minimon trong kho.');
      if (rpgBusy_(pid, instanceId)) throw new Error('Minimon đang trong lượt Phiêu lưu, kết thúc lượt đó trước.');
      if (str_(sh.getRange(row, 15).getValue(), 'Live') === 'Gone') throw new Error('Minimon đã được thả.');
      var mons = minimonList_(), refund = 0;
      mons.forEach(function (m) { if (m.id === mid) refund = m.gia > 0 ? Math.floor(m.gia / 2) : gachaCfg_().zeroRefund; });   // con giá 0 (chỉ có từ gacha): xu thả theo GachaZeroRefund
      var hid = str_(sh.getRange(row, 13).getValue());
      if (hid) { var mine_ = myItems_(pid); setItemCount_(pid, hid, (mine_[hid] || 0) + 1); sh.getRange(row, 13).setValue(''); }   // trả vật phẩm cầm về túi
      sh.getRange(row, 15).setValue('Gone');
      var p = getPlayer_(pid), gold = num_(p.v[3], 0) + refund;
      setGold_(p, gold, 'Thả Minimon');
      var team = resolveTeam_(p.v[6], inventoryList_(pid, mons));
      writeTeam_(p, team);
      return { success: true, refund: refund, newGold: gold, team: team };
    });
  });
}

function saveTeam(token, instanceIds) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      var ids = Array.isArray(instanceIds) ? instanceIds.map(String) : [];
      if (ids.length < 1 || ids.length > CFG.TEAM_MAX) throw new Error('Đội hình cần 1 đến ' + CFG.TEAM_MAX + ' Minimon.');
      var inv = inventoryList_(pid), live = {}, seen = {};
      inv.forEach(function (i) { live[i.instanceId] = true; });
      ids.forEach(function (id) {
        if (!live[id]) throw new Error('Có Minimon không thuộc kho của bạn.');
        if (seen[id]) throw new Error('Đội hình bị trùng Minimon.');
        seen[id] = true;
      });
      writeTeam_(getPlayer_(pid), ids);
      return { success: true, team: ids };
    });
  });
}
/**
 * Đặt / xoá biệt danh (cột N Nickname của KhoNguoiChoi) cho 1 Minimon của chính người chơi.
 *  - Không có khoảng trắng nào, tối đa NICK_MAX (10) ký tự.
 *  - Để trống = xoá biệt danh (hiển thị lại tên gốc).
 *  - Không cho bắt đầu bằng = + - @ (tránh ô sheet bị hiểu là công thức) và không chứa < > & " ' ` \
 * Biệt danh trùng tên gốc của loài được coi như "không có biệt danh".
 */
var NICK_MAX = 10;
function renameMinimon(token, iid, nick) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      var s = (nick === null || nick === undefined) ? '' : String(nick);
      if (/\s/.test(s)) throw new Error('Biệt danh không được có khoảng trắng.');
      if (Array.from(s).length > NICK_MAX) throw new Error('Biệt danh tối đa ' + NICK_MAX + ' ký tự.');
      if (/^[=+\-@]/.test(s) || /[<>&"'`\\]/.test(s)) throw new Error('Biệt danh chứa ký tự không hợp lệ.');
      var row = findInstRow_(pid, iid);
      if (row < 0) throw new Error('Không tìm thấy Minimon này.');
      sheet_(SH.INV).getRange(row, 14).setNumberFormat('@').setValue(s);
      return { success: true, nickname: s, message: s ? 'Đã đặt biệt danh "' + s + '".' : 'Đã xoá biệt danh.' };
    });
  });
}