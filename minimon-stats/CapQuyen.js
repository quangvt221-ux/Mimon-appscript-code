/** Chọn hàm capQuyenVaKiemTra trong trình soạn Apps Script rồi bấm Run. Xem kết quả ở Execution log. */
function capQuyenVaKiemTra() {
  if (ScriptApp.requireAllScopes) ScriptApp.requireAllScopes(ScriptApp.AuthMode.FULL); // hỏi đủ quyền ngay
  function thu(ten, fn) {
    try { Logger.log('OK   ' + ten + ': ' + fn()); }
    catch (e) { Logger.log('LỖI  ' + ten + ': ' + e.message); }
  }
  thu('Sheet dữ liệu', function () { return SpreadsheetApp.openById(SHEET_ID).getName(); });
  thu('Sheet nhạc', function () { return audioList_().length + ' bài'; });
  thu('Sheet Learn', function () { var sh = SpreadsheetApp.openById(SHEET_ID).getSheetByName('Learn'); return sh ? (sh.getLastRow() - 1) + ' dòng' : 'KHÔNG có sheet Learn (đang dùng Movesheet / Move Pool cũ)'; });
  thu('Drive', function () { return DriveApp.getRootFolder().getName(); });
  thu('Tải ảnh ngoài', function () { return UrlFetchApp.fetch('https://raw.githubusercontent.com', { muteHttpExceptions: true }).getResponseCode(); });
  thu('Cache', function () { CacheService.getScriptCache().put('cq', '1', 10); return 'ghi được'; });
  thu('Đọc dữ liệu game', function () { readAll_(); return 'đọc được'; });
  thu('Địa chỉ Arena', function () {
    var url = ScriptApp.getService().getUrl();
    if (!url) return 'CHƯA triển khai web app';
    if (/\/dev$/.test(url)) return url + '  (đây là link /dev, người chưa đăng nhập sẽ bị đòi quyền)';
    var r = UrlFetchApp.fetch(url + '?runtime=1', { muteHttpExceptions: true, followRedirects: true });
    var ok = r.getContentText().indexOf('Minimon Arena Runtime Lab') >= 0;
    return url + '  -> HTTP ' + r.getResponseCode() + (ok ? ', mở công khai được' : ', KHÔNG thấy trang Arena (kiểm tra quyền truy cập và phiên bản triển khai)');
  });
}
