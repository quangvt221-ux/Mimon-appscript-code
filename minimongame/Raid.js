/* =====================================================================
 *  AUTO RAID (Raid.gs) - gửi Minimon đi thám hiểm chạy ngầm, người chơi xem log, gọi về, nhận thưởng.
 *  Máy chủ KHÔNG mô phỏng realtime: chỉ lưu 1 dòng RaidRun, kết quả được tính lại từ seed (Raidengine.gs) mỗi khi xem log / nhận thưởng.
 *  Sheet RaidRun (file PlayerInfo): RaidID | PlayerID | Seed | StartAt | DurationSec | AutoPct | Squad(JSON) | RecallAt | Status(Active/Claimed) | ClaimedAt | Result(JSON)
 *  Sheet RaidDaily (file PlayerInfo): PlayerID | Day | ItemId | Qty   (trần theo ngày cho vật phẩm có DailyCap trong RaidItems)
 *  Dữ liệu cân bằng ở file data game: RaidConfig, RaidEvents, RaidItems, RaidEnemies (xem RAID_GUIDE).
 *  Config (sheet Config): RaidEnable 1 | RaidMinSec 600 | RaidSquad 3 | RaidHpMul 1 | RaidAtkMul 1 | RaidDefMul 1
 *  Sửa sheet Raid khi có raid đang chạy sẽ đổi kết quả của raid đó: chỉ chỉnh khi không còn raid chạy, rồi chạy clearGameCache().
 * ===================================================================== */
var RAID_SHEET = 'RaidRun', RAID_HEAD = ['RaidID', 'PlayerID', 'Seed', 'StartAt', 'DurationSec', 'AutoPct', 'Squad', 'RecallAt', 'Status', 'ClaimedAt', 'Result'];
var RAID_DAY = 'RaidDaily', RAID_DAY_HEAD = ['PlayerID', 'Day', 'ItemId', 'Qty'];

function raidSheet_(name, head) {
  var ss = getPS_(), sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.getRange(1, 1, 1, head.length).setValues([head]); sh.setFrozenRows(1); }
  return sh;
}
function raidData_() {
  return memo_('raidd', CACHE_TTL, function () {
    var ss = getSS_();
    function g(n) { var sh = ss.getSheetByName(n); return sh && sh.getLastRow() >= 1 ? sh.getDataRange().getValues() : []; }
    return RaidEngine.parseSheets({ config: g('RaidConfig'), events: g('RaidEvents'), items: g('RaidItems'), enemies: g('RaidEnemies') });
  });
}
function raidCfg_() {
  var m = configRaw_(), d = raidData_();
  function n(k, dv, mn) { var v = parseFloat(String(m[k] === undefined ? '' : m[k]).replace(',', '.')); return isFinite(v) && v >= mn ? v : dv; }
  return { on: n('RaidEnable', 1, 0) > 0, minSec: n('RaidMinSec', 600, 60), maxSec: d.cfg.maxDurationSec, squad: Math.max(1, Math.round(n('RaidSquad', 3, 1))), hpMul: n('RaidHpMul', 1, 0.01), atkMul: n('RaidAtkMul', 1, 0.01), defMul: n('RaidDefMul', 1, 0.01),
    intervalSec: d.cfg.eventIntervalSec, keepOnWipe: d.cfg.lootKeepOnWipe };
}
function raidRows_(pid) {
  var sh = raidSheet_(RAID_SHEET, RAID_HEAD), last = sh.getLastRow(), key = String(pid).trim().toLowerCase(), out = [];
  if (last < 2) return out;
  sh.getRange(2, 1, last - 1, RAID_HEAD.length).getValues().forEach(function (v, i) { if (String(v[1]).trim().toLowerCase() === key) out.push({ sh: sh, row: i + 2, v: v }); });
  return out;
}
function raidActive_(pid) {
  var r = raidRows_(pid).filter(function (x) { return String(x.v[8]) === 'Active'; });
  return r.length ? r[r.length - 1] : null;
}
function raidSquadOf_(r) { try { return JSON.parse(String(r.v[6] || '[]')); } catch (e) { return []; } }
/** Danh sách InstanceID đang đi raid (khóa Minimon). */
function raidIids_(pid) {
  var ss = getPS_(); if (!ss.getSheetByName(RAID_SHEET)) return [];
  var a = raidActive_(pid); return a ? raidSquadOf_(a).map(function (u) { return String(u.id); }) : [];
}
function raidLocked_(pid, iid) { return raidIids_(pid).indexOf(String(iid)) >= 0; }

function raidCompute_(r, now, forceEnd) {
  var d = raidData_(), v = r.v, startAt = num_(v[3], 0), recallAt = num_(v[7], 0);
  return RaidEngine.run(d, { seed: String(v[2]), squad: raidSquadOf_(r), durationSec: num_(v[4], 3600), autoRecallHpPct: num_(v[5], 0),
    elapsedSec: forceEnd ? 1e9 : Math.max(0, (now - startAt) / 1000), recallSec: recallAt > 0 ? Math.max(0, (recallAt - startAt) / 1000) : null });
}
function raidView_(r, now, since) {
  var res = raidCompute_(r, now), v = r.v, sq = raidSquadOf_(r), full = res.log.length, from = Math.max(0, Math.min(full, Math.floor(num_(since, 0))));
  return { id: String(v[0]), startAt: num_(v[3], 0), durationSec: num_(v[4], 0), autoPct: num_(v[5], 0), recallAt: num_(v[7], 0), serverNow: now, status: res.status, endReason: res.endReason, returnAtSec: res.returnAtSec, plannedEndSec: res.plannedEndSec,
    logTotal: full, logFrom: from, log: res.log.slice(from), lootList: res.lootList, exp: res.exp, squad: res.squad, lostOnWipe: res.lostOnWipe, stats: res.stats,
    members: sq.map(function (u) { return { id: u.id, sid: u.sid, name: u.name, level: u.level, maxHp: u.maxHp }; }), canClaim: res.status === 'ended' && String(v[8]) === 'Active' };
}

function raidInfo(token, since) {
  return run_(function () {
    var pid = auth_(token), c = raidCfg_(), a = raidActive_(pid), now = Date.now();
    return { success: true, on: c.on, cfg: c, serverNow: now, active: a ? raidView_(a, now, since) : null, probs: null };
  });
}

function raidStart(token, iids, durationSec, autoPct) {
  return run_(function () {
    var pid = auth_(token), c = raidCfg_();
    if (!c.on) throw new Error('Raid đang tắt.');
    return withLock_(function () {
      if (raidActive_(pid)) throw new Error('Bạn đang có một chuyến raid chưa nhận thưởng.');
      var ids = (Array.isArray(iids) ? iids : []).map(String).filter(function (x, i, a) { return x && a.indexOf(x) === i; });
      var mons = minimonList_(), inv = inventoryList_(pid, mons), byId = {}, now = Date.now();
      inv.forEach(function (i) { byId[i.instanceId] = i; });
      var need = Math.min(c.squad, inv.length);
      if (ids.length !== need) throw new Error('Hãy chọn đúng ' + need + ' Minimon cho chuyến raid.');
      var dur = Math.round(clamp_(num_(durationSec, c.minSec), c.minSec, c.maxSec)), pct = Math.round(clamp_(num_(autoPct, 0), 0, 90)), monMap = {};
      mons.forEach(function (m) { monMap[m.id] = m; });
      var squad = ids.map(function (id) {
        var it = byId[id]; if (!it) throw new Error('Minimon không có trong kho của bạn.');
        assertNotInRoom_(pid, id); hubGuard_(pid, id);
        var sp = monMap[it.minimonId] || {}, st = rpgScaled({ hp: it.hp, atk: it.atk, def: it.def, satk: it.satk, sdef: it.sdef, spe: it.spe, crit: it.crit, grow: it.grow }, it.level);
        if (typeof holdApply_ === 'function') { try { st = holdApply_(st, it.holdItem) || st; } catch (e0) { /* bỏ qua */ } }
        var mult = it.restUntil > now ? (it.restSev >= 2 ? 0.25 : 0.5) : 1;
        return { id: id, sid: it.minimonId, name: it.nickname || sp.ten || id, level: it.level, maxHp: Math.max(1, Math.round(st.hp * c.hpMul * mult)), atk: Math.max(1, Math.round((st.atk + st.satk) / 2 * c.atkMul * mult)), def: Math.max(0, Math.round((st.def + st.sdef) / 2 * c.defMul * mult)) };
      });
      var sh = raidSheet_(RAID_SHEET, RAID_HEAD), rid = 'R' + now.toString(36) + Math.random().toString(36).slice(2, 5);
      sh.appendRow([rid, String(pid), Utilities.getUuid(), now, dur, pct, JSON.stringify(squad), 0, 'Active', 0, '']);
      var a = raidActive_(pid);
      return { success: true, serverNow: now, active: raidView_(a, now, 0), cfg: c };
    });
  });
}

function raidLog(token, since) {
  return run_(function () {
    var pid = auth_(token), a = raidActive_(pid), now = Date.now();
    if (!a) return { success: true, active: null, serverNow: now };
    return { success: true, active: raidView_(a, now, since), serverNow: now };
  });
}

function raidRecall(token) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      var a = raidActive_(pid), now = Date.now();
      if (!a) throw new Error('Không có chuyến raid nào đang chạy.');
      var before = raidView_(a, now, 0);
      if (before.status === 'running' && !num_(a.v[7], 0)) { a.sh.getRange(a.row, 8).setValue(now); a.v[7] = now; }
      return { success: true, serverNow: now, active: raidView_(a, now, 0) };
    });
  });
}

function raidDayKey_() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Ho_Chi_Minh', 'yyyyMMdd'); }
/** Trần theo ngày của từng vật phẩm (cột DailyCap trong RaidItems, lấy giá trị > 0 đầu tiên của ItemId đó). */
function raidCaps_() {
  var d = raidData_(), caps = {};
  Object.keys(d.items).forEach(function (p) { d.items[p].forEach(function (it) { if (it.cap > 0 && caps[it.id] === undefined) caps[it.id] = it.cap; }); });
  return caps;
}

function raidClaim(token) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      var a = raidActive_(pid), now = Date.now();
      if (!a) throw new Error('Không có chuyến raid nào để nhận.');
      var res = raidCompute_(a, now);
      if (res.status !== 'ended') throw new Error('Chuyến raid chưa kết thúc. Hãy bấm Gọi về hoặc chờ hết giờ.');
      var sq = raidSquadOf_(a), caps = raidCaps_(), day = raidDayKey_(), used = {};
      var dsh = raidSheet_(RAID_DAY, RAID_DAY_HEAD), dl = dsh.getLastRow(), key = String(pid).trim().toLowerCase(), dvals = dl >= 2 ? dsh.getRange(2, 1, dl - 1, 4).getValues() : [];
      dvals.forEach(function (r, i) { if (String(r[0]).trim().toLowerCase() === key && String(r[1]) === day) used[String(r[2])] = { row: i + 2, qty: num_(r[3], 0) }; });
      var gold = 0, drops = [], items = [], dayWrites = [];
      res.lootList.forEach(function (l) {
        if (l.id === 'GOLD') { gold += l.qty; return; }
        var q = l.qty, capped = false;
        if (caps[l.id] !== undefined) { var u = used[l.id] ? used[l.id].qty : 0, room = Math.max(0, caps[l.id] - u); if (q > room) { q = room; capped = true; } if (q > 0) dayWrites.push({ id: l.id, add: q }); }
        if (q > 0) for (var k = 0; k < Math.min(q, 500); k++) drops.push({ id: l.id, ten: l.name });
        items.push({ id: l.id, name: l.name, qty: q, lost: l.qty - q, capped: capped });
      });
      dayWrites.forEach(function (w) {
        if (used[w.id]) { dsh.getRange(used[w.id].row, 4).setValue(used[w.id].qty + w.add); used[w.id].qty += w.add; }
        else { dsh.appendRow([String(pid), day, w.id, w.add]); used[w.id] = { row: dsh.getLastRow(), qty: w.add }; }
      });
      var each = Math.floor(res.exp / Math.max(1, sq.length)), xpBy = {}, inv = sheet_(SH.INV), alive = {};
      res.squad.forEach(function (u) { alive[u.id] = u.alive; });
      sq.forEach(function (u) {
        if (findInstRow_(pid, u.id) < 0) return;
        xpBy[u.id] = each;
        var died = !alive[u.id], row = findInstRow_(pid, u.id), cur = inv.getRange(row, 20, 1, 2).getValues()[0], cand = now + (died ? CFG.REST2 : CFG.REST1);
        if (num_(cur[0], 0) < cand) inv.getRange(row, 20, 1, 2).setValues([[cand, died ? 2 : 1]]);
      });
      var ap = hubApply_(pid, { gold: gold, xp: xpBy, drops: drops, src: 'Thưởng Raid' });
      a.sh.getRange(a.row, 9, 1, 3).setValues([['Claimed', now, JSON.stringify({ reason: res.endReason, gold: gold, exp: res.exp, items: items.length })]]);
      return { success: true, serverNow: now, reason: res.endReason, lostOnWipe: res.lostOnWipe, gold: gold, exp: res.exp, expEach: each, items: items, units: ap.units, newGold: ap.gold, candy: ap.candy, xpRem: ap.xpRem, xpCharge: ap.xpCharge,
        candyId: ap.candyId, myItems: ap.myItems, squad: res.squad, stats: res.stats };
    });
  });
}