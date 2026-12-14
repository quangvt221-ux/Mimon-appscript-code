/* =====================================================================
 *  VẬT PHẨM
 *  Item:    A ID | B Ten | C Loai (LVUP | XP | BUFF) | D Gia | E GiaTri | F ChiSo (hp/atk/def/satk/sdef/spe/crit) | G MoTa
 *           LVUP : Kẹo lên cấp, dùng N kẹo để lên 1 level, N = ((level - 5) x 1,5) + 1 làm tròn lên
 *           XP   : GiaTri = số XP cộng vĩnh viễn cho 1 Minimon (loại cũ, vẫn dùng được nếu bạn tự thêm)
 *           BUFF : GiaTri = hệ số nhân chỉ số, chỉ có hiệu lực trong 1 ván
 *           Recover: ChiSo hp -> hồi GiaTri% máu tối đa cho Phiêu lưu (dùng ở Quản lý, trống = 100)
 *                    ChiSo rest -> giảm GiaTri% thời gian nghỉ của 1 Minimon (trống = 100 = hết nghỉ)
 *                    ChiSo restall -> giảm GiaTri% thời gian nghỉ của TẤT CẢ Minimon (trống = 50)
 *                    ChiSo trống: ID chứa 'clock' hoặc 'all' = restall, ID chứa 'rest' = rest
 *           STAT   : ChiSo trống hoặc iv -> đổi ngẫu nhiên 2 đặc tính (IV) của 1 Minimon sang 2 chỉ số khác hiện tại, miễn phí
 *           BUFF   : ID bắt đầu RPG_ = chỉ dùng cho Phiêu lưu, BF_ = chỉ dùng cho Đấu trường, ID khác = cả hai
 *  Cột I IconId (Drive ID ảnh) | Cột J IconPos: trống = dùng cả ảnh; "2x4:5" = ảnh ghép 2 hàng x 4 cột, ô thứ 5 (đếm từ trái sang phải, trên xuống dưới)
 *  Cột H TyLeRoi: % rơi sau mỗi ván (tổng các item nên < 100). Mỗi ván chỉ tung 1 lần: trúng khoảng của item nào thì rơi item đó.
 *           STAT   : ChiSo = dan   -> Đan dược: +DanPct% (mặc định 10, làm tròn lên) chỉ số gốc của loài cho 1 chỉ số tự chọn; tối đa DanPerStat (10) viên mỗi chỉ số, DanTotal (20) viên mỗi Minimon
 *                    ChiSo = triet -> Triệt đan: xóa toàn bộ đan dược đã dùng ở 1 chỉ số tự chọn (không hoàn lại đan)
 *  KhoItem: A PlayerID | B ItemID | C SoLuong
 *  KhoNguoiChoi: AE (cột 31) Dan = số đan đã hấp thụ, dạng atk:3,spe:2
 * ===================================================================== */

function itemRead_() {
  var rows = table_(SH.ITEM), list = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (!str_(r[0])) continue;
    var it = { id: str_(r[0]), ten: str_(r[1]), loai: str_(r[2], 'XP').toUpperCase(), gia: num_(r[3], 0),
      giaTri: num_(r[4], 0), chiSo: str_(r[5]).toLowerCase(), moTa: str_(r[6]), tyLe: pct_(r[7]), iconId: str_(r[8]), iconPos: str_(r[9]) };
    var ik = itemKind_(it); it.kind = ik.kind; it.modes = ik.modes; it.pct = ik.pct; it.hold = ik.hold || null;
    list.push(it);
  }
  return list;
}
/** Phân loại: kind = lvup | xp | buff | hp | rest | restall | iv | '' ; modes (buff) = ['arena','rpg'] ; pct (recover). */
function itemKind_(it) {
  var id = String(it.id).toLowerCase(), cs = it.chiSo, k = '', modes = [], pct = 0, hold = null;
  if (id === 'staticticket') k = 'ticket';
  else if (it.loai === 'LVUP') k = 'lvup';
  else if (it.loai === 'XP') k = 'xp';
  else if (it.loai === 'BUFF') {
    k = 'buff';
    modes = id.indexOf('rpg_') === 0 ? ['rpg'] : (id.indexOf('bf_') === 0 ? ['arena'] : ['arena', 'rpg']);
  } else if (it.loai === 'RECOVER') {
    if (cs === 'hp') { k = 'hp'; pct = it.giaTri > 0 ? it.giaTri : 100; }
    else if (cs === 'restall' || (!cs && /clock|all/.test(id))) { k = 'restall'; pct = it.giaTri > 0 ? it.giaTri : 50; }
    else if (cs === 'rest' || (!cs && /rest/.test(id))) { k = 'rest'; pct = it.giaTri > 0 ? it.giaTri : 100; }
  } else if (it.loai === 'STAT') {
    if (cs === '' || cs === 'iv') k = 'iv';
    else if (cs === 'dan') k = 'dan';
    else if (cs === 'triet') k = 'triet';
    else if (cs === 'ability' || cs === 'abreroll') k = 'abreroll';
  } else if (it.loai === 'HOLD') {
    // Vật phẩm cầm: ChiSo = hp/atk/def/satk/sdef/spe/crit -> +GiaTri% chỉ số đó (mặc định 20)
    //                ChiSo = dame:Fire (hoặc dmg_fire) -> +GiaTri% sát thương chiêu hệ đó (mặc định 20)
    var hp_ = it.giaTri > 0 ? it.giaTri : 20, tm = /^(?:dame|dmg|type)[:_ ]*([a-z]+)$/.exec(cs);
    if (tm) { var tn = holdTypeName_(tm[1]); if (tn) { k = 'hold'; hold = { k: 'dame', type: tn, pct: hp_ }; } }
    else if (/^(hp|atk|def|satk|sdef|spe|crit)$/.test(cs)) { k = 'hold'; hold = { k: 'stat', stat: cs, pct: hp_ }; }
  }
  return { kind: k, modes: modes, pct: Math.min(100, pct), hold: hold };
}

function holdTypeName_(s) {
  s = String(s || '').toLowerCase();
  for (var i = 0; i < TYPES.length; i++) if (TYPES[i].toLowerCase() === s) return TYPES[i];
  return '';
}
/** Hiệu ứng vật phẩm cầm của 1 item ID: {k:'stat',stat,pct} | {k:'dame',type,pct} | null. */
function holdFx_(id) {
  id = str_(id); if (!id) return null;
  var it = itemMap_()[id]; return it && it.kind === 'hold' ? it.hold : null;
}
/** Cộng % chỉ số (sau khi tính theo level). Trả chính object stats. */
function holdApply_(stats, id) {
  var f = holdFx_(id);
  if (f && f.k === 'stat' && stats[f.stat] !== undefined) { stats[f.stat] = stats[f.stat] * (1 + f.pct / 100); if (f.stat === 'hp') stats.hp = Math.round(stats.hp); }
  return stats;
}
function holdDame_(id) { var f = holdFx_(id); return f && f.k === 'dame' ? { type: f.type, pct: f.pct } : null; }

/** Gắn / gỡ vật phẩm cầm: itemId rỗng = gỡ. Item được lấy từ / trả về túi (KhoItem). */
function holdSet(token, instanceId, itemId) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      var irow = findInstRow_(pid, instanceId); if (irow < 0) throw new Error('Không tìm thấy Minimon trong kho.');
      var sh = sheet_(SH.INV), v = sh.getRange(irow, 1, 1, 15).getValues()[0];
      if (str_(v[14], 'Live') !== 'Live') throw new Error('Minimon này không còn trong kho.');
      if (rpgBusy_(pid, instanceId)) throw new Error('Minimon đang trong lượt Phiêu lưu, kết thúc lượt đó trước.');
      assertNotInRoom_(pid, instanceId);
      if (hubPendingFor_(pid, instanceId)) throw new Error('Minimon còn thưởng chờ nhận ở Trung tâm vận chuyển. Hãy nhận thưởng trước.');
      itemId = str_(itemId);
      var cur = str_(v[12]), mine = myItems_(pid);
      if (itemId === cur) return { success: true, inventory: inventoryList_(pid), myItems: mine, message: 'Không thay đổi.' };
      if (itemId) {
        var it = itemMap_()[itemId];
        if (!it || it.kind !== 'hold') throw new Error('Đây không phải vật phẩm cầm.');
        if ((mine[itemId] || 0) < 1) throw new Error('Bạn không còn vật phẩm này.');
        mine[itemId]--; setItemCount_(pid, itemId, mine[itemId]);
      }
      if (cur) { mine[cur] = (mine[cur] || 0) + 1; setItemCount_(pid, cur, mine[cur]); }
      sh.getRange(irow, 13).setValue(itemId);
      return { success: true, inventory: inventoryList_(pid), myItems: mine, message: itemId ? 'Đã cho cầm vật phẩm.' : 'Đã gỡ vật phẩm cầm về túi.' };
    });
  });
}

/** "50", "50%", 0.5 không hiểu là 0,5% — luôn là phần trăm. Rỗng/lỗi = 0. */
function pct_(v) {
  var n = parseFloat(String(v == null ? '' : v).replace('%', '').replace(',', '.'));
  return isFinite(n) && n > 0 ? n : 0;
}

/** Số XP quy đổi 1 Kẹo lên cấp (Config key XPcharge), mặc định 100. */
function xpCharge_() {
  var n = Math.floor(pct_(configGet_('XPcharge')));
  return n >= 1 ? n : CFG.XP_CHARGE;
}

/** Tung 1 lần 0-100: item nào có khoảng tích lũy chứa số đó thì rơi. Thua/rút lui: tỉ lệ ×0,5. */
function rollDrop_(items, win) {
  var f = win ? 1 : 0.5, r = Math.random() * 100, cum = 0;
  for (var i = 0; i < items.length; i++) {
    if (items[i].tyLe <= 0) continue;
    cum += items[i].tyLe * f;
    if (r < cum) return items[i];
  }
  return null;
}

/** Như rollDrop_ nhưng nhân tỉ lệ với mul (Phiêu lưu: tầng 1 = 0,5, mỗi tầng sau +0,1). Mỗi lần tối đa 1 món, tổng bị cắt ở 100%. */
function rollDropMul_(items, mul) {
  var r = Math.random() * 100, cum = 0;
  for (var i = 0; i < items.length; i++) {
    if (items[i].tyLe <= 0) continue;
    cum += items[i].tyLe * mul;
    if (r < cum) return items[i];
  }
  return null;
}

function itemMap_() {
  var m = {};
  itemList_().forEach(function (i) { m[i.id] = i; });
  return m;
}

function myItems_(pid) {
  var rows = playerRows_(SH.KHOITEM, pid), out = {};
  for (var i = 0; i < rows.length; i++) {
    var n = num_(rows[i].v[2], 0);
    if (n > 0) out[str_(rows[i].v[1])] = n;
  }
  return out;
}

function setItemCount_(pid, itemId, count) {
  var sh = sheet_(SH.KHOITEM), last = sh.getLastRow();
  if (last >= 2) {
    var vals = sh.getRange(2, 1, last - 1, 2).getValues(), key = String(pid).trim().toLowerCase();
    for (var i = 0; i < vals.length; i++) {
      if (String(vals[i][0]).trim().toLowerCase() === key && String(vals[i][1]).trim() === String(itemId)) {
        sh.getRange(i + 2, 3).setValue(count);
        return;
      }
    }
  }
  sh.appendRow([pid, itemId, count]);
}

function buyItem(token, itemId, qty) {
  return run_(function () {
    var pid = auth_(token);
    qty = (qty === undefined || qty === null) ? 1 : Math.floor(Number(qty));
    if (!(qty >= 1 && qty <= 99)) throw new Error('Số lượng từ 1 đến 99.');
    return withLock_(function () {
      var it = itemMap_()[String(itemId)];
      if (!it || it.gia <= 0) throw new Error('Vật phẩm này không bán.');
      var p = getPlayer_(pid), gold = num_(p.v[3], 0), cost = it.gia * qty;
      if (gold < cost) throw new Error('Không đủ vàng (cần ' + cost + ').');
      var have = myItems_(pid)[it.id] || 0;
      setGold_(p, gold - cost, 'Mua ' + it.ten + ' ×' + qty);
      setItemCount_(pid, it.id, have + qty);
      return { success: true, newGold: gold - cost, myItems: myItems_(pid), message: 'Đã mua ' + qty + ' × ' + it.ten };
    });
  });
}

/* ---- XP / thưởng tiêu diệt (Config) ----
 *  XpBase (100): XP cần để lên cấp từ level khởi đầu (5); mỗi level sau cần nhiều hơn XpGrowth% (30).
 *  KillXpBase (20) x (1 + KillXpGrowth% (25)) ^ (level kẻ địch - 5): XP mỗi kẻ địch hạ được.
 *  KillGoldBase (8) + KillGoldPerLv (2.5) x level kẻ địch: xu mỗi kẻ địch hạ được.
 *  Cả hai nhân KillRarityMul (độ hiếm DoHiem của kẻ địch, ví dụ "Rare:1.5,Epic:2") và KillBossMul (5) nếu là boss. */
var XPC_MEMO_ = null;
function xpCfg_() {
  if (XPC_MEMO_) return XPC_MEMO_;
  function n(k, d, min) { var v = parseFloat(String(configGet_(k)).replace('%', '').replace(',', '.')); return isFinite(v) && v >= min ? v : d; }
  var rar = { creep: 1, common: 1, uncommon: 1.25, rare: 1.5, epic: 2, legendary: 3 };
  String(configGet_('KillRarityMul') || '').split(/[,;]/).forEach(function (p) {
    var m = /^\s*([A-Za-z]+)\s*[:=]\s*([0-9.,]+)\s*$/.exec(p); if (m) { var v = parseFloat(m[2].replace(',', '.')); if (isFinite(v) && v >= 0) rar[m[1].toLowerCase()] = v; }
  });
  XPC_MEMO_ = { base: n('XpBase', 100, 1), growth: n('XpGrowth', 30, 0), kxp: n('KillXpBase', 20, 0), kxpG: n('KillXpGrowth', 25, 0),
    kgold: n('KillGoldBase', 8, 0), kgoldLv: n('KillGoldPerLv', 2.5, 0), boss: n('KillBossMul', 5, 0), rar: rar };
  return XPC_MEMO_;
}
/** Cấu hình thưởng gửi kèm dữ liệu cho bộ máy chạy ở trình duyệt (cùng công thức rpgKillReward_). */
function killCfgForEngine_() { var c = xpCfg_(); return { kxp: c.kxp, kxpG: c.kxpG, kgold: c.kgold, kgoldLv: c.kgoldLv, boss: c.boss, rar: c.rar, start: CFG.START_LEVEL }; }
/** XP cần để lên level kế tiếp (client dùng cùng công thức: js_ui xpNeed). */
function xpNeed_(level) { var c = xpCfg_(); return Math.max(1, Math.round(c.base * Math.pow(1 + c.growth / 100, Math.max(0, level - CFG.START_LEVEL)))); }
/** Thưởng khi hạ 1 kẻ địch: {xp, gold}. doHiem = độ hiếm loài (Common/Rare/Creep...), boss = true thì nhân KillBossMul. */
function killReward_(lv, doHiem, boss) {
  var c = xpCfg_(), L = Math.max(1, Math.floor(num_(lv, 1))), r = c.rar[String(doHiem || 'common').toLowerCase()];
  var m = (r === undefined ? 1 : r) * (boss ? c.boss : 1);
  return { xp: Math.round(c.kxp * Math.pow(1 + c.kxpG / 100, Math.max(0, L - CFG.START_LEVEL)) * m), gold: Math.round((c.kgold + c.kgoldLv * L) * m) };
}
/** Đổi XP kiếm được (mọi chế độ) thành Kẹo lên cấp: XPcharge XP = 1 kẹo (mặc định 200), XP lẻ cộng dồn ở cột XpDu của người chơi.
 *  Cộng kẹo vào túi ngay. Trả về {candy, rem, charge}. */
function candyFromXp_(pid, xpTotal) {
  var charge = xpCharge_(), p = getPlayer_(pid), pool = Math.max(0, num_(p.v[9], 0)) + Math.max(0, Math.floor(xpTotal || 0)),
      candy = Math.floor(pool / charge), rem = pool - candy * charge;
  p.sh.getRange(p.row, 10).setValue(rem);
  if (candy > 0) { var mine = myItems_(pid); setItemCount_(pid, CFG.LEVELUP_ITEM, (mine[CFG.LEVELUP_ITEM] || 0) + candy); }
  return { candy: candy, rem: rem, charge: charge };
}
/** Cộng XP cho 1 Minimon của người chơi (tự lên level + điểm thưởng). Trả về null nếu không còn trong kho.
 *  {iid, xp, from:{level,exp}, level, exp, gained, gains, stats} (stats = chỉ số lưu mới nếu có điểm thưởng). */
function awardXp_(pid, iid, xp) {
  var row = findInstRow_(pid, iid); if (row < 0) return null;
  var v = sheet_(SH.INV).getRange(row, 4, 1, 2).getValues()[0], lv0 = num_(v[0], CFG.START_LEVEL), ex0 = num_(v[1], 0);
  var r = addExp_(row, xp);
  return { iid: String(iid), xp: Math.max(0, Math.floor(xp)), from: { level: lv0, exp: ex0 }, level: r.level, exp: r.exp, gained: r.gained,
    gains: r.bonus ? r.bonus.gains : null, stats: r.bonus ? r.bonus.stats : null };
}

/** Số Kẹo lên cấp cần để lên 1 level: ((level hiện tại - 5) x 1,5) + 1, làm tròn lên, tối thiểu 1. */
function levelItemCost_(level) { return Math.max(1, Math.ceil((level - 5) * 1.5 + 1)); }

function clamp_(v, a, b) { return Math.max(a, Math.min(b, v)); }

function findInstRow_(pid, iid) {
  var sh = sheet_(SH.INV), last = sh.getLastRow();
  if (last < 2) return -1;
  var ck = 'ir_' + String(iid), hit = rowHint_(ck), pkey = String(pid).trim().toLowerCase();
  if (hit > 1 && hit <= last) {                     // đường nhanh: 1 lần đọc dòng đã nhớ
    var h = sh.getRange(hit, 1, 1, 15).getValues()[0];
    if (String(h[0]).trim().toLowerCase() === pkey && String(h[1]) === String(iid)) return str_(h[14], 'Live') === 'Gone' ? -1 : hit;
  }
  var vals = sh.getRange(2, 1, last - 1, 2).getValues(), key = String(pid).trim().toLowerCase();
  for (var i = 0; i < vals.length; i++) {
    if (String(vals[i][0]).trim().toLowerCase() === key && String(vals[i][1]) === String(iid)) {
      rowHintPut_(ck, i + 2);
      if (str_(sh.getRange(i + 2, 15).getValue(), 'Live') === 'Gone') return -1;
      return i + 2;
    }
  }
  return -1;
}

/** Điểm thưởng ngẫu nhiên mỗi lần lên cấp, cho HP/ATK/DEF/SATK/SDEF/SPE (CRIT không).
 *  Mỗi cấp mới đạt được: tối đa N điểm, N = 1 tới cấp LvBonusStartLv (20), sau đó +1 mỗi LvBonusStep (10) cấp: 21-30 -> 2, 31-40 -> 3...
 *  Mỗi chỉ số tung riêng 0..N. HP nhân LvBonusHpMul (mặc định 10) vì thang HP lớn gấp ~16 lần ATK.
 *  Cộng thẳng vào chỉ số lưu của Minimon (KhoNguoiChoi), trả về {gains, stats}. */
function levelBonusCfg_() {
  function n(k, d) { var v = parseFloat(String(configGet_(k)).replace(',', '.')); return isFinite(v) && v >= 0 ? v : d; }
  return { start: n('LvBonusStartLv', 20), step: Math.max(1, n('LvBonusStep', 10)), hpMul: n('LvBonusHpMul', 10), mul: n('LvBonusMul', 1) };      /* mul: nhân số điểm thưởng (Grow V2: điểm thưởng nằm trong chỉ số lưu nên được nhân theo level; hạ mul để không vượt trội) */
}
function levelBonusMax_(newLevel, c) { return newLevel <= c.start ? 1 : 1 + Math.floor((newLevel - c.start - 1) / c.step) + 1; }
function applyLevelBonus_(row, fromLv, toLv) {
  var c = levelBonusCfg_(), sh = sheet_(SH.INV);
  var v = sh.getRange(row, 1, 1, 28).getValues()[0];
  var g = { hp: 0, atk: 0, def: 0, satk: 0, sdef: 0, spe: 0 };
  for (var L = fromLv + 1; L <= toLv; L++) {
    var mx = levelBonusMax_(L, c);
    Object.keys(g).forEach(function (k) { g[k] += Math.floor(Math.random() * (mx + 1)); });
  }
  g.hp = g.hp * c.hpMul;
  if (c.mul !== 1) Object.keys(g).forEach(function (k) { g[k] = k === 'hp' ? Math.round(g[k] * c.mul) : Math.round(g[k] * c.mul * 10) / 10; });
  if (!(g.hp || g.atk || g.def || g.satk || g.sdef || g.spe)) return { gains: g, stats: null };
  var st = { hp: num_(v[5], 0) + g.hp, atk: num_(v[6], 0) + g.atk, def: num_(v[7], 0) + g.def, spe: num_(v[8], 0) + g.spe, satk: num_(v[26], num_(v[6], 0)) + g.satk, sdef: num_(v[27], num_(v[7], 0)) + g.sdef };
  sh.getRange(row, 6, 1, 4).setValues([[st.hp, st.atk, st.def, st.spe]]);
  sh.getRange(row, 27, 1, 2).setValues([[st.satk, st.sdef]]);
  return { gains: g, stats: st };
}
function gainsText_(g) {
  var o = [];
  [['hp', 'HP'], ['atk', 'ATK'], ['def', 'DEF'], ['satk', 'SATK'], ['sdef', 'SDEF'], ['spe', 'SPE']].forEach(function (p) { if (g[p[0]] > 0) o.push('+' + g[p[0]] + ' ' + p[1]); });
  return o.length ? ' Điểm thưởng: ' + o.join(', ') + '.' : ' Không có điểm thưởng lần này.';
}

/** Cộng XP, tự lên level. Trả về level/exp mới và số level đã lên. */
function addExp_(row, xp) {
  var sh = sheet_(SH.INV), v = sh.getRange(row, 4, 1, 2).getValues()[0];
  var lv = num_(v[0], CFG.START_LEVEL), exp = num_(v[1], 0), gained = 0;
  if (lv >= CFG.MAX_LEVEL) return { level: lv, exp: 0, gained: 0 };
  exp += Math.max(0, Math.floor(xp));
  while (lv < CFG.MAX_LEVEL && exp >= xpNeed_(lv)) { exp -= xpNeed_(lv); lv++; gained++; }
  if (lv >= CFG.MAX_LEVEL) exp = 0;
  var lv0 = num_(v[0], CFG.START_LEVEL);
  sh.getRange(row, 4, 1, 2).setValues([[lv, exp]]);
  var bonus = gained > 0 ? applyLevelBonus_(row, lv0, lv) : null;
  return { level: lv, exp: exp, gained: gained, bonus: bonus };
}

/** Dùng Kẹo lên cấp: trừ đủ số kẹo theo công thức rồi tăng đúng 1 level (Exp giữ nguyên). */
function useLevelItem(token, instanceId) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      hubGuard_(pid, instanceId);
      var it = itemMap_()[CFG.LEVELUP_ITEM];
      if (!it) throw new Error('Chưa có vật phẩm Kẹo lên cấp (ID ' + CFG.LEVELUP_ITEM + ') trong sheet Item.');
      var row = findInstRow_(pid, instanceId);
      if (row < 0) throw new Error('Không tìm thấy Minimon trong kho.');
      var sh = sheet_(SH.INV), v = sh.getRange(row, 4, 1, 2).getValues()[0];
      var lv = num_(v[0], CFG.START_LEVEL);
      if (lv >= CFG.MAX_LEVEL) throw new Error('Minimon đã đạt level tối đa.');
      var need = levelItemCost_(lv), have = myItems_(pid)[it.id] || 0;
      if (have < need) throw new Error('Cần ' + need + ' ' + it.ten + ' để lên level ' + (lv + 1) + ' (đang có ' + have + ').');
      setItemCount_(pid, it.id, have - need);
      lv++;
      var exp = lv >= CFG.MAX_LEVEL ? 0 : num_(v[1], 0);
      sh.getRange(row, 4, 1, 2).setValues([[lv, exp]]);
      var bonus = applyLevelBonus_(row, lv - 1, lv);
      return { success: true, level: lv, exp: exp, cost: need, myItems: myItems_(pid), gains: bonus.gains, stats: bonus.stats, message: 'Lên level ' + lv + ' (dùng ' + need + ' kẹo).' + gainsText_(bonus.gains) };
    });
  });
}

function useXpItem(token, instanceId, itemId) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      hubGuard_(pid, instanceId);
      var it = itemMap_()[String(itemId)];
      if (!it || it.loai !== 'XP') throw new Error('Đây không phải vật phẩm XP.');
      var have = myItems_(pid)[it.id] || 0;
      if (have < 1) throw new Error('Bạn không còn ' + it.ten + '.');
      var row = findInstRow_(pid, instanceId);
      if (row < 0) throw new Error('Không tìm thấy Minimon trong kho.');
      if (num_(sheet_(SH.INV).getRange(row, 4).getValue(), 1) >= CFG.MAX_LEVEL) throw new Error('Minimon đã đạt level tối đa.');
      setItemCount_(pid, it.id, have - 1);
      var r = addExp_(row, it.giaTri);
      return { success: true, level: r.level, exp: r.exp, gained: r.gained, myItems: myItems_(pid), gains: r.bonus ? r.bonus.gains : null, stats: r.bonus ? r.bonus.stats : null,
        message: '+' + it.giaTri + ' XP' + (r.gained ? ', lên level ' + r.level + '!' + gainsText_(r.bonus.gains) : '') };
    });
  });
}


/* =====================================================================
 *  ĐAN DƯỢC: chỉ lưu SỐ VIÊN theo chỉ số (cột Dan). Phần cộng = số viên x ceil(DanPct% x chỉ số gốc CỦA LOÀI HIỆN TẠI), cộng thẳng vào chỉ số gốc
 *  đã lưu của Minimon (như IV), nên đổi qua lại / tiến hóa đều tính lại được từ số viên.
 * ===================================================================== */
var DAN_COL = 31;
function danCfg_() {
  return { pct: clamp_(num_(configGet_('DanPct'), 10), 1, 100),
    per: Math.max(1, Math.round(num_(configGet_('DanPerStat'), 10))),
    total: Math.max(1, Math.round(num_(configGet_('DanTotal'), 20))) };
}
/** Sheet KhoNguoiChoi cũ chưa có cột Dan (AE): thêm cột trước khi đọc/ghi. */
function danEnsureCol_(sh) {
  var mc = sh.getMaxColumns();
  if (mc < DAN_COL) sh.insertColumnsAfter(mc, DAN_COL - mc);
  if (!String(sh.getRange(1, DAN_COL).getValue())) sh.getRange(1, DAN_COL).setValue('Dan');
}
function danParse_(raw) {
  var o = {};
  STAT_KEYS.forEach(function (k) { o[k] = 0; });
  String(raw == null ? '' : raw).split(',').forEach(function (p) {
    var m = /^\s*(\w+)\s*:\s*(\d+)\s*$/.exec(p);
    if (m && o[m[1]] !== undefined) o[m[1]] = parseInt(m[2], 10);
  });
  return o;
}
function danStr_(o) { return STAT_KEYS.filter(function (k) { return o[k] > 0; }).map(function (k) { return k + ':' + o[k]; }).join(','); }
function danCount_(o) { return STAT_KEYS.reduce(function (a, k) { return a + o[k]; }, 0); }
/** Mỗi viên cộng bao nhiêu vào chỉ số k của loài mon (làm tròn LÊN, tối thiểu 1 nếu chỉ số gốc > 0). */
function danStep_(mon, k, cfg) {
  var b = num_(mon[k + '_base'], 0);
  return b > 0 ? Math.max(1, Math.ceil(b * cfg.pct / 100 - 1e-9)) : 0;
}
/** Tổng phần cộng của số đan o khi Minimon thuộc loài mon. */
function danBonus_(o, mon, cfg) {
  var b = {};
  STAT_KEYS.forEach(function (k) { b[k] = o[k] * danStep_(mon, k, cfg); });
  return b;
}

/* =====================================================================
 *  DÙNG VẬT PHẨM TIÊU HAO (Recover / STAT) từ màn Quản lý
 *  hp      : hồi máu cho Phiêu lưu (cột CurHP), tính cả phần máu đã tự hồi theo thời gian
 *  rest    : giảm thời gian nghỉ của 1 Minimon
 *  restall : giảm thời gian nghỉ của mọi Minimon đang nghỉ
 *  iv      : đổi ngẫu nhiên 2 đặc tính, chắc chắn ra 2 chỉ số khác cặp cũ (gỡ đúng phần đã cộng của cặp cũ, cộng cho cặp mới, nên không lệch chỉ số)
 *  Chỉ trừ vật phẩm khi dùng thành công.
 * ===================================================================== */
function useConsumable(token, itemId, instanceId, stat, qty) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      hubGuard_(pid, instanceId);
      var it = itemMap_()[str_(itemId)];
      if (!it || ['hp', 'rest', 'restall', 'iv', 'dan', 'triet', 'abreroll'].indexOf(it.kind) < 0) throw new Error('Vật phẩm này không dùng được ở đây.');
      var have = myItems_(pid)[it.id] || 0;
      if (have < 1) throw new Error('Bạn không còn ' + it.ten + '.');
      var now = Date.now(), sh = sheet_(SH.INV), msg = '', useN = 1;
      if (it.kind === 'dan' || it.kind === 'triet') danEnsureCol_(sh);
      abEnsureCol_(sh);
      function need() {
        var row = findInstRow_(pid, instanceId);
        if (row < 0) throw new Error('Không tìm thấy Minimon trong kho.');
        var v = sh.getRange(row, 1, 1, invW_(sh)).getValues()[0];
        if (str_(v[14], 'Live') !== 'Live') throw new Error('Minimon này không còn trong kho.');
        assertNotInRoom_(pid, instanceId);
        return { row: row, v: v };
      }
      if (it.kind === 'restall') {
        var n = 0;
        inventoryList_(pid).forEach(function (m) {
          if (m.status !== 'Live' || !(m.restUntil > now)) return;
          var row = findInstRow_(pid, m.instanceId); if (row < 0) return;
          var left = (m.restUntil - now) * (1 - it.pct / 100);
          sh.getRange(row, 20, 1, 2).setValues([[left > 1000 ? now + left : 0, left > 1000 ? m.restSev : 1]]); n++;
        });
        if (!n) throw new Error('Không có Minimon nào đang nghỉ.');
        msg = 'Đã giảm ' + it.pct + '% thời gian nghỉ của ' + n + ' Minimon.';
      } else if (it.kind === 'rest') {
        var c = need(), until = num_(c.v[19], 0);
        if (!(until > now)) throw new Error('Minimon này không đang nghỉ.');
        var left2 = (until - now) * (1 - it.pct / 100);
        sh.getRange(c.row, 20, 1, 2).setValues([[left2 > 1000 ? now + left2 : 0, left2 > 1000 ? num_(c.v[20], 1) : 1]]);
        msg = it.pct >= 100 ? 'Minimon đã hết trạng thái nghỉ.' : 'Đã giảm ' + it.pct + '% thời gian nghỉ.';
      } else if (it.kind === 'hp') {
        var c2 = need();
        if (rpgBusy_(pid, instanceId)) throw new Error('Minimon đang trong lượt Phiêu lưu, kết thúc lượt đó trước.');
        var D = rpgData_(), v = c2.v, sp = D.mons[str_(v[2])];
        if (!sp) throw new Error('Không tìm thấy loài Minimon.');
        var cfg = rpgCfg_(), lv = num_(v[3], CFG.START_LEVEL), grow = num_(v[16], sp.grow);
        var stats = holdApply_(rpgScaled({ hp: num_(v[5], sp.hp_base), atk: num_(v[6], sp.atk_base), def: num_(v[7], sp.def_base), satk: num_(v[26], sp.satk_base), sdef: num_(v[27], sp.sdef_base), spe: num_(v[8], sp.spe_base), crit: num_(v[9], sp.crit_base), grow: grow, gd: num_(v[32], 0) }, lv), str_(v[12]));
        var cur = (v[RPG_COL - 1] === '' || v[RPG_COL - 1] === null) ? null : num_(v[RPG_COL - 1], 0);
        var hg = rpgRegen(cur, num_(v[RPG_COL], now), stats.hp, cfg.hpMin * 60000, now);
        if (hg.v >= stats.hp) throw new Error('Máu của Minimon đã đầy.');
        var nh = Math.min(stats.hp, hg.v + Math.round(stats.hp * it.pct / 100));
        sh.getRange(c2.row, RPG_COL, 1, 2).setValues([[nh, now]]);
        msg = 'Hồi ' + (nh - hg.v) + ' HP (' + nh + '/' + stats.hp + ').';
      } else if (it.kind === 'dan' || it.kind === 'triet') {
        var st = str_(stat).toLowerCase();
        if (STAT_KEYS.indexOf(st) < 0) throw new Error('Hãy chọn chỉ số.');
        var c4 = need();
        if (rpgBusy_(pid, instanceId)) throw new Error('Minimon đang trong lượt Phiêu lưu, kết thúc lượt đó trước.');
        var mon4 = minimonList_().filter(function (m) { return m.id === str_(c4.v[2]); })[0];
        if (!mon4) throw new Error('Không tìm thấy loài Minimon.');
        var dc = danCfg_(), dan = danParse_(c4.v[DAN_COL - 1]), step = danStep_(mon4, st, dc), delta;
        var SN = { hp: 'HP', atk: 'ATK', def: 'DEF', satk: 'SATK', sdef: 'SDEF', spe: 'SPE', crit: 'CRIT' }[st];
        if (it.kind === 'dan') {
          if (dan[st] >= dc.per) throw new Error(SN + ' đã đủ ' + dc.per + ' đan (tối đa mỗi chỉ số).');
          if (danCount_(dan) >= dc.total) throw new Error('Minimon đã dùng đủ ' + dc.total + ' đan (tối đa mỗi con).');
          // dùng nhiều viên một lần: tự cắt xuống mức còn nhận được (theo chỉ số, theo con, theo số đan đang có)
          useN = Math.max(1, Math.min(Math.floor(num_(qty, 1)) || 1, dc.per - dan[st], dc.total - danCount_(dan), have));
          dan[st] += useN; delta = step * useN;
          msg = SN + ' +' + delta + ' (' + useN + ' viên; ' + dan[st] + '/' + dc.per + ' đan ở chỉ số này, tổng ' + danCount_(dan) + '/' + dc.total + ').';
        } else {
          if (!dan[st]) throw new Error('Chưa có đan dược nào ở ' + SN + '.');
          delta = -dan[st] * step; msg = 'Đã triệt ' + dan[st] + ' đan ở ' + SN + ' (' + delta + '). Có thể dùng đan vào chỉ số khác.';
          dan[st] = 0;
        }
        var col4 = IV_COLS[st], cur4 = num_(c4.v[col4 - 1], num_(mon4[st + '_base'], 0)), nv = cur4 + delta;
        nv = st === 'hp' ? Math.max(1, Math.round(nv)) : Math.max(0, Math.round(nv * 10) / 10);
        sh.getRange(c4.row, col4).setValue(nv);
        sh.getRange(c4.row, DAN_COL).setValue(danStr_(dan));
      } else if (it.kind === 'abreroll') {
        var c5 = need();
        if (rpgBusy_(pid, instanceId)) throw new Error('Minimon đang trong lượt Phiêu lưu, kết thúc lượt đó trước.');
        var mon5 = minimonList_().filter(function (m) { return m.id === str_(c5.v[2]); })[0];
        if (!mon5) throw new Error('Không tìm thấy loài Minimon.');
        var oldAb = str_(c5.v[AB_COL - 1]), newAb = abReroll_(pid, instanceId, mon5, oldAb);
        if (!newAb) throw new Error('Không có Ability nào khác phù hợp với Minimon này.');
        var abn = abilityMap_()[newAb] || { ten: newAb, mota: '' };
        msg = 'Ability mới: ' + abn.ten + (abn.mota ? ' - ' + abn.mota : '');
      } else {
        var c3 = need();
        if (rpgBusy_(pid, instanceId)) throw new Error('Minimon đang trong lượt Phiêu lưu, kết thúc lượt đó trước.');
        var oldIv = str_(c3.v[18]).split(',').filter(Boolean);
        if (oldIv.length !== 2) throw new Error('Minimon này chưa có đặc tính để đổi.');
        var pair = ivPick_(oldIv, true);   // item: chắc chắn 2 chỉ số khác cả 2 chỉ số hiện tại
        ivSwap_(sh, c3.row, c3.v, oldIv, pair);
        msg = 'Đặc tính mới: ' + pair.join(', ').toUpperCase() + '.';
      }
      setItemCount_(pid, it.id, have - useN);
      return { success: true, message: msg, myItems: myItems_(pid), inventory: inventoryList_(pid), serverNow: now };
    });
  });
}