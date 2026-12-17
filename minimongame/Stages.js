/* =====================================================================
 *  MÀN CHƠI, DƯỠNG SỨC, THƯỞNG
 *  startStage  : kiểm tra đội, trừ item buff, báo hệ số dưỡng sức, ghi nhận lượt chơi,
 *                và đánh dấu nghỉ 1h ngay (đóng tab giữa chừng cũng không né được).
 *  finishStage : nhận báo cáo thắng/thua/rút lui, tự tính XP, thưởng xu, chốt dưỡng sức.
 *  Mọi con số (xu, XP, thời gian nghỉ) do máy chủ tính, không lấy từ trình duyệt.
 * ===================================================================== */

function findStage_(stageId) {
  var list = stageList_();
  for (var i = 0; i < list.length; i++) if (list[i].id === String(stageId)) return list[i];
  throw new Error('Không tìm thấy màn chơi.');
}

/** Cộng level creep theo đội đưa vào: A = làm tròn lên (level trung bình - StageLvBase), tối thiểu 0.
 *  Config StageLvBase (mặc định 5; đặt số rất lớn, ví dụ 999, để tắt). Dùng cho Đấu trường, Chiến thuật, Tháp thủ. */
function stageLvBase_() { var v = parseFloat(String(configGet_('StageLvBase')).replace(',', '.')); return isFinite(v) ? v : 5; }
/** Hệ số cộng level: lvAdd = ceil((TB - StageLvBase) x StageLvRate). Mặc định 0.6 (1 = như cũ). */
function stageLvRate_() { var v = parseFloat(String(configGet_('StageLvRate')).replace(',', '.')); return isFinite(v) && v >= 0 ? v : 0.6; }
function lvAddOf_(levels) {
  if (!levels || !levels.length) return 0;
  var s = 0; levels.forEach(function (l) { s += num_(l, 1); });
  return Math.max(0, Math.ceil((s / levels.length - stageLvBase_()) * stageLvRate_()));
}

/** Level đối thủ Đấu trường theo đội: creep = TB level cả đội + ArenaCreepOff (mặc định -3); boss = TB level của ArenaBossTop Minimon cao nhất (mặc định 2) + ArenaBossOff (mặc định 0).
 *  ArenaStageStep (mặc định 1): mỗi màn sau creep và boss cao hơn màn trước chừng này level (màn 1: +0, màn 2: +1...).
 *  ArenaLvRamp (mặc định 0): mỗi wave cộng thêm (lv wave của màn - lv wave 1 của màn) x hệ số này, để màn khó hơn vẫn có độ dốc riêng. */
function arenaCfg_() {
  function n(k, d) { var v = parseFloat(String(configGet_(k)).replace(',', '.')); return isFinite(v) ? v : d; }
  return { creepOff: n('ArenaCreepOff', -3), bossTop: Math.max(1, Math.round(n('ArenaBossTop', 2))), bossOff: n('ArenaBossOff', 0), step: n('ArenaStageStep', 1), ramp: Math.max(0, n('ArenaLvRamp', 0)) };
}
function arenaLvOf_(levels, si) {
  var c = arenaCfg_(), add = Math.max(0, num_(si, 0)) * c.step, a = (levels || []).map(function (l) { return num_(l, 1); }).sort(function (x, y) { return y - x; });
  if (!a.length) return { creep: 1, boss: 1, ramp: c.ramp };
  var avg = a.reduce(function (s, x) { return s + x; }, 0) / a.length, top = a.slice(0, Math.min(c.bossTop, a.length)), tavg = top.reduce(function (s, x) { return s + x; }, 0) / top.length;
  return { creep: Math.max(1, Math.round(avg + c.creepOff + add)), boss: Math.max(1, Math.round(tavg + c.bossOff + add)), ramp: c.ramp };
}

/** Thứ tự màn (0 = màn đầu) theo sheet Stage: mỗi màn sau creep và boss +ArenaStageStep level. */
function stageIndex_(stageId) {
  var list = stageList_();
  for (var i = 0; i < list.length; i++) if (list[i].id === String(stageId)) return i;
  return 0;
}

/* Lập trước 3 Wave ở máy chủ. Boss lấy trong Type Pool như creep, nhưng chỉ nhận Ultra/Legend. */
function stageTypeKeys_(m) {
  return [String(m.he || '').trim().toLowerCase(), String(m.he2 || '').trim().toLowerCase()].filter(Boolean);
}
function stageRarityKey_(m) {
  return String(m && m.doHiem || '').trim().toLowerCase();
}
function stagePickSlot_(st, mons, rarityList, used, lv, isBoss) {
  var buckets = [], totalWeight = 0;
  st.typePool.forEach(function (tp) {
    var candidates = mons.filter(function (m) {
      return rarityList.some(function (r) { return String(r).trim().toLowerCase() === stageRarityKey_(m); }) &&
        stageTypeKeys_(m).indexOf(String(tp.type || '').trim().toLowerCase()) >= 0 && !used[m.id];
    });
    if (candidates.length) {
      buckets.push({ type: tp.type, weight: Number(tp.weight), candidates: candidates });
      totalWeight += Number(tp.weight);
    }
  });
  if (!buckets.length || !(totalWeight > 0)) {
    throw new Error('Stage ' + st.id + ': không có Minimon phù hợp Type Pool/Rarity cho slot ' + rarityList.join('/') + ' ở level ' + lv + '.');
  }
  var roll = Math.random() * totalWeight, chosen = buckets[buckets.length - 1];
  for (var i = 0; i < buckets.length; i++) {
    roll -= buckets[i].weight;
    if (roll < 0) { chosen = buckets[i]; break; }
  }
  var mon = chosen.candidates[Math.floor(Math.random() * chosen.candidates.length)];
  used[mon.id] = true;
  return { id: mon.id, lv: lv, boss: !!isBoss };
}
function stageBuildWavePlan_(st, mons, arenaLv, teamLevels) {
  var plan = [], highest = Math.max.apply(null, teamLevels || [1]);
  var bossLv = Math.max(num_(arenaLv && arenaLv.boss, 1), highest - 2);
  var commonLv = Math.max(1, num_(arenaLv && arenaLv.creep, 1));
  for (var w = 0; w < 3; w++) {
    var used = {}, slots = [];
    var creepCount = w === 2 ? 2 : 3;
    var rareCount = w === 1 ? 1 : (w === 2 ? 1 : 0);
    for (var c = 0; c < creepCount; c++) {
      slots.push(stagePickSlot_(st, mons, ['Common'], used, commonLv + w));
    }
    for (var r = 0; r < rareCount; r++) {
      slots.push(stagePickSlot_(st, mons, ['Rare'], used, commonLv + w));
    }
    if (w === 2) slots.unshift(stagePickSlot_(st, mons, ['Ultra', 'Legend'], used, bossLv, true));
    plan.push(slots);
  }
  return plan;
}

function startStage(token, stageId, buffs) {
  return run_(function () {
    var pid = auth_(token), st = findStage_(stageId);
    return withLock_(function () {
      var mons = minimonList_(), inv = inventoryList_(pid, mons), p = getPlayer_(pid);
      var team = resolveTeam_(p.v[6], inv);
      if (!team.length) throw new Error('Đội hình trống, hãy chọn Minimon trong Kho.');
      var byId = {}, now = Date.now(), mods = {}, prev = {};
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
      team.forEach(function (id) {       // buff nội thất của Phòng tập (1 lần Đấu trường)
        var tb = tbConsume_(pid, id, 'a');
        if (tb) Object.keys(tb).forEach(function (k) { mods[id].buffs.push({ itemId: 'FURN', ten: tbLabel_(k, tb[k]), stat: k, mult: 1 + tb[k] / 100 }); });
      });
      var sh = sheet_(SH.INV);
      team.forEach(function (id) {
        var row = findInstRow_(pid, id);
        if (row < 0) return;
        var pr = prev[id], cand = now + CFG.REST1;
        if (pr.until > cand) return;                 // đang nghỉ lâu hơn 1h: giữ nguyên
        sh.getRange(row, 20, 1, 2).setValues([[cand, 1]]);
      });
      var lvs = team.map(function (id) { return byId[id].level; }), lvAdd = lvAddOf_(lvs), arenaLv = arenaLvOf_(lvs, stageIndex_(st.id));
      var wavePlan = stageBuildWavePlan_(st, mons, arenaLv, lvs);
      CacheService.getScriptCache().put('run_' + pid, JSON.stringify({ stage: st.id, t: now, team: team, prev: prev, lvAdd: lvAdd, arenaLv: arenaLv, wavePlan: wavePlan }), CFG.SESSION_TTL);
      return { success: true, serverNow: now, team: team, mods: mods, myItems: myItems_(pid), lvAdd: lvAdd, arenaLv: arenaLv, wavePlan: wavePlan };
    });
  });
}

function finishStage(token, stageId, report) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      var st = findStage_(stageId), cache = CacheService.getScriptCache(), raw = cache.get('run_' + pid);
      if (!raw) {
        /* gửi lại cùng một kết quả (mất mạng, trả lời bị lạc): trả lại kết quả đã chốt, không cộng thưởng lần nữa */
        var fin = cache.get('fin_' + pid);
        if (fin) { try { var fo = JSON.parse(fin); if (fo && fo.stageId === st.id && fo.res) { fo.res.duplicate = true; return fo.res; } } catch (e0) { /* rơi xuống lỗi dưới */ } }
        throw new Error('Lượt chơi chưa được ghi nhận hoặc đã kết thúc rồi.');
      }
      var run = JSON.parse(raw);
      if (run.stage !== st.id) throw new Error('Lượt chơi không khớp với màn này.');
      report = report || {};
      var result = String(report.result || '');
      if (['win', 'lose', 'quit'].indexOf(result) < 0) throw new Error('Kết quả không hợp lệ.');
      var now = Date.now();
      if (result === 'win' && (now - run.t) / 1000 < CFG.MIN_STAGE_SECONDS) throw new Error('Kết quả không hợp lệ (hoàn thành quá nhanh).');
      cache.remove('run_' + pid);

      var maxKills = (run.wavePlan || []).reduce(function (n, wave) { return n + wave.length; }, 0);
      var al = run.arenaLv;
      var maxLv = al ? Math.max(num_(al.creep, 1) + 2, num_(al.boss, 1)) + 1 : Math.max(st.w1_lv, st.w2_lv, st.w3_lv) + 3 + num_(run.lvAdd, 0);
      var rep = {};
      (Array.isArray(report.units) ? report.units : []).forEach(function (u) {
        if (u && run.team.indexOf(String(u.iid)) >= 0) rep[String(u.iid)] = u;
      });
      var share = result === 'win' ? Math.floor(120 * st.doKho / run.team.length) : 0;
      var total = 0, bossUsed = false, sh = sheet_(SH.INV), units = [], killGold = 0, monById = {};
      minimonList_().forEach(function (m) { monById[m.id] = m; });
      var abInst = {}; inventoryList_(pid).forEach(function (x) { abInst[x.instanceId] = x; });
      var hub = hubOn_();
      var abTeam = run.team.map(function (i) { return abInst[i]; }).filter(Boolean);

      run.team.forEach(function (iid) {
        var u = rep[iid] || {}, kills = Array.isArray(u.kills) ? u.kills : [], killXp = 0, kc = 0;
        kills.forEach(function (k) {
          if (total >= maxKills) return;
          var boss = !!(k && k.boss);
          if (boss) { if (bossUsed) return; bossUsed = true; }
          total++; kc++;
          var lv = clamp_(num_(k && k.lv, 1), 1, maxLv), kr = killReward_(lv, (monById[String(k && k.sid)] || {}).doHiem || 'Common', boss);
          killXp += kr.xp; killGold += kr.gold;
        });
        var died = !!u.died, row = findInstRow_(pid, iid);
        if (row < 0) return;                          // đã bị thả giữa chừng
        var abXp = abXpMul_(abInst[iid], 'arena'), xpGainU = Math.round((killXp + share) * abXp);
        var xa = hub ? { from: null, level: null, exp: null, gained: 0 } : (awardXp_(pid, iid, xpGainU) || { from: { level: 1, exp: 0 }, level: 1, exp: 0, gained: 0 });      // Trung tâm bật: XP chờ nhận; tắt: cộng thẳng, tự lên level
        var cand = now + (died ? CFG.REST2 : CFG.REST1), sev = died ? 2 : 1, pr = run.prev[iid] || { until: 0, sev: 1 };
        var until = cand, sevF = sev;
        if (pr.until > cand) { until = pr.until; sevF = pr.sev; }
        sh.getRange(row, 20, 1, 2).setValues([[until, sevF]]);
        units.push({ iid: iid, kills: kc, killXp: killXp, bonusXp: share, xpGain: xpGainU, abXp: abXp > 1 ? Math.round((abXp - 1) * 100) : 0, level: xa.level, exp: xa.exp, from: xa.from,
          levelsGained: xa.gained, gains: xa.gains, stats: xa.stats, died: died, restUntil: until, restSev: sevF });
      });

      // Vàng: mỗi creep hạ được đều có thưởng (kể cả khi thua/rút lui); thắng được cộng thêm phần còn lại.
      // Xu mỗi kẻ địch hạ được tính theo level, độ hiếm, boss/creep (killReward_); thắng thêm phần thưởng cố định của màn.
      var killPool = Math.round(st.vangThuong * CFG.GOLD_KILL_SHARE),
          winGold = result === 'win' ? st.vangThuong - killPool : 0,
          abG = abGoldMul_(abTeam, 'arena'), reward = Math.round((killGold + winGold) * abG), p = getPlayer_(pid), gold = num_(p.v[3], 0);
      if (hub) {                                      // Trung tâm: chỉ ghi 1 dòng log, thưởng được cộng khi người chơi bấm Nhận
        var xpB = {}, xpT = 0; units.forEach(function (u) { xpB[u.iid] = u.xpGain; xpT += u.xpGain; });
        var dropH = rollDrop_(itemList_(), result === 'win');
        var viewH = { result: result, reward: reward, killGold: killGold, winGold: winGold, abGold: abG > 1 ? Math.round((abG - 1) * 100) : 0, kills: total, xpTotal: xpT, drop: dropH ? { id: dropH.id, ten: dropH.ten } : null,
          units: units.map(function (u) { return { iid: u.iid, kills: u.kills, xpGain: u.xpGain, died: u.died }; }) };
        var logId = hubLog_(pid, 'arena', st.id + '_' + now, 'Đấu trường: ' + (st.ten || st.id) + (result === 'win' ? ' (thắng)' : ' (thua)'), { gold: reward, xp: xpB, drops: dropH ? [{ id: dropH.id, ten: dropH.ten }] : [] }, viewH);
        var outH = { success: true, pending: true, logId: logId, result: result, reward: reward, abGold: viewH.abGold, killGold: killGold, winGold: winGold, kills: total, newGold: gold, units: units, serverNow: now,
          xpTotal: xpT, drop: viewH.drop };
        try { cache.put('fin_' + pid, JSON.stringify({ stageId: st.id, res: outH }), 21600); } catch (e1) { /* bỏ qua */ }
        return outH;
      }
      if (reward > 0) { gold += reward; setGold_(p, gold, 'Thưởng màn chơi'); }

      // XP -> Kẹo lên cấp (XPcharge XP = 1 kẹo, XP lẻ cộng dồn sang ván sau) + 1 lần tung xúc xắc rơi item.
      var xpTotal = 0; units.forEach(function (u) { xpTotal += u.xpGain; });
      var charge = xpCharge_(), pool = Math.max(0, num_(p.v[9], 0)) + xpTotal,
          candy = Math.floor(pool / charge), rem = pool - candy * charge;
      p.sh.getRange(p.row, 10).setValue(rem);
      var mine = myItems_(pid), dirty = {}, drop = rollDrop_(itemList_(), result === 'win');
      if (candy > 0) { mine[CFG.LEVELUP_ITEM] = (mine[CFG.LEVELUP_ITEM] || 0) + candy; dirty[CFG.LEVELUP_ITEM] = 1; }
      if (drop) { mine[drop.id] = (mine[drop.id] || 0) + 1; dirty[drop.id] = 1; }
      Object.keys(dirty).forEach(function (k) { setItemCount_(pid, k, mine[k]); });
      var out = { success: true, result: result, reward: reward, abGold: abG > 1 ? Math.round((abG - 1) * 100) : 0, killGold: killGold, winGold: winGold, kills: total, newGold: gold, units: units, serverNow: now,
        xpTotal: xpTotal, xpCharge: charge, candy: candy, xpRem: rem, candyId: CFG.LEVELUP_ITEM,
        drop: drop ? { id: drop.id, ten: drop.ten } : null, myItems: mine };
      try { cache.put('fin_' + pid, JSON.stringify({ stageId: st.id, res: out }), 21600); } catch (e1) { /* bỏ qua */ }
      return out;
    });
  });
}