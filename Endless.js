/* =====================================================================
 *  ENDLESS ĐẤU TRƯỜNG (Endless.gs)
 *  Như Đấu trường nhưng vô hạn wave, toàn bộ Minimon + toàn bộ thời tiết, boss mỗi EndlessBossEvery wave.
 *  Thua (cả đội gục) hoặc rút lui = kết thúc run; thưởng tính MỘT LẦN ở cuối run theo số quái hạ + số wave đã vượt.
 *  Cooldown EndlessCooldownMin phút tính từ lúc BẮT ĐẦU run (đóng tab giữa chừng cũng không né được).
 *  Ván chạy trên client (như Đấu trường) nên máy chủ không chạy lại được: kiểm tra phiên, thời gian tối thiểu mỗi wave, số quái tối đa theo wave, level tối đa.
 *  Sheet EndlessRun (file PlayerInfo): PlayerID | LastStart | BestWave | Runs | BestAt
 *  Config: EndlessCooldownMin 60 | EndlessBossEvery 4 | EndlessBaseCreep 4 | EndlessCreepGrow 0.5 | EndlessMaxCreep 14 | EndlessLvPerWave 0.5
 *          EndlessWaveGold 20 | EndlessWaveGoldGrow 0.1 | EndlessWaveXp 30 | EndlessMinWaveSec 6 | EndlessDropEvery 4 | EndlessDropMax 6 | EndlessEnable 1
 * ===================================================================== */
var END_SHEET = 'EndlessRun', END_HEAD = ['PlayerID', 'LastStart', 'BestWave', 'Runs', 'BestAt'];

function endCfg_() {
  var m = configRaw_();
  function n(k, d, mn) { var v = parseFloat(String(m[k] === undefined ? '' : m[k]).replace(',', '.')); return isFinite(v) && v >= mn ? v : d; }
  return { on: n('EndlessEnable', 1, 0) > 0, cdMin: n('EndlessCooldownMin', 60, 0), bossEvery: Math.max(1, Math.round(n('EndlessBossEvery', 4, 1))),
    base: Math.max(1, Math.round(n('EndlessBaseCreep', 4, 1))), grow: n('EndlessCreepGrow', 0.5, 0), maxCreep: Math.max(1, Math.round(n('EndlessMaxCreep', 14, 1))), lvPer: n('EndlessLvPerWave', 0.5, 0),
    waveGold: n('EndlessWaveGold', 20, 0), waveGoldGrow: n('EndlessWaveGoldGrow', 0.1, 0), waveXp: n('EndlessWaveXp', 30, 0), minWaveSec: n('EndlessMinWaveSec', 6, 0),
    dropEvery: Math.max(1, Math.round(n('EndlessDropEvery', 4, 1))), dropMax: Math.max(0, Math.round(n('EndlessDropMax', 6, 0))) };
}
/** Số creep của wave w (tính từ 1), wave có boss khi w chia hết cho bossEvery. Client và máy chủ dùng cùng công thức. */
function endWaveCount_(c, w) { return Math.min(c.maxCreep, c.base + Math.floor((w - 1) * c.grow)); }
function endSheet_() {
  var ss = getPS_(), sh = ss.getSheetByName(END_SHEET);
  if (!sh) { sh = ss.insertSheet(END_SHEET); sh.getRange(1, 1, 1, END_HEAD.length).setValues([END_HEAD]); sh.setFrozenRows(1); }
  return sh;
}
function endRow_(pid) {
  var sh = endSheet_(), last = sh.getLastRow(), key = String(pid).trim().toLowerCase();
  if (last >= 2) {
    var col = sh.getRange(2, 1, last - 1, END_HEAD.length).getValues();
    for (var i = 0; i < col.length; i++) if (String(col[i][0]).trim().toLowerCase() === key) return { sh: sh, row: i + 2, v: col[i] };
  }
  return { sh: sh, row: -1, v: [String(pid), 0, 0, 0, 0] };
}
function endSave_(r, v) {
  if (r.row > 0) r.sh.getRange(r.row, 1, 1, END_HEAD.length).setValues([v]);
  else r.sh.appendRow(v);
}

/** Thông tin cho màn chọn: cooldown còn lại, kỷ lục wave, công thức wave. */
function endlessInfo(token) {
  return run_(function () {
    var pid = auth_(token), c = endCfg_(), r = endRow_(pid), now = Date.now(), left = Math.max(0, num_(r.v[1], 0) + c.cdMin * 60000 - now);
    return { success: true, on: c.on, serverNow: now, cdLeft: left, best: num_(r.v[2], 0), runs: num_(r.v[3], 0), cfg: c };
  });
}

function startEndless(token, buffs) {
  return run_(function () {
    var pid = auth_(token), c = endCfg_();
    if (!c.on) throw new Error('Endless đang tắt.');
    return withLock_(function () {
      var er = endRow_(pid), now = Date.now(), left = num_(er.v[1], 0) + c.cdMin * 60000 - now;
      if (left > 0) throw new Error('Endless đang hồi: còn ' + Math.ceil(left / 60000) + ' phút.');
      var mons = minimonList_(), inv = inventoryList_(pid, mons), p = getPlayer_(pid);
      var team = resolveTeam_(p.v[6], inv);
      if (!team.length) throw new Error('Đội hình trống, hãy chọn Minimon trong Kho.');
      var byId = {}, mods = {}, prev = {};
      inv.forEach(function (i) { byId[i.instanceId] = i; });
      team.forEach(function (id) {
        var it = byId[id], resting = it.restUntil > now;
        prev[id] = { until: it.restUntil, sev: it.restSev };
        mods[id] = { mult: resting ? (it.restSev >= 2 ? 0.25 : 0.5) : 1, resting: resting, restLeft: resting ? it.restUntil - now : 0, buffs: [] };
      });
      team.forEach(function (id) { assertNotInRoom_(pid, id); });
      var items = itemMap_(), counts = myItems_(pid), used = {};
      (Array.isArray(buffs) ? buffs : []).forEach(function (b) {
        if (!b || !mods[b.iid]) throw new Error('Buff gán cho Minimon không có trong đội.');
        var it = items[b.itemId];
        if (!it || it.kind !== 'buff' || it.modes.indexOf('arena') < 0) throw new Error('Vật phẩm buff không hợp lệ cho Đấu trường.');
        if (mods[b.iid].buffs.length >= 2) throw new Error('Mỗi Minimon tối đa 2 buff.');
        used[it.id] = (used[it.id] || 0) + 1;
        if ((counts[it.id] || 0) < used[it.id]) throw new Error('Không đủ ' + it.ten + '.');
        mods[b.iid].buffs.push({ itemId: it.id, ten: it.ten, stat: it.chiSo, mult: it.giaTri });
      });
      Object.keys(used).forEach(function (id) { setItemCount_(pid, id, counts[id] - used[id]); });
      team.forEach(function (id) {
        var tb = tbConsume_(pid, id, 'a');
        if (tb) Object.keys(tb).forEach(function (k) { mods[id].buffs.push({ itemId: 'FURN', ten: tbLabel_(k, tb[k]), stat: k, mult: 1 + tb[k] / 100 }); });
      });
      var sh = sheet_(SH.INV);
      team.forEach(function (id) {
        var row = findInstRow_(pid, id);
        if (row < 0) return;
        var pr = prev[id], cand = now + CFG.REST1;
        if (pr.until > cand) return;
        sh.getRange(row, 20, 1, 2).setValues([[cand, 1]]);
      });
      var lvs = team.map(function (id) { return byId[id].level; }), arenaLv = arenaLvOf_(lvs, 0);
      var v = er.v.slice(); v[0] = String(pid); v[1] = now; v[2] = num_(v[2], 0); v[3] = num_(v[3], 0) + 1; v[4] = num_(v[4], 0);
      endSave_(er, v);
      CacheService.getScriptCache().put('erun_' + pid, JSON.stringify({ t: now, team: team, prev: prev, arenaLv: arenaLv }), CFG.SESSION_TTL);
      return { success: true, serverNow: now, team: team, mods: mods, myItems: myItems_(pid), arenaLv: arenaLv, cfg: c, best: num_(v[2], 0), cdLeft: c.cdMin * 60000 };
    });
  });
}

/** report = { result: 'lose'|'quit', cleared: số wave đã vượt, units: [{iid, kills: [{lv, sid, boss}], died}] } */
function finishEndless(token, report) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      var cache = CacheService.getScriptCache(), raw = cache.get('erun_' + pid), c = endCfg_();
      if (!raw) {
        var fin = cache.get('efin_' + pid);
        if (fin) { try { var fo = JSON.parse(fin); if (fo) { fo.duplicate = true; return fo; } } catch (e0) { /* rơi xuống lỗi dưới */ } }
        throw new Error('Run Endless chưa được ghi nhận hoặc đã kết thúc rồi.');
      }
      var run = JSON.parse(raw);
      report = report || {};
      var result = String(report.result || '') === 'quit' ? 'quit' : 'lose', now = Date.now(), secs = (now - run.t) / 1000;
      cache.remove('erun_' + pid);
      var cleared = Math.max(0, Math.floor(num_(report.cleared, 0)));
      if (c.minWaveSec > 0) cleared = Math.min(cleared, Math.floor(secs / c.minWaveSec));
      var maxKills = 1, w, maxBoss = Math.floor((cleared + 1) / c.bossEvery);
      for (w = 1; w <= cleared + 1; w++) maxKills += endWaveCount_(c, w) + (w % c.bossEvery === 0 ? 1 : 0);
      var al = run.arenaLv, maxLv = Math.max(num_(al.creep, 1), num_(al.boss, 1)) + Math.ceil(cleared * c.lvPer) + 4;
      var rep = {};
      (Array.isArray(report.units) ? report.units : []).forEach(function (u) { if (u && run.team.indexOf(String(u.iid)) >= 0) rep[String(u.iid)] = u; });
      var monById = {}; minimonList_().forEach(function (m) { monById[m.id] = m; });
      var abInst = {}; inventoryList_(pid).forEach(function (x) { abInst[x.instanceId] = x; });
      var abTeam = run.team.map(function (i) { return abInst[i]; }).filter(Boolean);
      var total = 0, bossN = 0, killGold = 0, units = [], xpBy = {}, sh = sheet_(SH.INV);
      var waveGold = 0; for (w = 1; w <= cleared; w++) waveGold += c.waveGold * (1 + (w - 1) * c.waveGoldGrow);
      var share = Math.floor(c.waveXp * cleared / Math.max(1, run.team.length));
      run.team.forEach(function (iid) {
        var u = rep[iid] || {}, kills = Array.isArray(u.kills) ? u.kills : [], killXp = 0, kc = 0;
        kills.forEach(function (k) {
          if (total >= maxKills) return;
          var boss = !!(k && k.boss);
          if (boss) { if (bossN >= maxBoss) return; bossN++; }
          total++; kc++;
          var lv = clamp_(num_(k && k.lv, 1), 1, maxLv), kr = killReward_(lv, (monById[String(k && k.sid)] || {}).doHiem || 'Common', boss);
          killXp += kr.xp; killGold += kr.gold;
        });
        var died = !!u.died, row = findInstRow_(pid, iid);
        if (row < 0) return;
        var abXp = abXpMul_(abInst[iid], 'arena'), xpGainU = Math.round((killXp + share) * abXp);
        xpBy[iid] = xpGainU;
        var cand = now + (died ? CFG.REST2 : CFG.REST1), sev = died ? 2 : 1, pr = run.prev[iid] || { until: 0, sev: 1 }, until = cand, sevF = sev;
        if (pr.until > cand) { until = pr.until; sevF = pr.sev; }
        sh.getRange(row, 20, 1, 2).setValues([[until, sevF]]);
        units.push({ iid: iid, kills: kc, killXp: killXp, bonusXp: share, xpGain: xpGainU, abXp: abXp > 1 ? Math.round((abXp - 1) * 100) : 0, died: died, restUntil: until, restSev: sevF });
      });
      var abG = abGoldMul_(abTeam, 'arena'), reward = Math.round((killGold + waveGold) * abG);
      var drops = [], rolls = Math.min(c.dropMax, Math.floor(cleared / c.dropEvery) + (cleared > 0 ? 1 : 0)), il = itemList_(), i;
      for (i = 0; i < rolls; i++) { var d = rollDrop_(il, true); if (d) drops.push({ id: d.id, ten: d.ten }); }
      var er = endRow_(pid), v = er.v.slice(), newBest = cleared > num_(v[2], 0);
      if (newBest) { v[2] = cleared; v[4] = now; }
      endSave_(er, v);
      var out;
      if (hubOn_()) {
        var xpT = 0; units.forEach(function (u) { xpT += u.xpGain; });
        var viewH = { endless: 1, cleared: cleared, best: num_(v[2], 0), newBest: newBest, result: result, reward: reward, killGold: killGold, waveGold: Math.round(waveGold), kills: total, xpTotal: xpT, drops: drops,
          units: units.map(function (u) { return { iid: u.iid, kills: u.kills, xpGain: u.xpGain, died: u.died }; }) };
        var logId = hubLog_(pid, 'arena', 'E_' + run.t, 'Endless: wave ' + cleared, { gold: reward, xp: xpBy, drops: drops }, viewH);
        out = { success: true, pending: true, logId: logId, result: result, reward: reward, killGold: killGold, winGold: Math.round(waveGold), kills: total, newGold: num_(getPlayer_(pid).v[3], 0), units: units, serverNow: now,
          xpTotal: xpT, drop: drops[0] || null, drops: drops, cleared: cleared, best: num_(v[2], 0), newBest: newBest };
      } else {
        var ap = hubApply_(pid, { gold: reward, xp: xpBy, drops: drops, src: 'Thưởng Endless' }), byI = {};
        ap.units.forEach(function (x) { byI[x.iid] = x; });
        units.forEach(function (u) { var x = byI[u.iid]; if (x) { u.level = x.level; u.exp = x.exp; u.from = x.from; u.levelsGained = x.levelsGained; u.gains = x.gains; u.stats = x.stats; } });
        out = { success: true, result: result, reward: reward, killGold: killGold, winGold: Math.round(waveGold), kills: total, newGold: ap.gold, units: units, serverNow: now, xpTotal: ap.xpTotal, xpCharge: ap.xpCharge, candy: ap.candy, xpRem: ap.xpRem,
          candyId: ap.candyId, drop: drops[0] || null, drops: drops, myItems: ap.myItems, cleared: cleared, best: num_(v[2], 0), newBest: newBest };
      }
      try { cache.put('efin_' + pid, JSON.stringify(out), 21600); } catch (e1) { /* bỏ qua */ }
      return out;
    });
  });
}