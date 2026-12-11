/* =====================================================================
 *  KHO ASSET (sheet "Asset")
 *  Mỗi dòng = 1 ảnh (thường là ảnh ghép nhiều icon/khung). Các ô gọi ảnh (Minimon.IconId, Item.IconId, sau này VFX...) ghi "mã gọi", xem hướng dẫn ở đầu phần phân tích.
 *  Asset: A AssetID | B Src (File ID / link Google Drive / URL ảnh) | C Cols | D Rows | E Frames | F FrameW | G FrameH | H FPS | I MoTa
 *         + tuỳ chọn (VFX trạng thái V3): J StIntro | K StLoop | L StOutro | M StFps | N StBack | O StFront  (xem chú thích trong js_movefx)
 *    Cols/Rows: số cột / số hàng của lưới. Bỏ trống thì tự suy ra từ kích thước ảnh / FrameW, FrameH.
 *    Frames: số khung thật sự có (ô cuối có thể trống); chỉ dùng cho mã "*" (mọi khung). Bỏ trống = Cols x Rows.
 *    FPS: tốc độ mặc định khi mã gọi không ghi @fps (bỏ trống = 8).
 *  Dữ liệu được giữ trong bộ nhớ đệm (CACHE_TTL); sửa sheet xong chạy clearGameCache() để thấy ngay.
 * ===================================================================== */

/* ===== Kho asset: phân tích mã gọi (dùng chung client + server) =====
 * Mã gọi:  ASSET[#CxR][:KHUNG][@FPS][~]
 *   ASSET  = ID trong sheet Asset (F001...) HOẶC File ID / link Drive / URL ảnh trực tiếp
 *   #CxR   = lưới (số cột x số hàng) - chỉ cần khi ASSET là ID/link thô (không có trong sheet Asset)
 *   KHUNG  = đoạn nối bằng "+": mỗi đoạn "cột.hàng", cột/hàng có thể là số, khoảng a-b (xuôi hoặc ngược) hoặc * (hết)
 *            "3.2" = 1 khung | "1-5.2" = động c1..c5 hàng 2 | "1-5.2+1.3" = thêm c1 hàng 3 | "1-4.2-3" = hàng 2 rồi hàng 3 | "*" = mọi khung
 *   @FPS   = tốc độ (khung/giây), ghi đè cột FPS của sheet Asset
 *   ~      = chạy xuôi rồi ngược (ping-pong)
 */
function asParse(code, map) {
  var s = String(code == null ? '' : code).trim();
  if (!s) return null;
  var url = '', m = /(https?:\/\/.+?|data:image\/[^\s]+?)(?=:[\d*]|@[\d.]|~|#\d+x\d|\s|$)/.exec(s);
  if (m) { url = m[1]; s = s.replace(m[1], 'U'); }
  s = s.replace(/\s+/g, '');
  m = /^([^:@#~]*)(?:#(\d+)x(\d+))?(?::([0-9*+.\-]+))?(?:@(\d+(?:\.\d+)?))?(~)?$/.exec(s);
  if (!m) return { err: 'Sai cú pháp mã gọi' };
  var id = m[1], grid = m[2] ? [+m[2], +m[3]] : null, spec = m[4] || '', fps = m[5] ? +m[5] : 0, pp = !!m[6];
  var a = null, src = '', cols = 0, rows = 0, fw = 0, fh = 0, tot = 0, afps = 0, asset = '';
  if (!url && map && map[id]) {
    a = map[id]; asset = id; src = a.src || ''; cols = a.cols || 0; rows = a.rows || 0; fw = a.fw || 0; fh = a.fh || 0; tot = a.frames || 0; afps = a.fps || 0;
    if (!src) return { err: 'Asset ' + id + ' chưa có link/ID ảnh' };
  } else {
    if (!url && !id) return null;
    if (!grid && !spec && !fps && !pp) return null;      // chỉ là File ID/link trơn: không phải mã gọi (giữ cách cũ)
    src = url || id; if (grid) { cols = grid[0]; rows = grid[1]; }
  }
  if (a && grid) { cols = grid[0]; rows = grid[1]; }
  var segs = [];
  if (spec === '*') segs = [{ all: 1 }];
  else if (spec) {
    var parts = spec.split('+');
    for (var i = 0; i < parts.length; i++) {
      var q = /^(\*|\d+(?:-\d+)?)(?:\.(\*|\d+(?:-\d+)?))?$/.exec(parts[i]);
      if (!q) return { err: 'Khung "' + parts[i] + '" sai. Dùng cột.hàng, ví dụ 1-5.2' };
      var cr = asRange(q[1]), rr = asRange(q[2] || '1');
      segs.push({ c1: cr[0], c2: cr[1], r1: rr[0], r2: rr[1] });
    }
  }
  return { src: src, asset: asset, cols: cols, rows: rows, fw: fw, fh: fh, tot: tot, fps: fps || afps || 0, pp: pp, segs: segs };
}
function asRange(t) {
  if (t === '*') return [1, 0];             // 0 = đến hết
  var p = t.split('-'); var a = +p[0], b = p.length > 1 ? +p[1] : a; return [a, b];
}
/* Danh sách khung [[cột,hàng],...] (1-based) với lưới cols x rows; khung ngoài lưới bị bỏ. */
function asFrames(p, cols, rows) {
  var out = [];
  function push(c, r) { if (c >= 1 && c <= cols && r >= 1 && r <= rows) out.push([c, r]); }
  if (p.segs.length === 1 && p.segs[0].all) {
    var n = p.tot > 0 ? Math.min(p.tot, cols * rows) : cols * rows;
    for (var k = 0; k < n; k++) push(k % cols + 1, Math.floor(k / cols) + 1);
  } else {
    p.segs.forEach(function (g) {
      var c2 = g.c2 === 0 ? cols : g.c2, r2 = g.r2 === 0 ? rows : g.r2, cs = g.c1 <= c2 ? 1 : -1, rs = g.r1 <= r2 ? 1 : -1;
      for (var r = g.r1; rs > 0 ? r <= r2 : r >= r2; r += rs)
        for (var c = g.c1; cs > 0 ? c <= c2 : c >= c2; c += cs) push(c, r);
    });
  }
  if (!out.length) out.push([1, 1]);
  if (p.pp && out.length > 2) for (var i = out.length - 2; i >= 1; i--) out.push(out[i]);
  return out;
}


function assetRead_() {
  var sh = getSS_().getSheetByName('Asset'), out = {};
  if (!sh || sh.getLastRow() < 2) return out;
  var v = sh.getDataRange().getValues(), head = v[0].map(function (h) { return str_(h).toLowerCase().replace(/[\s_]/g, ''); });
  function ix(n, d) { var i = head.indexOf(n); return i < 0 ? d : i; }
  var iId = ix('assetid', 0), iSrc = ix('src', 1), iC = ix('cols', 2), iR = ix('rows', 3), iF = ix('frames', 4), iW = ix('framew', 5), iH = ix('frameh', 6), iP = ix('fps', 7);
  var iSi = ix('stintro', -1), iSl = ix('stloop', -1), iSo = ix('stoutro', -1), iSf = ix('stfps', -1), iSb = ix('stback', -1), iSF = ix('stfront', -1);      // VFX trạng thái V3 (tuỳ chọn)
  function optNum(i, r) { if (i < 0) return -1; var x = r[i]; return (x === '' || x == null) ? -1 : Math.max(0, Math.floor(num_(x, -1))); }
  function optStr(i, r) { return i < 0 ? '' : str_(r[i]).replace(/[^A-Za-z0-9_=,.\/\s-]/g, '').substring(0, 120); }
  for (var i = 1; i < v.length; i++) {
    var id = str_(v[i][iId]); if (!id || out[id]) continue;
    var src = str_(v[i][iSrc]);
    if (/^https?:\/\//i.test(src) && !/drive\.google\.com|googleusercontent\.com/i.test(src)) { /* URL ảnh trực tiếp: giữ nguyên */ }
    else if (src) src = safeDriveId_(src);
    out[id] = { src: src, cols: Math.max(0, Math.floor(num_(v[i][iC], 0))), rows: Math.max(0, Math.floor(num_(v[i][iR], 0))), frames: Math.max(0, Math.floor(num_(v[i][iF], 0))),
      fw: Math.max(0, Math.floor(num_(v[i][iW], 0))), fh: Math.max(0, Math.floor(num_(v[i][iH], 0))), fps: Math.max(0, num_(v[i][iP], 0)),
      stin: optNum(iSi, v[i]), stlp: optNum(iSl, v[i]), stout: optNum(iSo, v[i]), stfps: optStr(iSf, v[i]), stb: optStr(iSb, v[i]), stf: optStr(iSF, v[i]) };
  }
  return out;
}
function assetMap_() { try { return memo_('asset', CACHE_TTL, assetRead_); } catch (e) { return {}; } }

/** Chạy trong trình soạn thảo: kiểm tra sheet Asset và mọi mã gọi ở Minimon.IconId / Item.IconId, báo lỗi ra nhật ký. */
function assetDoctor() {
  var map = assetRead_(), bad = 0, n = 0, log = [];
  Object.keys(map).forEach(function (id) {
    var a = map[id]; n++;
    if (!a.src) { log.push('Asset ' + id + ': thiếu Src.'); bad++; }
    if (!a.cols && !a.fw) { log.push('Asset ' + id + ': thiếu Cols/Rows lẫn FrameW/FrameH (sẽ coi là 1 khung).'); bad++; }
    if (a.cols && a.rows && a.frames > a.cols * a.rows) { log.push('Asset ' + id + ': Frames (' + a.frames + ') lớn hơn Cols x Rows (' + a.cols * a.rows + ').'); bad++; }
  });
  function check(sheet, hname, label) {
    var rows, col = -1; try { var all = sheet_(sheet).getDataRange().getValues(); col = all[0].map(function (h) { return str_(h).toLowerCase(); }).indexOf(hname); rows = all.slice(1); } catch (e) { return; }
    if (col < 0) return;
    rows.forEach(function (r, i) {
      var code = str_(r[col]); if (!code) return;
      var p = asParse(code, map);
      if (p === null) return;                         // File ID trơn: cách cũ, hợp lệ
      if (p.err) { log.push(label + ' dòng ' + (i + 2) + ' "' + code + '": ' + p.err); bad++; return; }
      if (p.asset === '' && !map[code.split(/[:@#~\s]/)[0]] && /^[A-Za-z]{1,3}\d{1,5}$/.test(code.split(/[:@#~\s]/)[0])) { log.push(label + ' dòng ' + (i + 2) + ' "' + code + '": không có Asset này trong sheet Asset.'); bad++; return; }
      if (p.cols && p.rows) {
        var fr = asFrames(p, p.cols, p.rows), want = 0;
        p.segs.forEach(function (g) { if (!g.all) want += (g.c2 === 0 ? p.cols : Math.abs(g.c2 - g.c1) + 1) * (g.r2 === 0 ? p.rows : Math.abs(g.r2 - g.r1) + 1); });
        if (want && want > fr.length) { log.push(label + ' dòng ' + (i + 2) + ' "' + code + '": có khung nằm ngoài lưới ' + p.cols + 'x' + p.rows + ' (bị bỏ qua).'); bad++; }
      }
    });
  }
  check(SH.MINIMON, 'iconid', 'Minimon.IconId');
  check(SH.ITEM, 'iconid', 'Item.IconId');
  log.unshift('Đã kiểm tra ' + n + ' asset, ' + bad + ' vấn đề.');
  Logger.log(log.join('\n'));
  return log;
}