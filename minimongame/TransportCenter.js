/* =====================================================================
 *  TRUNG TÂM VẬN CHUYỂN (TransportCenter.gs)
 *  Mỗi chế độ (Đấu trường, Tháp thủ, Chiến thuật) khi kết thúc chỉ TÍNH kết quả rồi ghi 1 dòng log vào sheet "TrungTam".
 *  Người chơi vào tab Trung tâm để NHẬN: lúc đó mới cộng xu, XP chung (kẹo lên cấp), XP riêng từng Minimon (tự lên cấp), vật phẩm.
 *  - Công tắc: Config "HubEnable" = 0 -> các chế độ trả thưởng ngay như trước (không dùng Trung tâm).
 *  - Chống nhận đôi: dòng log chuyển Pending -> Claimed trước khi cộng thưởng; nhận lại không có gì để nhận.
 * ===================================================================== */
var HUB_SHEET = 'TrungTam';
var HUB_HEAD = ['LogID', 'PlayerID', 'Mode', 'RunKey', 'CreatedAt', 'Status', 'Title', 'Data', 'ClaimedAt'];
var HUB_KEEP_CLAIMED = 20;       // số dòng đã nhận gần nhất gửi về lịch sử
var HUB_PRUNE_ROWS = 1500;       // bảng lớn hơn mức này thì dọn các dòng đã nhận quá HUB_PRUNE_DAYS ngày
var HUB_PRUNE_DAYS = 3;

/** Các dòng log của người chơi. LogID nằm ở cột A nên không dùng playerRows_ (lọc theo cột A); lọc theo cột B (PlayerID). */
function hubRows_(pid) {
  var sh = hubSheet_(), last = sh.getLastRow(), key = String(pid).trim().toLowerCase(), out = [];
  if (last < 2) return out;
  sh.getRange(2, 1, last - 1, HUB_HEAD.length).getValues().forEach(function (v, i) { if (String(v[1]).trim().toLowerCase() === key) out.push({ row: i + 2, v: v }); });
  return out;
}
function hubOn_() {
  var v = String(configRaw_()['HubEnable'] === undefined ? '1' : configRaw_()['HubEnable']).trim().toLowerCase();
  return !(v === '0' || v === 'false' || v === 'off' || v === 'no' || v === 'tat' || v === 'tắt');
}
function hubSheet_() {
  var ss = getPS_(), sh = ss.getSheetByName(HUB_SHEET);      // TrungTam nằm ở file PlayerInfo
  if (!sh) {
    sh = ss.insertSheet(HUB_SHEET);
    sh.getRange(1, 1, 1, HUB_HEAD.length).setValues([HUB_HEAD]);
    sh.setFrozenRows(1);
  }
  shMemo_[HUB_SHEET] = sh;
  return sh;
}

/** Ghi 1 dòng log (chưa cộng thưởng). bundle = { gold, xp: {iid: số XP}, drops: [{id, ten}] }, view = dữ liệu hiển thị cho người chơi. Trả về LogID. */
function hubLog_(pid, mode, runKey, title, bundle, view) {
  var sh = hubSheet_(), id = 'H' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  sh.appendRow([id, String(pid), mode, String(runKey || ''), Date.now(), 'Pending', title || mode, JSON.stringify({ b: bundle, v: view }), '']);
  return id;
}

/** Cộng thưởng thật vào sheet: xu, XP riêng từng Minimon, XP chung -> kẹo lên cấp, vật phẩm rơi. Dùng cho nhận thưởng (và cho chế độ không bật Trung tâm). */
function hubApply_(pid, b) {
  var p = getPlayer_(pid), gold = num_(p.v[3], 0) + Math.max(0, Math.round(num_(b.gold, 0))), units = [], xpTotal = 0, xpBy = b.xp || {};
  Object.keys(xpBy).forEach(function (iid) {
    var xa = awardXp_(pid, iid, xpBy[iid]);
    if (xa) { xpTotal += xa.xp; units.push({ iid: iid, xpGain: xa.xp, level: xa.level, exp: xa.exp, from: xa.from, levelsGained: xa.gained, gains: xa.gains, stats: xa.stats }); }
  });
  var charge = xpCharge_(), pool = Math.max(0, num_(p.v[9], 0)) + xpTotal, candy = Math.floor(pool / charge), rem = pool - candy * charge;
  if (b.gold) setGold_(p, gold, b.src || 'Nhận thưởng');
  p.sh.getRange(p.row, 10).setValue(rem);
  var mine = myItems_(pid), dirty = {};
  if (candy > 0) { mine[CFG.LEVELUP_ITEM] = (mine[CFG.LEVELUP_ITEM] || 0) + candy; dirty[CFG.LEVELUP_ITEM] = 1; }
  (b.drops || []).forEach(function (d) { if (d && d.id) { mine[d.id] = (mine[d.id] || 0) + 1; dirty[d.id] = 1; } });
  Object.keys(dirty).forEach(function (k) { setItemCount_(pid, k, mine[k]); });
  return { gold: gold, goldAdded: Math.round(num_(b.gold, 0)), units: units, xpTotal: xpTotal, candy: candy, xpRem: rem, xpCharge: charge, candyId: CFG.LEVELUP_ITEM, drops: b.drops || [], myItems: mine };
}

function hubRowView_(r) {
  var d = {}; try { d = JSON.parse(String(r.v[7] || '{}')); } catch (e) { d = {}; }
  return { id: String(r.v[0]), mode: String(r.v[2]), at: num_(r.v[4], 0), status: String(r.v[5]), title: String(r.v[6]), claimedAt: num_(r.v[8], 0), view: d.v || null, gold: d.b ? num_(d.b.gold, 0) : 0 };
}

/** Danh sách của người chơi: mọi dòng đang chờ nhận + vài dòng đã nhận gần nhất. */
function hubList(token) {
  return run_(function () {
    var pid = auth_(token); hubSheet_();
    var rows = hubRows_(pid).map(hubRowView_), pend = rows.filter(function (x) { return x.status === 'Pending'; }), done = rows.filter(function (x) { return x.status !== 'Pending'; });
    pend.sort(function (a, b) { return b.at - a.at; }); done.sort(function (a, b) { return b.claimedAt - a.claimedAt; });
    return { success: true, pending: pend.length, items: pend.concat(done.slice(0, HUB_KEEP_CLAIMED)), enabled: hubOn_(), serverNow: Date.now() };
  });
}

/** Nhận thưởng: ids = mảng LogID, hoặc bỏ trống/'all' để nhận tất cả. Gộp mọi dòng thành 1 lần cộng thưởng. */
function hubClaim(token, ids) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      hubSheet_();
      var all = !Array.isArray(ids), rows = hubRows_(pid), pick = [], want = {};
      if (!all) ids.forEach(function (i) { want[String(i)] = 1; });
      rows.forEach(function (r) { if (String(r.v[5]) === 'Pending' && (all || want[String(r.v[0])])) pick.push(r); });
      if (!pick.length) return { success: true, claimed: 0, ids: [], serverNow: Date.now() };
      var merged = { gold: 0, xp: {}, drops: [] }, now = Date.now(), sh = sheet_(HUB_SHEET);
      pick.forEach(function (r) {
        var d = {}; try { d = JSON.parse(String(r.v[7] || '{}')); } catch (e) { d = {}; }
        var b = d.b || {}; merged.gold += num_(b.gold, 0);
        Object.keys(b.xp || {}).forEach(function (k) { merged.xp[k] = (merged.xp[k] || 0) + num_(b.xp[k], 0); });
        (b.drops || []).forEach(function (x) { merged.drops.push(x); });
      });
      pick.forEach(function (r) { sh.getRange(r.row, 6).setValue('Claimed'); sh.getRange(r.row, 9).setValue(now); });     // đánh dấu trước, cộng sau: không bao giờ nhận đôi
      var ap;
      merged.src = 'Thu thập thưởng Trung tâm';
      try { ap = hubApply_(pid, merged); }
      catch (e) { pick.forEach(function (r) { try { sh.getRange(r.row, 6).setValue('Pending'); sh.getRange(r.row, 9).setValue(''); } catch (x) { /* bỏ qua */ } }); throw e; }
      if (sh.getLastRow() > HUB_PRUNE_ROWS) { try { hubPrune_(sh); } catch (e2) { /* dọn không thành cũng không sao */ } }
      return { success: true, claimed: pick.length, ids: pick.map(function (r) { return String(r.v[0]); }), result: ap, newGold: ap.gold, myItems: ap.myItems, serverNow: Date.now() };
    });
  });
}

/** Xoá các dòng đã nhận quá HUB_PRUNE_DAYS ngày (từ dưới lên, theo từng khối liền nhau) để bảng không phình mãi. */
function hubPrune_(sh) {
  var last = sh.getLastRow(); if (last < 2) return;
  var v = sh.getRange(2, 1, last - 1, 9).getValues(), lim = Date.now() - HUB_PRUNE_DAYS * 86400000, del = [];
  for (var i = 0; i < v.length; i++) if (String(v[i][5]) === 'Claimed' && num_(v[i][8], 0) < lim) del.push(i + 2);
  var end = del.length - 1;
  while (end >= 0) { var s = end; while (s > 0 && del[s - 1] === del[s] - 1) s--; sh.deleteRows(del[s], end - s + 1); end = s - 1; }
}

/** Minimon có thưởng chờ nhận ở Trung tâm không? */
function hubPendingIids_(pid) {
  if (!getPS_().getSheetByName(HUB_SHEET)) return [];
  var out = [], seen = {};
  hubRows_(pid).forEach(function (r) {
    if (String(r.v[5]) !== 'Pending') return;
    var d = {}; try { d = JSON.parse(String(r.v[7] || '{}')); } catch (e) { d = {}; }
    Object.keys((d.b && d.b.xp) || {}).forEach(function (iid) {
      iid = String(iid); if (iid && !seen[iid]) { seen[iid] = true; out.push(iid); }
    });
    (((d.v || {}).units) || []).forEach(function (u) {
      var iid = u && String(u.iid || ''); if (iid && !seen[iid]) { seen[iid] = true; out.push(iid); }
    });
  });
  return out;
}
/** Minimon có thưởng chờ nhận ở Trung tâm không? */
function hubPendingFor_(pid, iid) {
  if (!iid) return false;
  return hubPendingIids_(pid).indexOf(String(iid)) >= 0;
}
/** Minimon còn thưởng XP chờ nhận ở Trung tâm, hoặc đang ở pool Global Champion, thì chưa được thả / tiến hoá / dùng kẹo, thuốc. */
function hubGuard_(pid, iid) {
  if (hubPendingFor_(pid, iid)) throw new Error('Minimon này còn thưởng chờ nhận ở Trung tâm vận chuyển. Hãy vào tab Trung tâm bấm Nhận trước.');
  if (typeof gcLocked_ === 'function' && gcLocked_(pid, iid)) throw new Error('Minimon này đang ở trong pool Global Champion. Hãy gỡ khỏi pool trước.');
  if (typeof raidLocked_ === 'function' && raidLocked_(pid, iid)) throw new Error('Minimon này đang đi Raid. Hãy gọi về và nhận thưởng trước.');
}