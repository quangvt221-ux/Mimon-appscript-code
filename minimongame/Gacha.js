/* =====================================================================
 *  GACHA - quay Minimon ngẫu nhiên bằng Vé gacha
 *  gachaStatus(token)          : số vé, bảng tỉ lệ của pool
 *  gachaRoll(token, reqId)     : dùng 1 vé -> 1 Minimon ngẫu nhiên Lv GachaLevel (mặc định 3), IV (đặc tính) và Ability ngẫu nhiên (cùng cách như mua ở shop)
 *
 *  Vé: item ID "GachaTicket" (sheet Item). Tỉ lệ rơi: cột H (TyLeRoi) của sheet Item như mọi item khác.
 *  Pool: chỉ Minimon có DoHiem = Common (kể cả con GiaMua = 0 chỉ có từ gacha, miễn là Common). Rare và độ hiếm khác không vào pool.
 *  Trọng số w: GiaMua > 0 -> w = GiaMua ; GiaMua <= 0 -> w = GachaZeroWeight (500).
 *  Trọng số CÀNG CAO CÀNG KHÓ TRÚNG:   xác suất = (1 / w^GachaPow) / tổng (1 / w^GachaPow)   (GachaPow mặc định 1)
 *    Ví dụ: con giá 100 (w=100) dễ trúng gấp 5 lần con giá 0 (w=500) hoặc con giá 500.
 *  Config (đều có mặc định): GachaLevel 3 | GachaZeroWeight 500 | GachaPow 1 | GachaZeroRefund 250 (số xu thả con giá 0; con giá > 0 vẫn = GiaMua/2) | GachaTicketId GachaTicket
 *  Không quay nhiều lần một lúc, không pity, không đổi Minimon trùng (chỉ thả lấy xu).
 * ===================================================================== */

function gachaCfg_() {
  var m = configRaw_();
  function n(k, d, mn) { var v = parseFloat(String(m[k] === undefined ? '' : m[k]).replace(',', '.')); return isFinite(v) && v >= mn ? v : d; }
  var tid = String(m.GachaTicketId === undefined ? '' : m.GachaTicketId).trim();
  return { level: Math.max(1, Math.round(n('GachaLevel', 3, 1))), zeroW: n('GachaZeroWeight', 500, 1), pow: n('GachaPow', 1, 0.1), zeroRefund: Math.round(n('GachaZeroRefund', 250, 0)), ticketId: tid || 'GachaTicket' };
}
function gachaTicketId_(c) {
  var id = ''; itemList_().forEach(function (i) { if (String(i.id).toLowerCase() === String(c.ticketId).toLowerCase()) id = i.id; });
  return id;
}
/** Pool + xác suất: [{ id, w, p }] (p: 0..1, tổng = 1). */
function gachaPool_(mons, c) {
  var out = [], sum = 0;
  mons.forEach(function (m) {
    var r = String(m.doHiem || '').toLowerCase();
    if (r !== 'common') return;      // chỉ Minimon DoHiem = Common (không Rare, không Creep...)
    var w = m.gia > 0 ? m.gia : c.zeroW, q = 1 / Math.pow(w, c.pow);
    out.push({ id: m.id, w: w, q: q }); sum += q;
  });
  out.forEach(function (o) { o.p = o.q / sum; delete o.q; });
  return out;
}
function gachaPick_(pool) {
  var x = Math.random(), cum = 0;
  for (var i = 0; i < pool.length; i++) { cum += pool[i].p; if (x < cum) return pool[i]; }
  return pool[pool.length - 1];
}

function gachaStatus(token) {
  return run_(function () {
    var pid = auth_(token), c = gachaCfg_(), tid = gachaTicketId_(c), mine = myItems_(pid), pool = gachaPool_(minimonList_(), c);
    return { success: true, ticketId: tid, tickets: tid ? (mine[tid] || 0) : 0, level: c.level, pool: pool.map(function (o) { return { id: o.id, w: o.w, p: o.p }; }), serverNow: Date.now() };
  });
}

function gachaRoll(token, reqId) {
  return run_(function () {
    var pid = auth_(token);
    return withLock_(function () {
      return dedup_(pid, reqId, function () {
        var c = gachaCfg_(), tid = gachaTicketId_(c);
        if (!tid) throw new Error('Chưa có vật phẩm "' + c.ticketId + '" trong sheet Item.');
        var mine = myItems_(pid);
        if ((mine[tid] || 0) < 1) throw new Error('Bạn không có Vé gacha.');
        var mons = minimonList_(), pool = gachaPool_(mons, c);
        if (!pool.length) throw new Error('Pool gacha đang trống.');
        var p = getPlayer_(pid), cap = invCap_(p.v[8]);
        if (inventoryList_(pid, mons).length >= cap) throw new Error('Kho đã đầy (' + cap + '/' + cap + '). Hãy thả bớt hoặc mở rộng kho trước khi quay.');
        var pick = gachaPick_(pool), mon = null;
        mons.forEach(function (m) { if (m.id === pick.id) mon = m; });
        if (!mon) throw new Error('Minimon trúng thưởng không còn tồn tại.');
        var inst = addInstance_(pid, mon), row = findInstRow_(pid, inst.instanceId);
        if (row > 0) sheet_(SH.INV).getRange(row, 4).setValue(c.level);
        inst.level = c.level;
        setItemCount_(pid, tid, mine[tid] - 1); mine[tid]--;
        return { success: true, instance: inst, chance: pick.p, w: pick.w, tickets: mine[tid], myItems: mine, ability: inst.ability || '' };
      });
    });
  });
}