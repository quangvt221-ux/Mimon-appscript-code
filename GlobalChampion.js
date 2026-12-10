/* =====================================================================
 *  GLOBAL CHAMPION (GlobalChampion.gs)
 *  - Chủ đưa tối đa GcMaxPool Minimon vào "phòng chờ" (pool toàn server), chọn phong cách chiến đấu + 1 vật phẩm BUFF (dùng 1 lần trong 1 trận đầu tiên của Minimon đó).
 *  - Người chơi khác (mỗi GcCooldownMin phút 1 lần) đánh 1v1 TỰ ĐỘNG thời gian thực (engine Đấu trường, js_gc.html) với 1 Minimon ngẫu nhiên trong pool. Pool trống / không có ai vừa level -> đối thủ ngẫu nhiên (NPC).
 *  - Lệch level không quá GcLvGap: Minimon pool cao hơn thì bị hạ level xuống (người đánh + GcLvGap); thấp hơn quá GcLvGap thì không được chọn.
 *  - Ván chạy trên client như Đấu trường nên máy chủ KHÔNG chạy lại được: kiểm tra phiên (gcStart tạo, gcFinish chỉ dùng 1 lần), thời gian tối thiểu GcMinSec, cooldown theo giờ. Phong cách pool: 'atk' | 'run' | 'spell'.
 *  - Thưởng cho chủ cộng dồn trên dòng pool (chỉ tính tối đa GcHourCap trận/giờ cho mỗi Minimon), trả qua Trung tâm khi gỡ khỏi pool (thắng hay thua đều có xu + XP).
 *  Sheet GCPool: PoolID | PlayerID | InstanceID | MinimonID | Level | Style | BuffItem | BuffUsed | JoinedAt | Status | Fights | Wins | Losses | GoldAcc | XpAcc | HourKey | HourFights | Nick
 *  Sheet GCFight: PlayerID | At | PoolID | Result | FightID      (nhật ký + mốc cooldown của người đánh)
 *  Config: GcMaxPool 3 | GcCooldownMin 60 | GcLvGap 3 | GcHourCap 6 | GcOwnGoldWin 30 | GcOwnGoldLose 10 (xu mỗi level) | GcOwnXpWin 40 | GcOwnXpLose 15
 *          GcMinSec 6 (thắng nhanh hơn mức này coi như không hợp lệ) | GcLimitSec 150 (hết giờ = người thách đấu thua)
 *          GcAtkGoldWin 20 | GcAtkGoldLose 5 (xu mỗi level) | GcAtkXpWin 40 | GcAtkXpLose 12 | GcEnable 1
 * ===================================================================== */
var GC_POOL = 'GCPool', GC_FIGHT = 'GCFight';
var GC_POOL_HEAD = ['PoolID', 'PlayerID', 'InstanceID', 'MinimonID', 'Level', 'Style', 'BuffItem', 'BuffUsed', 'JoinedAt', 'Status', 'Fights', 'Wins', 'Losses', 'GoldAcc', 'XpAcc', 'HourKey', 'HourFights', 'Nick'];
var GC_FIGHT_HEAD = ['PlayerID', 'At', 'PoolID', 'Result', 'FightID'];
var GC_STYLES = { atk: 'Tấn công toàn lực', run: 'Đánh rồi rút', spell: 'Pháp sư' };

function gcCfg_() {
  var m = configRaw_();
  function n(k, d, mn) { var v = parseFloat(String(m[k] === undefined ? '' : m[k]).replace(',', '.')); return isFinite(v) && v >= mn ? v : d; }
  return { on: n('GcEnable', 1, 0) > 0, maxPool: Math.round(n('GcMaxPool', 3, 1)), cdMin: n('GcCooldownMin', 60, 0), gap: Math.round(n('GcLvGap', 3, 0)), hourCap: Math.round(n('GcHourCap', 6, 1)), minSec: n('GcMinSec', 6, 0), limitSec: Math.round(n('GcLimitSec', 150, 20)),
    ownGW: n('GcOwnGoldWin', 30, 0), ownGL: n('GcOwnGoldLose', 10, 0), ownXW: n('GcOwnXpWin', 40, 0), ownXL: n('GcOwnXpLose', 15, 0),
    atkGW: n('GcAtkGoldWin', 20, 0), atkGL: n('GcAtkGoldLose', 5, 0), atkXW: n('GcAtkXpWin', 40, 0), atkXL: n('GcAtkXpLose', 12, 0) };
}
function gcSheet_(name, head) {
  var ss = getPS_(), sh = ss.getSheetByName(name);      // GCPool / GCFight nằm ở file PlayerInfo
  if (!sh) { sh = ss.insertSheet(name); sh.getRange(1, 1, 1, head.length).setValues([head]); sh.setFrozenRows(1); }
  shMemo_[name] = sh; return sh;
}
/** Tất cả dòng pool (đọc 1 lần): [{row, v}] — chỉ lấy Active nếu onlyActive. */
function gcPoolAll_(onlyActive) {
  var sh = gcSheet_(GC_POOL, GC_POOL_HEAD), last = sh.getLastRow(), out = [];
  if (last < 2) return out;
  sh.getRange(2, 1, last - 1, GC_POOL_HEAD.length).getValues().forEach(function (v, i) { if (!onlyActive || String(v[9]) === 'Active') out.push({ row: i + 2, v: v }); });
  return out;
}
/** Dùng cho khoá Minimon: danh sách InstanceID của người chơi đang nằm trong pool. */
function gcIids_(pid) {
  if (!getPS_().getSheetByName(GC_POOL)) return [];
  var key = String(pid).trim().toLowerCase();
  return gcPoolAll_(true).filter(function (r) { return String(r.v[1]).trim().toLowerCase() === key; }).map(function (r) { return String(r.v[2]); });
}
function gcLocked_(pid, iid) { return gcIids_(pid).indexOf(String(iid)) >= 0; }

function gcEntryView_(v, own) {
  return { id: String(v[0]), iid: String(v[2]), sid: String(v[3]), lv: num_(v[4], 1), style: String(v[5]), buff: String(v[6] || ''), buffUsed: num_(v[7], 0) ? 1 : 0, joinedAt: num_(v[8], 0), fights: num_(v[10], 0), wins: num_(v[11], 0), losses: num_(v[12], 0),
    gold: num_(v[13], 0), xp: num_(v[14], 0), hourFights: num_(v[15], 0) === Math.floor(Date.now() / 3600000) ? num_(v[16], 0) : 0, nick: String(v[17] || '') };
}
function gcLastFight_(pid) {
  var t = 0; if (!getPS_().getSheetByName(GC_FIGHT)) return 0;
  playerRows_(GC_FIGHT, pid).forEach(function (r) { t = Math.max(t, num_(r.v[1], 0)); });
  return t;
}
function gcBuffItems_(mine, imap) {
  var out = [];
  Object.keys(mine).forEach(function (id) { var it = imap[id]; if (it && it.loai === 'BUFF' && mine[id] > 0 && /^(hp|atk|def|satk|sdef|spe|crit)$/.test(it.chiSo)) out.push({ id: id, ten: it.ten, n: mine[id], k: it.chiSo, m: it.giaTri }); });
  return out;
}

function gcStatus(token) {
  return run_(function () {
    var pid = auth_(token), cfg = gcCfg_(), key = String(pid).trim().toLowerCase(), now = Date.now();
    var all = gcPoolAll_(true), mine = all.filter(function (r) { return String(r.v[1]).trim().toLowerCase() === key; }).map(function (r) { return gcEntryView_(r.v, true); });
    return { success: true, enabled: cfg.on, cfg: { maxPool: cfg.maxPool, cdMin: cfg.cdMin, gap: cfg.gap, hourCap: cfg.hourCap }, mine: mine, poolSize: all.length, readyAt: gcLastFight_(pid) + cfg.cdMin * 60000,
      buffs: gcBuffItems_(myItems_(pid), itemMap_()), styles: GC_STYLES, serverNow: now };
  });
}

function gcJoin(token, iid, style, buffId) {
  return run_(function () {
    var pid = auth_(token), cfg = gcCfg_();
    return withLock_(function () {
      if (!cfg.on) throw new Error('Global Champion đang tắt.');
      style = GC_STYLES[style] ? style : 'atk';
      var row = findInstRow_(pid, iid); if (row < 0) throw new Error('Không tìm thấy Minimon.');
      if (typeof roomIids_ === 'function' && roomIids_(pid).indexOf(String(iid)) >= 0) throw new Error('Minimon đang ở Phòng tập, cho ra trước.');
      if (hubPendingFor_(pid, iid)) throw new Error('Minimon còn thưởng chờ nhận ở Trung tâm.');
      var mine = gcPoolAll_(true).filter(function (r) { return String(r.v[1]).trim().toLowerCase() === String(pid).trim().toLowerCase(); });
      if (mine.length >= cfg.maxPool) throw new Error('Mỗi người chỉ đưa tối đa ' + cfg.maxPool + ' Minimon vào Global Champion.');
      if (mine.some(function (r) { return String(r.v[2]) === String(iid); })) throw new Error('Minimon này đã ở trong pool.');
      var inst = inventoryList_(pid).filter(function (i) { return i.instanceId === String(iid); })[0]; if (!inst) throw new Error('Không tìm thấy Minimon.');
      var buff = '';
      if (buffId) {
        var m = myItems_(pid), it = itemMap_()[String(buffId)];
        if (!it || it.loai !== 'BUFF' || (m[buffId] || 0) < 1) throw new Error('Bạn không có vật phẩm BUFF này.');
        setItemCount_(pid, buffId, m[buffId] - 1); buff = String(buffId);      // giữ chỗ: dùng trong trận đầu tiên, chưa dùng thì hoàn khi gỡ
      }
      var id = 'G' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      gcSheet_(GC_POOL, GC_POOL_HEAD).appendRow([id, pid, String(iid), inst.minimonId, inst.level, style, buff, 0, Date.now(), 'Active', 0, 0, 0, 0, 0, 0, 0, inst.nickname]);
      return { success: true, id: id, myItems: myItems_(pid) };
    });
  });
}

/** Gỡ khỏi pool: trả thưởng tích luỹ (xu + XP) qua Trung tâm; vật phẩm BUFF chưa dùng hoàn lại. */
function gcWithdraw(token, poolId) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      var rec = gcPoolAll_(true).filter(function (r) { return String(r.v[0]) === String(poolId) && String(r.v[1]).trim().toLowerCase() === String(pid).trim().toLowerCase(); })[0];
      if (!rec) throw new Error('Không thấy Minimon này trong pool.');
      var v = rec.v, sh = sheet_(GC_POOL), gold = Math.round(num_(v[13], 0)), xp = Math.round(num_(v[14], 0)), buff = String(v[6] || ''), back = buff && !num_(v[7], 0);
      sh.getRange(rec.row, 10).setValue('Withdrawn');
      var iid = String(v[2]), bundle = { gold: gold, xp: {}, drops: back ? [{ id: buff, ten: 'BUFF' }] : [] };
      if (xp > 0 && findInstRow_(pid, iid) >= 0) bundle.xp[iid] = xp;
      var res = { success: true, gold: gold, xp: xp, buffBack: !!back, fights: num_(v[10], 0), wins: num_(v[11], 0), losses: num_(v[12], 0) };
      if (!gold && !xp && !back) return res;
      if (hubOn_()) {
        res.logId = hubLog_(pid, 'gc', poolId, 'Global Champion: gỡ Minimon (' + res.fights + ' trận: ' + res.wins + ' thắng)', bundle, { xpTotal: xp, units: xp > 0 ? [{ iid: iid, xpGain: xp }] : [], gold: gold });
        res.pending = true;
      } else { var ap = hubApply_(pid, bundle); res.newGold = ap.gold; res.myItems = ap.myItems; res.units = ap.units; }
      return res;
    });
  });
}

/** Minimon (dạng hàng kho như inventoryList_) cho đối thủ NPC từ loài ngẫu nhiên. */
function gcNpcInst_(sp, lv) {
  return { instanceId: 'gc-npc', minimonId: sp.id, level: lv, exp: 0, hp: sp.hp_base, atk: sp.atk_base, def: sp.def_base, satk: sp.satk_base, sdef: sp.sdef_base, spe: sp.spe_base, crit: sp.crit_base,
    move1: sp.move1, move2: sp.move2, holdItem: '', nickname: sp.ten, status: 'Live', grow: sp.grow, ability: '' };
}

function gcStart(token, iid) {
  return run_(function () {
    var pid = auth_(token), cfg = gcCfg_();
    return withLock_(function () {
      if (!cfg.on) throw new Error('Global Champion đang tắt.');
      var now = Date.now(), cache = CacheService.getScriptCache(), old = cache.get('gc_' + pid);
      if (old) { try { gcSettle_(pid, JSON.parse(old), 'lose', 0, true); } catch (e0) { /* ván cũ không chốt được cũng bỏ qua */ } cache.remove('gc_' + pid); }      // thoát giữa chừng = thua
      var ready = gcLastFight_(pid) + cfg.cdMin * 60000;
      if (now < ready) throw new Error('Mỗi ' + cfg.cdMin + ' phút chỉ đánh được 1 trận. Còn ' + Math.ceil((ready - now) / 60000) + ' phút.');
      var mons = minimonList_(), inv = inventoryList_(pid, mons), me = inv.filter(function (i) { return i.instanceId === String(iid); })[0];
      if (!me) throw new Error('Không tìm thấy Minimon.');
      if (typeof roomIids_ === 'function' && roomIids_(pid).indexOf(String(iid)) >= 0) throw new Error('Minimon đang ở Phòng tập.');
      if (gcLocked_(pid, iid)) throw new Error('Minimon này đang ở trong pool Global Champion.');
      var imap = itemMap_(), key = String(pid).trim().toLowerCase(), el = [];
      gcPoolAll_(true).forEach(function (r) { if (String(r.v[1]).trim().toLowerCase() !== key && num_(r.v[4], 1) >= me.level - cfg.gap) el.push(r); });
      var rec = null, ownerInst = null;
      while (el.length && !ownerInst) {
        var pick = el.splice(Math.floor(Math.random() * el.length), 1)[0];
        ownerInst = inventoryList_(String(pick.v[1]), mons).filter(function (i) { return i.instanceId === String(pick.v[2]); })[0] || null;
        if (ownerInst) rec = pick;
      }
      var opp, lvE, style, buff = '', poolId = '', ownerPid = '', npc = !rec, buffInfo = null;
      if (rec) {
        lvE = Math.min(ownerInst.level, me.level + cfg.gap); style = String(rec.v[5]); poolId = String(rec.v[0]); ownerPid = String(rec.v[1]);
        buff = num_(rec.v[7], 0) ? '' : String(rec.v[6] || '');
        if (buff && imap[buff] && imap[buff].loai === 'BUFF') {
          buffInfo = { stat: imap[buff].chiSo, mult: imap[buff].giaTri, ten: imap[buff].ten };
          sheet_(GC_POOL).getRange(rec.row, 8).setValue(1);      // BUFF dùng 1 lần trong trận này rồi hết
        } else buff = '';
        opp = ownerInst;
      } else {
        var cand = mons.filter(function (m) { return m.id && m.hp_base; }), sp = cand[Math.floor(Math.random() * cand.length)], styles = ['atk', 'run', 'spell'];
        lvE = Math.max(1, me.level); style = styles[Math.floor(Math.random() * 3)]; opp = gcNpcInst_(sp, lvE);
      }
      gcSheet_(GC_FIGHT, GC_FIGHT_HEAD).appendRow([pid, now, poolId, 'Pending', 'F' + now.toString(36)]);
      var frow = gcSheet_(GC_FIGHT, GC_FIGHT_HEAD).getLastRow();
      cache.put('gc_' + pid, JSON.stringify({ t: now, iid: me.instanceId, poolId: poolId, ownerPid: ownerPid, lvE: lvE, atkLv: me.level, npc: npc, frow: frow }), 3600);
      return { success: true, serverNow: now, readyAt: now + cfg.cdMin * 60000, limitSec: cfg.limitSec,
        opp: { inst: opp, lv: lvE, realLv: opp.level, style: style, styleName: GC_STYLES[style], npc: npc, buff: buffInfo, owner: ownerPid } };
    });
  });
}

/** Chốt ván: cập nhật pool, ghi nhật ký, tính thưởng người đánh (qua Trung tâm hoặc cộng ngay). */
function gcSettle_(pid, run, result, elapsedSec, silent) {
  var cfg = gcCfg_(), now = Date.now(), win = result === 'win', lv = Math.max(1, run.atkLv);
  var gold = Math.round((win ? cfg.atkGW : cfg.atkGL) * lv), xp = Math.round((win ? cfg.atkXW : cfg.atkXL) + lv);
  var inst = inventoryList_(pid).filter(function (x) { return x.instanceId === run.iid; })[0];
  if (inst) xp = Math.round(xp * abXpMul_(inst, 'ts'));
  var counted = false;
  if (run.poolId) {
    var rec = gcPoolAll_(false).filter(function (x) { return String(x.v[0]) === run.poolId; })[0];
    if (rec && String(rec.v[9]) === 'Active') {
      var hk = Math.floor(now / 3600000), v = rec.v, hf = num_(v[15], 0) === hk ? num_(v[16], 0) : 0, olv = Math.max(1, num_(v[4], 1)), sh = sheet_(GC_POOL);
      counted = hf < cfg.hourCap;
      var upd = [num_(v[10], 0) + 1, num_(v[11], 0) + (win ? 0 : 1), num_(v[12], 0) + (win ? 1 : 0), num_(v[13], 0), num_(v[14], 0), hk, hf];
      if (counted) { var oWin = !win; upd[3] += Math.round((oWin ? cfg.ownGW : cfg.ownGL) * olv); upd[4] += Math.round((oWin ? cfg.ownXW : cfg.ownXL) + olv); upd[6] = hf + 1; }
      sh.getRange(rec.row, 11, 1, 7).setValues([upd]);
    }
  }
  try { if (run.frow) sheet_(GC_FIGHT).getRange(run.frow, 4).setValue(result); } catch (e2) { /* bỏ qua */ }
  var units = inst ? [{ iid: run.iid, kills: win ? 1 : 0, dealt: 0, taken: 0, xpGain: xp }] : [];
  var bundle = { gold: gold, xp: {}, drops: [] }; if (inst) bundle.xp[run.iid] = xp;
  var view = { result: result, reward: gold, killGold: gold, winGold: 0, abGold: 0, kills: win ? 1 : 0, xpTotal: inst ? xp : 0, turns: Math.round(elapsedSec), drop: null, units: units, gc: 1, counted: counted };
  var out = { success: true, result: result, kills: win ? 1 : 0, tot: 1, killGold: gold, winGold: 0, reward: gold, abGold: 0, units: units, xpTotal: view.xpTotal, turns: Math.round(elapsedSec), drop: null, gc: 1, serverNow: now };
  if (hubOn_()) {
    out.pending = true; out.logId = hubLog_(pid, 'gc', run.poolId || 'npc', 'Global Champion: ' + (win ? 'thắng' : 'thua'), bundle, view); out.newGold = num_(getPlayer_(pid).v[3], 0);
  } else {
    var ap = hubApply_(pid, bundle); out.newGold = ap.gold;
    out.units = ap.units.map(function (u) { var o = units[0] || {}; return { iid: u.iid, kills: o.kills, dealt: 0, taken: 0, xpGain: u.xpGain, level: u.level, exp: u.exp, from: u.from, levelsGained: u.levelsGained, gains: u.gains, stats: u.stats }; });
    out.candy = ap.candy; out.xpCharge = ap.xpCharge; out.xpRem = ap.xpRem; out.candyId = ap.candyId; out.myItems = ap.myItems;
  }
  if (!silent) { try { CacheService.getScriptCache().put('gcr_' + pid, JSON.stringify(out), 600); } catch (e3) { /* bỏ qua */ } }
  return out;
}

/** report = { result: 'win'|'lose'|'quit', sec: số giây client đo } */
function gcFinish(token, report) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      var cache = CacheService.getScriptCache(), raw = cache.get('gc_' + pid);
      if (!raw) {
        var prev = cache.get('gcr_' + pid);
        if (prev) { try { var po = JSON.parse(prev); po.duplicate = true; return po; } catch (e) { /* xuống lỗi */ } }
        throw new Error('Ván không còn (đã kết thúc hoặc hết hạn).');
      }
      cache.remove('gc_' + pid);
      var run = JSON.parse(raw), cfg = gcCfg_(), el = (Date.now() - run.t) / 1000, rep = report || {}, result = rep.result === 'win' ? 'win' : (rep.result === 'quit' ? 'quit' : 'lose');
      if (result === 'win' && el < cfg.minSec) result = 'lose';          // thắng nhanh bất thường (không thể đánh xong): không công nhận
      return gcSettle_(pid, run, result, el, false);
    });
  });
}