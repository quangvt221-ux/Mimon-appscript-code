/* =====================================================================
 *  PHIÊU LƯU (RPG TURN-BASED) - MÁY CHỦ
 *  rpgStart(token, instanceId) : mở (hoặc tiếp tục) 1 lượt phiêu lưu cho 1 Minimon; trả trạng thái + dữ liệu để trình duyệt tự tính lượt.
 *  rpgAct(token, n0, actions)  : trình duyệt gửi NGẦM các lượt đã chơi; máy chủ tính lại bằng cùng bộ máy (RpgEngine.gs),
 *                                là bên quyết định cuối cùng về vàng, CurHP và PP.
 *  KhoNguoiChoi: V CurHP | W CurHPAt | X CurPP1 | Y CurPP2 | Z CurPPAt   (CurHP/CurPPx rỗng = đầy)
 *          RpgBgId (File ID ảnh nền Phiêu lưu; nhiều ảnh cách nhau dấu phẩy, đổi ảnh mỗi 5 tầng)
 *          RpgDmgMul (2, nhân sát thương) | RpgHealMul (2, nhân hồi máu từ chiêu) | RpgFleeMax (20, % máu tối đa mất khi trốn lúc đối thủ còn sống) | RpgFleeSafe (0, % cơ hội thoát an toàn)
 *          RpgMinHp (30, %) | RpgHpMin (1 HP mỗi N phút) | RpgPpMin (1 PP mỗi N phút) | RpgGoldBase (10) | RpgGoldStep (4) | RpgFoeLvOffset (-2)
 *  Hồi máu/PP tính lười theo giờ, không có tiến trình chạy nền.
 * ===================================================================== */

var RPG_COL = 22;            // cột V
var RPG_TTL = 21600;         // 6 giờ

function rpgCfg_() {
  var m = configRaw_();
  function n(k, d, min) {
    var v = parseFloat(String(m[k] === undefined ? '' : m[k]).replace('%', '').replace(',', '.'));
    return isFinite(v) && v >= min ? v : d;
  }
  return { minHpPct: n('RpgMinHp', 30, 0), hpMin: n('RpgHpMin', 1, 0.01), ppMin: n('RpgPpMin', 15, 0.01),
    goldBase: n('RpgGoldBase', 10, 0), goldStep: n('RpgGoldStep', 4, 0), foeLvOffset: n('RpgFoeLvOffset', -2, -1000),
    fleeMax: n('RpgFleeMax', 20, 0), fleeSafe: n('RpgFleeSafe', 0, 0),
    damageFormulaDivisor: n('DamageFormulaDivisor', 3, 0.000001), damageLevelCoefficient: n('DamageLevelCoefficient', 2, 0),
    stab: n('StabPct', 20, 0), summonStatRate: n('SummonStatRate', 0.5, 1e-9), dmgMul: n('RpgDmgMul', 2, 0.1), healMul: n('RpgHealMul', 2, 0.1),
    doorMons: Math.round(n('RpgDoorMons', 4, 1)), treasurePct: n('RpgTreasurePct', 15, 0), treasureGold: n('RpgTreasureGold', 3, 0), treasureXp: n('RpgTreasureXp', 20, 0),
    bgId: String(m.RpgBgId === undefined ? '' : m.RpgBgId).replace(/[^A-Za-z0-9_,;\s-]/g, '').trim(),
    vfxId: String(m.VfxSheetId === undefined ? '' : m.VfxSheetId).replace(/[^A-Za-z0-9_-]/g, '').trim(),
    vfxTypeMap: String(m.VfxTypeMap === undefined ? '' : m.VfxTypeMap).replace(/[^A-Za-z0-9_=,.\s-]/g, '').trim(),
    vfxStatusMap: String(m.VfxStatusMap === undefined ? '' : m.VfxStatusMap).replace(/[^A-Za-z0-9_=,.\s-]/g, '').trim(),
    grow: rpgGrowCfg_() };
}

/** Grow V2 (xem rpgScaled): Config GrowHp / GrowOff / GrowSpe = tỉ lệ tăng chỉ số lưu mỗi level cho mỗi 1 điểm Grow (0.0133 hoặc 1.33% đều được). Trống = 0 = giữ công thức cộng phẳng cũ cho nhóm đó. */
var GROW_MEMO_ = null;
function rpgGrowCfg_() {
  if (GROW_MEMO_) return GROW_MEMO_;
  function g(k) {
    var s = String(configGet_(k)).replace(',', '.').trim();
    if (!s) return 0;
    var v = parseFloat(s);
    if (!isFinite(v) || v <= 0) return 0;
    return /%\s*$/.test(s) ? v / 100 : v;
  }
  return (GROW_MEMO_ = { hp: g('GrowHp'), off: g('GrowOff'), spe: g('GrowSpe') });
}

/** Dữ liệu cho bộ máy (loài, chiêu, bảng hệ, cấu hình). Chia 3 khóa đệm (mỗi khóa < 100KB) sống 5 phút để mỗi lượt không phải đọc lại nhiều sheet. */
function rpgData_() {
  var cache = CacheService.getScriptCache(), got = {};
  try { got = (cache.getAll ? cache.getAll(['rpg_dm_v3', 'rpg_dn_v2', 'rpg_dc_v2']) : {}) || {}; } catch (e) { got = {}; }
  try {
    if (got.rpg_dm_v3 && got.rpg_dn_v2 && got.rpg_dc_v2) {
      var c1 = JSON.parse(got.rpg_dc_v2), n1 = JSON.parse(got.rpg_dn_v2);
      return { moves: JSON.parse(got.rpg_dm_v3), mons: n1.mons, ids: n1.ids, chart: c1.chart, cfg: c1.cfg, weather: c1.weather || [] };
    }
  } catch (e) {}
  var moves = {}, mons = {}, ids = [];
  moveList_().forEach(function (m) {
    moves[m.id] = { id: m.id, ten: m.ten, he: m.he, power: m.power, accuracy: m.accuracy, effect: m.effect, pp: m.pp, priority: m.priority, target: m.target, category: m.category, range: m.range, tags: m.tags, moTa: m.moTa || '' };
  });
  minimonList_().forEach(function (s) {
    mons[s.id] = { id: s.id, ten: s.ten, he: s.he, he2: s.he2, hp_base: s.hp_base, atk_base: s.atk_base, def_base: s.def_base, satk_base: s.satk_base, sdef_base: s.sdef_base, spe_base: s.spe_base,
      crit_base: s.crit_base, grow: s.grow, move1: s.move1, move2: s.move2, doHiem: s.doHiem };
    ids.push(s.id);
  });
  ids.sort();
  var c = rpgCfg_(), D = { moves: moves, mons: mons, ids: ids, chart: typeChart_(),
    cfg: { goldBase: c.goldBase, goldStep: c.goldStep, foeLvOffset: c.foeLvOffset, kill: killCfgForEngine_(), minHpPct: c.minHpPct, fleeMax: c.fleeMax, fleeSafe: c.fleeSafe, doorMons: c.doorMons, treasurePct: c.treasurePct, treasureGold: c.treasureGold, treasureXp: c.treasureXp, damageFormulaDivisor: c.damageFormulaDivisor, damageLevelCoefficient: c.damageLevelCoefficient, stab: c.stab, dmgMul: c.dmgMul, healMul: c.healMul, summonStatRate: c.summonStatRate } };
  try { D.weather = weatherList_(); } catch (e) { D.weather = []; }      // sheet Weather: luật thời tiết cho Phiêu lưu (thiếu thì engine dùng bảng mặc định)
  try { cache.putAll({ rpg_dm_v3: JSON.stringify(moves), rpg_dn_v2: JSON.stringify({ mons: mons, ids: ids }), rpg_dc_v2: JSON.stringify({ chart: D.chart, cfg: D.cfg, weather: D.weather }) }, 300); } catch (e) {}
  return D;
}

function rpgRun_(pid) {
  var raw = CacheService.getScriptCache().get('rpg_' + pid);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}
/** Minimon đang trong lượt phiêu lưu thì không được thả / tiến hóa. */
function rpgBusy_(pid, iid) {
  var r = rpgRun_(pid);
  return !!(r && String(r.iid) === String(iid) && r.st && !r.st.over);
}

function rpgPersist_(row, st, now) {
  // PP chỉ tính trong ván (mỗi lượt Phiêu lưu bắt đầu với PP đầy): chỉ lưu HP hiện tại và mốc hồi HP.
  sheet_(SH.INV).getRange(row, RPG_COL, 1, 2).setValues([[Math.min(st.me.hp, st.hpCap || st.me.maxhp), now]]);
}

function rpgStart(token, instanceId, buffs) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      var cache = CacheService.getScriptCache(), key = 'rpg_' + pid, now = Date.now(), D = rpgData_(), old = rpgRun_(pid);
      if (old && old.st && !old.st.over) return { success: true, resumed: true, iid: old.iid, state: old.st, data: D, serverNow: now };
      var row = findInstRow_(pid, instanceId);
      if (row < 0) throw new Error('Không tìm thấy Minimon trong kho.');
      assertNotInRoom_(pid, instanceId);
      var v = sheet_(SH.INV).getRange(row, 1, 1, Math.max(RPG_COL + 6, AB_COL)).getValues()[0];
      if (str_(v[14], 'Live') === 'Gone') throw new Error('Minimon đã được thả.');
      var sp = D.mons[str_(v[2])];
      if (!sp) throw new Error('Không tìm thấy loài Minimon.');
      var cfg = rpgCfg_(), lv = num_(v[3], CFG.START_LEVEL), grow = num_(v[16], sp.grow);
      var stats = holdApply_(rpgScaled({ hp: num_(v[5], sp.hp_base), atk: num_(v[6], sp.atk_base), def: num_(v[7], sp.def_base), satk: num_(v[26], sp.satk_base), sdef: num_(v[27], sp.sdef_base), spe: num_(v[8], sp.spe_base), crit: num_(v[9], sp.crit_base), grow: grow }, lv), str_(v[12]));
      var m1 = str_(v[10], sp.move1), m2 = str_(v[11], sp.move2);
      var picked = [], counts = myItems_(pid), imap = itemMap_(), usedN = {};
      (Array.isArray(buffs) ? buffs : []).slice(0, 2).forEach(function (bid) {
        var bi = imap[str_(bid)];
        if (!bi || bi.kind !== 'buff' || bi.modes.indexOf('rpg') < 0) throw new Error('Vật phẩm buff không dùng được cho Phiêu lưu.');
        usedN[bi.id] = (usedN[bi.id] || 0) + 1;
        if ((counts[bi.id] || 0) < usedN[bi.id]) throw new Error('Không đủ ' + bi.ten + '.');
        picked.push(bi);
      });
      var curHp = (v[RPG_COL - 1] === '' || v[RPG_COL - 1] === null) ? null : num_(v[RPG_COL - 1], 0);
      var hg = rpgRegen(curHp, num_(v[RPG_COL], now), stats.hp, cfg.hpMin * 60000, now);
      var need = Math.ceil(stats.hp * cfg.minHpPct / 100);
      if (hg.v < need) {
        var wait = Math.ceil((need - hg.v) * cfg.hpMin);
        throw new Error('HP quá thấp (' + hg.v + '/' + stats.hp + '). Cần ít nhất ' + need + ' HP, còn khoảng ' + wait + ' phút nữa.');
      }
      var mx = [m1, m2].map(function (id) { var mv = D.moves[id]; return mv && mv.pp > 0 ? mv.pp : 20; });
      var pg = { pp: mx.slice(), at: now };      // PP luôn đầy khi vào lượt mới, không đọc/ghi PP trong sheet
      // Buff vật phẩm: nhân chỉ số trong suốt lượt này (HP: nhân máu tối đa và máu hiện tại cùng tỉ lệ, khi lưu bị chặn lại ở máu tối đa thật)
      var hpCap = stats.hp, bs = {}, hpMul = 1;
      picked.forEach(function (bi) { bs[bi.chiSo] = (bs[bi.chiSo] || 1) * bi.giaTri; });
      var tbNames = [], tb = tbConsume_(pid, instanceId, 'r');       // buff nội thất của Phòng tập (1 lần Phiêu lưu)
      if (tb) Object.keys(tb).forEach(function (k) { bs[k] = (bs[k] || 1) * (1 + tb[k] / 100); tbNames.push(tbLabel_(k, tb[k])); });
      var abIt = { ability: str_(v[AB_COL - 1]) }, abp = abOf_(abIt, 'rpg'), abCrit = 0;
      if (abp) Object.keys(abp.stat).forEach(function (k) { if (k === 'crit') abCrit = abp.stat.crit; else bs[k] = (bs[k] || 1) * (1 + abp.stat[k] / 100); });
      Object.keys(bs).forEach(function (k) { if (k === 'hp') hpMul = bs[k]; else if (stats[k] !== undefined) stats[k] = stats[k] * bs[k]; });
      stats.hp = Math.round(stats.hp * hpMul);
      if (abCrit) stats.crit = Math.max(0, stats.crit + abCrit);
      var st = rpgNew(D, { sid: sp.id, lv: lv, stats: stats, curHp: hg.v * hpMul, move1: m1, move2: m2, pps: pg.pp }, Math.floor(Math.random() * 4294967296));
      st.me.hd = holdDame_(str_(v[12]));
      st.me.ab = abUnit_(abIt, 'rpg');
      st.hpCap = hpCap; st.buffs = picked.map(function (b) { return b.ten; }).concat(tbNames);
      Object.keys(usedN).forEach(function (id) { setItemCount_(pid, id, counts[id] - usedN[id]); });
      cache.put(key, JSON.stringify({ iid: String(instanceId), st: st }), RPG_TTL);
      rpgPersist_(row, st, now);
      return { success: true, resumed: false, iid: String(instanceId), state: st, data: D, serverNow: now, myItems: myItems_(pid) };
    });
  });
}

/** n0 = số lượt trình duyệt đã gửi trước đó (khớp st.n của máy chủ). actions = [{k:'move',i}|{k:'retire'}] */
function rpgAct(token, n0, actions) {
  return run_(function () {
    var pid = auth_(token), D = rpgData_();      // đọc dữ liệu NGOÀI khóa để giữ khóa thật ngắn
    return withLock_(function () {
      var run = rpgRun_(pid);
      if (!run) return { success: false, code: 'NORUN', message: 'Lượt phiêu lưu không còn (đã kết thúc hoặc hết hạn).' };
      var st = run.st, now = Date.now();
      actions = Array.isArray(actions) ? actions.slice(0, 40) : [];
      n0 = Math.floor(Number(n0)) || 0;
      if (n0 > st.n) return { success: true, resync: true, state: st, sig: rpgSig(st), n: st.n, over: st.over };
      var skip = st.n - n0, gold0 = st.gold, xp0 = st.xp || 0, hp0 = st.me.hp, n1 = st.n, won0 = st.won || 0, err = '';
      for (var i = skip; i < actions.length; i++) {
        var r = rpgStep(st, D, actions[i]);
        if (r.error) { err = r.error; break; }
      }
      var changed = st.n !== n1, gain = st.gold - gold0, gold = null;
      if (changed) {
        var row = findInstRow_(pid, run.iid);
        if (row > 0) rpgPersist_(row, st, now);
      }
      var xpGain = (st.xp || 0) - xp0;
      if (gain > 0 || xpGain > 0) {          // ability của Minimon đang đi cộng thêm xu/XP lúc trả thưởng (tổng trong lượt giữ nguyên)
        var abMine = inventoryList_(pid).filter(function (x) { return x.instanceId === run.iid; })[0];
        if (gain > 0) gain = Math.round(gain * abGoldMul_([abMine], 'rpg'));
        if (xpGain > 0) xpGain = Math.round(xpGain * abXpMul_(abMine, 'rpg'));
      }
      if (gain > 0) { var p = getPlayer_(pid); gold = num_(p.v[3], 0) + gain; setGold_(p, gold, 'Thưởng Phiêu lưu'); }
      var xpRes = xpGain > 0 ? awardXp_(pid, run.iid, xpGain) : null;     // XP cộng thẳng cho Minimon, tự lên level
      var cache = CacheService.getScriptCache();
      if (st.over) cache.remove('rpg_' + pid); else if (changed) cache.put('rpg_' + pid, JSON.stringify({ iid: run.iid, st: st }), RPG_TTL);
      var out = { success: !err, message: err, sig: rpgSig(st), n: st.n, over: st.over, floor: st.floor, gold: st.gold, newGold: gold, hp: st.me.hp, serverNow: now };
      // Rơi đồ: mỗi tầng thắng tung 1 lần, tầng đầu = 50% tỉ lệ thường (TyLeRoi), mỗi tầng sau +10% (Config RpgDropStart, RpgDropStep). Cộng vào kho ngay như xu.
      var won1 = st.won || 0;
      if (won1 > won0) {
        var d0 = Math.max(0, num_(configGet_('RpgDropStart'), 50)), dstep = Math.max(0, num_(configGet_('RpgDropStep'), 10));
        var its = itemList_(), mine = myItems_(pid), dirty = {}, drops = [];
        for (var w = won0 + 1; w <= won1; w++) {
          var it = rollDropMul_(its, (d0 + dstep * (w - 1)) / 100);
          if (it) { mine[it.id] = (mine[it.id] || 0) + 1; dirty[it.id] = 1; drops.push({ id: it.id, ten: it.ten, w: w }); }
        }
        Object.keys(dirty).forEach(function (k) { setItemCount_(pid, k, mine[k]); });
        if (drops.length) { out.drops = drops; out.myItems = mine; }
      }
      if (xpRes) out.xp = xpRes;
      if (st.over) { var cd = candyFromXp_(pid, st.xp || 0); out.xpTotal = st.xp || 0; out.candy = cd.candy; out.xpCharge = cd.charge; out.myItems = myItems_(pid); }     // hết lượt: đổi XP thành kẹo
      if (err) out.state = st;
      return out;
    });
  });
}