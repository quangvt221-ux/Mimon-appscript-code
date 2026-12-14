/**
 * ============================ AUDIO STUB (DÁN VÀO MỖI GAME) ============================
 * Dán nguyên khối này vào Code.gs (hoặc file .gs riêng) của MỖI game. Mọi game dùng y hệt nhau.
 * Game không cần quyền vào thư mục nhạc nếu deploy "Execute as: Me" (chỉ chủ game cần quyền).
 *
 * Việc cần làm cho mỗi game:
 *  1. Dán khối này, điền AUDIO_HUB.SHEET_URL (link Google Sheet Manifest).
 *  2. Thêm file audio.html vào game, rồi trong Index.html thêm:  <?!= include('audio'); ?>
 *  3. Chạy audioSelfTest() trong trình soạn thảo 1 lần để cấp quyền Drive + Sheets, rồi deploy lại (phiên bản mới).
 *
 * Không đổi tên 2 hàm audioManifest / audioTrack (client gọi bằng google.script.run).
 * Cần hàm include() sẵn có của game (như đang dùng cho hs2).
 */
var AUDIO_HUB = {
  SHEET_URL:  'https://docs.google.com/spreadsheets/d/1X1SkuP_wbBSrHbFGZHWKQoSPrmjKg2rt3rBH0MLEsX0',
  SHEET_NAME: 'Manifest',
  CACHE_SEC:  600
};

function audioHubId_(s) {
  s = String(s || '').trim();
  var m = s.match(/[-\w]{20,}/);
  return m ? m[0] : s;
}

/* cache chia mảnh (mỗi key tối đa ~100KB) */
function audioCachePut_(c, key, str, sec) {
  // putAll có giới hạn số key mỗi lần; chia batch nhỏ để tránh mất toàn bộ cache.
  var SZ = 25000, n = Math.ceil(str.length / SZ), batch = {};
  for (var i = 0; i < n; i++) {
    batch[key + '_' + i] = str.substr(i * SZ, SZ);
    if (Object.keys(batch).length >= 70) { try { c.putAll(batch, sec); } catch (e) {} batch = {}; }
  }
  batch[key + '_n'] = String(n);
  try { c.putAll(batch, sec); } catch (e) {}
}
function audioCacheGet_(c, key) {
  var n = parseInt(c.get(key + '_n'), 10);
  if (!n) return null;
  var ks = [], i;
  for (i = 0; i < n; i++) ks.push(key + '_' + i);
  var m = c.getAll(ks), s = '';
  for (i = 0; i < n; i++) { if (m[ks[i]] == null) return null; s += m[ks[i]]; }
  return s;
}

/* danh sách đầy đủ (có fileId) – chỉ dùng phía server */
function audioList_() {
  var c = CacheService.getScriptCache(), s = audioCacheGet_(c, 'AH_L');
  if (!s) {
    var sh = SpreadsheetApp.openById(audioHubId_(AUDIO_HUB.SHEET_URL)).getSheetByName(AUDIO_HUB.SHEET_NAME);
    if (!sh) throw new Error('Không thấy tab "' + AUDIO_HUB.SHEET_NAME + '" trong Sheet manifest.');
    var v = sh.getDataRange().getValues(), h = v.shift().map(String), list = [];
    v.forEach(function (r) {
      var o = {};
      h.forEach(function (k, i) { if (k) o[k] = r[i]; });
      var on = (o.enabled === '' || o.enabled === undefined) ? true : (o.enabled === true || String(o.enabled).toUpperCase() === 'TRUE');
      if (!on || !o.id || !o.fileId || String(o.status || '').toUpperCase() === 'MISSING') return;
      var rawVol = (o.vol === '' || o.vol == null) ? 1 : Number(o.vol);
      var vol = isFinite(rawVol) ? Math.max(0, Math.min(1, rawVol)) : 1;
      list.push({
        id: String(o.id), name: String(o.name || o.id), tag: String(o.tag || 'bgm').trim(), fileId: String(o.fileId), mime: String(o.mime || 'audio/mpeg'),
        kb: Math.max(0, Number(o.kb) || 0), loop: o.loop === true || String(o.loop).toUpperCase() === 'TRUE',
        vol: vol, v: Math.max(1, Number(o.v) || 1)
      });
    });
    s = JSON.stringify(list);
    audioCachePut_(c, 'AH_L', s, AUDIO_HUB.CACHE_SEC);
  }
  return JSON.parse(s);
}

/* client gọi: danh mục (KHÔNG chứa fileId) */
function audioManifest() {
  return JSON.stringify(audioList_().map(function (t) {
    return { id: t.id, name: t.name || t.id, tag: t.tag, mime: t.mime, kb: t.kb, loop: t.loop, vol: t.vol, v: t.v };
  }));
}

/* client gọi: tải 1 bài theo id (chỉ nhận id nằm trong manifest – không nhận fileId từ client) */
function audioTrack(id) {
  var t = audioList_().filter(function (x) { return x.id === String(id); })[0];
  if (!t) throw new Error('Không có bài: ' + id);
  // File lớn vẫn tải được qua Base64, nhưng nên giữ nhạc nền/SFX gọn để tải nhanh trên mobile.
  var f = DriveApp.getFileById(t.fileId), b = f.getBlob();
  return { id: t.id, v: t.v, mime: t.mime || b.getContentType(), b64: Utilities.base64Encode(b.getBytes()) };
}

/* xóa cache server (gọi khi muốn thấy danh mục mới ngay) */
function audioClearCache() {
  var c = CacheService.getScriptCache(), n = parseInt(c.get('AH_L_n'), 10) || 0, ks = ['AH_L_n'];
  for (var i = 0; i < n; i++) ks.push('AH_L_' + i);
  c.removeAll(ks);
}

/* chạy tay 1 lần để cấp quyền và kiểm tra */
function audioSelfTest() {
  audioClearCache();
  var l = audioList_();
  if (!l.length) { Logger.log('Manifest rỗng hoặc chưa có bài enabled.'); return; }
  var t0 = Date.now(), r = audioTrack(l[0].id);
  Logger.log('OK: ' + l.length + ' bài. Thử tải "' + l[0].id + '" (' + Math.round(r.b64.length * 0.75 / 1024) + ' KB) mất ' + (Date.now() - t0) + ' ms.');
}