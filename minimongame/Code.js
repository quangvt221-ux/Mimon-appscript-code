/**
 * MINIMON BATTLE v2 - Backend (Google Apps Script)
 * File: Code.gs
 *
 * CÁCH DÙNG
 *  1. Dán TẤT CẢ file trong thư mục gas/ vào dự án (*.gs và *.html), cùng appsscript.json.
 *  2. Chạy hàm setupAllSheets() MỘT LẦN trong trình soạn thảo (cấp quyền khi được hỏi).
 *  3. Triển khai > Ứng dụng web > Thực thi bằng: Tôi > Ai có quyền truy cập: Bất kỳ ai.
 *  4. Mở link web app, đăng ký tài khoản. Tài khoản đầu tiên tự là Admin (được Import Minimon).
 *
 * THIẾT KẾ
 *  - Mọi hàm gọi từ client đều trả về {success:boolean, ...}, không bao giờ ném lỗi ra ngoài.
 *  - Đăng nhập trả về token (lưu CacheService 6 giờ). Các hàm ghi dữ liệu đều kiểm tra token,
 *    nên client không thể giả mạo playerId.
 *  - Mật khẩu lưu dạng SHA-256 + salt. Tài khoản cũ (mật khẩu thô) tự nâng cấp khi đăng nhập.
 *  - Ghi dữ liệu dùng LockService để tránh hai yêu cầu đồng thời làm sai vàng.
 *  - Không trả đối tượng Date về client (google.script.run sẽ làm hỏng cả phản hồi).
 */

var CFG = {
  // Chỉ dùng khi script không gắn với bảng tính nào và chưa chạy setupAllSheets().
  FALLBACK_SHEET_ID: '1Ql9KiPPXTg1Fq5542O3d7vOiSieX_od49AWSRY99mr0',
  // Bảng tính RIÊNG chứa dữ liệu người chơi (file PlayerInfo). Các tab trong PLAYER_SHEETS luôn đọc/ghi ở file này.
  PLAYER_SHEET_ID: '1g4XprJ99JM5EduU7a6g-ImgndyGbubJYgTRiJaG6Mw4',
  SESSION_TTL: 21600,      // giây (CacheService tối đa 6 giờ)
  START_GOLD: 300,
  START_LEVEL: 5,
  STARTERS: ['M003', 'M001', 'M006'],
  TEAM_MAX: 3,
  GOLD_KILL_SHARE: 0.8,   // phần VangThuong chia cho creep hạ được (boss tính 5 creep); phần còn lại là thưởng thắng
  MIN_STAGE_SECONDS: 15,   // thắng nhanh hơn mức này bị coi là không hợp lệ
  MAX_LEVEL: 50,
  INV_CAP: 16,             // sức chứa kho mặc định = 1 hộp 4x4
  INV_BOX: 16,             // mỗi lần mở rộng thêm 1 hộp (16 ô)
  INV_CAP_MAX: 2000,       // sức chứa tối đa
  INV_BOX_PRICE: 500,      // giá hộp mở rộng đầu tiên
  INV_BOX_STEP: 250,       // mỗi hộp sau đắt hơn hộp trước chừng này (500, 750, 1000, ...)
  XP_CHARGE: 200,          // mặc định khi Config thiếu key XPcharge: 200 XP = 1 Kẹo lên cấp
  XP_PER_LEVEL: 50,        // cần 50 x Level XP để lên level kế tiếp
  LEVELUP_ITEM: 'LVUP',    // ID vật phẩm "Kẹo lên cấp" trong sheet Item
  REST1: 3600000,          // dưỡng sức 1 giờ (ms)
  REST2: 7200000           // dưỡng sức 2 giờ nếu bị gục trong ván
};

var SH = {
  PLAYER: 'NguoiChoi',
  MINIMON: 'Minimon',
  MOVE: 'Move',
  TYPE: 'TypeChart',
  STAGE: 'Stage',
  INV: 'KhoNguoiChoi',
  ITEM: 'Item',
  KHOITEM: 'KhoItem',
  ROOMT: 'PhongHuanLuyen',
  ROOMP: 'PhongNguoiChoi',
  CONFIG: 'Config'
};

var TYPES = ['Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice', 'Fighting', 'Poison', 'Ground',
  'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'];
var STAT_KEYS = ['hp', 'atk', 'def', 'satk', 'sdef', 'spe', 'crit'];
var SPRITE_PLACEHOLDER = 'PASTE_DRIVE_FILE_ID_OF_PNG_HERE';
/** Chuẩn spritesheet: 4 cột x 6 hàng, frame 256x256, sheet 1024x1536 */
var SPRITE_STATE_ROWS = { front: 0, side: 1, back: 2, attack: 3, hurt: 4, die: 5 };

/* =====================================================================
 *  WEB APP
 * ===================================================================== */

function doGet(e) {
  var action = e && e.parameter ? e.parameter.action : '';
  if (action === 'ping') return jsonOutput_(ping());
  // Chỉ xuất catalog game dùng chung; không bao giờ đưa dữ liệu người chơi vào endpoint công khai.
  if (action === 'catalog') return jsonOutput_(gameCatalog_());
  return HtmlService.createTemplateFromFile('Index').evaluate()
    .setTitle('Minimon Battle')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function jsonOutput_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

function gameCatalog_() {
  return run_(function () {
    var mons = minimonList_();
    return { success: true, catalog: { minimon: mons, moves: moveList_(), typeChart: typeChart_(), stages: stageList_(), items: itemList_(), evolutions: evoList_(mons), movePool: movePoolMap_(), moveLearnLevels: moveLearnsetMap_().levels, hasMovesheet: moveLearnsetMap_().hasMovesheet, assets: assetMap_(), assetDuo: assetDuoRows_(), assetCfg: assetDuoCfg_() } };
  });
}

/** Ghép các khối giao diện (css.html, js_*.html, audio.html...) vào Index.html. */
function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

function ping() {
  return { success: true, ok: true, time: new Date().toISOString(), message: 'Kết nối OK' };
}

/* =====================================================================
 *  HELPER
 * ===================================================================== */

var ssCache_ = null;

function getSS_() {
  if (ssCache_) return ssCache_;
  var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (id) { ssCache_ = SpreadsheetApp.openById(id); return ssCache_; }
  var ss = null;
  try { ss = SpreadsheetApp.getActiveSpreadsheet(); } catch (e) { ss = null; }
  if (!ss && CFG.FALLBACK_SHEET_ID) ss = SpreadsheetApp.openById(CFG.FALLBACK_SHEET_ID);
  if (!ss) throw new Error('Chưa cấu hình bảng tính. Hãy chạy setupAllSheets() một lần trong trình soạn thảo Apps Script.');
  ssCache_ = ss;
  return ss;
}

/* ---------- Bảng tính người chơi tách riêng (PlayerInfo) ----------
 *  Các tab dưới đây nằm trong file PlayerInfo (CFG.PLAYER_SHEET_ID); mọi tab khác ở file game (chỉ đọc).
 *  Muốn đổi file khác: đặt thuộc tính script PLAYER_SHEET_ID (ưu tiên hơn CFG). */
var PLAYER_SHEETS = { 'NguoiChoi': 1, 'KhoNguoiChoi': 1, 'KhoItem': 1, 'PhongNguoiChoi': 1, 'GCFight': 1, 'GCPool': 1, 'TrungTam': 1 };
var psCache_ = null;
function getPS_() {
  if (psCache_) return psCache_;
  var id = '';
  try { id = String(PropertiesService.getScriptProperties().getProperty('PLAYER_SHEET_ID') || '').trim(); } catch (e) { id = ''; }
  id = id || CFG.PLAYER_SHEET_ID;
  psCache_ = id ? SpreadsheetApp.openById(id) : getSS_();
  return psCache_;
}
/** Lấy tab của file tương ứng (người chơi -> PlayerInfo, còn lại -> file game). */
function ssOf_(name) { return PLAYER_SHEETS[name] ? getPS_() : getSS_(); }

var shMemo_ = {};
function sheet_(name) {
  if (shMemo_[name]) return shMemo_[name];
  var sh = ssOf_(name).getSheetByName(name);
  if (sh && name === SH.INV && !sh.isInvWrap_) sh = invWrap_(sh);      // KhoNguoiChoi: đọc/ghi theo tên tiêu đề
  if (sh) shMemo_[name] = sh;
  if (!sh) throw new Error('Thiếu sheet "' + name + '". Hãy chạy setupAllSheets() một lần trong trình soạn thảo Apps Script.' + (PLAYER_SHEETS[name] ? ' (tab người chơi nằm ở file PlayerInfo)' : ''));
  return sh;
}

/* ---------- Bộ nhớ đệm dữ liệu tĩnh (giảm đọc sheet) ----------
 *  Bảng cấu hình (Minimon, Move, Item, Stage, TypeChart, Config...) gần như không đổi trong lúc chơi,
 *  nên chỉ đọc sheet 1 lần rồi giữ trong CacheService (chia khúc vì mỗi khóa tối đa 100KB).
 *  Sửa sheet xong mà muốn thấy ngay: chạy hàm clearGameCache() trong trình soạn thảo
 *  (hoặc đợi hết hạn: CACHE_TTL giây, Config chỉ CACHE_TTL_CFG giây). */
var CACHE_TTL = 300, CACHE_TTL_CFG = 60, CHUNK_ = 90000, cacheVer_ = null;
function cacheVer_get_() {
  if (cacheVer_ === null) { try { cacheVer_ = CacheService.getScriptCache().get('c_ver') || 'v1'; } catch (e) { cacheVer_ = 'v1'; } }
  return cacheVer_;
}
function cacheGetJson_(key) {
  try {
    var c = CacheService.getScriptCache(), k = 'c_' + cacheVer_get_() + '_' + key, head = c.get(k);
    if (head === null) return null;
    var n = parseInt(head, 10);
    if (!(n > 0)) return null;
    var keys = []; for (var i = 0; i < n; i++) keys.push(k + '_' + i);
    var got = c.getAll(keys), s = '';
    for (var j = 0; j < n; j++) { var p = got[keys[j]]; if (p === undefined || p === null) return null; s += p; }
    return s;
  } catch (e) { return null; }
}
function cachePutJson_(key, s, ttl) {
  try {
    var c = CacheService.getScriptCache(), k = 'c_' + cacheVer_get_() + '_' + key, n = Math.ceil(s.length / CHUNK_), o = {};
    for (var i = 0; i < n; i++) o[k + '_' + i] = s.substr(i * CHUNK_, CHUNK_);
    o[k] = String(n); c.putAll(o, ttl);
  } catch (e) { /* quá lớn / hết quota: bỏ qua, lần sau đọc sheet lại */ }
}
var memoJson_ = {};
/** Chạy fn() nếu chưa có trong bộ nhớ đệm; luôn trả bản sao mới (không ai sửa nhầm dữ liệu dùng chung). */
function memo_(key, ttl, fn) {
  var s = memoJson_[key];
  if (s === undefined) s = cacheGetJson_(key);
  if (s === null || s === undefined) {
    var v = fn(); s = JSON.stringify(v === undefined ? null : v); cachePutJson_(key, s, ttl);
    memoJson_[key] = s; return v;
  }
  memoJson_[key] = s;
  return JSON.parse(s);
}
function clearGameCache() {
  cacheVer_ = 'v' + Date.now(); memoJson_ = {}; cfgMem_ = null;
  CacheService.getScriptCache().put('c_ver', cacheVer_, 21600);
  return 'Đã xóa bộ nhớ đệm dữ liệu tĩnh.';
}

/** Trả về các dòng dữ liệu (bỏ dòng tiêu đề). */
function table_(name) {
  var v = sheet_(name).getDataRange().getValues();      // 1 lần đọc (trước đây: getLastRow + getLastColumn + getValues)
  return v.length < 2 ? [] : v.slice(1);
}

/** Đọc CHỈ các dòng của 1 người chơi trong bảng lớn (cột A = PlayerID): đọc cột A (1 cột) rồi đúng các dòng cần,
 *  thay vì cả bảng của mọi người chơi. Trả về [{row, v}] (row 1-based). */
function colLetter_(n) { var s = ''; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }
function playerRows_(name, pid) {
  var sh = sheet_(name), last = sh.getLastRow();
  if (last < 2) return [];
  var key = String(pid).trim().toLowerCase(), col = sh.getRange(2, 1, last - 1, 1).getValues(), idx = [];
  for (var i = 0; i < col.length; i++) if (String(col[i][0]).trim().toLowerCase() === key) idx.push(i + 2);
  if (!idx.length) return [];
  var w = sh.getLastColumn(), L = colLetter_(w), blocks = [];
  idx.forEach(function (r) { var b = blocks[blocks.length - 1]; if (b && b.e === r - 1) b.e = r; else blocks.push({ s: r, e: r }); });
  var rngs = sh.getRangeList(blocks.map(function (b) { return 'A' + b.s + ':' + L + b.e; })).getRanges(), out = [];
  rngs.forEach(function (rg, k) { rg.getValues().forEach(function (v, j) { out.push({ row: blocks[k].s + j, v: v }); }); });
  return out;
}

/** Tìm số dòng (1-based) theo giá trị cột `col` (1-based), không phân biệt hoa thường. */
function findRow_(name, col, value) {
  var sh = sheet_(name), key = String(value).trim().toLowerCase();
  var ck = 'rw_' + name + '_' + col + '_' + key, hit = rowHint_(ck);
  if (hit > 1 && hit <= sh.getLastRow() && String(sh.getRange(hit, col).getValue()).trim().toLowerCase() === key) return hit;   // 1 ô thay vì cả cột
  var last = sh.getLastRow();
  if (last < 2) return -1;
  var vals = sh.getRange(2, col, last - 1, 1).getValues();
  for (var i = 0; i < vals.length; i++) {
    if (String(vals[i][0]).trim().toLowerCase() === key) { rowHintPut_(ck, i + 2); return i + 2; }
  }
  return -1;
}
/** Nhớ số dòng của người chơi / Minimon (dòng không bao giờ bị xóa; nếu bị sắp xếp lại thì bước kiểm tra phát hiện và tìm lại). */
var rowHints_ = {};
function rowHint_(k) {
  if (rowHints_[k] !== undefined) return rowHints_[k];
  var v = -1; try { var s = CacheService.getScriptCache().get(k); if (s) v = parseInt(s, 10) || -1; } catch (e) { }
  return rowHints_[k] = v;
}
function rowHintPut_(k, row) { rowHints_[k] = row; try { CacheService.getScriptCache().put(k, String(row), 21600); } catch (e) { } }

/** Số hợp lệ (cho phép 0); trống hoặc sai kiểu thì dùng def. */
function num_(v, def) {
  if (v === '' || v === null || v === undefined) return def;
  var n = Number(v);
  return isFinite(n) ? n : def;
}

/* Hệ số kích thước: nhận 1.5, 1,5 hoặc 150% (đều = 150%). Số >= 10 coi là phần trăm (150 -> 1.5). */
function scaleNum_(v) {
  if (v === '' || v === null || v === undefined) return 1;
  if (typeof v === 'number') return isFinite(v) ? (v >= 10 ? v / 100 : v) : 1;
  var s = String(v).trim(), pc = s.indexOf('%') >= 0;
  s = s.replace('%', '').replace(',', '.');
  var n = Number(s);
  if (!isFinite(n)) return 1;
  return (pc || n >= 10) ? n / 100 : n;
}

function str_(v, def) {
  var s = (v === null || v === undefined) ? '' : String(v).trim();
  return s === '' ? (def === undefined ? '' : def) : s;
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  try { lock.waitLock(15000); } catch (e) { throw new Error('BUSY'); }   // máy chủ đang xử lý yêu cầu khác
  try { return fn(); } finally { lock.releaseLock(); }
}

/** Bọc mọi hàm công khai: không bao giờ ném lỗi ra client. */
function run_(fn) {
  try {
    return fn();
  } catch (e) {
    var m = String((e && e.message) || e);
    if (m === 'SESSION') return { success: false, code: 'SESSION', message: 'Phiên đăng nhập đã hết hạn, hãy đăng nhập lại.' };
    if (m === 'BUSY') return { success: false, code: 'BUSY', message: 'Máy chủ đang bận, hãy thử lại sau vài giây.' };
    return { success: false, code: 'ERROR', message: m };
  }
}

function hex_(bytes) {
  return bytes.map(function (b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
}

function hash_(salt, password) {
  return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + password, Utilities.Charset.UTF_8));
}

function newSalt_() {
  return Utilities.getUuid().replace(/-/g, '').substring(0, 12);
}

function driveViewUrl_(fileId) {
  return 'https://drive.google.com/uc?export=view&id=' + fileId;
}

/* ---------- Phiên đăng nhập ---------- */

function newToken_(playerId) {
  var t = Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('s_' + t, playerId, CFG.SESSION_TTL);
  return t;
}

function auth_(token) {
  var cache = CacheService.getScriptCache();
  var pid = token ? cache.get('s_' + token) : null;
  if (!pid) throw new Error('SESSION');
  cache.put('s_' + token, pid, CFG.SESSION_TTL);
  return pid;
}

function isAdmin_(pid) {
  var raw = str_(PropertiesService.getScriptProperties().getProperty('ADMIN_IDS')).toLowerCase();
  if (!raw) return false;
  return raw.split(',').map(function (s) { return s.trim(); }).indexOf(String(pid).toLowerCase()) >= 0;
}

/** Chạy trong trình soạn thảo: setAdmin('ten_id') để cấp quyền Admin thêm cho tài khoản. */
function setAdmin(playerId) {
  var props = PropertiesService.getScriptProperties();
  var cur = str_(props.getProperty('ADMIN_IDS'));
  var list = cur ? cur.split(',') : [];
  if (list.indexOf(playerId) < 0) list.push(playerId);
  props.setProperty('ADMIN_IDS', list.join(','));
  Logger.log('ADMIN_IDS = ' + list.join(','));
}

/* =====================================================================
 *  ĐỌC DỮ LIỆU CẤU HÌNH (Minimon / Move / TypeChart / Stage)
 * ===================================================================== */

/** "Fire/Flying", "Fire, Flying", "Fire Flying" -> ['Fire','Flying'] (tối đa 2 hệ hợp lệ, mặc định ['Normal']). */
function parseTypes_(v) {
  var out = [];
  String(v == null ? '' : v).split(/[\/,;|\s]+/).forEach(function (t) {
    t = t.trim();
    if (!t) return;
    t = t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
    if (TYPES.indexOf(t) >= 0 && out.indexOf(t) < 0 && out.length < 2) out.push(t);
  });
  return out.length ? out : ['Normal'];
}

/** Vị trí cột legacy chỉ dùng cho các luồng tương thích cũ; minimonRead_ chỉ đọc theo tiêu đề. */
var MINI_LEGACY = { ID: 0, Ten: 1, He: 2, HP_base: 3, ATK_base: 4, DEF_base: 5, SPE_base: 6, CRIT_base: 7, Grow: 8, EvoLev: 9, Move1: 10, Move2: 11, Range_basic: 12, GiaMua: 13,
  DoHiem: 14, MoTa: 15, SpriteSheetId: 16, AnimFps: 17, FrameW: 18, FrameH: 19, SheetCols: 20, SheetRows: 21, IconId: 22, SATK_base: 23, SDEF_base: 24 };
function colIdx_(sheetName, legacy) {
  var sh = sheet_(sheetName), map = {};
  var n = sh.getLastColumn();
  if (n >= 1) sh.getRange(1, 1, 1, n).getValues()[0].forEach(function (h, i) {
    var k = String(h).trim().toLowerCase();
    if (k && map[k] === undefined) map[k] = i;
  });
  return function (name) {
    var k = name.toLowerCase();
    if (map[k] !== undefined) return map[k];
    return legacy && legacy[name] !== undefined ? legacy[name] : -1;
  };
}

function minimonRead_() {
  var rows = table_(SH.MINIMON), list = [], c = colIdx_(SH.MINIMON, null);
  function g(r, name) { var i = c(name); return i < 0 ? '' : r[i]; }
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (!str_(g(r, 'ID'))) continue;
    var sid = str_(g(r, 'SpriteSheetId'));
    if (sid === SPRITE_PLACEHOLDER) sid = '';
    list.push({
      id: str_(g(r, 'ID')),
      ten: str_(g(r, 'Ten')),
      he: parseTypes_(g(r, 'He'))[0],
      he2: parseTypes_(g(r, 'He'))[1] || '',
      iconId: str_(g(r, 'IconId')),
      hp_base: num_(g(r, 'HP_base'), 450),
      atk_base: num_(g(r, 'ATK_base'), 40),
      def_base: num_(g(r, 'DEF_base'), 40),
      satk_base: num_(g(r, 'SATK_base'), num_(g(r, 'ATK_base'), 40)),   // trống thì lấy bằng ATK_base
      sdef_base: num_(g(r, 'SDEF_base'), num_(g(r, 'DEF_base'), 40)),   // trống thì lấy bằng DEF_base
      spe_base: num_(g(r, 'SPE_base'), 40),
      steps: num_(g(r, 'StaticMove'), 0),      // số ô đi ở Chiến thuật (trống = theo SPE)
      crit_base: num_(g(r, 'CRIT_base'), 5),
      grow: num_(g(r, 'Grow'), 7),
      evoLev: num_(g(r, 'EvoLev'), 0),
      move1: str_(g(r, 'Move1')),
      move2: str_(g(r, 'Move2')),
      range_basic: num_(g(r, 'Range_basic'), 50),
      gia: num_(g(r, 'GiaMua'), 100),
      doHiem: str_(g(r, 'DoHiem'), 'Common'),
      moTa: str_(g(r, 'MoTa')),
      spriteSheetId: sid,
      spriteSheetUrl: sid ? driveViewUrl_(sid) : '',
      sizeScale: Math.max(0.3, Math.min(4, scaleNum_(g(r, 'SizeScale')) || 1)),   // hệ số kích thước hiển thị (trống = 1)
      animFps: num_(g(r, 'AnimFps'), 8),
      frameW: num_(g(r, 'FrameW'), 256),
      frameH: num_(g(r, 'FrameH'), 256),
      sheetCols: num_(g(r, 'SheetCols'), 4),
      sheetRows: num_(g(r, 'SheetRows'), 6),
      stateRows: SPRITE_STATE_ROWS
    });
  }
  return list;
}

/** Learn là nguồn chuẩn hóa quyền học. Hỗ trợ MinimonID=Any và MoveID=Any / hệ / Category. b/y được derive từ Minimon + Evolution, không đọc từ Learn. */
function moveLearnDataRead_() {
  var pool = {}, levels = {}, hasLearn = false;
  var ss = getSS_(), sh = ss.getSheetByName('Learn');
  if (sh) {
    hasLearn = true;
    var values = sh.getDataRange().getValues(), headers = values.length ? values[0] : [];
    var ix = {};
    headers.forEach(function (h, i) { ix[String(h || '').trim().toLowerCase()] = i; });
    ['minimonid', 'moveid', 'learntype', 'requiredlevel'].forEach(function (k) {
      if (ix[k] === undefined) throw new Error('Sheet Learn thiếu cột ' + k + '.');
    });
    var mons = minimonList_(), moves = moveList_(), monIds = mons.map(function (m) { return m.id; });
    var byId = {}; moves.forEach(function (m) { byId[m.id] = m; });
    var candidates = {};
    for (var r = 1; r < values.length; r++) {
      var row = values[r], sid = str_(row[ix.minimonid]), selector = str_(row[ix.moveid]);
      var type = str_(row[ix.learntype]).toLowerCase(), rawLevel = row[ix.requiredlevel];
      if (!sid || !selector) continue;
      if (type === 'b' || type === 'y') continue; // basic/inherited are derived from Minimon + Evolution
      if (type !== '' && type !== 'x') throw new Error('Learn dòng ' + (r + 1) + ': LearnType không hợp lệ: ' + type);
      var levelText = String(rawLevel == null ? '' : rawLevel).trim();
      if (levelText && !/^(0|[1-9][0-9]*)$/.test(levelText)) throw new Error('Learn dòng ' + (r + 1) + ': RequiredLevel phải là số nguyên không âm.');
      var level = /^[1-9][0-9]*$/.test(levelText) ? Number(levelText) : 0;
      if (type !== 'x' && !level) continue;
      if (type === 'x' && level) throw new Error('Learn dòng ' + (r + 1) + ': LearnType=x không được đồng thời có RequiredLevel.');
      var species = sid.toLowerCase() === 'any' ? monIds : [sid];
      if (sid.toLowerCase() !== 'any' && monIds.indexOf(sid) < 0) throw new Error('Learn dòng ' + (r + 1) + ': MinimonID không tồn tại: ' + sid);
      var selectorLower = selector.toLowerCase(), matchedMoves = [];
      if (selectorLower === 'any') matchedMoves = moves;
      else if (byId[selector]) matchedMoves = [byId[selector]];
      else {
        matchedMoves = moves.filter(function (m) {
          return String(m.he || '').toLowerCase() === selectorLower || String(m.category || '').toLowerCase() === selectorLower;
        });
        if (!matchedMoves.length) throw new Error('Learn dòng ' + (r + 1) + ': MoveID/hệ/Category không hợp lệ: ' + selector);
      }
      species.forEach(function (monId) {
        matchedMoves.forEach(function (move) {
          var key = monId + '|' + move.id, specificity = (sid.toLowerCase() === 'any' ? 0 : 2) + (selectorLower === 'any' ? 0 : (byId[selector] ? 2 : 1));
          var prev = candidates[key];
          if (!prev || specificity > prev.specificity) candidates[key] = { level: level, specificity: specificity, row: r + 1 };
          else if (specificity === prev.specificity && prev.level !== level) throw new Error('Learn có quyền học xung đột cho ' + key + ' tại dòng ' + prev.row + ' và ' + (r + 1) + '.');
        });
      });
    }
    Object.keys(candidates).forEach(function (key) {
      var parts = key.split('|'), monId = parts[0], moveId = parts[1], item = candidates[key];
      (pool[monId] || (pool[monId] = [])).push(moveId);
      if (item.level > 0) (levels[monId] || (levels[monId] = {}))[moveId] = item.level;
    });
    return { pool: pool, levels: levels, hasLearn: true };
  }

  // Chỉ tương thích workbook cũ khi Learn chưa được tạo.
  var ms = ss.getSheetByName('Movesheet');
  if (ms && ms.getLastRow() >= 3 && ms.getLastColumn() >= 3) {
    var v = ms.getRange(1, 1, ms.getLastRow(), ms.getLastColumn()).getValues();
    for (var c = 2; c < v[1].length; c++) {
      var monId = str_(v[1][c]); if (!monId) continue;
      for (var r2 = 2; r2 < v.length; r2++) {
        var mark = String(v[r2][c] == null ? '' : v[r2][c]).trim().toLowerCase(), moveId = str_(v[r2][1]);
        if (!moveId || (mark !== 'x' && !/^[1-9][0-9]*$/.test(mark))) continue;
        (pool[monId] || (pool[monId] = [])).push(moveId);
        if (/^[1-9][0-9]*$/.test(mark)) (levels[monId] || (levels[monId] = {}))[moveId] = Number(mark);
      }
    }
    return { pool: pool, levels: levels, hasLearn: false, hasLegacyMatrix: true };
  }
  var legacy = ss.getSheetByName('Move Pool') || ss.getSheetByName('MovePool') || ss.getSheetByName('Move_Pool');
  if (legacy && legacy.getLastRow() >= 2) legacy.getRange(2, 1, legacy.getLastRow() - 1, 2).getValues().forEach(function (row) {
    var id = str_(row[0]); if (!id) return;
    var list = pool[id] || (pool[id] = []);
    String(row[1] == null ? '' : row[1]).split(/[,;|\s]+/).forEach(function (m) { m = m.trim(); if (m && list.indexOf(m) < 0) list.push(m); });
  });
  return { pool: pool, levels: levels, hasLearn: false };
}
function movePoolRead_() { return moveLearnDataMap_().pool; }
function moveLearnsetRead_() { var d = moveLearnDataMap_(); return { hasMovesheet: d.hasLearn || d.hasLegacyMatrix, hasLearn: d.hasLearn, levels: d.levels }; }
function moveLearnDataMap_() { return memo_('learn_data_v1', CACHE_TTL, moveLearnDataRead_); }

/** Sheet Move: đọc theo TÊN cột (kéo/chèn cột ở đâu cũng được). Thiếu tiêu đề thì dùng vị trí cũ. */
var MOVE_LEGACY = { ID: 0, Ten: 1, He: 2, Power: 3, Accuracy: 4, Category: 5, Range: 6, Cooldown: 7, PP: 8, Priority: 9, Effect: 10, Target: 11, MoTa: 12, FxSheetId: 13, FxFrames: 14,
  FxFrameW: 15, FxFrameH: 16, CastFxId: 17, ProjFxId: 18, CastTime: 19, LvR: 20, VfxCast: 21, VfxProj: 22, VfxHit: 23, StaticRange: 24, VfxFlow: 25, VfxMode: 26, VfxTl: 27, ActionType: 28, ActionSpeed: 29, ActionRadius: 30 };
function moveRead_() {
  var rows = table_(SH.MOVE), list = [], cm = colIdx_(SH.MOVE, MOVE_LEGACY);
  function g(r, name) { var i = cm(name); return i < 0 ? '' : r[i]; }
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (!str_(g(r, 'ID'))) continue;
    list.push({
      id: str_(g(r, 'ID')),
      ten: str_(g(r, 'Ten')),
      he: parseTypes_(g(r, 'He'))[0],
      power: num_(g(r, 'Power'), 0),
      accuracy: num_(g(r, 'Accuracy'), 100),
      category: str_(g(r, 'Category'), 'Physical'),
      range: num_(g(r, 'Range'), 50),
      cooldown: num_(g(r, 'Cooldown'), 3),
      pp: num_(g(r, 'PP'), 20),
      priority: num_(g(r, 'Priority'), 0),
      effect: str_(g(r, 'Effect')),
      target: str_(g(r, 'Target'), 'Single'),
      moTa: str_(g(r, 'MoTa')),
      fxSheetId: safeDriveId_(g(r, 'FxSheetId')),
      fxFrames: Math.max(1, num_(g(r, 'FxFrames'), 6)),
      fxFrameW: Math.max(16, num_(g(r, 'FxFrameW'), 128)),
      fxFrameH: Math.max(16, num_(g(r, 'FxFrameH'), 128)),
      castFxId: fxRef_(g(r, 'CastFxId')).id, castFxFrames: fxRef_(g(r, 'CastFxId')).frames,
      projFxId: fxRef_(g(r, 'ProjFxId')).id, projFxFrames: fxRef_(g(r, 'ProjFxId')).frames,
      castTime: (g(r, 'CastTime') === '' || g(r, 'CastTime') === undefined) ? null : num_(g(r, 'CastTime'), 0),
      lvr: Math.max(0, num_(g(r, 'LvR'), 0)),
      vfxCast: vfxCode_(g(r, 'VfxCast')), vfxProj: vfxCode_(g(r, 'VfxProj')), vfxHit: vfxCode_(g(r, 'VfxHit')), vfxFlow: vfxFlow_(g(r, 'VfxFlow')), vfxMode: vfxMode_(g(r, 'VfxMode')), vfxTl: vfxTl_(g(r, 'VfxTl')),
      srange: str_(g(r, 'StaticRange')),      // chế độ Chiến thuật: [Loại A-G][R 1-10], trống = A1
      actionType: str_(g(r, 'ActionType')).toLowerCase(), actionSpeed: Math.max(0, num_(g(r, 'ActionSpeed'), 0)), actionRadius: Math.max(0, num_(g(r, 'ActionRadius'), 0))
    });
  }
  return list;
}

/** Ô hình chiêu: "FILEID:8" (8 khung) hoặc link Drive; bỏ số khung = 6. Trả {id, frames}. */
/** Mã hiệu ứng: thư viện A (A02, A02.3, A02.2-5/s1.5/f10) hoặc kho Asset (F101:4-6.1/s1.3/r): chỉ giữ ký tự hợp lệ. */
function vfxCode_(v) { return str_(v).replace(/[^A-Za-z0-9_.\/\-:@~#*+{}\[\]&]/g, '').substring(0, 160); }      // V2: cho phép {Màu}, [Hướng], & (nhiều lớp)

/** VFX Timeline V1: VfxMode = tl (Timeline) hoặc trống/old (cơ chế cũ). */
function vfxMode_(v) { var s = str_(v).toLowerCase().replace(/\s+/g, ''); return (s === 'tl' || s === 'timeline') ? 'tl' : ''; }
/** VfxTl: "C=mã(0-2);P=mã(1-8);T=mã(6-9);G=mã(0-10);Dame=(6);Effect=(7)". Chỉ lọc ký tự, phân tích ở client (js_timeline). */
function vfxTl_(v) { return str_(v).replace(/[^A-Za-z0-9.\/\-:@~#*+{}\[\]&>(),=_|;]/g, '').substring(0, 600); }
/** VfxFlow (V2): chuỗi giai đoạn "C=mã>P=mã&P=mã>H=mã(at=T,d=100)". Chỉ lọc ký tự, phần phân tích làm ở client (js_movefx). */
function vfxFlow_(v) { return str_(v).replace(/[^A-Za-z0-9.\/\-:@~#*+{}\[\]&>(),=_|]/g, '').substring(0, 400); }

function fxRef_(v) {
  var s = str_(v), n = 6, m = s.match(/:(\d{1,3})$/);
  if (m) { n = Math.max(1, +m[1]); s = s.slice(0, m.index).trim(); }
  return { id: safeDriveId_(s), frames: n };
}

function typeChartRead_() {
  var sh = sheet_(SH.TYPE);
  if (sh.getLastRow() < 2) return {};
  var data = sh.getDataRange().getValues();
  var headers = data[0].slice(1), chart = {};
  for (var i = 1; i < data.length; i++) {
    var atk = str_(data[i][0]);
    if (!atk) continue;
    chart[atk] = {};
    for (var j = 0; j < headers.length; j++) {
      chart[atk][str_(headers[j])] = num_(data[i][j + 1], 1);   // 0 = miễn nhiễm được giữ nguyên
    }
  }
  return chart;
}

function stageTypePoolParse_(value, stageId) {
  if (value == null || value === '') return [];
  var raw = value, parsed = null;
  if (typeof raw === 'string') {
    var s = raw.trim();
    if (!s) return [];
    try { parsed = JSON.parse(s); } catch (e) {
      parsed = s.split(/[;,|\n]+/).map(function (part) {
        var m = part.trim().match(/^([^:=]+?)(?:\s*[:=]\s*([0-9]+(?:[.,][0-9]+)?))?$/);
        return m ? { type: m[1].trim(), weight: m[2] == null ? 1 : Number(m[2].replace(',', '.')) } : null;
      }).filter(Boolean);
    }
  } else parsed = raw;
  if (parsed && !Array.isArray(parsed) && typeof parsed === 'object') {
    parsed = Object.keys(parsed).map(function (type) { return { type: type, weight: parsed[type] }; });
  }
  if (!Array.isArray(parsed)) throw new Error('TypePool không đúng định dạng tại Stage ' + stageId + '.');
  var seen = {};
  var pool = parsed.map(function (p) {
    var type = String(p && (p.type || p.Type) || '').trim();
    var weight = Number(p && (p.weight != null ? p.weight : (p.Weight != null ? p.Weight : 1)));
    if (TYPES.indexOf(type) < 0 || seen[type] || !(weight > 0) || !isFinite(weight)) {
      throw new Error('TypePool không hợp lệ tại Stage ' + stageId + ': ' + type + '.');
    }
    seen[type] = true;
    return { type: type, weight: weight };
  });
  if (pool.length !== 5) throw new Error('Stage ' + stageId + ': TypePool phải có đúng 5 hệ (hiện có ' + pool.length + ').');
  return pool;
}
function stageSheetTypePools_() {
  var result = {}, sh;
  try { sh = sheet_(SH.STAGE); } catch (e) { return result; }
  var data = sh.getDataRange().getValues();
  if (!data || data.length < 2) return result;
  var headers = data[0].map(function (v) { return str_(v).toLowerCase().replace(/[\s_]/g, ''); });
  var idCol = headers.indexOf('stageid'); if (idCol < 0) idCol = headers.indexOf('id');
  var poolCol = headers.indexOf('typepool');
  if (idCol < 0 || poolCol < 0) return result;
  for (var i = 1; i < data.length; i++) {
    var id = str_(data[i][idCol]), raw = data[i][poolCol];
    if (!id || raw == null || String(raw).trim() === '') continue;
    result[id] = stageTypePoolParse_(raw, id);
  }
  return result;
}

/**
 * Chuẩn hóa Stage từ JSON hoặc Google Sheet về cùng cấu trúc client đang sử dụng.
 * Stage Sheet phải dùng TypePool chuẩn gồm đúng 5 hệ / Stage; tổng 6 Stage phải phủ đủ 18 hệ.
 */
function stageNormalize_(stages, dataVersion, sourceLabel) {
  if (!Array.isArray(stages) || stages.length !== 6) {
    throw new Error(sourceLabel + ': cần đúng 6 Stage (hiện có ' + (stages && stages.length || 0) + ').');
  }
  var ids = {}, coverage = {}, list = [];
  stages.forEach(function (s) {
    if (!s || !str_(s.id) || !Array.isArray(s.waves) || s.waves.length !== 3 || !Array.isArray(s.typePool)) {
      throw new Error(sourceLabel + ': Stage có bản ghi thiếu ID, 3 Wave hoặc TypePool.');
    }
    var id = str_(s.id);
    if (ids[id]) throw new Error(sourceLabel + ': Stage ID bị trùng: ' + id);
    ids[id] = true;
    var pool = stageTypePoolParse_(s.typePool, id), seen = {};
    pool.forEach(function (p) {
      if (TYPES.indexOf(p.type) < 0 || seen[p.type] || !(Number(p.weight) > 0) || !isFinite(Number(p.weight))) {
        throw new Error(sourceLabel + ': TypePool không hợp lệ tại Stage ' + id + '.');
      }
      seen[p.type] = true; coverage[p.type] = true;
    });
    list.push({
      id: id, ten: str_(s.name, id), doKho: num_(s.difficulty, 1), vangThuong: num_(s.goldReward, 50),
      w1_count: num_(s.waves[0].enemyCount, 3), w1_lv: num_(s.waves[0].level, 1),
      w2_count: num_(s.waves[1].enemyCount, 4), w2_lv: num_(s.waves[1].level, 2),
      w3_count: num_(s.waves[2].enemyCount, 3), w3_lv: num_(s.waves[2].level, 3),
      typePool: pool.map(function (p) { return { type: p.type, weight: Number(p.weight) }; }),
      moTa: str_(s.description), imageId: safeDriveId_(s.imageId), imageIdMobile: safeDriveId_(s.imageIdMobile),
      tsMap: str_(s.tsMap), tsSpeed: num_(s.tsSpeed, 0), weather: str_(s.weather),
      weatherOn: num_(s.weatherOn, 10), weatherOff: num_(s.weatherOff, 10), dataVersion: String(dataVersion || '')
    });
  });
  var missing = TYPES.filter(function (t) { return !coverage[t]; });
  if (missing.length) throw new Error(sourceLabel + ': TypePool chưa phủ đủ 18 hệ; thiếu ' + missing.join(', ') + '.');
  return list;
}

/** Đọc toàn bộ Stage trực tiếp từ Google Sheet làm nguồn dự phòng cho GitHub JSON. */
function stageSheetRead_() {
  var sh = sheet_(SH.STAGE), data = sh.getDataRange().getValues();
  if (!data || data.length < 2) throw new Error('Sheet Stage không có dữ liệu.');
  var headers = data[0].map(function (v) { return str_(v).toLowerCase().replace(/[\s_]/g, ''); });
  function col() {
    for (var i = 0; i < arguments.length; i++) {
      var at = headers.indexOf(String(arguments[i]).toLowerCase().replace(/[\s_]/g, ''));
      if (at >= 0) return at;
    }
    return -1;
  }
  var c = {
    id: col('StageID', 'ID'), name: col('Ten', 'Name'), difficulty: col('DoKho', 'Difficulty'),
    gold: col('VangThuong', 'GoldReward'), w1c: col('W1_Count', 'W1Count'), w1l: col('W1_Lv', 'W1Lv'),
    w2c: col('W2_Count', 'W2Count'), w2l: col('W2_Lv', 'W2Lv'), w3c: col('W3_Count', 'W3Count'),
    w3l: col('W3_Lv', 'W3Lv'), pool: col('TypePool'), desc: col('MoTa', 'Description'),
    image: col('ImageId'), imageMobile: col('ImageIdMobile'), tsMap: col('TsMap'),
    tsSpeed: col('TsSpeed'), weather: col('Weather'), weatherOn: col('WeatherOn'), weatherOff: col('WeatherOff')
  };
  var required = ['id', 'name', 'difficulty', 'gold', 'w1c', 'w1l', 'w2c', 'w2l', 'w3c', 'w3l', 'pool'];
  var missing = required.filter(function (k) { return c[k] < 0; });
  if (missing.length) throw new Error('Sheet Stage thiếu cột bắt buộc: ' + missing.join(', ') + '.');
  var stages = [];
  for (var r = 1; r < data.length; r++) {
    var row = data[r], id = str_(row[c.id]);
    if (!id) continue;
    stages.push({
      id: id, name: row[c.name], difficulty: row[c.difficulty], goldReward: row[c.gold],
      waves: [
        { enemyCount: row[c.w1c], level: row[c.w1l] },
        { enemyCount: row[c.w2c], level: row[c.w2l] },
        { enemyCount: row[c.w3c], level: row[c.w3l] }
      ],
      typePool: row[c.pool], description: c.desc < 0 ? '' : row[c.desc],
      imageId: c.image < 0 ? '' : row[c.image], imageIdMobile: c.imageMobile < 0 ? '' : row[c.imageMobile],
      tsMap: c.tsMap < 0 ? '' : row[c.tsMap], tsSpeed: c.tsSpeed < 0 ? 0 : row[c.tsSpeed],
      weather: c.weather < 0 ? '' : row[c.weather], weatherOn: c.weatherOn < 0 ? 10 : row[c.weatherOn],
      weatherOff: c.weatherOff < 0 ? 10 : row[c.weatherOff]
    });
  }
  return stageNormalize_(stages, 'Google Sheet', 'Google Sheet Stage');
}

/* Stage catalog đóng gói trực tiếp trong GAS.
 * Repo GitHub là private nên raw.githubusercontent.com trả HTTP 404 từ UrlFetchApp.
 * Không phụ thuộc kết nối GitHub hoặc Stage sheet để khởi động game.
 * Nguồn dữ liệu chuẩn: game_engine/stage/stages.json (1.1.3).
 */
var STAGE_FALLBACK_DATA = {
  "schemaVersion": 1,
  "dataVersion": "1.1.3",
  "source": {
    "spreadsheet": "Minimon",
    "sheet": "Stage",
    "sourceColumns": [
      "StageID",
      "Ten",
      "DoKho",
      "VangThuong",
      "W1_count",
      "W1_lv",
      "W2_count",
      "W2_lv",
      "W3_count",
      "W3_lv",
      "TypePool",
      "MoTa",
      "ImageId",
      "ImageIdMobile",
      "TsMap",
      "TsSpeed",
      "Weather",
      "WeatherOn",
      "WeatherOff"
    ],
    "migration": "Stage uses the weighted canonical TypePool in both Google Sheets and this GitHub JSON file; legacy fixed Minimon-ID EnemyPool is no longer used."
  },
  "typePoolRules": {
    "typeField": "canonical Minimon type key",
    "weight": "positive relative selection weight",
    "selection": "Filter each Type to eligible Minimon candidates, then renormalize weights over Types with candidates before selecting a Type and a Minimon.",
    "duplicatePolicy": "No repeated Minimon ID within a Wave; repeats across Waves are allowed.",
    "bossEligibility": "Boss slots are selected from the same Stage Type Pool; eligible rarities are Ultra and Legend. No separate BossEligible field is required.",
    "counterplayAudit": "Across all six Stage pools, all 18 canonical Types appear at least once. Within each individual pool, no single attacking Type has a multiplier >=2 against more than 3 of its 5 listed single-Type members. Dual-Type Minimon must still be audited using the full Type Chart at runtime.",
    "coverageAudit": "Across all Stage Type Pools, every one of the 18 canonical Types appears at least once; each individual Stage contains 5 Types.",
    "waveComposition": {
      "wave1": {
        "common": 3,
        "rare": 0,
        "boss": 0
      },
      "wave2": {
        "common": 3,
        "rare": 1,
        "boss": 0
      },
      "wave3": {
        "common": 2,
        "rare": 1,
        "boss": 1
      }
    }
  },
  "stages": [
    {
      "id": "S1",
      "name": "Đồi cỏ non",
      "difficulty": 1,
      "goldReward": 60,
      "waves": [
        {
          "wave": 1,
          "enemyCount": 4,
          "level": 1
        },
        {
          "wave": 2,
          "enemyCount": 5,
          "level": 2
        },
        {
          "wave": 3,
          "enemyCount": 5,
          "level": 3
        }
      ],
      "typePool": [
        {
          "type": "Grass",
          "weight": 1
        },
        {
          "type": "Bug",
          "weight": 1
        },
        {
          "type": "Normal",
          "weight": 1
        },
        {
          "type": "Flying",
          "weight": 1
        },
        {
          "type": "Fairy",
          "weight": 1
        }
      ],
      "description": "Đồi cỏ cho người mới bắt đầu",
      "imageId": "1kmbd32rqra2WZ8UWRS3ImUJfzZfIJwF8",
      "imageIdMobile": "",
      "tsMap": "",
      "tsSpeed": 0,
      "weather": "none,sun,fog",
      "weatherOn": 10,
      "weatherOff": 10
    },
    {
      "id": "S2",
      "name": "Hẻm Đá",
      "difficulty": 2,
      "goldReward": 90,
      "waves": [
        {
          "wave": 1,
          "enemyCount": 5,
          "level": 2
        },
        {
          "wave": 2,
          "enemyCount": 6,
          "level": 3
        },
        {
          "wave": 3,
          "enemyCount": 6,
          "level": 4
        }
      ],
      "typePool": [
        {
          "type": "Rock",
          "weight": 1
        },
        {
          "type": "Ground",
          "weight": 1
        },
        {
          "type": "Steel",
          "weight": 1
        },
        {
          "type": "Fighting",
          "weight": 1
        },
        {
          "type": "Ghost",
          "weight": 1
        }
      ],
      "description": "Hẻm đá",
      "imageId": "1XND60GX6FdJD2OFImaGkZ93AWM5JaYyM",
      "imageIdMobile": "",
      "tsMap": "",
      "tsSpeed": 0,
      "weather": "sun,fog,rain",
      "weatherOn": 10,
      "weatherOff": 10
    },
    {
      "id": "S3",
      "name": "Thủy cung",
      "difficulty": 3,
      "goldReward": 120,
      "waves": [
        {
          "wave": 1,
          "enemyCount": 6,
          "level": 3
        },
        {
          "wave": 2,
          "enemyCount": 7,
          "level": 4
        },
        {
          "wave": 3,
          "enemyCount": 7,
          "level": 5
        }
      ],
      "typePool": [
        {
          "type": "Water",
          "weight": 1
        },
        {
          "type": "Ice",
          "weight": 1
        },
        {
          "type": "Electric",
          "weight": 1
        },
        {
          "type": "Flying",
          "weight": 1
        },
        {
          "type": "Psychic",
          "weight": 1
        }
      ],
      "description": "Cung điện nước",
      "imageId": "11FF3Wp6qAPixjYvAwWIHVGvdd50dewUC",
      "imageIdMobile": "",
      "tsMap": "",
      "tsSpeed": 0,
      "weather": "rain,storm,fog",
      "weatherOn": 10,
      "weatherOff": 10
    },
    {
      "id": "S4",
      "name": "Nhà máy",
      "difficulty": 4,
      "goldReward": 150,
      "waves": [
        {
          "wave": 1,
          "enemyCount": 7,
          "level": 4
        },
        {
          "wave": 2,
          "enemyCount": 8,
          "level": 5
        },
        {
          "wave": 3,
          "enemyCount": 8,
          "level": 6
        }
      ],
      "typePool": [
        {
          "type": "Electric",
          "weight": 1
        },
        {
          "type": "Steel",
          "weight": 1
        },
        {
          "type": "Fire",
          "weight": 1
        },
        {
          "type": "Dark",
          "weight": 1
        },
        {
          "type": "Flying",
          "weight": 1
        }
      ],
      "description": "Nhà máy điện",
      "imageId": "1suLF_yGe0-IfZx0_pFl0-s6IBeF4r3cA",
      "imageIdMobile": "",
      "tsMap": "",
      "tsSpeed": 0,
      "weather": "fog,storm",
      "weatherOn": 10,
      "weatherOff": 10
    },
    {
      "id": "S5",
      "name": "Bằng Sơn",
      "difficulty": 5,
      "goldReward": 180,
      "waves": [
        {
          "wave": 1,
          "enemyCount": 8,
          "level": 5
        },
        {
          "wave": 2,
          "enemyCount": 9,
          "level": 6
        },
        {
          "wave": 3,
          "enemyCount": 9,
          "level": 7
        }
      ],
      "typePool": [
        {
          "type": "Ice",
          "weight": 1
        },
        {
          "type": "Water",
          "weight": 1
        },
        {
          "type": "Ground",
          "weight": 1
        },
        {
          "type": "Rock",
          "weight": 1
        },
        {
          "type": "Flying",
          "weight": 1
        }
      ],
      "description": "Núi Băng",
      "imageId": "1ZuFIG-DLBcSIte3kt0-utgjMm-Zrb0cv",
      "imageIdMobile": "",
      "tsMap": "",
      "tsSpeed": 0,
      "weather": "snow/hail,fog",
      "weatherOn": 10,
      "weatherOff": 10
    },
    {
      "id": "S6",
      "name": "Hỏa diệm sơn",
      "difficulty": 6,
      "goldReward": 220,
      "waves": [
        {
          "wave": 1,
          "enemyCount": 9,
          "level": 6
        },
        {
          "wave": 2,
          "enemyCount": 10,
          "level": 7
        },
        {
          "wave": 3,
          "enemyCount": 10,
          "level": 8
        }
      ],
      "typePool": [
        {
          "type": "Fire",
          "weight": 1
        },
        {
          "type": "Ground",
          "weight": 1
        },
        {
          "type": "Rock",
          "weight": 1
        },
        {
          "type": "Dragon",
          "weight": 1
        },
        {
          "type": "Poison",
          "weight": 1
        }
      ],
      "description": "Núi lửa nham thạch",
      "imageId": "1TxGZoyscRT2nl1uEgHzIz3kY2mGQGVMA",
      "imageIdMobile": "",
      "tsMap": "",
      "tsSpeed": 0,
      "weather": "sun,sand,fog",
      "weatherOn": 10,
      "weatherOff": 10
    }
  ]
};

function stageRead_() {
  // Luôn chuẩn hóa bản Stage đã đóng gói; không dùng sheet lỗi/thiếu ID làm hỏng toàn bộ màn chơi.
  return stageNormalize_(STAGE_FALLBACK_DATA.stages, STAGE_FALLBACK_DATA.dataVersion, 'GAS Stage catalog');
}

/* Các hàm công khai cũ, giữ tên để tương thích */
function getAllMinimon() { return run_(function () { return { success: true, data: minimonList_() }; }); }
function getAllMoves() { return run_(function () { return { success: true, data: moveList_() }; }); }
function getTypeChart() { return run_(function () { return { success: true, data: typeChart_() }; }); }
function getStages() { return run_(function () { return { success: true, data: stageList_() }; }); }

function getSpriteMeta(minimonId) {
  return run_(function () {
    var list = minimonList_();
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === String(minimonId)) {
        var m = list[i];
        if (!m.spriteSheetId) return { success: false, message: 'Chưa gán SpriteSheetId cho ' + minimonId };
        return { success: true, minimonId: m.id, spriteSheetId: m.spriteSheetId, spriteSheetUrl: m.spriteSheetUrl,
          animFps: m.animFps, frameW: m.frameW, frameH: m.frameH, sheetCols: m.sheetCols, sheetRows: m.sheetRows, stateRows: m.stateRows };
      }
    }
    return { success: false, message: 'Không tìm thấy ' + minimonId };
  });
}

function listSheets() {
  return run_(function () {
    return { success: true, sheets: getSS_().getSheets().map(function (s) { return s.getName(); }) };
  });
}


/* ---------- Bản có bộ nhớ đệm của các bảng tĩnh (mọi nơi khác gọi các hàm này) ---------- */
function minimonList_() { return memo_('mini', CACHE_TTL, minimonRead_); }
function moveList_() { return memo_('move', CACHE_TTL, moveRead_); }
function typeChart_() { return memo_('type', CACHE_TTL, typeChartRead_); }
function stageList_() { return memo_('stage_builtin_v2', CACHE_TTL, stageRead_); }
function itemList_() { return memo_('item', CACHE_TTL, itemRead_); }
function evoTable_() { return memo_('evot', CACHE_TTL, evoTableRead_); }
function movePoolMap_() { return memo_('mpool', CACHE_TTL, movePoolRead_); }
function moveLearnsetRead_() { var d = moveLearnDataMap_(); return { hasMovesheet: d.hasLearn || d.hasLegacyMatrix, hasLearn: d.hasLearn, levels: d.levels }; }
function moveLearnsetMap_() { return memo_('mlearn', CACHE_TTL, moveLearnsetRead_); }
