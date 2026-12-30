/* =====================================================================
 *  DUNGEON (Dungeon.gs) - roguelike lưới theo lượt. Luật chạy ở client (js_dungeon.html); máy chủ chỉ:
 *   - dungeonStart: kiểm tra Minimon, chụp chỉ số (snapshot) + seed, ghi 1 dòng DungeonRun (Active)
 *   - dungeonFinish: nhận (tầng, số quái hạ) rồi TỰ TÍNH xu thưởng, có giới hạn hợp lý theo thời gian chơi và trần theo ngày
 *  Sheet DungeonRun (file PlayerInfo): RunID | PlayerID | Iid | StartAt | Seed | Status(Active/Done/Dead/Quit/Abandoned) | EndAt | Floor | Kills | Coins | Snapshot(JSON)
 *  Config (sheet Config, tất cả tùy chọn):
 *    DungeonEnable 1 | DungeonCoinFloor 20 (xu mỗi tầng đã vượt, tăng 8%/tầng) | DungeonCoinKill 2 | xu rương cộng vào thưởng | DungeonDeathKeep 0.5 (chết giữ 50%, rút lui giữ 100%)
 *    DungeonMinFloorSec 12 | DungeonDayCap 6000 (vàng tối đa/ngày) | DungeonDailyRunLimit 10 | DungeonDailyMinimonLimit 1 | DungeonMaxFloor 60
 *    DungeonEnemyLvBase 5 (quái tầng 1 mạnh cỡ level này) | DungeonEnemyLvStep 2 (mỗi tầng thêm bấy nhiêu level, tối đa 50)
 *  Các giới hạn ngày được đọc từ sheet Config.
 *  Lưu ý: vì luật chạy ở client nên máy chủ chỉ chặn được số liệu phi lý, không phát lại được ván chơi.
 * ===================================================================== */
var DG_SHEET = 'DungeonRun', DG_HEAD = ['RunID', 'PlayerID', 'Iid', 'StartAt', 'Seed', 'Status', 'EndAt', 'Floor', 'Kills', 'Coins', 'Snapshot'];

function dgSheet_() {
  var ss = getPS_(), sh = ss.getSheetByName(DG_SHEET);
  if (!sh) { sh = ss.insertSheet(DG_SHEET); sh.getRange(1, 1, 1, DG_HEAD.length).setValues([DG_HEAD]); sh.setFrozenRows(1); }
  return sh;
}
function dgCfg_() {
  var m = configRaw_();
  function n(k, dv, mn) { var v = parseFloat(String(m[k] === undefined ? '' : m[k]).replace(',', '.')); return isFinite(v) && v >= mn ? v : dv; }
  return { on: n('DungeonEnable', 1, 0) > 0, coinFloor: n('DungeonCoinFloor', 20, 0), coinKill: n('DungeonCoinKill', 2, 0), deathKeep: Math.min(1, n('DungeonDeathKeep', 0.5, 0)),
    minFloorSec: n('DungeonMinFloorSec', 12, 1), dayCap: n('DungeonDayCap', 6000, 0), maxFloor: Math.round(n('DungeonMaxFloor', 60, 1)),
    dailyRunLimit: Math.floor(n('DungeonDailyRunLimit', 10, 1)), dailyMinimonLimit: Math.floor(n('DungeonDailyMinimonLimit', 1, 1)),
    enemyLvBase: n('DungeonEnemyLvBase', 5, 1), enemyLvStep: n('DungeonEnemyLvStep', 2, 0) };
}
function dgRows_(pid) {
  var sh = dgSheet_(), last = sh.getLastRow(), key = String(pid).trim().toLowerCase(), out = [];
  if (last < 2) return out;
  sh.getRange(2, 1, last - 1, DG_HEAD.length).getValues().forEach(function (v, i) { if (String(v[1]).trim().toLowerCase() === key) out.push({ sh: sh, row: i + 2, v: v }); });
  return out;
}
function dgDay_(ms) { return Utilities.formatDate(new Date(ms), Session.getScriptTimeZone() || 'Asia/Ho_Chi_Minh', 'yyyyMMdd'); }
function dgSummary_(pid, c) {
  var rows = dgRows_(pid), best = 0, today = 0, todayRuns = 0, perMon = {}, used = [], active = '', dk = dgDay_(Date.now());
  rows.forEach(function (r) {
    var f = num_(r.v[7], 0), startAt = num_(r.v[3], 0), endAt = num_(r.v[6], 0);
    if (f > best) best = f;
    if (String(r.v[5]) === 'Active') active = String(r.v[0]);
    if (startAt > 0 && dgDay_(startAt) === dk) { var iid = String(r.v[2]); todayRuns++; perMon[iid] = (perMon[iid] || 0) + 1; }
    if (endAt > 0 && dgDay_(endAt) === dk) today += num_(r.v[9], 0);
  });
  Object.keys(perMon).forEach(function (iid) { if (perMon[iid] >= c.dailyMinimonLimit) used.push(iid); });
  return { best: best, todayCoins: today, dayCap: c.dayCap, todayRuns: todayRuns, dailyRunLimit: c.dailyRunLimit, dailyMinimonLimit: c.dailyMinimonLimit, usedIids: used, activeRunId: active };
}
/** Xu thưởng thô theo tầng đã vượt + số quái (chưa nhân hệ số kết thúc). */
function dgCoins_(c, cleared, kills) {
  var t = 0, f;
  for (f = 1; f <= cleared; f++) t += c.coinFloor * (1 + 0.08 * (f - 1));
  return Math.round(t + kills * c.coinKill);
}

function dungeonInfo(token) {
  return run_(function () {
    var pid = auth_(token), c = dgCfg_(), s = dgSummary_(pid, c);
    return { success: true, on: c.on, cfg: c, best: s.best, todayCoins: s.todayCoins, dayCap: c.dayCap, todayRuns: s.todayRuns, dailyRunLimit: c.dailyRunLimit, usedIids: s.usedIids, activeRunId: s.activeRunId, serverNow: Date.now() };
  });
}

function dungeonStart(token, iid) {
  return run_(function () {
    var pid = auth_(token), c = dgCfg_();
    if (!c.on) throw new Error('Dungeon đang tắt.');
    return withLock_(function () {
      var id = String(iid || ''), mons = minimonList_(), inv = inventoryList_(pid, mons), it = null, now = Date.now(), monMap = {};
      var daily = dgSummary_(pid, c);
      if (daily.todayRuns >= c.dailyRunLimit) throw new Error('Bạn đã dùng hết ' + c.dailyRunLimit + ' lượt Dungeon hôm nay.');
      if (daily.usedIids.indexOf(id) >= 0) throw new Error('Minimon này đã tham gia Dungeon hôm nay.');
      inv.forEach(function (i) { if (i.instanceId === id) it = i; });
      if (!it) throw new Error('Minimon không có trong kho của bạn.');
      if (typeof rpgBusy_ === 'function' && rpgBusy_(pid, id)) throw new Error('Minimon này đang trong lượt Phiêu lưu.');
      assertNotInRoom_(pid, id); hubGuard_(pid, id);
      if (typeof raidLocked_ === 'function' && raidLocked_(pid, id)) throw new Error('Minimon này đang đi Raid.');
      mons.forEach(function (m) { monMap[m.id] = m; });
      // đóng các ván cũ chưa kết thúc (không thưởng)
      dgRows_(pid).forEach(function (r) { if (String(r.v[5]) === 'Active') { r.sh.getRange(r.row, 6).setValue('Abandoned'); r.sh.getRange(r.row, 7).setValue(now); } });
      var sp = monMap[it.minimonId] || {}, st = rpgScaled({ hp: it.hp, atk: it.atk, def: it.def, satk: it.satk, sdef: it.sdef, spe: it.spe, crit: it.crit, grow: it.grow }, it.level);
      if (typeof holdApply_ === 'function') { try { st = holdApply_(st, it.holdItem) || st; } catch (e0) { /* bỏ qua */ } }
      st = abApplyStats_(st, it, 'dungeon');
      var mult = it.restUntil > now ? (it.restSev >= 2 ? 0.25 : 0.5) : 1;
      var unit = { iid: id, sid: it.minimonId, name: it.nickname || sp.ten || id, level: it.level, he: sp.he || '', he2: sp.he2 || '',
        hp: Math.max(1, Math.round(st.hp * mult)), atk: Math.max(1, Math.round(st.atk * mult)), satk: Math.max(1, Math.round(st.satk * mult)),
        def: Math.max(0, Math.round(st.def * mult)), sdef: Math.max(0, Math.round(st.sdef * mult)), spe: Math.max(1, Math.round(st.spe)), crit: num_(st.crit, 5),
        moves: [it.move1, it.move2].filter(function (m) { return !!m; }) };
      var rid = 'D' + now.toString(36) + Math.random().toString(36).slice(2, 5), seed = Utilities.getUuid();
      dgSheet_().appendRow([rid, String(pid), id, now, seed, 'Active', 0, 0, 0, 0, JSON.stringify(unit)]);
      var s = dgSummary_(pid, c);
      return { success: true, runId: rid, seed: seed, unit: unit, cfg: c, best: s.best, todayCoins: s.todayCoins, todayRuns: s.todayRuns, dailyRunLimit: c.dailyRunLimit, usedIids: s.usedIids, serverNow: now };
    });
  });
}

/** Trần xu rương hợp lệ: mỗi tầng 2 rương, mỗi rương tối đa 17 + 4*tầng (khớp js_dungeon). */
function dgChestMax_(floor) {
  var t = 0, f;
  for (f = 1; f <= floor; f++) t += 2 * (17 + 4 * f);
  return t;
}

/** reason: 'dead' (gục ngã, giữ DungeonDeathKeep) | 'quit' (rút lui, giữ 100%). floor = tầng đang đứng khi kết thúc; kills = số quái đã hạ. */
function dungeonFinish(token, runId, floor, kills, reason, chest) {
  return run_(function () {
    var pid = auth_(token), c = dgCfg_();
    return withLock_(function () {
      var a = dgRows_(pid).filter(function (r) { return String(r.v[0]) === String(runId) && String(r.v[5]) === 'Active'; })[0];
      if (!a) throw new Error('Ván Dungeon này đã kết thúc hoặc không tồn tại.');
      var now = Date.now(), startAt = num_(a.v[3], now), el = Math.max(0, (now - startAt) / 1000);
      var fl = Math.round(clamp_(num_(floor, 1), 1, c.maxFloor)), kl = Math.max(0, Math.round(num_(kills, 0)));
      var maxByTime = 1 + Math.floor(el / c.minFloorSec);          // 1 tầng không thể xong nhanh hơn DungeonMinFloorSec
      var capped = false;
      if (fl > maxByTime) { fl = maxByTime; capped = true; }
      var maxKills = fl * 9;
      if (kl > maxKills) { kl = maxKills; capped = true; }
      var dead = String(reason) === 'dead', cleared = Math.max(0, fl - 1);
      var ch = clamp_(Math.round(num_(chest, 0)), 0, dgChestMax_(fl));
      var raw = dgCoins_(c, cleared, kl) + ch, coins = Math.round(raw * (dead ? c.deathKeep : 1));
      var s = dgSummary_(pid, c), room = Math.max(0, c.dayCap - s.todayCoins), dayLimited = false;
      if (coins > room) { coins = room; dayLimited = true; }
      var p = getPlayer_(pid), gold = num_(p.v[3], 0);
      if (coins > 0) gold = setGold_(p, gold + coins, 'Thưởng Dungeon (tầng ' + fl + ')');
      a.sh.getRange(a.row, 6, 1, 5).setValues([[dead ? 'Dead' : 'Quit', now, fl, kl, coins]]);
      var s2 = dgSummary_(pid, c);
      return { success: true, coins: coins, rawCoins: raw, floor: fl, kills: kl, dead: dead, cleared: cleared, newGold: gold, best: s2.best, newBest: fl >= s2.best && fl > s.best, todayCoins: s2.todayCoins, dayCap: c.dayCap, dayLimited: dayLimited, capped: capped, serverNow: now };
    });
  });
}
