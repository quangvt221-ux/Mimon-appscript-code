/* =====================================================================
 *  PHÒNG HUẤN LUYỆN
 *  - Mỗi người chơi có sẵn 1 phòng, mua thêm: GiáMua = TrainRoomBase + TrainRoomStep x số phòng đang có (mặc định 500 + 200 x n).
 *  - Mỗi phòng chứa 2 Minimon. Minimon trong phòng bị khóa khỏi Đấu trường / Phiêu lưu / Huấn luyện / dùng item chữa.
 *  - Ở trong phòng: máu (Phiêu lưu), PP và thời gian nghỉ hồi nhanh TrainRoomSpeed lần (mặc định 2). Tính lười khi rời phòng:
 *    thời gian tính tối đa TrainRoomMaxHours giờ (mặc định 24), phần "thêm" = (Speed-1) x thời gian ở.
 *  - Mỗi đủ 1 giờ ở phòng tung 1 lần nhặt đồ: xác suất TrainRoomItemPct %, món rơi chọn theo cột TyLeRoi của sheet Item.
 *  - Sheet PhongHuanLuyen (mẫu phòng): ID | Ten | ImageId (nền) | BiaId (ảnh bia tập, tùy chọn) | MoTa. Phòng thứ n dùng dòng n, hết dòng dùng dòng cuối.
 *  - Sheet PhongNguoiChoi (máy chủ tự ghi): PlayerID | RoomNo | Slot1 | Since1 | Slot2 | Since2 | Cap | Slot3 | Since3
 *  - NÂNG CẤP PHÒNG (Cap 1..RoomMaxLevel, mặc định 5): giá lên cấp L->L+1 = RoomUpBase + RoomUpStep x (L-1) (400, 800, 1200, 1600).
 *    Mỗi cấp thêm: tốc độ hồi +RoomUpSpeed (0,5), % nhặt đồ +RoomUpItemPct (5), xu thưởng +RoomUpGold % (25), giờ tính tối đa +RoomUpHours (6).
 *    Từ cấp RoomSlot3Level (5) phòng có ô thứ 3.
 *  - ROBOT LUYỆN TẬP (mua trong phòng, mỗi phòng 1 con): máu RobotHp, giá RobotPrice, xu thưởng khi phá xong RobotGoldMin..Max, tổng XP RobotXp
 *    (chia theo phần sát thương của từng Minimon). Cả 4 con số đều nhân (1 + RoomUpRobot*% x (cấpPhòng-1)) (mặc định +20%/cấp), chốt theo cấp phòng lúc mua.
 *    Sát thương lên Robot KHÔNG dùng công thức atk/def: mỗi giây = (sức mạnh Tackle + các chiêu gây dame / hồi chiêu) x RobotDmgPerPower,
 *    hồi chiêu chỉ chịu ảnh hưởng của tốc độ trong khoảng [RobotSpdMin, RobotSpdMax].
 *  - Hệ số giảm thưởng: RoomXpMul / RoomGoldMul (mặc định 0.4) nhân vào MỌI XP và xu của phòng (XP theo giờ, xu theo giờ, XP + xu Robot).
 *  - XP theo giờ: mỗi đủ 1 giờ trong phòng, Minimon nhận RoomXpHour XP (nhân thêm RoomUpXp % mỗi cấp phòng).
 *  - Sheet PhongNguoiChoi thêm cột: RobotHp | RobotMax | RobotSince | RobotLv (10..13).
 * ===================================================================== */
var ROOM_SLOTS = 3;                 // số ô tối đa (ô 3 chỉ mở ở cấp RoomSlot3Level)
var ROOM_SLOT_COL = [3, 5, 8];     // cột (1-based) chứa Slot1/2/3; Since nằm ngay sau; cột 7 = Cap
var ROOM_LV_COL = 7;
var ROOM_DPS_COL = [15, 16, 17];  // sức đánh/giây của Minimon ở ô 1/2/3 (lưu lúc vào phòng, khỏi đọc kho mỗi lần tính)
var ROOM_TR_COL = 18;            // cột R: danh sách Minimon đang 'Transporting' (đã rời phòng, chờ nhận thu hoạch) JSON
var ROOM_DMG_COL = 19;           // cột S: sát thương đã gây lên Robot hiện tại theo từng Minimon {iid: dame}
var ROOM_NCOL = 19;
var ROOM_FURN_COL = 14;            // cột N: danh sách nội thất đã lắp (ID cách nhau dấu phẩy)
var TB_COL = 30;                   // cột AD của KhoNguoiChoi: buff luyện tập {"s":{atk:10},"a":1,"r":1} (a = còn 1 lần Đấu trường, r = còn 1 lần Phiêu lưu)
/** Nội thất vĩnh viễn: mua 1 lần cho mỗi phòng. Minimon tập đủ 1 giờ trong phòng khi rời đi nhận buff +FurnPct% các chỉ số của đồ,
 *  dùng được 1 lần ở Đấu trường và 1 lần ở Phiêu lưu (buff mới ghi đè buff cũ). */
var ROOM_FURN = [
  { id: 'F_TA', ten: 'Tạ', icon: '🏋️', stats: ['atk', 'def'] },
  { id: 'F_TV', ten: 'Tivi', icon: '📺', stats: ['satk', 'sdef'] },
  { id: 'F_RUN', ten: 'Máy chạy bộ', icon: '🏃', stats: ['spe', 'hp'] }
];
function roomFurnPrice_() { var v = parseFloat(String(configGet_('FurnPrice')).replace(',', '.')); return isFinite(v) && v >= 0 ? Math.round(v) : 1500; }
function roomFurnPct_() { var v = parseFloat(String(configGet_('FurnPct')).replace(',', '.')); return isFinite(v) && v >= 0 ? v : 10; }
/** Đọc & tiêu 1 lượt buff luyện tập ('a' Đấu trường / 'r' Phiêu lưu). Trả {stat: %} hoặc null. Gọi trong khóa. */
function tbConsume_(pid, iid, mode) {
  var row = findInstRow_(pid, iid); if (row < 0) return null;
  var sh = sheet_(SH.INV); if (sh.getMaxColumns() < TB_COL) return null;
  var raw = str_(sh.getRange(row, TB_COL).getValue()); if (!raw) return null;
  var tb; try { tb = JSON.parse(raw); } catch (e) { return null; }
  if (!tb || !tb.s || !(tb[mode] > 0)) return null;
  tb[mode] = 0;
  sh.getRange(row, TB_COL).setValue(tb.a > 0 || tb.r > 0 ? JSON.stringify(tb) : '');
  return tb.s;
}
function tbLabel_(k, pct) { return 'Nội thất ' + k.toUpperCase() + ' +' + (+pct.toFixed(1)) + '%'; }

function roomCfg_() {
  function n(k, d, mn) { var v = parseFloat(String(configGet_(k)).replace(',', '.')); return isFinite(v) && v >= mn ? v : d; }
  return { base: n('TrainRoomBase', 500, 0), step: n('TrainRoomStep', 200, 0), speed: n('TrainRoomSpeed', 2, 1),
    itemPct: Math.min(100, n('TrainRoomItemPct', 40, 0)), maxHours: n('TrainRoomMaxHours', 24, 1),
    goldMin: Math.round(n('TrainRoomGoldMin', 3, 0)), goldMax: Math.round(n('TrainRoomGoldMax', 8, 0)),
    maxLv: Math.max(1, Math.round(n('RoomMaxLevel', 5, 1))), upBase: n('RoomUpBase', 400, 0), upStep: n('RoomUpStep', 400, 0), upSpeed: n('RoomUpSpeed', 0.5, 0),
    upItem: n('RoomUpItemPct', 5, 0), upGold: n('RoomUpGold', 25, 0), upHours: n('RoomUpHours', 6, 0), slot3Lv: Math.max(1, Math.round(n('RoomSlot3Level', 5, 1))),
    robotHp: n('RobotHp', 195000, 1), dmgPer: n('RobotDmgPerPower', 0.1, 0.0001), robotPrice: n('RobotPrice', 100, 0),
    rGMin: Math.round(n('RobotGoldMin', 150, 0)), rGMax: Math.round(n('RobotGoldMax', 200, 0)), robotXp: n('RobotXp', 400, 0),
    spdMin: n('RobotSpdMin', 0.8, 0.1), spdMax: n('RobotSpdMax', 1.25, 0.1), xpHour: n('RoomXpHour', 40, 0), xpMul: n('RoomXpMul', 0.4, 0), goldMul: n('RoomGoldMul', 0.4, 0),
    upRPrice: n('RoomUpRobotPrice', 20, 0), upRHp: n('RoomUpRobotHp', 20, 0), upRGold: n('RoomUpRobotGold', 20, 0), upRXp: n('RoomUpXp', 20, 0),
    tackleSec: n('ArenaTackleSec', 0.9, 0.1), cdMul: n('ArenaMoveCdMul', 0.6, 0.05), syncMin: n('RoomSyncMin', 10, 1) };
}
/** Hiệu quả thật của một phòng theo cấp. */
function roomEff_(cfg, lv) {
  lv = Math.max(1, Math.min(cfg.maxLv, lv || 1));
  return { lv: lv, speed: cfg.speed + cfg.upSpeed * (lv - 1), itemPct: Math.min(100, cfg.itemPct + cfg.upItem * (lv - 1)), goldMul: 1 + cfg.upGold * (lv - 1) / 100,
    maxHours: cfg.maxHours + cfg.upHours * (lv - 1), slots: lv >= cfg.slot3Lv ? 3 : 2 };
}
/** Hệ số nhân theo cấp phòng: 1 + pct% x (lv-1). */
function roomMul_(pct, lv) { return 1 + pct * (Math.max(1, lv) - 1) / 100; }
function roomUpCost_(cfg, lv) { return lv >= cfg.maxLv ? 0 : Math.round(cfg.upBase + cfg.upStep * (lv - 1)); }
var roomColsOk_ = false;
function roomEnsureCols_(sh) {
  if (roomColsOk_) return;
  if (sh.getMaxColumns() < ROOM_NCOL) sh.insertColumnsAfter(sh.getMaxColumns(), ROOM_NCOL - sh.getMaxColumns());
  var H = ['PlayerID', 'RoomNo', 'Slot1', 'Since1', 'Slot2', 'Since2', 'Cap', 'Slot3', 'Since3', 'RobotHp', 'RobotMax', 'RobotSince', 'RobotLv', 'Furn', 'Dps1', 'Dps2', 'Dps3', 'Transport', 'RobotDmg'];
  var cur = sh.getRange(1, 1, 1, ROOM_NCOL).getValues()[0];      // 1 lần đọc hàng tiêu đề (trước đây đọc từng ô)
  for (var i = 6; i < ROOM_NCOL; i++) if (!str_(cur[i])) sh.getRange(1, i + 1).setValue(H[i]);
  roomColsOk_ = true;
}
function roomJson_(x, d) {
  try { var o = JSON.parse(String(x == null ? '' : x)); return (o && typeof o === 'object' && Array.isArray(o) === Array.isArray(d)) ? o : d; } catch (e) { return d; }
}
/** Các phòng của người chơi (tự tạo phòng đầu tiên nếu chưa có). */
function roomRows_(pid) {
  var sh = sheet_(SH.ROOMP), key = String(pid).trim().toLowerCase(), out = [];
  function read() {
    out = [];
    var prs = playerRows_(SH.ROOMP, pid);
    for (var i = 0; i < prs.length; i++) {
      var rowv = prs[i].v;
      var slots = [];
      for (var s = 0; s < ROOM_SLOTS; s++) {
        var c0 = ROOM_SLOT_COL[s] - 1, iid = String(rowv[c0] === undefined ? '' : rowv[c0]).trim();
        slots.push(iid ? { iid: iid, since: num_(rowv[c0 + 1], 0), pps: num_(rowv[ROOM_DPS_COL[s] - 1], 0) } : null);
      }
      var rmax = num_(rowv[10], 0), rhp = num_(rowv[9], 0);
      out.push({ row: prs[i].row, no: num_(rowv[1], out.length + 1), slots: slots, lv: Math.max(1, Math.round(num_(rowv[ROOM_LV_COL - 1], 1))),
        furn: String(rowv[ROOM_FURN_COL - 1] === undefined ? '' : rowv[ROOM_FURN_COL - 1]).split(',').map(function (x) { return x.trim(); }).filter(Boolean),
        trans: roomJson_(rowv[ROOM_TR_COL - 1], []), dmg: roomJson_(rowv[ROOM_DMG_COL - 1], {}),
        robot: rmax > 0 && rhp > 0 ? { hp: rhp, max: rmax, since: num_(rowv[11], 0), lv: Math.max(1, Math.round(num_(rowv[12], 1))) } : null });
    }
  }
  read();
  if (!out.length) { sh.appendRow([pid, 1, '', '', '', '', 1, '', '']); read(); }
  out.sort(function (a, b) { return a.no - b.no; });
  return out;
}
function roomTemplates_() {
  return memo_('roomt', CACHE_TTL, function () {
    var rows = table_(SH.ROOMT), out = [];
    rows.forEach(function (r) { if (String(r[0]).trim() !== '') out.push({ id: str_(r[0]), ten: str_(r[1]), imageId: safeDriveId_(r[2]), biaId: safeDriveId_(r[3]), moTa: str_(r[4]) }); });
    return out;
  });
}
/** Chỉ số thật của 1 Minimon (hàng kho) kèm vật phẩm giữ. */
function roomInstStats_(v, D) {
  var sp = D.mons[str_(v[2])]; if (!sp) return null;
  var lv = num_(v[3], CFG.START_LEVEL), grow = num_(v[16], sp.grow);
  return { sp: sp, stats: holdApply_(rpgScaled({ hp: num_(v[5], sp.hp_base), atk: num_(v[6], sp.atk_base), def: num_(v[7], sp.def_base), satk: num_(v[26], sp.satk_base), sdef: num_(v[27], sp.sdef_base), spe: num_(v[8], sp.spe_base), crit: num_(v[9], sp.crit_base), grow: grow, gd: num_(v[32], 0) }, lv), str_(v[12])) };
}
/** "Điểm sức mạnh" gây ra mỗi giây (không phụ thuộc atk/def/cấp, chỉ chịu ảnh hưởng của tốc độ qua hồi chiêu). v = dòng kho đã đọc. */
function roomPpsRow_(v, D, mv, cfg) {
  var info = roomInstStats_(v, D); if (!info) return 0;
  var cs = clamp_(50 / Math.max(info.stats.spe, 10), cfg.spdMin, cfg.spdMax), pps = ((mv.MV000 && mv.MV000.power > 0) ? mv.MV000.power : 40) / (cfg.tackleSec * cs);      // đòn thường theo power của MV000 trong sheet Move (mặc định 40)
  [str_(v[10], info.sp.move1), str_(v[11], info.sp.move2)].forEach(function (id) {
    var m = mv[id]; if (m && m.power > 0 && String(m.category).toLowerCase() !== 'status') pps += m.power / (Math.max(m.cooldown, 0.5) * cfg.cdMul * cs);
  });
  return pps;
}
function roomPps_(pid, iid, D, mv, cfg) {
  var row = findInstRow_(pid, iid); if (row < 0) return 0;
  return roomPpsRow_(sheet_(SH.INV).getRange(row, 1, 1, invW_(sheet_(SH.INV))).getValues()[0], D, mv, cfg);
}
/** Tính (chưa ghi) sát thương các Minimon trong phòng đã gây cho Robot kể từ lần chốt cuối. Dùng sức đánh đã lưu ở dòng phòng: KHÔNG đọc kho.
 *  rate = máu Robot mất mỗi giây ở thời điểm now (client tự trừ dần giữa các lần chốt). */
function roomRobotCalc_(pid, room, cfg, now) {
  var rb = room.robot, out = { parts: [], tot: 0, dealt: 0, hp: rb ? rb.hp : 0, rate: 0 };
  if (!rb) return out;
  var cap = roomEff_(cfg, room.lv).maxHours * 3600000, D = null, mv = null;
  room.slots.forEach(function (sl, idx) {
    if (!sl) return;
    if (!(sl.pps > 0)) {      // phòng cũ chưa lưu sức đánh: tính 1 lần rồi lưu lại
      if (!D) { D = rpgData_(); mv = {}; moveList_().forEach(function (m) { mv[m.id] = m; }); }
      sl.pps = roomPps_(pid, sl.iid, D, mv, cfg);
      if (sl.pps > 0) { try { var rs = sheet_(SH.ROOMP); roomEnsureCols_(rs); rs.getRange(room.row, ROOM_DPS_COL[idx]).setValue(sl.pps); } catch (e) { } }
    }
    var t0 = Math.max(sl.since, rb.since), t1 = Math.min(now, sl.since + cap);
    if (sl.since + cap > now) out.rate += sl.pps * cfg.dmgPer;
    if (t1 <= t0) return;
    var d = sl.pps * cfg.dmgPer * (t1 - t0) / 1000;
    if (d > 0) { out.parts.push({ iid: sl.iid, d: d }); out.tot += d; }
  });
  out.dealt = Math.min(out.tot, rb.hp); out.hp = rb.hp - out.dealt;
  return out;
}
/** Chốt sát thương vào máu Robot + sổ dame từng Minimon (cột S). removeIid: Minimon vừa rời phòng -> trả phần XP của nó (và của mọi người nếu Robot vỡ).
 *  Không cộng XP/xu ở đây (chỉ ghi 2 chỗ trên sheet phòng); trả về để bên gọi quyết định. Gọi trong khóa. */
function roomRobotAccrue_(pid, room, cfg, now, removeIid) {
  var rb = room.robot, c = roomRobotCalc_(pid, room, cfg, now), sc = c.tot > 0 ? c.dealt / c.tot : 0, sh = sheet_(SH.ROOMP);
  var map = {}; Object.keys(room.dmg || {}).forEach(function (k) { map[k] = room.dmg[k]; });
  c.parts.forEach(function (p) { map[p.iid] = (map[p.iid] || 0) + p.d * sc; });
  var xpTotal = cfg.robotXp * roomMul_(cfg.upRXp, rb.lv) * cfg.xpMul;
  function xpOf(d) { return Math.floor(xpTotal * d / rb.max); }
  var out = { dealt: c.dealt, max: rb.max, hp: c.hp, destroyed: c.hp <= 0.5, gold: 0, shares: [] };
  if (out.destroyed) {
    var gmin = Math.min(cfg.rGMin, cfg.rGMax), gmax = Math.max(cfg.rGMin, cfg.rGMax);
    out.hp = 0; out.gold = Math.round((gmin + Math.floor(Math.random() * (gmax - gmin + 1))) * roomMul_(cfg.upRGold, rb.lv) * cfg.goldMul);
    Object.keys(map).forEach(function (k) { var x = xpOf(map[k]); if (x > 0) out.shares.push({ i: k, xp: x }); });
    sh.getRange(room.row, 10, 1, 4).setValues([['', '', '', '']]);
    sh.getRange(room.row, ROOM_DMG_COL).setValue('');
  } else {
    if (removeIid && map[removeIid] > 0) { var xr = xpOf(map[removeIid]); if (xr > 0) out.shares.push({ i: removeIid, xp: xr }); }
    if (removeIid) delete map[removeIid];
    sh.getRange(room.row, 10, 1, 3).setValues([[c.hp, rb.max, now]]);
    sh.getRange(room.row, ROOM_DMG_COL).setValue(Object.keys(map).length ? JSON.stringify(map) : '');
  }
  return out;
}
/** Chốt cho cả phòng (không có Minimon rời đi): Robot vỡ thì cộng XP cho mọi Minimon đã đánh, trả xu thưởng. Gọi trong khóa. */
function roomRobotSettle_(pid, room, cfg, now) {
  var res = { dmg: 0, destroyed: false, gold: 0, xp: 0, awards: [], hp: 0, max: 0 };
  if (!room || !room.robot) return res;
  var a = roomRobotAccrue_(pid, room, cfg, now, null);
  res.dmg = a.dealt; res.max = a.max; res.hp = a.hp; res.destroyed = a.destroyed; res.gold = a.gold;
  a.shares.forEach(function (x) { var aw = awardXp_(pid, x.i, x.xp); if (aw) { res.awards.push(aw); res.xp += x.xp; } });
  return res;
}

function roomState_(pid) {
  var rows = roomRows_(pid), tpl = roomTemplates_(), cfg = roomCfg_();
  var rooms = rows.map(function (r, i) {
    var t = tpl.length ? tpl[Math.min(i, tpl.length - 1)] : { ten: '', imageId: '', biaId: '' };
    var ef = roomEff_(cfg, r.lv), up = roomUpCost_(cfg, ef.lv), nx = up ? roomEff_(cfg, ef.lv + 1) : null, now0 = Date.now(), rbo = null;
    if (r.robot) { var rc = roomRobotCalc_(pid, r, cfg, now0); rbo = { hp: Math.round(rc.hp), max: r.robot.max, lv: r.robot.lv, done: rc.hp <= 0.5, rate: rc.rate }; }
    var rbShop = { price: Math.round(cfg.robotPrice * roomMul_(cfg.upRPrice, ef.lv)), hp: Math.round(cfg.robotHp * roomMul_(cfg.upRHp, ef.lv)),
      goldMin: Math.round(cfg.rGMin * roomMul_(cfg.upRGold, ef.lv) * cfg.goldMul), goldMax: Math.round(cfg.rGMax * roomMul_(cfg.upRGold, ef.lv) * cfg.goldMul), xp: Math.round(cfg.robotXp * roomMul_(cfg.upRXp, ef.lv) * cfg.xpMul) };
    return { no: r.no, trans: (r.trans || []).map(function (x) { return { iid: x.i, since: x.s, left: x.l, ready: x.sum ? 1 : 0, sum: x.sum || null }; }), ten: t.ten || ('Phòng ' + (i + 1)), imageId: t.imageId, biaId: t.biaId, moTa: t.moTa || '', slots: r.slots.slice(0, ef.slots),
      robot: rbo, robotShop: rbShop, furn: r.furn, xpHour: Math.round(cfg.xpHour * roomMul_(cfg.upRXp, ef.lv) * cfg.xpMul), lv: ef.lv, maxLv: cfg.maxLv, speed: ef.speed, itemPct: ef.itemPct, goldMul: ef.goldMul, maxHours: ef.maxHours, nslots: ef.slots, upCost: up, next: nx };
  });
  var furnCat = ROOM_FURN.map(function (f) { return { id: f.id, ten: f.ten, icon: f.icon, stats: f.stats, price: roomFurnPrice_(), pct: roomFurnPct_() }; });
  return { rooms: rooms, furnCat: furnCat, nextCost: Math.round(cfg.base + cfg.step * rows.length), cfg: { speed: cfg.speed, itemPct: cfg.itemPct, maxHours: cfg.maxHours, slots: 2, syncMin: cfg.syncMin }, now: Date.now() };
}
/** Minimon (instanceId) đang ở phòng nào? Trả {row, no, slot, since, lv} (trans:true nếu đã rời phòng nhưng chưa nhận thu hoạch) hoặc null. */
function roomOf_(pid, instanceId, rows) {
  rows = rows || roomRows_(pid); var id = String(instanceId);
  for (var i = 0; i < rows.length; i++) {
    for (var s = 0; s < ROOM_SLOTS; s++)
      if (rows[i].slots[s] && rows[i].slots[s].iid === id) return { row: rows[i].row, no: rows[i].no, slot: s, since: rows[i].slots[s].since, lv: rows[i].lv };
    for (var t = 0; t < rows[i].trans.length; t++)
      if (String(rows[i].trans[t].i) === id) return { row: rows[i].row, no: rows[i].no, slot: -1, since: rows[i].trans[t].s, lv: rows[i].lv, trans: true };
  }
  return null;
}
function roomIids_(pid) {
  var out = [];
  roomRows_(pid).forEach(function (r) { r.slots.forEach(function (s) { if (s) out.push(s.iid); }); r.trans.forEach(function (x) { out.push(String(x.i)); }); });
  return out;
}
/** Dùng ở các chức năng khác: ném lỗi nếu Minimon đang tập trong phòng. */
function assertNotInRoom_(pid, instanceId) {
  if (typeof raidLocked_ === 'function' && raidLocked_(pid, instanceId)) throw new Error('Minimon đang đi Raid. Hãy gọi về và nhận thưởng trước.');
  var ok = true; try { sheet_(SH.ROOMP); } catch (e) { ok = false; }   // chưa chạy setupAllSheets thì chưa có phòng
  var at = ok ? roomOf_(pid, instanceId) : null;
  if (at && at.trans) throw new Error('Minimon đang vận chuyển về từ Phòng huấn luyện. Hãy vào Phòng huấn luyện bấm "Nhận thu hoạch" trước.');
  if (at) throw new Error('Minimon đang tập trong Phòng huấn luyện. Hãy cho ra khỏi phòng trước.');
}

function roomState(token) {
  return run_(function () {      // chỉ đọc: không khóa để tải nhanh
    var pid = auth_(token), r = roomState_(pid);
    if (r.rooms.some(function (x) { return x.robot && x.robot.done; })) r = roomRobotAuto_(pid) || r;      // Robot đã bị phá: tự chốt thưởng, không cần chờ Minimon rời phòng
    r.success = true; return r;
  });
}
/** Robot bị phá khi Minimon còn ở trong phòng: chốt ngay, cộng xu cho người chơi, chia XP cho các Minimon đã đánh; trả báo cáo cho giao diện. */
function roomRobotAuto_(pid, all) {
  return withLock_(function () {
    var rows = roomRows_(pid), cfg = roomCfg_(), now = Date.now(), gold = 0, reps = [], awards = [];
    rows.forEach(function (room) {
      if (!room.robot) return;
      var c = roomRobotCalc_(pid, room, cfg, now); if (c.hp > 0.5 && !all) return;
      var res = roomRobotSettle_(pid, room, cfg, now);
      if (res.destroyed) { gold += res.gold; awards = awards.concat(res.awards); reps.push({ room: room.no, gold: res.gold, xp: res.xp, max: res.max, minis: res.awards.length }); }
    });
    var total = null;
    if (gold > 0) { var p = getPlayer_(pid); total = num_(p.v[3], 0) + gold; setGold_(p, total, 'Robot phòng tập hỏng: thưởng'); }
    var st = roomState_(pid); st.success = true; st.robotReports = reps; st.awards = awards;
    if (total !== null) st.gold = total;
    return st;
  });
}

/** Chốt sát thương Robot về sheet (client gọi mỗi RoomSyncMin phút và ngầm khi tải game). Rẻ: không đọc kho, chỉ ghi khi có Robot. */
function roomSync(token) {
  return run_(function () {
    var pid = auth_(token);
    return roomRobotAuto_(pid, true);
  });
}

function roomUpgrade(token, roomNo) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      var rows = roomRows_(pid), cfg = roomCfg_(), no = Math.floor(Number(roomNo)), room = rows.filter(function (r) { return r.no === no; })[0];
      if (!room) throw new Error('Không tìm thấy phòng.');
      var lv = Math.min(room.lv, cfg.maxLv), cost = roomUpCost_(cfg, lv);
      if (!cost && lv >= cfg.maxLv) throw new Error('Phòng đã đạt cấp tối đa.');
      var p = getPlayer_(pid), have = num_(p.v[3], 0);
      if (have < cost) throw new Error('Không đủ xu: cần ' + cost + ', đang có ' + have + '.');
      var sh = sheet_(SH.ROOMP); roomEnsureCols_(sh);
      sh.getRange(room.row, ROOM_LV_COL).setValue(lv + 1);
      setGold_(p, have - cost, 'Nâng cấp phòng tập');
      var r = roomState_(pid); r.success = true; r.gold = have - cost; r.message = 'Phòng ' + no + ' lên cấp ' + (lv + 1) + ' (-' + cost + ' xu).';
      return r;
    });
  });
}

function roomBuyRobot(token, roomNo) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      var rows = roomRows_(pid), cfg = roomCfg_(), no = Math.floor(Number(roomNo)), room = rows.filter(function (r) { return r.no === no; })[0];
      if (!room) throw new Error('Không tìm thấy phòng.');
      if (room.robot) throw new Error('Phòng này đã có Robot luyện tập.');
      var lv = Math.min(room.lv, cfg.maxLv), cost = Math.round(cfg.robotPrice * roomMul_(cfg.upRPrice, lv)), hp = Math.round(cfg.robotHp * roomMul_(cfg.upRHp, lv));
      var p = getPlayer_(pid), have = num_(p.v[3], 0);
      if (have < cost) throw new Error('Không đủ xu: cần ' + cost + ', đang có ' + have + '.');
      var sh = sheet_(SH.ROOMP); roomEnsureCols_(sh);
      sh.getRange(room.row, 10, 1, 4).setValues([[hp, hp, Date.now(), lv]]); sh.getRange(room.row, ROOM_DMG_COL).setValue('');
      setGold_(p, have - cost, 'Lắp Robot luyện tập');
      var r = roomState_(pid); r.success = true; r.gold = have - cost; r.message = 'Đã lắp Robot luyện tập (' + hp + ' máu) vào phòng ' + no + ' (-' + cost + ' xu).';
      return r;
    });
  });
}

function roomBuyFurn(token, roomNo, furnId) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      var rows = roomRows_(pid), no = Math.floor(Number(roomNo)), room = rows.filter(function (r) { return r.no === no; })[0];
      if (!room) throw new Error('Không tìm thấy phòng.');
      var f = ROOM_FURN.filter(function (x) { return x.id === String(furnId); })[0];
      if (!f) throw new Error('Nội thất không hợp lệ.');
      if (room.furn.indexOf(f.id) >= 0) throw new Error('Phòng này đã có ' + f.ten + '.');
      var cost = roomFurnPrice_(), p = getPlayer_(pid), have = num_(p.v[3], 0);
      if (have < cost) throw new Error('Không đủ xu: cần ' + cost + ', đang có ' + have + '.');
      var sh = sheet_(SH.ROOMP); roomEnsureCols_(sh);
      sh.getRange(room.row, ROOM_FURN_COL).setValue(room.furn.concat([f.id]).join(','));
      setGold_(p, have - cost, 'Lắp đồ nội thất phòng tập');
      var r = roomState_(pid); r.success = true; r.gold = have - cost; r.message = 'Đã lắp ' + f.ten + ' vào phòng ' + no + ' (-' + cost + ' xu).';
      return r;
    });
  });
}

function roomBuy(token) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      var rows = roomRows_(pid), cfg = roomCfg_(), cost = Math.round(cfg.base + cfg.step * rows.length);
      var p = getPlayer_(pid), have = num_(p.v[3], 0);
      if (have < cost) throw new Error('Không đủ xu: cần ' + cost + ', đang có ' + have + '.');
      var rsh = sheet_(SH.ROOMP); roomEnsureCols_(rsh); rsh.appendRow([pid, rows.length + 1, '', '', '', '', 1, '', '']);
      setGold_(p, have - cost, 'Mua phòng tập');
      var r = roomState_(pid); r.success = true; r.gold = have - cost; r.message = 'Đã mua phòng thứ ' + (rows.length + 1) + ' (-' + cost + ' xu).';
      return r;
    });
  });
}

function roomEnter(token, roomNo, instanceId) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      var rows = roomRows_(pid), no = Math.floor(Number(roomNo)), room = rows.filter(function (r) { return r.no === no; })[0];
      if (!room) throw new Error('Không tìm thấy phòng.');
      var cfg = roomCfg_(), ns = roomEff_(cfg, room.lv).slots, free = room.slots.slice(0, ns).indexOf(null);
      if (free < 0) throw new Error('Phòng đã đầy.');
      var at0 = roomOf_(pid, instanceId, rows);
      if (at0 && at0.trans) throw new Error('Minimon đang vận chuyển về, hãy bấm "Nhận thu hoạch" trước.');
      if (at0) throw new Error('Minimon này đang ở trong một phòng rồi.');
      var irow = findInstRow_(pid, instanceId);
      if (irow < 0) throw new Error('Không tìm thấy Minimon trong kho.');
      var v = sheet_(SH.INV).getRange(irow, 1, 1, invW_(sheet_(SH.INV))).getValues()[0];
      if (str_(v[14], 'Live') !== 'Live') throw new Error('Minimon này không còn trong kho.');
      if (rpgBusy_(pid, instanceId)) throw new Error('Minimon đang trong lượt Phiêu lưu, kết thúc lượt đó trước.');
      assertNotInRoom_(pid, instanceId); hubGuard_(pid, instanceId);
      var now = Date.now(), mv = {}; moveList_().forEach(function (m) { mv[m.id] = m; });
      var pps = roomPpsRow_(v, rpgData_(), mv, cfg);        // lưu sức đánh ngay lúc vào phòng: tính Robot sau này khỏi đọc kho
      var esh = sheet_(SH.ROOMP); roomEnsureCols_(esh);
      esh.getRange(room.row, ROOM_SLOT_COL[free], 1, 2).setValues([[String(instanceId), now]]);
      esh.getRange(room.row, ROOM_DPS_COL[free]).setValue(pps);
      var r = roomState_(pid); r.success = true; r.message = 'Đã cho Minimon vào phòng.';
      return r;
    });
  });
}

function roomPickItem_(items) {
  var tot = 0; items.forEach(function (i) { if (i.tyLe > 0) tot += i.tyLe; });
  if (tot <= 0) return null;
  var r = Math.random() * tot, cum = 0;
  for (var i = 0; i < items.length; i++) { if (items[i].tyLe <= 0) continue; cum += items[i].tyLe; if (r < cum) return items[i]; }
  return null;
}

/** Làm nốt việc nặng khi người chơi bấm "Nhận thu hoạch": hồi máu/PP/nghỉ, nhặt đồ, nội thất, XP/xu theo giờ, XP Robot. Tính theo mốc rec.l (lúc rời phòng) nên kết quả không đổi dù nhận trễ. Gọi trong khóa. */
function roomHarvest_(pid, room, rec, cfg0) {
  var instanceId = String(rec.i), at = { since: rec.s, lv: rec.lv, row: room.row };
  {
      var ef = roomEff_(cfg0, at.lv), cfg = { speed: ef.speed, itemPct: ef.itemPct, maxHours: ef.maxHours, goldMin: cfg0.goldMin, goldMax: cfg0.goldMax };
      var now = rec.l, el = Math.max(0, now - at.since), eff = Math.min(el, cfg.maxHours * 3600000), extra = eff * (cfg.speed - 1);
      var sum = { elapsedMs: el, effectiveMs: eff, capped: el > eff, speed: cfg.speed, hpGain: 0, hp: null, hpMax: null, ppGain: 0, restCutMs: 0, rolls: 0, pct: cfg.itemPct, items: [], gold: 0, goldTotal: null };
      var irow = findInstRow_(pid, instanceId), sh = sheet_(SH.INV);
      if (irow > 0) {
        var v = sh.getRange(irow, 1, 1, invW_(sheet_(SH.INV))).getValues()[0];
        // máu và PP của Phiêu lưu: lùi mốc hồi về trước `extra` để hồi thêm phần x(speed-1)
        var D = rpgData_(), sp = D.mons[str_(v[2])];
        if (sp && extra > 0) {
          var rc = rpgCfg_(), lv = num_(v[3], CFG.START_LEVEL), grow = num_(v[16], sp.grow);
          var stats = holdApply_(rpgScaled({ hp: num_(v[5], sp.hp_base), atk: num_(v[6], sp.atk_base), def: num_(v[7], sp.def_base), satk: num_(v[26], sp.satk_base), sdef: num_(v[27], sp.sdef_base), spe: num_(v[8], sp.spe_base), crit: num_(v[9], sp.crit_base), grow: grow, gd: num_(v[32], 0) }, lv), str_(v[12]));
          var cur = (v[RPG_COL - 1] === '' || v[RPG_COL - 1] === null) ? null : num_(v[RPG_COL - 1], 0);
          if (cur !== null && cur < stats.hp) {
            var at0 = num_(v[RPG_COL], now);
            var h0 = rpgRegen(cur, at0, stats.hp, rc.hpMin * 60000, now), h1 = rpgRegen(cur, at0 - extra, stats.hp, rc.hpMin * 60000, now);
            sh.getRange(irow, RPG_COL, 1, 2).setValues([[h1.v, h1.at]]);
            sum.hpGain = h1.v - h0.v; sum.hp = h1.v; sum.hpMax = stats.hp;
          }
          var ids = [str_(v[10], sp.move1), str_(v[11], sp.move2)];
          var mx = ids.map(function (id) { var m = D.moves[id]; return m && m.pp > 0 ? m.pp : 20; });
          var pcur = [v[RPG_COL + 1] === '' ? null : num_(v[RPG_COL + 1], 0), v[RPG_COL + 2] === '' ? null : num_(v[RPG_COL + 2], 0)];
          if (pcur.some(function (x) { return x !== null; })) {
            var pat = num_(v[RPG_COL + 3], now), u = rc.ppMin * 60000;
            var p0 = rpgRegenPP(pcur, mx, pat, u, now), p1 = rpgRegenPP(pcur, mx, pat - extra, u, now);
            sh.getRange(irow, RPG_COL + 2, 1, 3).setValues([[p1.pp[0], p1.pp[1], p1.at]]);
            sum.ppGain = (p1.pp[0] - p0.pp[0]) + (p1.pp[1] - p0.pp[1]);
          }
        }
        // thời gian nghỉ: rút ngắn thêm `extra`
        var until = num_(v[19], 0);
        if (until > now && extra > 0) {
          var cut = Math.min(extra, until - now), nu = until - extra;
          sh.getRange(irow, 20, 1, 2).setValues([[nu > now + 1000 ? nu : 0, nu > now + 1000 ? num_(v[20], 1) : 1]]);
          sum.restCutMs = cut;
        }
      }
      // nhặt đồ: mỗi đủ 1 giờ tung 1 lần
      sum.rolls = Math.floor(eff / 3600000);
      if (sum.rolls > 0 && cfg.itemPct > 0) {
        var items = itemList_(), mine = myItems_(pid), dirty = {}, got = {};
        for (var i = 0; i < sum.rolls; i++) {
          if (Math.random() * 100 < cfg.itemPct) {
            var it = roomPickItem_(items);
            if (it) { mine[it.id] = (mine[it.id] || 0) + 1; dirty[it.id] = 1; got[it.id] = (got[it.id] || 0) + 1; }
          }
        }
        Object.keys(dirty).forEach(function (k) { setItemCount_(pid, k, mine[k]); });
        Object.keys(got).forEach(function (k) { sum.items.push({ id: k, ten: (itemMap_()[k] || {}).ten || k, n: got[k] }); });
      }
      // Robot luyện tập: chốt sát thương của mọi Minimon trong phòng (có thể phá xong -> nhận xu), chia XP theo đóng góp
      var awards = [], rxp = 0;
      (rec.sh || []).forEach(function (x) {       // phần XP Robot đã chốt lúc rời phòng (của chính Minimon này, và của mọi Minimon nếu Robot vỡ)
        if (x.xp > 0) { var ax = awardXp_(pid, x.i, x.xp); if (ax) { awards.push(ax); rxp += x.xp; } }
      });
      sum.robot = { dmg: Math.round(rec.rd || 0), destroyed: !!rec.rv, gold: rec.rg || 0, xp: rxp, hp: Math.round(rec.rh || 0), max: rec.rm || 0 };
      sum.gold += rec.rg || 0;
      // Nội thất: tập đủ 1 giờ thì nhận buff cho 1 lần Đấu trường + 1 lần Phiêu lưu
      sum.furn = [];
      if (eff >= 3600000 && room && room.furn.length && irow > 0) {
        var fs = {}, fpct = roomFurnPct_();
        room.furn.forEach(function (fid) {
          var fd = ROOM_FURN.filter(function (x) { return x.id === fid; })[0];
          if (fd) { fd.stats.forEach(function (k) { fs[k] = (fs[k] || 0) + fpct; }); sum.furn.push({ ten: fd.ten, icon: fd.icon, stats: fd.stats }); }
        });
        if (sum.furn.length) {
          if (sh.getMaxColumns() < TB_COL) sh.insertColumnsAfter(sh.getMaxColumns(), TB_COL - sh.getMaxColumns());
          if (!str_(sh.getRange(1, TB_COL).getValue())) sh.getRange(1, TB_COL).setValue('TrainBuff');
          sh.getRange(irow, TB_COL).setValue(JSON.stringify({ s: fs, a: 1, r: 1 }));
          sum.furnPct = fpct;
        }
      }
      // XP theo giờ cho Minimon rời phòng
      if (sum.rolls > 0 && cfg0.xpHour > 0) {
        sum.xpHour = Math.round(cfg0.xpHour * roomMul_(cfg0.upRXp, at.lv) * cfg0.xpMul) * sum.rolls;
        var ah = awardXp_(pid, instanceId, sum.xpHour); if (ah) awards.push(ah);
      }
      // xu thưởng: mỗi đủ 1 giờ huấn luyện nhận ngẫu nhiên goldMin..goldMax xu
      if (sum.rolls > 0 && cfg.goldMax > 0) {
        var gmin = Math.min(cfg.goldMin, cfg.goldMax), gmax = Math.max(cfg.goldMin, cfg.goldMax);
        for (var gi = 0; gi < sum.rolls; gi++) sum.gold += Math.round((gmin + Math.floor(Math.random() * (gmax - gmin + 1))) * ef.goldMul * cfg0.goldMul);
      }
      if (sum.gold > 0) {
        var gp = getPlayer_(pid), gnow = num_(gp.v[3], 0) + sum.gold;
        setGold_(gp, gnow, 'Thưởng giờ huấn luyện');
        sum.goldTotal = gnow;
      }
      sum.awards = awards; sum.iid = instanceId;
    return sum;
  }
}

function roomLeave(token, instanceId) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {      // đường nhanh: chỉ chốt Robot + ghi hàng chờ; việc nặng làm ở roomCollect
      var rows = roomRows_(pid), id = String(instanceId), room = null, idx = -1;
      rows.forEach(function (r) { r.slots.forEach(function (sl, i) { if (sl && sl.iid === id) { room = r; idx = i; } }); });
      if (!room) {
        if (roomOf_(pid, id, rows)) throw new Error('Minimon đang vận chuyển về, hãy bấm "Nhận thu hoạch".');
        throw new Error('Minimon này không ở trong phòng nào.');
      }
      var cfg0 = roomCfg_(), now = Date.now(), sl = room.slots[idx], sh = sheet_(SH.ROOMP); roomEnsureCols_(sh);
      var rec = { i: id, s: sl.since, l: now, lv: room.lv };
      if (room.robot) {
        var ac = roomRobotAccrue_(pid, room, cfg0, now, id);
        rec.rd = ac.dealt; rec.rh = ac.hp; rec.rm = ac.max; rec.rv = ac.destroyed ? 1 : 0; rec.rg = ac.gold; rec.sh = ac.shares;
      }
      sh.getRange(room.row, ROOM_SLOT_COL[idx], 1, 2).setValues([['', '']]);
      sh.getRange(room.row, ROOM_DPS_COL[idx]).setValue('');
      sh.getRange(room.row, ROOM_TR_COL).setValue(JSON.stringify(room.trans.concat([rec])));
      var r = roomState_(pid); r.success = true; r.message = 'Minimon đang vận chuyển về. Bấm "Nhận thu hoạch" để nhận kết quả.';
      return r;
    });
  });
}

/** Tính sẵn phần nặng của thu hoạch cho mọi Minimon đang vận chuyển (chạy ngầm sau khi rời phòng). Kết quả lưu vào bản ghi (rec.sum) nên roomCollect chỉ còn trả kết quả. Làm xong bản ghi nào ghi ngay bản ghi đó: gọi lại không tính đôi. */
function roomPrepare(token) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      var rows = roomRows_(pid), cfg0 = roomCfg_(), sh = sheet_(SH.ROOMP);
      rows.forEach(function (room) {
        var left = room.trans.slice();
        left.forEach(function (rec) {
          if (rec.sum) return;
          rec.sum = roomHarvest_(pid, room, rec, cfg0);
          sh.getRange(room.row, ROOM_TR_COL).setValue(JSON.stringify(left));
        });
      });
      var r = roomState_(pid); r.success = true;
      return r;
    });
  });
}

/** Nhận thu hoạch của mọi Minimon đang vận chuyển (mở khóa chúng). */
function roomCollect(token) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      var rows = roomRows_(pid), cfg0 = roomCfg_(), sums = [], sh = sheet_(SH.ROOMP);
      rows.forEach(function (room) {
        var left = room.trans.slice();
        while (left.length) {
          var rec = left[0];
          sums.push(rec.sum || roomHarvest_(pid, room, rec, cfg0));      // đã tính sẵn ở roomPrepare thì chỉ việc trả kết quả
          left.shift();
          sh.getRange(room.row, ROOM_TR_COL).setValue(left.length ? JSON.stringify(left) : '');      // xong bản ghi nào xóa bản ghi đó: lỗi giữa chừng cũng không nhận đôi
        }
      });
      var r = roomState_(pid); r.success = true; r.summaries = sums;
      if (sums.length) {
        r.inventory = inventoryList_(pid); r.myItems = myItems_(pid); r.gold = num_(getPlayer_(pid).v[3], 0);
        r.message = 'Đã nhận thu hoạch của ' + sums.length + ' Minimon.';
      }
      return r;
    });
  });
}