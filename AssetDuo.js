/* =====================================================================
 *  ASSETDUO: 3 server ảnh (github | lh3 | drive)
 *  Sheet AssetDuo: A AssetName | B DriveId | C GithubUrl | D Lh3 (tùy chọn)
 *    AssetName  tên gọi, dùng được ở mọi ô tham chiếu ảnh (Minimon.SpriteSheetId, Move.FxSheetId, Stage.ImageId, Asset.Src, Item.IconId...)
 *    DriveId    File ID hoặc link Google Drive (dùng cho server drive và lh3)
 *    GithubUrl  link raw / blob / jsDelivr, hoặc đường dẫn tương đối (vd Item/IT001.png) khi có Config.AssetGithubBase
 *    Lh3        File ID hoặc link lh3.googleusercontent.com/d/ID (bỏ trống = dùng DriveId)
 *  Cột nào trống sẽ lấy từ cột kia (client xử lý). Tìm cột theo TÊN tiêu đề, thứ tự cột không quan trọng.
 *  Config (sheet Config, đều tùy chọn):
 *    AssetServer      server mặc định cho người chưa chọn: github | lh3 | drive (mặc định github)
 *    AssetMode        ghi "drive" để TẮT github cho mọi người (khi repo lỗi)
 *    AssetGithubBase  gốc cho đường dẫn tương đối, vd https://raw.githubusercontent.com/quangvt221-ux/minimon-asset/main
 *    AssetTimeoutMs   chờ 1 nguồn tối đa bao lâu trước khi sang nguồn khác (mặc định 6000)
 *  Dữ liệu được giữ trong bộ nhớ đệm; sửa sheet xong chạy clearGameCache() để thấy ngay.
 * ===================================================================== */
function assetDuoRead_() {
  var sh = getSS_().getSheetByName('AssetDuo'), out = [];
  if (!sh) return out;
  var v = sh.getDataRange().getValues(); if (v.length < 2) return out;
  var head = v[0].map(function (h) { return str_(h).toLowerCase().replace(/[\s_]/g, ''); });
  function ix(names, d) { for (var i = 0; i < names.length; i++) { var k = head.indexOf(names[i]); if (k >= 0) return k; } return d; }
  var iN = ix(['assetname', 'name', 'ten'], 0), iD = ix(['driveid', 'drive'], 1), iG = ix(['githuburl', 'github', 'gh'], 2), iL = ix(['lh3', 'lh3id', 'lh3url', 'lh3link'], -1);
  for (var i = 1; i < v.length; i++) {
    var r = v[i], n = str_(r[iN]), d = str_(r[iD]), g = str_(r[iG]), l = iL < 0 ? '' : str_(r[iL]);
    if (!n && !d && !g && !l) continue;
    out.push([n, d, g, l]);
  }
  return out;
}
function assetDuoRows_() { try { return memo_('assetduo', CACHE_TTL, assetDuoRead_); } catch (e) { return []; } }
function assetDuoCfg_() {
  var s = configGet_('AssetServer').toLowerCase();
  return { server: (s === 'github' || s === 'lh3' || s === 'drive') ? s : 'github', mode: configGet_('AssetMode').toLowerCase(), base: configGet_('AssetGithubBase'), timeoutMs: Math.max(1000, num_(configGet_('AssetTimeoutMs'), 6000)) };
}
/** Client gọi khi chưa có dữ liệu (chưa đăng nhập). Công khai, chỉ chứa ID/đường dẫn ảnh. */
function assetDuoData() {
  return run_(function () { return { success: true, assetDuo: assetDuoRows_(), assetCfg: assetDuoCfg_() }; });
}
/** Tên có trong AssetDuo không? (dùng cho safeDriveId_ để các ô ảnh ghi tên asset không bị xóa) */
function duoHas_(name) {
  name = str_(name); if (!name) return false;
  var rows = assetDuoRows_();
  for (var i = 0; i < rows.length; i++) if (rows[i][0] === name) return true;
  return false;
}
/** Chạy trong trình soạn thảo: kiểm tra AssetDuo và các ô ảnh đang dùng tên asset, báo ra nhật ký. */
function assetDuoDoctor() {
  var rows = assetDuoRead_(), log = [], seen = {}, names = {};
  rows.forEach(function (r, i) {
    var n = r[0], d = r[1], g = r[2], l = r[3], line = 'Dòng ' + (i + 2) + (n ? ' "' + n + '"' : '');
    if (n) { if (seen[n]) log.push(line + ': trùng AssetName với dòng ' + seen[n] + '.'); else seen[n] = i + 2; names[n] = 1; } else log.push(line + ': thiếu AssetName (chỉ tra được bằng ID).');
    if (!d && !g && !l) log.push(line + ': không có nguồn nào (DriveId, GithubUrl, Lh3 đều trống).');
    if (d && !safeDriveId_(d)) log.push(line + ': DriveId "' + d + '" không nhận ra là File ID/link Drive.');
    if (g && !/^https:\/\//i.test(g) && !configGet_('AssetGithubBase')) log.push(line + ': GithubUrl là đường dẫn tương đối nhưng chưa có Config.AssetGithubBase.');
    if (g && /^https:\/\//i.test(g) && !/githubusercontent\.com|github\.com|jsdelivr\.net|github\.io/i.test(g)) log.push(line + ': GithubUrl không giống link GitHub (vẫn thử tải).');
  });
  function chk(sheet, col, label) {
    try {
      var all = sheet_(sheet).getDataRange().getValues(), c = all[0].map(function (h) { return str_(h).toLowerCase(); }).indexOf(col);
      if (c < 0) return;
      for (var i = 1; i < all.length; i++) {
        var t = str_(all[i][c]); if (!t || t === SPRITE_PLACEHOLDER) continue;
        if (/^https?:\/\//i.test(t)) continue;
        if (/^[A-Za-z0-9_-]{25,}$/.test(t) || names[t]) continue;      // File ID thật hoặc tên có trong AssetDuo
        if (/^[A-Za-z]{1,3}\d{1,5}([:@#~].*)?$/.test(t)) continue;      // mã Asset kiểu F001
        log.push(label + ' dòng ' + (i + 1) + ': "' + t + '" không phải File ID và không có trong AssetDuo.');
      }
    } catch (e) {}
  }
  chk('Minimon', 'spritesheetid', 'Minimon.SpriteSheetId'); chk('Move', 'fxsheetid', 'Move.FxSheetId'); chk('Item', 'iconid', 'Item.IconId'); chk('Minimon', 'iconid', 'Minimon.IconId');
  Logger.log(rows.length + ' dòng AssetDuo. ' + (log.length ? log.length + ' vấn đề:\n' + log.join('\n') : 'Không phát hiện vấn đề.'));
  return log;
}