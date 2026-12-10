/* =====================================================================
 *  QUẢN LÝ MINIMON (chỉ Admin)
 * ===================================================================== */

function pick_(obj, keys) {
  for (var i = 0; i < keys.length; i++) if (obj[keys[i]] !== undefined && obj[keys[i]] !== null) return obj[keys[i]];
  return undefined;
}

/** Thêm mới hoặc cập nhật 1 Minimon (ID trùng thì cập nhật). Gọi bên trong withLock_. */
function upsertMinimon_(p) {
  var id = str_(p.id), ten = str_(p.ten);
  if (!/^[A-Za-z0-9_]{2,20}$/.test(id)) throw new Error('ID không hợp lệ (chỉ chữ, số, gạch dưới).');
  if (!ten) throw new Error('Thiếu tên Minimon (' + id + ').');
  var heRaw = str_(p.he, 'Normal') + (p.he2 ? '/' + str_(p.he2) : '');
  var heList = parseTypes_(heRaw);
  String(heRaw).split(/[\/,;|\s]+/).forEach(function (t) {
    t = t.trim();
    if (t && TYPES.indexOf(t.charAt(0).toUpperCase() + t.slice(1).toLowerCase()) < 0) throw new Error(id + ': hệ "' + t + '" không nằm trong 18 hệ chuẩn.');
  });
  var he = heList.join('/');
  var moveIds = {};
  moveList_().forEach(function (m) { moveIds[m.id] = true; });
  var m1 = str_(p.move1), m2 = str_(p.move2);
  if (!moveIds[m1] || !moveIds[m2]) throw new Error(id + ': move1/move2 phải có trong sheet Move.');
  var sid = str_(pick_(p, ['spriteSheetId', 'SpriteSheetId']));
  if (sid === SPRITE_PLACEHOLDER) sid = '';
  var vals = {
    ID: id, Ten: ten, He: he,
    HP_base: num_(p.hp_base, 450), ATK_base: num_(p.atk_base, 40), DEF_base: num_(p.def_base, 40),
    SATK_base: num_(p.satk_base, num_(p.atk_base, 40)), SDEF_base: num_(p.sdef_base, num_(p.def_base, 40)),
    SPE_base: num_(p.spe_base, 40), CRIT_base: num_(p.crit_base, 5),
    Grow: num_(p.grow, 7), EvoLev: num_(p.evoLev, 0), Move1: m1, Move2: m2,
    Range_basic: num_(p.range_basic, 55), GiaMua: num_(p.gia, 100), DoHiem: str_(p.doHiem, 'Common'), MoTa: str_(p.moTa),
    SpriteSheetId: sid,
    AnimFps: num_(pick_(p, ['animFps', 'AnimFps']), 8), FrameW: num_(pick_(p, ['frameW', 'FrameW']), 256), FrameH: num_(pick_(p, ['frameH', 'FrameH']), 256),
    SheetCols: num_(pick_(p, ['sheetCols', 'SheetCols']), 4), SheetRows: num_(pick_(p, ['sheetRows', 'SheetRows']), 6),
    IconId: str_(pick_(p, ['iconId', 'IconId']))
  };
  var sh = sheet_(SH.MINIMON), c = colIdx_(SH.MINIMON, MINI_LEGACY), existing = findRow_(SH.MINIMON, 1, id);
  var width = Math.max(sh.getLastColumn(), 25), row = [];
  if (existing > 0) row = sh.getRange(existing, 1, 1, width).getValues()[0];
  else for (var k = 0; k < width; k++) row.push('');
  Object.keys(vals).forEach(function (name) { var i = c(name); if (i >= 0 && i < width) row[i] = vals[name]; });
  if (existing > 0) {
    sh.getRange(existing, 1, 1, width).setValues([row]);
    return { id: id, ten: ten, updated: true };
  }
  sh.appendRow(row);
  return { id: id, ten: ten, updated: false };
}

function addMinimon(token, payload) {
  return run_(function () {
    var pid = auth_(token);
    if (!isAdmin_(pid)) throw new Error('Chỉ Admin mới được thêm Minimon.');
    var r = withLock_(function () { return upsertMinimon_(payload || {}); });
    clearGameCache();
    return { success: true, updated: r.updated, message: (r.updated ? 'Đã cập nhật ' : 'Đã thêm ') + r.ten + ' (' + r.id + ')' };
  });
}

/** Import 1 hoặc nhiều Minimon từ JSON mẫu: {"minimon":[...]} hoặc mảng hoặc 1 object. */
function importMinimonJson(token, jsonText) {
  return run_(function () {
    var pid = auth_(token);
    if (!isAdmin_(pid)) throw new Error('Chỉ Admin mới được import Minimon.');
    var data;
    try { data = (typeof jsonText === 'string') ? JSON.parse(jsonText) : jsonText; }
    catch (e) { throw new Error('JSON lỗi: ' + e.message); }
    var list = Array.isArray(data) ? data : (data && data.minimon ? data.minimon : [data]);
    if (!list.length) throw new Error('Không có Minimon nào để import.');
    return withLock_(function () {
      var added = 0, updated = 0;
      list.forEach(function (it, idx) {
        try {
          var r = upsertMinimon_(it || {});
          if (r.updated) updated++; else added++;
        } catch (e) {
          throw new Error('Mục #' + (idx + 1) + ': ' + e.message + ' (chưa ghi mục nào từ mục này trở đi)');
        }
      });
      clearGameCache();
      return { success: true, added: added, updated: updated, message: 'Đã thêm ' + added + ', cập nhật ' + updated + ' Minimon.' };
    });
  });
}