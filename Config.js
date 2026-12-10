/* =====================================================================
 *  CẤU HÌNH (sheet Config: Key | Value)
 *  TypeIconsId = File ID Google Drive của 1 PNG 768x384 chứa 18 icon hệ (6 cột x 3 hàng, mỗi ô 128x128)
 * ===================================================================== */

var cfgMem_ = null;
/** Toàn bộ sheet Config -> {Key: giá trị thô}. Đọc sheet đúng 1 lần (rồi nằm trong bộ nhớ đệm CACHE_TTL_CFG giây). Khóa trùng: dòng đầu thắng. */
function configRaw_() {
  if (cfgMem_) return cfgMem_;
  cfgMem_ = memo_('cfg', CACHE_TTL_CFG, function () {
    var sh = getSS_().getSheetByName(SH.CONFIG), m = {};
    if (sh && sh.getLastRow() >= 2) sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(function (r) {
      var k = str_(r[0]); if (k && m[k] === undefined) m[k] = r[1];
    });
    return m;
  });
  return cfgMem_;
}
function configGet_(key) {
  var m = configRaw_();
  return m[key] === undefined ? '' : str_(m[key]);
}

/** Nhận File ID thô, link Drive, TÊN ASSET có trong sheet AssetDuo (vd S1, ICONA1) hoặc URL ảnh https trực tiếp (vd link GitHub); không bao giờ ném lỗi (trả '' nếu không nhận ra). */
function safeDriveId_(text) {
  var s = str_(text);
  if (!s) return '';
  if (/^https:\/\//i.test(s) && !/drive\.google\.com|docs\.google\.com|googleusercontent\.com/i.test(s)) return s;   // URL trực tiếp (GitHub...): giữ nguyên
  try { return extractDriveId_(s); } catch (e) { }
  try { if (typeof duoHas_ === 'function' && duoHas_(s)) return s; } catch (e2) { }                                       // tên asset trong AssetDuo: giữ nguyên
  return '';
}

function typeIcons_() {
  var id = safeDriveId_(configGet_('TypeIconsId'));
  var cols = Math.max(1, Math.floor(num_(configGet_('TypeIconsCols'), 6)) || 6);
  var rows = Math.max(1, Math.floor(num_(configGet_('TypeIconsRows'), 3)) || 3);
  var ord = configGet_('TypeIconsOrder').split(/[,;\n]/).map(function (s) { return s.trim(); }).filter(Boolean);
  return { id: id, url: id ? driveViewUrl_(id) : '', cols: cols, rows: rows, order: ord.length ? ord : TYPES };
}

function extractDriveId_(text) {
  var s = str_(text);
  if (!s) return '';
  var m = s.match(/\/d\/([A-Za-z0-9_-]+)/) || s.match(/[?&]id=([A-Za-z0-9_-]+)/);
  if (m) return m[1];
  if (/^[A-Za-z0-9_-]{10,}$/.test(s)) return s;
  throw new Error('Không nhận ra File ID. Dán File ID hoặc link chia sẻ của Google Drive.');
}

function setConfig(token, key, value) {
  return run_(function () {
    var pid = auth_(token);
    if (!isAdmin_(pid)) throw new Error('Chỉ Admin mới được đổi cấu hình.');
    if (key !== 'TypeIconsId') throw new Error('Khóa cấu hình không hợp lệ.');
    var v = extractDriveId_(value);
    return withLock_(function () {
      var sh = sheet_(SH.CONFIG), last = sh.getLastRow(), row = -1;
      if (last >= 2) {
        var rows = sh.getRange(2, 1, last - 1, 1).getValues();
        for (var i = 0; i < rows.length; i++) if (str_(rows[i][0]) === key) { row = i + 2; break; }
      }
      if (row < 0) sh.appendRow([key, v]); else sh.getRange(row, 2).setValue(v);
      clearGameCache();
      return { success: true, typeIcons: typeIcons_(), message: v ? 'Đã lưu File ID icon hệ.' : 'Đã xóa File ID icon hệ.' };
    });
  });
}