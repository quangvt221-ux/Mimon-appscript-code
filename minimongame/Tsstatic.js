/* =====================================================================
 *  CHIẾN THUẬT (TURN-BASED TRÊN LƯỚI) - MÁY CHỦ
 *  tsStatus(token)              : cooldown, số vé StaticTicket, số ô đi / bản đồ của từng màn.
 *  tsStart(token, stageId, useTicket) : kiểm tra đội + cooldown (hoặc dùng vé), dựng ván, trả trạng thái + dữ liệu cho trình duyệt tự tính lượt.
 *  tsFinish(token, actions)     : trình duyệt gửi cả chuỗi hành động; máy chủ CHẠY LẠI cả ván bằng TsEngine.gs rồi mới chốt xu / vật phẩm.
 *  Không lưu tiến trình: thoát giữa chừng là hết (cooldown đã tính từ lúc vào ván).
 *
 *  Sheet Stage: cột O TsMap (cột P TsSpeed không còn dùng)
 *    TsMap (cách nhau bằng khoảng trắng hoặc dấu phẩy):  A1:M  = ô A1 là tường. Loại ô: M tường (không đi vào) | N đầm lầy (bước vào là phải dừng, lượt sau mới đi tiếp) | P cháy | Q độc | R xóa hiệu ứng xấu
 *      I băng (đứng lại cuối lượt: -1 bước đi trong 3 lượt) | S cổng vào (đứng lại cuối lượt bị dịch chuyển) | E cổng ra. Cổng S ghép với E theo thứ tự ô (S thứ 1 -> E thứ 1...), nên đặt số S = số E. Ví dụ: Sx2 Ex2 Ix3
 *    Px2 Qx3 Mx6 = đặt ngẫu nhiên 2 ô P, 3 ô Q, 6 ô M     Start:J3+J5+J7 = 3 ô xuất phát     Zone:A4 = vùng 3x3 quái xuất hiện (góc trên trái)
 *    Trống = bản đồ mặc định (Mx8 Nx6 Px2 Qx2 Rx1, xuất phát J3 J5 J7, vùng quái A4).
 *  Đi: ngang/dọc, số bước = floor(SPE_base / TsStepDiv). Tầm đánh: cột StaticRange của sheet Move ([Loại A-G][R], trống = A1).
 *  Config: TsTileMap (NNNNNPPFFSBISEH = loại ô của 15 ô trong ảnh Asset_TsTile, 5 cột x 3 hàng; N thường, P độc, F lửa, S đầm lầy rồi S cổng vào, B block, I băng, E cổng ra, H hồi) | TsCooldownMin (60) | TsHpMul (1) | TsStepDiv (10: SPE_base / 10 = số bước)
 *          Item rơi: TsItemEvery (2 lượt) | TsItemMin (1) | TsItemMaxDrop (3) | TsItemMax (6 trên bản đồ) | TsItemBuffTurns (5 lượt) | TsItemHealPct (30 % máu tối đa)
 *          TsCdSec (5 giây = 1 lượt) | TsWaveHeal (20 %) | TsMaxTurns (40) | TsEnemyMul (0.5) | TsDmgMul (3) | TsRewardMul (1)
 *  Vật phẩm StaticTicket (ID trong sheet Item): dùng 1 cái để chơi ngay 1 ván khi đang cooldown (không reset cooldown).
 *  NguoiChoi cột K TsReadyAt: mốc (ms) được chơi miễn phí tiếp theo.
 * ===================================================================== */

var TS_TTL = 21600;
var TS_DEFAULT_MAP = 'Mx8 Nx6 Px2 Qx2 Rx1';
var TS_TICKET = 'statictic' + 'ket';

var TS_MEMO_ = {};          // trong một lần gọi máy chủ, đọc sheet một lần dùng nhiều lần
function tsCfg_() {
  if (TS_MEMO_.cfg) return TS_MEMO_.cfg;
  var m = configRaw_();
  function n(k, d, mn) { var v = parseFloat(String(m[k] === undefined ? '' : m[k]).replace(',', '.')); return isFinite(v) && v >= mn ? v : d; }
  var r = rpgCfg_();
  return TS_MEMO_.cfg = { tileSheet: str_(m['TsTileSheet'] || ''), tileMap: str_(m['TsTileMap'] || '').replace(/[^A-Za-z]/g, '').toUpperCase() || 'NNNNNPPFFSBISEH', hpMul: n('TsHpMul', 1, 0.1), cooldownMin: n('TsCooldownMin', 60, 0), stepDiv: n('TsStepDiv', 10, 1),
    cdSec: n('TsCdSec', 5, 0.5), waveHeal: n('TsWaveHeal', 20, 0), maxTurns: Math.round(n('TsMaxTurns', 40, 3)), enemyMul: n('TsEnemyMul', 0.5, 0.1),
    rewardMul: n('TsRewardMul', 1, 0), goldMul: n('TsGoldMul', 1, 0), corpseHeal: n('TsCorpseHeal', 10, 0), bossSteps: Math.round(n('TsBossSteps', 2, 0)), dmgMul: n('TsDmgMul', 3, 0.1), healMul: r.healMul, summonStatRate: r.summonStatRate,
    damageFormulaDivisor: r.damageFormulaDivisor, damageLevelCoefficient: r.damageLevelCoefficient, stab: r.stab,
    boss: n('TsBoss', 1, 0) > 0 ? 1 : 0, bossLvAdd: Math.round(n('TsBossLvAdd', 3, 0)), bossHpMul: n('TsBossHpMul', 4, 0.1), bossGoldMul: n('TsBossGoldMul', 4, 0), spawnMinDist: Math.round(n('TsSpawnMinDist', 3, 0)), xpKillW: n('TsXpKillWeight', 1, 0),
    itemEvery: Math.round(n('TsItemEvery', 2, 1)), itemMin: Math.round(n('TsItemMin', 1, 1)), itemMaxDrop: Math.round(n('TsItemMaxDrop', 3, 1)), itemCap: Math.round(n('TsItemMax', 6, 1)),
    itemTurns: Math.round(n('TsItemBuffTurns', 5, 1)), itemHeal: n('TsItemHealPct', 30, 0) };
}
function tsStageInfo_(s, cfg) {
  function cnt(n) { return Math.max(1, Math.ceil(n * cfg.enemyMul)); }
  return { id: s.id, ten: s.ten, doKho: s.doKho, vangThuong: s.vangThuong, map: s.tsMap || TS_DEFAULT_MAP,
    weather: s.weather || '', weatherOn: s.weatherOn > 0 ? s.weatherOn : 10, weatherOff: s.weatherOff > 0 ? s.weatherOff : 10,
    waves: [{ n: cnt(s.w1_count), lv: s.w1_lv }, { n: cnt(s.w2_count), lv: s.w2_lv }, { n: cnt(s.w3_count), lv: s.w3_lv, hasBoss: cfg.boss ? 1 : 0 }], pool: Array.isArray(s.enemyPool) ? s.enemyPool : [], typePool: s.typePool || [] };
}
function tsData_(stage, monList) {
  var cfg = tsCfg_(), base = null, cache = CacheService.getScriptCache();
  try { var hit = cache.get('tsd_v8'); if (hit) base = JSON.parse(hit); } catch (e) { base = null; }      // chiêu + loài + bảng hệ đổi rất ít: cache 60 giây
  if (!base) {
    var moves = {}, mons = {}, ids = [];
    moveList_().forEach(function (m) {
      moves[m.id] = { id: m.id, ten: m.ten, he: m.he, power: m.power, accuracy: m.accuracy, effect: m.effect, priority: m.priority, target: m.target, category: m.category, range: m.range, tags: m.tags, cooldown: m.cooldown, srange: m.srange };
    });
    (monList || minimonList_()).forEach(function (s) {
      mons[s.id] = { id: s.id, ten: s.ten, he: s.he, he2: s.he2, hp_base: s.hp_base, atk_base: s.atk_base, def_base: s.def_base, satk_base: s.satk_base, sdef_base: s.sdef_base,
        spe_base: s.spe_base, steps: s.steps, crit_base: s.crit_base, grow: s.grow, move1: s.move1, move2: s.move2, doHiem: s.doHiem };
      ids.push(s.id);
    });
    var drops = [];
    try { itemRead_().forEach(function (it) {
      var k = it.chiSo;
      if (it.loai === 'BUFF' && /^(hp|atk|def|satk|sdef|spe|crit)$/.test(k) && it.giaTri > 0) drops.push({ id: it.id, k: k, m: it.giaTri });
      else if (String(it.id).toUpperCase() === 'RPG_HP') drops.push({ id: it.id, k: 'heal', m: 1 });
    }); } catch (e3) { drops = []; }
    var weather = []; try { weather = weatherList_(); } catch (e4) { weather = []; }
    base = { moves: moves, mons: mons, ids: ids, chart: typeChart_(), drops: drops, weather: weather };
    try { cache.put('tsd_v8', JSON.stringify(base), 60); } catch (e2) {}
  }
  var info = tsStageInfo_(stage, cfg);
  if (!info.pool.length && info.typePool && info.typePool.length) {      // Stage mới chỉ có Type Pool: lấy mọi loài có hệ chính/phụ nằm trong pool
    var tset = {}; info.typePool.forEach(function (tp) { tset[String(tp.type || '').trim().toLowerCase()] = 1; });
    info.pool = base.ids.filter(function (id) { var m = base.mons[id]; return tset[String(m.he || '').trim().toLowerCase()] || tset[String(m.he2 || '').trim().toLowerCase()]; });
  }
  info.pool = info.pool.filter(function (id) { return !!base.mons[id]; });
  if (!info.pool.length) info.pool = base.ids.slice();
  cfg.kill = killCfgForEngine_();
  return { moves: base.moves, mons: base.mons, chart: base.chart, drops: base.drops || [], weather: base.weather || [], cfg: cfg, stage: info };
}
function tsReadyGet_(pid) {
  var row = findRow_(SH.PLAYER, 1, pid); if (row < 0) return 0;
  var sh = sheet_(SH.PLAYER);
  if (sh.getMaxColumns() < 11) return 0;
  return num_(sh.getRange(row, 11).getValue(), 0);
}
function tsReadySet_(pid, ms) {
  var row = findRow_(SH.PLAYER, 1, pid); if (row < 0) return;
  var sh = sheet_(SH.PLAYER);
  if (sh.getMaxColumns() < 11) sh.insertColumnsAfter(sh.getMaxColumns(), 11 - sh.getMaxColumns());
  if (!str_(sh.getRange(1, 11).getValue())) sh.getRange(1, 11).setValue('TsReadyAt');
  sh.getRange(row, 11).setValue(ms);
}
/* ---- Đội hình RIÊNG của Chiến thuật (cột L "TsDoiHinh", tối đa 3 con). Không liên quan HP hiện tại, dưỡng sức, Phòng tập. ---- */
var TS_TEAM_COL = 12, TS_TEAM_MAX = 3;
var TS_PICK_MAX = 1;      // người chơi chọn 1 Minimon chính
var TS_RAND_N = 2;        // hệ thống bốc ngẫu nhiên thêm 2 con từ kho mỗi ván (tổng TS_PICK_MAX + TS_RAND_N = 3 = TS_TEAM_MAX)
function tsPower_(i) {          // điểm sức mạnh: chỉ số cuối cùng ở level hiện tại (HP chia 8 cho cùng thang với các chỉ số khác)
  var s = holdApply_(rpgScaled({ hp: i.hp, atk: i.atk, def: i.def, satk: i.satk, sdef: i.sdef, spe: i.spe, crit: i.crit, grow: i.grow }, i.level), i.holdItem);
  return s.hp / 8 + s.atk + s.def + s.satk + s.sdef + s.spe;
}
function tsAutoPick_(inv) {
  return inv.map(function (i) { return { id: i.instanceId, p: tsPower_(i) }; })
    .sort(function (a, b) { return b.p - a.p; }).slice(0, TS_PICK_MAX).map(function (x) { return x.id; });
}
/** Bốc ngẫu nhiên tối đa TS_RAND_N Minimon trong kho, không gồm con chính. Kho ít hơn thì lấy hết số có. */
function tsRoll_(inv, mainId) {
  var pool = inv.filter(function (i) { return i.instanceId !== mainId; }).map(function (i) { return i.instanceId; });
  for (var k = pool.length - 1; k > 0; k--) { var j = Math.floor(Math.random() * (k + 1)), t = pool[k]; pool[k] = pool[j]; pool[j] = t; }
  return pool.slice(0, TS_RAND_N);
}
function tsTeamRaw_(pid) {
  var row = findRow_(SH.PLAYER, 1, pid); if (row < 0) return '';
  var sh = sheet_(SH.PLAYER); if (sh.getMaxColumns() < TS_TEAM_COL) return '';
  return str_(sh.getRange(row, TS_TEAM_COL).getValue());
}
function tsTeamWrite_(pid, ids) {
  var row = findRow_(SH.PLAYER, 1, pid); if (row < 0) return;
  var sh = sheet_(SH.PLAYER);
  if (sh.getMaxColumns() < TS_TEAM_COL) sh.insertColumnsAfter(sh.getMaxColumns(), TS_TEAM_COL - sh.getMaxColumns());
  if (!str_(sh.getRange(1, TS_TEAM_COL).getValue())) sh.getRange(1, TS_TEAM_COL).setValue('TsDoiHinh');
  sh.getRange(row, TS_TEAM_COL).setValue(JSON.stringify(ids));
}
/** Minimon chính đã lưu (còn trong kho); chưa lưu thì tự chọn con mạnh nhất. Đội cũ lưu 3 con thì chỉ giữ con đầu. */
function tsTeamGet_(pid, inv) {
  var ids = []; try { ids = JSON.parse(tsTeamRaw_(pid) || '[]'); } catch (e) { ids = []; }
  if (!Array.isArray(ids)) ids = [];
  var live = {}, seen = {}, out = [];
  inv.forEach(function (i) { live[i.instanceId] = true; });
  ids.forEach(function (id) { id = String(id); if (live[id] && !seen[id] && out.length < TS_PICK_MAX) { seen[id] = true; out.push(id); } });
  return out.length ? out : tsAutoPick_(inv);
}
function tsSaveTeam(token, ids) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      ids = Array.isArray(ids) ? ids.map(String) : [];
      if (ids.length !== TS_PICK_MAX) throw new Error('Hãy chọn đúng ' + TS_PICK_MAX + ' Minimon chính (hệ thống sẽ bốc thêm ' + TS_RAND_N + ' con ngẫu nhiên từ kho).');
      var inv = inventoryList_(pid), live = {}, seen = {};
      inv.forEach(function (i) { live[i.instanceId] = true; });
      ids.forEach(function (id) {
        if (!live[id]) throw new Error('Có Minimon không thuộc kho của bạn.');
        if (seen[id]) throw new Error('Đội hình bị trùng Minimon.');
        seen[id] = true;
      });
      tsTeamWrite_(pid, ids);
      return { success: true, team: ids };
    });
  });
}
function tsAutoTeam(token) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      var inv = inventoryList_(pid);
      if (!inv.length) throw new Error('Kho trống, chưa có Minimon để chọn.');
      var ids = tsAutoPick_(inv); tsTeamWrite_(pid, ids);
      return { success: true, team: ids };
    });
  });
}
function tsTicketId_() {
  if (TS_MEMO_.tid !== undefined) return TS_MEMO_.tid;
  var id = ''; itemList_().forEach(function (i) { if (String(i.id).toLowerCase() === TS_TICKET) id = i.id; });
  return TS_MEMO_.tid = id;
}
function tsRun_(pid) {
  var raw = CacheService.getScriptCache().get('ts_' + pid);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

function tsStatus(token) {
  return run_(function () {
    var pid = auth_(token), cfg = tsCfg_(), now = Date.now(), tid = tsTicketId_(), mine = myItems_(pid);
    return { success: true, eng: TS_ENG, serverNow: now, readyAt: tsReadyGet_(pid), tickets: tid ? (mine[tid] || 0) : 0, ticketId: tid, cfg: cfg,
      team: tsTeamGet_(pid, inventoryList_(pid)),
      arena: arenaCfg_(), stages: stageList_().map(function (s) { return tsStageInfo_(s, cfg); }) };
  });
}

function tsStart(token, stageId, useTicket) {
  return run_(function () {
    var pid = auth_(token), stage = findStage_(stageId);
    return withLock_(function () {
      var mons = minimonList_(), inv = inventoryList_(pid, mons), team = tsTeamGet_(pid, inv);
      if (!team.length) throw new Error('Kho trống, chưa có Minimon để vào Chiến thuật.');
      var rolled = tsRoll_(inv, team[0]); team = [team[0]].concat(rolled);      // Minimon chính + tối đa TS_RAND_N con bốc ngẫu nhiên từ kho
      var cfg = tsCfg_(), now = Date.now(), ready = tsReadyGet_(pid), tid = tsTicketId_(), used = false, mine = myItems_(pid);
      if (now < ready) {
        if (!useTicket) throw new Error('Chưa hết cooldown, còn ' + Math.ceil((ready - now) / 60000) + ' phút. Dùng StaticTicket để chơi ngay.');
        if (!tid || (mine[tid] || 0) < 1) throw new Error('Bạn không có StaticTicket.');
        setItemCount_(pid, tid, mine[tid] - 1); mine[tid]--; used = true;
      } else {
        ready = now + cfg.cooldownMin * 60000; tsReadySet_(pid, ready);
      }
      var D = tsData_(stage, mons), byId = {};
      inv.forEach(function (i) { byId[i.instanceId] = i; });
      var specs = team.map(function (id) {
        var i = byId[id];
        return { iid: id, sid: i.minimonId, lv: i.level, move1: i.move1, move2: i.move2,
          hd: holdDame_(i.holdItem), ab: abUnit_(i, 'ts'),
          stats: abApplyStats_(holdApply_(rpgScaled({ hp: i.hp, atk: i.atk, def: i.def, satk: i.satk, sdef: i.sdef, spe: i.spe, crit: i.crit, grow: i.grow }, i.level), i.holdItem), i, 'ts') };
      });
      var lvAdd = lvAddOf_(specs.map(function (x) { return x.lv; }));
      var lvs = specs.map(function (x) { return x.lv; }), al = arenaLvOf_(lvs, stageIndex_(stage.id));      // level creep / boss theo đúng công thức Đấu trường
      D.stage.arena = { creep: al.creep, boss: Math.max(al.boss, Math.max.apply(null, lvs) - 2) };
      var st = tsNew(D, specs, Math.floor(Math.random() * 4294967296));
      CacheService.getScriptCache().put('ts_' + pid, JSON.stringify({ stage: stage.id, t: now, st0: st, team: team }), TS_TTL);
      return { success: true, state: st, data: D, main: team[0], rolled: rolled, serverNow: now, readyAt: ready, ticketUsed: used, tickets: tid ? (mine[tid] || 0) : 0, myItems: mine };
    });
  });
}

function tsFinish(token, actions) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      var run = tsRun_(pid);
      if (!run) {      // gửi lại do mất mạng: trả đúng kết quả lần trước, không cộng xu lần nữa
        var prev = CacheService.getScriptCache().get('tsr_' + pid);
        if (prev) { try { var po = JSON.parse(prev); po.duplicate = true; return po; } catch (e) { /* rơi xuống lỗi dưới */ } }
        throw new Error('Ván không còn (đã kết thúc hoặc hết hạn).');
      }
      var cache = CacheService.getScriptCache(); cache.remove('ts_' + pid);
      var stage = findStage_(run.stage), D = tsData_(stage), st = JSON.parse(JSON.stringify(run.st0));
      actions = Array.isArray(actions) ? actions.slice(0, 700) : [];
      for (var i = 0; i < actions.length && !st.over; i++) {
        var r = tsStep(st, D, actions[i]);
        if (r.error) break;
      }
      var result = st.over ? st.result : 'quit';
      if (result === 'timeout') result = 'lose';
      // Thưởng theo từng kẻ địch hạ được (level, độ hiếm, boss): tổng XP chia theo đóng góp từng Minimon (sát thương + gánh chịu + hạ gục), xu cộng vào ví.
      var kills = st.kills.length, cfg = D.cfg, total = Math.round(stage.vangThuong * cfg.rewardMul),
          killPool = Math.round(total * CFG.GOLD_KILL_SHARE), killGold = 0, ours = st.units.filter(function (u) { return u.side === 'p' && u.iid; }),
          xpBy = {}, killsBy = {}, killVal = {}, xpPool = 0;
      ours.forEach(function (u) { xpBy[u.iid] = 0; killsBy[u.iid] = 0; killVal[u.iid] = 0; });
      st.kills.forEach(function (k) {
        var kr = rpgKillReward_(D, k.lv, k.sid, false), bf = k.q ? k.q * cfg.bossGoldMul : 1; kr = { gold: Math.round(kr.gold * bf), xp: Math.round(kr.xp * bf) }; killGold += kr.gold;
        xpPool += kr.xp;
        var killer = k.by && ours.filter(function (u) { return u.uid === k.by; })[0];
        if (killer) { killsBy[killer.iid]++; killVal[killer.iid] += (k.mhp || 0) * (cfg.xpKillW >= 0 ? cfg.xpKillW : 1); }
      });
      // Chia XP theo điểm đóng góp = sát thương gây ra + sát thương gánh chịu + (máu tối đa kẻ bị hạ x TsXpKillWeight); không ai đóng góp -> chia đều
      var score = {}, scoreTot = 0;
      ours.forEach(function (u) { score[u.iid] = (u.dd || 0) + (u.dt || 0) + killVal[u.iid]; scoreTot += score[u.iid]; });
      ours.forEach(function (u) { xpBy[u.iid] = scoreTot > 0 ? xpPool * score[u.iid] / scoreTot : xpPool / ours.length; });
      var abInst = {}; inventoryList_(pid).forEach(function (x) { abInst[x.instanceId] = x; });
      var abG = abGoldMul_(ours.map(function (u) { return abInst[u.iid]; }).filter(Boolean), 'ts');
      killGold = Math.round(killGold * cfg.goldMul);
      var winGold = result === 'win' ? Math.round((total - killPool) * cfg.goldMul) : 0, reward = Math.round((killGold + winGold) * abG);
      if (hubOn_()) {                                 // Trung tâm: ghi 1 dòng log, thưởng cộng khi người chơi bấm Nhận
        var xpB = {}, unH = [], xpT = 0;
        ours.forEach(function (u) {
          if (!abInst[u.iid]) return;
          var x = Math.max(0, Math.round(xpBy[u.iid] * abXpMul_(abInst[u.iid], 'ts'))); xpB[u.iid] = x; xpT += x;
          unH.push({ iid: u.iid, kills: killsBy[u.iid], dealt: Math.round(u.dd || 0), taken: Math.round(u.dt || 0), xpGain: x });
        });
        var dropH = rollDrop_(itemList_(), result === 'win'), abH = abG > 1 ? Math.round((abG - 1) * 100) : 0;
        var logId = hubLog_(pid, 'ts', run.stage + '_' + run.t, 'Chiến thuật: ' + (stage.ten || run.stage) + (result === 'win' ? ' (thắng)' : ' (thua)'), { gold: reward, xp: xpB, drops: dropH ? [{ id: dropH.id, ten: dropH.ten }] : [] },
          { result: result, reward: reward, killGold: killGold, winGold: winGold, abGold: abH, kills: kills, xpTotal: xpT, turns: st.turn, drop: dropH ? { id: dropH.id, ten: dropH.ten } : null, units: unH });
        var outH = { success: true, pending: true, logId: logId, result: result, kills: kills, tot: st.tot, killGold: killGold, winGold: winGold, reward: reward, abGold: abH, newGold: num_(getPlayer_(pid).v[3], 0), units: unH, xpTotal: xpT,
          turns: st.turn, drop: dropH ? { id: dropH.id, ten: dropH.ten } : null, serverNow: Date.now() };
        try { cache.put('tsr_' + pid, JSON.stringify(outH), 600); } catch (e) { /* bỏ qua */ }
        return outH;
      }
      var p = getPlayer_(pid), gold = num_(p.v[3], 0);
      if (reward > 0) { gold += reward; setGold_(p, gold, 'Thưởng Chiến thuật'); }
      var units = [], xpTotal = 0;
      ours.forEach(function (u) {
        var xa = awardXp_(pid, u.iid, Math.round(xpBy[u.iid] * abXpMul_(abInst[u.iid], 'ts')));
        if (!xa) return;
        xpTotal += xa.xp; units.push({ iid: u.iid, kills: killsBy[u.iid], dealt: Math.round(u.dd || 0), taken: Math.round(u.dt || 0), xpGain: xa.xp, level: xa.level, exp: xa.exp, from: xa.from, levelsGained: xa.gained, gains: xa.gains, stats: xa.stats });
      });
      var cd = candyFromXp_(pid, xpTotal);
      var mine = myItems_(pid), drop = rollDrop_(itemList_(), result === 'win');
      if (drop) { mine[drop.id] = (mine[drop.id] || 0) + 1; setItemCount_(pid, drop.id, mine[drop.id]); }
      var out = { success: true, result: result, kills: kills, tot: st.tot, killGold: killGold, winGold: winGold, reward: reward, abGold: abG > 1 ? Math.round((abG - 1) * 100) : 0, newGold: gold, units: units, xpTotal: xpTotal, candy: cd.candy, xpCharge: cd.charge, xpRem: cd.rem, candyId: CFG.LEVELUP_ITEM,
        turns: st.turn, drop: drop ? { id: drop.id, ten: drop.ten } : null, myItems: mine, serverNow: Date.now() };
      try { cache.put('tsr_' + pid, JSON.stringify(out), 600); } catch (e) { /* bỏ qua */ }
      return out;
    });
  });
}