/* =====================================================================
 *  TIẾN HÓA
 *  Điều kiện level lấy từ cột EvoLev của loài cũ trong sheet Minimon (0 = không tiến hóa được).
 *  Sheet Evolution (đọc THEO TÊN CỘT, thứ tự cột tùy ý):
 *    FromID | ToID | ItemRequired (ID trong sheet Item, bỏ trống = không cần) | MoTa
 *  Một FromID có thể có nhiều dòng = nhiều nhánh, người chơi chọn.
 *  Config: EvoBonus = cộng thêm vào chỉ số sau tiến hóa, ví dụ 10% hoặc 0.1 (mặc định 10%).
 *
 *  Công thức:  chỉ số mới = chỉ số cũ x F x (1 + EvoBonus)
 *    Base loài mới (bn) >= loài cũ (bo):  F = bn / bo.
 *    Base loài mới THẤP HƠN (bn < bo):    F = bn/bo + R x (1 - bn/bo)   (R = tỉ lệ HỒI lại phần tụt: 0 = tụt hết theo base mới, 1 = giữ nguyên chỉ số cũ; không phụ thuộc level tiến hóa)
 *      R theo chỉ số (Config): HP/ATK/DEF/SATK/SDEF = EvoRecover (mặc định 50%), SPE = EvoRecoverSpe (75%).
 *    CRIT = crit gốc loài mới + IV + R_crit x phần crit hiện tại của loài cũ (trừ đan) cao hơn (EvoRecoverCrit, mặc định 100% = giữ crit của loài dưới nếu cao hơn). Đan loài mới cộng sau.
 *  GROW TÍCH LUỸ: chỉ số = chỉ số lưu x (1 + GrowCfg x GL), GL = Grow x (Level-1) - GrowAdj. Cột GrowAdj (cột AG của KhoNguoiChoi) cộng thêm (Grow mới - Grow cũ) x (Level-1) mỗi lần tiến hóa,
 *    nên mỗi quãng level được tính theo Grow của dạng đang giữ lúc đó (tiến hóa sớm = hưởng Grow cao lâu hơn). Con cũ chưa có GrowAdj (trống = 0) giữ nguyên chỉ số.
 *  Helper: invW_(sh) = số cột đọc cho 1 hàng kho (tối đa GD_COL, không vượt số cột thật của sheet).
 *  Giữ nguyên: level, exp, IV, trạng thái nghỉ, ô trong đội. Đè lên: loài, chỉ số, Grow, EvoLev, 2 chiêu, tên (nếu chưa đặt tên riêng).
 * ===================================================================== */

var EVO_BONUS_DEFAULT = 0.10;
var GD_COL = 33;      // cột AG: GrowAdj
function invW_(sh) { return Math.min(GD_COL, sh.getMaxColumns()); }
function gdEnsureCol_(sh) {
  var mc = sh.getMaxColumns();
  if (mc < GD_COL) sh.insertColumnsAfter(mc, GD_COL - mc);
  if (!String(sh.getRange(1, GD_COL).getValue())) sh.getRange(1, GD_COL).setValue('GrowAdj');
}

function evoBonus_() {
  var s = configGet_('EvoBonus');
  if (s === '') return EVO_BONUS_DEFAULT;
  var pct = /%\s*$/.test(String(s)), n = parseFloat(String(s).replace(',', '.'));
  if (isNaN(n)) return EVO_BONUS_DEFAULT;
  if (pct || n > 1) n = n / 100;
  return Math.max(0, Math.min(2, n));
}

/** Đọc sheet Evolution theo tên cột. Thiếu sheet hoặc thiếu cột FromID/ToID thì trả mảng rỗng, không báo lỗi. */
function evoTableRead_() {
  var sh = getSS_().getSheetByName('Evolution');
  if (!sh || sh.getLastRow() < 2 || sh.getLastColumn() < 2) return [];
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) {
    return str_(h).toLowerCase().replace(/[\s_]/g, '');
  });
  var cf = head.indexOf('fromid'), ct = head.indexOf('toid'), ci = head.indexOf('itemrequired'), cm = head.indexOf('mota');
  if (cf < 0 || ct < 0) return [];
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues(), out = [];
  for (var i = 0; i < rows.length; i++) {
    var f = str_(rows[i][cf]), t = str_(rows[i][ct]);
    if (!f || !t) continue;
    out.push({ from: f, to: t, item: ci >= 0 ? str_(rows[i][ci]) : '', moTa: cm >= 0 ? str_(rows[i][cm]) : '' });
  }
  return out;
}

/** Danh sách nhánh hợp lệ (loài đích tồn tại) gửi cho client. */
function evoList_(mons) {
  var map = {};
  (mons || minimonList_()).forEach(function (m) { map[m.id] = m; });
  return evoTable_().filter(function (e) { return map[e.from] && map[e.to] && map[e.from].evoLev > 0; });
}

/** Đọc 1 số kiểu phần trăm: 27%, 0.27 hoặc 27 đều là 27%. */
function evoPctCfg_(key, def, max) {
  var s = configGet_(key);
  if (s === '') return def;
  var pct = /%\s*$/.test(String(s)), n = parseFloat(String(s).replace('%', '').replace(',', '.'));
  if (isNaN(n)) return def;
  if (pct || n > 1) n = n / 100;
  return Math.max(0, Math.min(max, n));
}
/** Cấu hình hồi chỉ số khi dạng mới có base thấp hơn (gửi cả cho client qua evoHeri). rec = tỉ lệ hồi theo chỉ số. */
function evoHeriCfg_() {
  var r = evoPctCfg_('EvoRecover', 0.5, 1), rs = evoPctCfg_('EvoRecoverSpe', 0.75, 1);
  return { rec: { hp: r, atk: r, def: r, satk: r, sdef: r, spe: rs, crit: evoPctCfg_('EvoRecoverCrit', 1, 1) } };
}
/** Hệ số nhân chỉ số khi tiến hóa. lv = level lúc tiến hóa, evoLev = EvoLev của loài cũ, r = tỉ lệ hồi của chỉ số đó. */
function evoFactor_(ob, nb, lv, evoLev, c, r) {
  if (!(ob > 0)) return 1;
  var q = nb / ob;
  if (q >= 1) return q;
  return q + Math.max(0, Math.min(1, r)) * (1 - q);
}
function evoStat_(oldV, oldBase, newBase, bonus, fac) {
  return oldV * (fac == null ? (oldBase > 0 ? Math.max(1, newBase / oldBase) : 1) : fac) * (1 + bonus);
}

function evolve(token, instanceId, toId, moveIds) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      hubGuard_(pid, instanceId);
      var row = findInstRow_(pid, instanceId);
      if (row < 0) throw new Error('Không tìm thấy Minimon trong kho.');
      var sh = sheet_(SH.INV); danEnsureCol_(sh); abEnsureCol_(sh); gdEnsureCol_(sh); var v = sh.getRange(row, 1, 1, GD_COL).getValues()[0];
      if (str_(v[14], 'Live') !== 'Live') throw new Error('Minimon này không còn trong kho.');
      if (rpgBusy_(pid, instanceId)) throw new Error('Minimon đang trong lượt Phiêu lưu, kết thúc lượt đó trước.');
      assertNotInRoom_(pid, instanceId);
      var mons = minimonList_(), map = {};
      mons.forEach(function (m) { map[m.id] = m; });
      var cur = map[str_(v[2])], nxt = map[String(toId)];
      if (!cur) throw new Error('Loài hiện tại không còn trong sheet Minimon.');
      if (!(cur.evoLev > 0)) throw new Error(cur.ten + ' không thể tiến hóa.');
      var lv = num_(v[3], CFG.START_LEVEL);
      if (lv < cur.evoLev) throw new Error('Cần đạt Lv' + cur.evoLev + ' để tiến hóa (đang Lv' + lv + ').');
      var rule = evoTable_().filter(function (e) { return e.from === cur.id && e.to === String(toId); })[0];
      if (!rule || !nxt) throw new Error('Không có nhánh tiến hóa này.');
      var items = itemMap_(), have = myItems_(pid), itemName = '';
      if (rule.item) {
        var it = items[rule.item];
        if (!it) throw new Error('Vật phẩm tiến hóa "' + rule.item + '" chưa có trong sheet Item.');
        itemName = it.ten;
        if ((have[rule.item] || 0) < 1) throw new Error('Cần 1 ' + it.ten + ' để tiến hóa.');
      }
      /* 2 chiêu: chọn trong 4 chiêu (2 đang có + 2 cơ bản của loài mới), không trùng */
      var pool = [];
      [str_(v[10]), str_(v[11]), nxt.move1, nxt.move2].forEach(function (m) { if (m && pool.indexOf(m) < 0) pool.push(m); });
      var pick = [];
      (Array.isArray(moveIds) ? moveIds : []).forEach(function (m) { m = str_(m); if (m && pick.indexOf(m) < 0) pick.push(m); });
      if (pool.length >= 2) {
        if (pick.length !== 2) throw new Error('Hãy chọn đúng 2 chiêu.');
        pick.forEach(function (m) { if (pool.indexOf(m) < 0) throw new Error('Chiêu "' + m + '" không nằm trong danh sách được chọn.'); });
      } else pick = pool.slice();
      var moveA = pick[0] || '', moveB = pick[1] || pick[0] || '';
      var bonus = evoBonus_(), iv = str_(v[18]).split(','), hc = evoHeriCfg_();
      function hr(k) { return evoFactor_(cur[k + '_base'], nxt[k + '_base'], lv, cur.evoLev, hc, hc.rec[k]); }
      // Đan dược: trừ phần đan của loài cũ ra trước khi nhân tỉ lệ tiến hóa, rồi cộng lại theo chỉ số gốc của loài mới
      var dcfg = danCfg_(), dan0 = danParse_(v[DAN_COL - 1]), db0 = danBonus_(dan0, cur, dcfg), db1 = danBonus_(dan0, nxt, dcfg);
      function f1(x) { return Math.round(x * 10) / 10; }
      var hp = Math.round(evoStat_(num_(v[5], cur.hp_base) - db0.hp, cur.hp_base, nxt.hp_base, bonus, hr('hp')) + db1.hp);
      var atk = f1(evoStat_(num_(v[6], cur.atk_base) - db0.atk, cur.atk_base, nxt.atk_base, bonus, hr('atk')) + db1.atk);
      var def = f1(evoStat_(num_(v[7], cur.def_base) - db0.def, cur.def_base, nxt.def_base, bonus, hr('def')) + db1.def);
      var satk = f1(evoStat_(num_(v[26], cur.satk_base) - db0.satk, cur.satk_base, nxt.satk_base, bonus, hr('satk')) + db1.satk);
      var sdef = f1(evoStat_(num_(v[27], cur.sdef_base) - db0.sdef, cur.sdef_base, nxt.sdef_base, bonus, hr('sdef')) + db1.sdef);
      var spe = f1(evoStat_(num_(v[8], cur.spe_base) - db0.spe, cur.spe_base, nxt.spe_base, bonus, hr('spe')) + db1.spe);
      /* CRIT: giữ lại EvoRecoverCrit (mặc định 100%) phần crit của Minimon dưới (đã trừ đan loài cũ) cao hơn crit gốc loài mới (+IV); đan loài mới cộng sau */
      var critNew = nxt.crit_base + (iv.indexOf('crit') >= 0 ? 10 : 0), critOld = num_(v[9], cur.crit_base) - db0.crit;
      var crit = f1(critNew + hc.rec.crit * Math.max(0, critOld - critNew) + db1.crit);
      var nick = str_(v[13]);
      if (!nick || nick === cur.ten) nick = nxt.ten;
      var before = { minimonId: cur.id, hp: num_(v[5], cur.hp_base), atk: num_(v[6], cur.atk_base), def: num_(v[7], cur.def_base), satk: num_(v[26], cur.satk_base), sdef: num_(v[27], cur.sdef_base), spe: num_(v[8], cur.spe_base), crit: num_(v[9], cur.crit_base), grow: num_(v[16], cur.grow) };
      sh.getRange(row, 3).setValue(nxt.id);
      sh.getRange(row, 6, 1, 5).setValues([[hp, atk, def, spe, crit]]);
      sh.getRange(row, 27, 1, 2).setValues([[satk, sdef]]);
      sh.getRange(row, 11, 1, 2).setValues([[moveA, moveB]]);
      sh.getRange(row, 24, 1, 3).clearContent();   // chiêu mới: PP làm lại từ đầy
      sh.getRange(row, 14).setValue(nick);
      sh.getRange(row, 17, 1, 2).setValues([[nxt.grow, nxt.evoLev]]);
      /* Grow tích luỹ: quãng level đã qua giữ Grow cũ, từ đây tính Grow mới -> cộng (Grow mới - Grow cũ) x (Level-1) vào GrowAdj */
      sh.getRange(row, GD_COL).setValue(Math.round((num_(v[32], 0) + (nxt.grow - num_(v[16], cur.grow)) * (lv - 1)) * 10000) / 10000);
      if (rule.item) setItemCount_(pid, rule.item, (have[rule.item] || 0) - 1);
      // Ability giữ nguyên khi tiến hóa; nếu loài mới bị Rule cấm ability này thì quay lại
      var abNote = '', abOld = str_(v[AB_COL - 1]), abDef = abilityMap_()[abOld];
      if (abOld && (!abDef || !abRuleOk_(abDef.rule, nxt))) {
        var abNew = abReroll_(pid, instanceId, nxt, abOld);
        if (abNew) abNote = ' Ability cũ không hợp loài mới nên đã đổi thành "' + (abilityMap_()[abNew] || { ten: abNew }).ten + '".';
      }
      var inst = inventoryList_(pid, mons).filter(function (x) { return x.instanceId === instanceId; })[0];
      return { success: true, instance: inst, before: before, level: lv, bonus: bonus, usedItem: rule.item, myItems: myItems_(pid),
        message: cur.ten + ' đã tiến hóa thành ' + nxt.ten + '!' + (itemName ? ' (dùng 1 ' + itemName + ')' : '') + abNote };
    });
  });
}