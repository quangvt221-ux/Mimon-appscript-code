/**
 * MINIMON BATTLE v2 - Khởi tạo Sheet
 * File: SetupSheets.gs
 *
 * Chạy setupAllSheets() MỘT LẦN. Chạy lại an toàn:
 *  - Sheet đã có dữ liệu thì không bị ghi đè.
 *  - Chỉ thêm các dòng mẫu còn thiếu (theo ID) vào Minimon / Move / Stage.
 *  - Sheet NguoiChoi cũ (mật khẩu thô, 6 cột) được giữ nguyên và bổ sung tiêu đề cột mới.
 * Dùng resetSampleData() nếu muốn nạp lại toàn bộ dữ liệu mẫu (xóa Minimon/Move/Stage/TypeChart hiện có).
 */

var HEADERS = {
  PhongHuanLuyen: ['ID', 'Ten', 'ImageId', 'BiaId', 'MoTa'],
  PhongNguoiChoi: ['PlayerID', 'RoomNo', 'Slot1', 'Since1', 'Slot2', 'Since2', 'Cap', 'Slot3', 'Since3', 'RobotHp', 'RobotMax', 'RobotSince', 'RobotLv', 'Furn', 'Dps1', 'Dps2', 'Dps3', 'Transport', 'RobotDmg'],
  NguoiChoi: ['ID', 'MatKhau', 'Ten', 'Vang', 'Salt', 'Cap', 'DoiHinh', 'NgayTao', 'KhoGioiHan', 'XpDu', 'TsReadyAt', 'TsDoiHinh'],
  Minimon: ['ID', 'Ten', 'He', 'HP_base', 'ATK_base', 'DEF_base', 'SATK_base', 'SDEF_base', 'SPE_base', 'CRIT_base', 'Grow', 'EvoLev',
    'Move1', 'Move2', 'Range_basic', 'GiaMua', 'DoHiem', 'MoTa',
    'SpriteSheetId', 'AnimFps', 'FrameW', 'FrameH', 'SheetCols', 'SheetRows', 'IconId'],
  Move: ['ID', 'Ten', 'He', 'Power', 'Accuracy', 'Category', 'Range', 'Cooldown', 'PP', 'Priority', 'Effect', 'Target', 'MoTa', 'FxSheetId', 'FxFrames', 'FxFrameW', 'FxFrameH', 'CastFxId', 'ProjFxId', 'CastTime', 'LvR', 'VfxCast', 'VfxProj', 'VfxHit', 'StaticRange', 'VfxFlow', 'VfxMode', 'VfxTl', 'ActionType', 'ActionSpeed', 'ActionRadius'],
  TypeChart: null,   // tạo động: cột đầu là hệ tấn công, hàng đầu là hệ phòng thủ
  Stage: ['ID', 'Ten', 'DoKho', 'VangThuong',
    'W1_Count', 'W1_Lv', 'W2_Count', 'W2_Lv', 'W3_Count', 'W3_Lv', 'TypePool', 'MoTa', 'ImageId', 'ImageIdMobile', 'TsMap', 'TsSpeed', 'Weather', 'WeatherOn', 'WeatherOff'],
  Weather: ['Code', 'Name', 'Effect', 'Vfx', 'Note'],
  KhoNguoiChoi: ['PlayerID', 'InstanceID', 'MinimonID', 'Level', 'Exp', 'HP', 'ATK', 'DEF', 'SPE', 'CRIT',
    'Move1', 'Move2', 'HoldItem', 'Nickname', 'Status', 'NgayNhan', 'Grow', 'EvoLev', 'IV', 'RestUntil', 'RestSev', 'CurHP', 'CurHPAt', 'CurPP1', 'CurPP2', 'CurPPAt', 'SATK', 'SDEF', 'Learned', 'TrainBuff', 'Dan'],
  Item: ['ID', 'Ten', 'Loai', 'Gia', 'GiaTri', 'ChiSo', 'MoTa', 'TyLeRoi', 'IconId', 'IconPos'],
  KhoItem: ['PlayerID', 'ItemID', 'SoLuong'],
  Evolution: ['FromID', 'ToID', 'ItemRequired', 'MoTa'],
  Asset: ['AssetID', 'Src', 'Cols', 'Rows', 'Frames', 'FrameW', 'FrameH', 'FPS', 'MoTa', 'StIntro', 'StLoop', 'StOutro', 'StFps', 'StBack', 'StFront'],
  Config: ['Key', 'Value']
};

/* ---------------- Dữ liệu mẫu ---------------- */

var SEED_MOVES = [
  ['MV000', 'Tackle', 'Normal', 40, 100, 'Physical', 50, 0.7, 99, 0, '', 'Single', 'Đòn thường, tự động.'],
  ['MV001', 'Ember', 'Fire', 70, 100, 'Special', 150, 4, 25, 0, 'burn', 'Single', 'Có thể gây bỏng.'],
  ['MV002', 'Fire Fang', 'Fire', 90, 100, 'Physical', 70, 6, 15, 0, '', 'Single', ''],
  ['MV003', 'Water Gun', 'Water', 65, 100, 'Special', 160, 4, 25, 0, '', 'Single', ''],
  ['MV004', 'Aqua Tail', 'Water', 95, 100, 'Physical', 75, 6, 15, 0, '', 'Single', ''],
  ['MV005', 'Vine Whip', 'Grass', 70, 100, 'Physical', 110, 4, 25, 0, '', 'Single', ''],
  ['MV006', 'Razor Leaf', 'Grass', 85, 100, 'Special', 170, 6, 20, 0, '', 'Single', ''],
  ['MV007', 'Ice Shard', 'Ice', 65, 100, 'Physical', 140, 4, 25, 0, 'slow', 'Single', 'Làm chậm mục tiêu.'],
  ['MV008', 'Frost Beam', 'Ice', 100, 100, 'Special', 180, 7, 10, 0, 'slow', 'Single', 'Làm chậm mục tiêu.'],
  ['MV009', 'Thunder Shock', 'Electric', 70, 100, 'Special', 160, 4, 25, 0, '', 'Single', ''],
  ['MV010', 'Spark', 'Electric', 90, 100, 'Physical', 85, 6, 15, 0, '', 'Single', ''],
  ['MV011', 'Rock Throw', 'Rock', 75, 100, 'Physical', 160, 5, 15, 0, '', 'Single', ''],
  ['MV012', 'Stone Edge', 'Rock', 110, 100, 'Physical', 100, 8, 5, 0, '', 'Single', ''],
  // Chiêu trạng thái (Power = 0). Cột Effect theo cú pháp mới: mã[±x][p]@đích%tỉ_lệ&giây#thứ_tự, nhiều hiệu ứng cách nhau bằng dấu ;
  // Bậc chỉ số: bậc kiểu Pokémon (+1=1,5 ... +6=4; acc/eva ±6; crit có bảng riêng), tối đa ±6, mặc định 10 giây. Xem Huong_Dan_Sheet_Minimon_Move.md. Accuracy (cột E) là % trúng.
  ['MV013', 'Grow', 'Normal', 0, 100, 'Status', 50, 8, 20, 0, 'atk+1@self', 'Self', 'Tăng ATK bản thân 1 bậc trong 10 giây.'],
  ['MV014', 'Leer', 'Normal', 0, 100, 'Status', 140, 6, 30, 0, 'def-1', 'Single', 'Giảm DEF mục tiêu 1 bậc trong 10 giây.'],
  ['MV015', 'Sand Attack', 'Ground', 0, 100, 'Status', 120, 6, 15, 0, 'acc-1', 'Single', 'Giảm accuracy mục tiêu 1 bậc trong 10 giây.'],
  // Mẫu cho các hiệu ứng mới (chưa gán cho Minimon nào, tự gán ở cột Move1/Move2 của sheet Minimon)
  ['MV016', 'Hypnosis', 'Psychic', 0, 80, 'Status', 140, 8, 15, 0, 'sleep&6', 'Single', 'Ru ngủ mục tiêu 6 giây (mỗi giây có cơ hội tỉnh).'],
  ['MV017', 'Protect', 'Normal', 0, 100, 'Status', 50, 10, 10, 0, 'shield@self&2', 'Self', 'Miễn nhiễm sát thương 2 giây.'],
  ['MV018', 'Confuse Ray', 'Ghost', 0, 100, 'Status', 150, 8, 10, 0, 'confuse', 'Single', 'Mục tiêu 50% đánh trúng chính mình trong 5 giây.'],
  ['MV019', 'Screech', 'Normal', 0, 85, 'Status', 140, 8, 10, 0, 'silent&5; def-1', 'Single', 'Khóa chiêu 5 giây, giảm DEF 1 bậc.'],
  ['MV020', 'Shadow Dive', 'Ghost', 70, 100, 'Physical', 60, 9, 10, 0, 'hidden@self&2#after', 'Single', 'Ẩn thân 2 giây rồi mới gây sát thương.'],
  ['MV021', 'Whirlwind', 'Flying', 30, 100, 'Special', 120, 7, 15, 0, 'push', 'Single', 'Đẩy lùi mục tiêu.'],
  ['MV022', 'Absorb', 'Grass', 45, 100, 'Special', 130, 5, 25, 0, 'drain50', 'Single', 'Hút 50% sát thương gây ra.'],
  ['MV023', 'Recover', 'Normal', 0, 100, 'Status', 50, 12, 10, 0, 'heal50', 'Self', 'Hồi 50% máu tối đa.']
];

var SEED_ITEMS = [
  ['LVUP', 'Kẹo lên cấp', 'LVUP', 80, 1, '', 'Dùng N kẹo để lên 1 level. N = ((level hiện tại − 5) × 1,5) + 1, làm tròn lên.', 2.18],
  ['BF_ATK', 'Nước tăng lực', 'BUFF', 15, 1.3, 'atk', 'ATK ×1.3 trong 1 ván.', 4.37],
  ['BF_DEF', 'Giáp tạm thời', 'BUFF', 15, 1.3, 'def', 'DEF ×1.3 trong 1 ván.', 4.37],
  ['BF_SPE', 'Giày gió', 'BUFF', 15, 1.3, 'spe', 'SPE ×1.3 trong 1 ván.', 4.37],
  ['BF_HP', 'Thuốc bổ', 'BUFF', 15, 1.3, 'hp', 'HP tối đa ×1.3 trong 1 ván.', 4.37],
  ['BF_SATK', 'Cocacola', 'BUFF', 15, 1.3, 'satk', 'SATK ×1.3 trong 1 ván.', 4.37],
  ['BF_SDEF', 'Nước cam ép', 'BUFF', 15, 1.3, 'sdef', 'SDEF ×1.3 trong 1 ván.', 4.37],
  ['BF_CRIT', 'Kính ngắm', 'BUFF', 15, 1.5, 'crit', 'Tỉ lệ chí mạng ×1.5 trong 1 ván.', 4.37],
  ['RPG_HP', 'Cơm nắm', 'Recover', 20, 100, 'hp', 'Hồi 100% máu tối đa (dùng cho Phiêu lưu).', 4.37],
  ['RPG_ATK', 'Thịt bò', 'BUFF', 15, 1.3, 'atk', 'ATK ×1.3 trong 1 lượt Phiêu lưu.', 4.37],
  ['RPG_DEF', 'Hạt dẻ', 'BUFF', 15, 1.3, 'def', 'DEF ×1.3 trong 1 lượt Phiêu lưu.', 4.37],
  ['RPG_SPE', 'Mỳ tôm', 'BUFF', 15, 1.3, 'spe', 'SPE ×1.3 trong 1 lượt Phiêu lưu.', 4.37],
  ['RPG_SATK', 'Kẹo dẻo', 'BUFF', 15, 1.3, 'satk', 'SATK ×1.3 trong 1 lượt Phiêu lưu.', 4.37],
  ['RPG_SDEF', 'Kẹo cao su', 'BUFF', 15, 1.3, 'sdef', 'SDEF ×1.3 trong 1 lượt Phiêu lưu.', 4.37],
  ['RPG_CRIT', 'Kính lúp', 'BUFF', 15, 1.5, 'crit', 'Tỉ lệ chí mạng ×1.5 trong 1 lượt Phiêu lưu.', 4.37],
  ['Train_IV', 'Tạ tay', 'STAT', 200, '', 'iv', 'Đổi ngẫu nhiên 2 đặc tính (IV) của 1 Minimon sang 2 chỉ số khác hiện tại, miễn phí.', 2.18],
  ['BT_REST', 'Vé nghỉ dưỡng', 'Recover', 100, '', 'rest', 'Reset hoàn toàn trạng thái nghỉ ngơi 1 Minimon.', 2.18],
  ['BT_Clock', 'Đồng hồ cát', 'Recover', 300, 50, 'restall', 'Giảm 1 nửa trạng thái nghỉ ngơi toàn bộ Minimon hiện tại.', 2.18]
];

var SPR = ['', 8, 256, 256, 4, 6];   // SpriteSheetId trống, AnimFps, FrameW, FrameH, Cols, Rows

/** a = [ID, Ten, He, HP, ATK, DEF, SPE, CRIT, Grow, EvoLev, ...]: chèn SATK_base/SDEF_base (copy ATK/DEF) ngay sau DEF_base, thêm cột sprite và IconId. */
function monRow_(a) { return a.slice(0, 6).concat([a[4], a[5]], a.slice(6), SPR, ['']); }

var SEED_MINIMON = [
  monRow_(['M001', 'Embit', 'Fire', 430, 56, 36, 46, 6, 7, 0, 'MV001', 'MV002', 50, 120, 'Common', 'Tiểu hỏa thú, đánh nhanh, dễ gây bỏng.']),
  monRow_(['M002', 'Aquapup', 'Water', 470, 46, 42, 42, 6, 6.5, 0, 'MV003', 'MV004', 55, 125, 'Common', 'Chó con nước, cân bằng công thủ.']),
  monRow_(['M003', 'Leafkit', 'Grass', 450, 50, 40, 45, 6, 7.5, 0, 'MV005', 'MV006', 50, 115, 'Common', 'Grass mon – spritesheet 1024x1536 (4x6, frame 256)']),
  monRow_(['M004', 'Zapkit', 'Electric', 400, 52, 34, 56, 8, 6, 0, 'MV009', 'MV010', 50, 140, 'Uncommon', 'Mèo điện nhanh nhẹn, máu giấy.']),
  monRow_(['M005', 'Pebblo', 'Rock', 520, 48, 52, 30, 4, 6, 0, 'MV011', 'MV012', 45, 135, 'Uncommon', 'Đá lì lợm, chậm nhưng rất trâu.']),
  monRow_(['M006', 'Frostpup', 'Ice', 480, 44, 42, 38, 7, 6.5, 0, 'MV007', 'MV008', 55, 130, 'Common', 'Cún băng, chiêu làm chậm kẻ địch.']),
  // Creep: không bán trong cửa hàng (GiaMua = 0), chỉ dùng cho EnemyPool của Stage
  monRow_(['M008', 'Growly', 'Normal', 440, 48, 42, 44, 6, 6.5, 0, 'MV013', 'MV014', 50, 100, 'Common', 'Minimon thử chiêu trạng thái: Grow, Leer.']),
  monRow_(['M009', 'Sandkit', 'Ground', 460, 50, 44, 40, 6, 6.5, 0, 'MV015', 'MV011', 50, 100, 'Common', 'Minimon thử Sand Attack.']),
  monRow_(['C001', 'Budbug', 'Bug', 380, 44, 36, 40, 5, 6, 0, 'MV000', 'MV000', 45, 0, 'Creep', 'Creep Rừng Lá.']),
  monRow_(['C002', 'Sproutle', 'Grass', 400, 42, 38, 36, 5, 6, 0, 'MV000', 'MV000', 45, 0, 'Creep', 'Creep Rừng Lá.']),
  monRow_(['C003', 'Furrowl', 'Normal', 420, 44, 34, 42, 5, 6, 0, 'MV000', 'MV000', 45, 0, 'Creep', 'Creep Rừng Lá.']),
  monRow_(['C004', 'Gravlet', 'Rock', 440, 46, 46, 32, 5, 6, 0, 'MV000', 'MV000', 45, 0, 'Creep', 'Creep Hang Đá.']),
  monRow_(['C005', 'Dustmole', 'Ground', 420, 50, 40, 38, 5, 6, 0, 'MV000', 'MV000', 45, 0, 'Creep', 'Creep Hang Đá.']),
  monRow_(['C006', 'Sparkbat', 'Flying', 360, 48, 34, 52, 5, 6, 0, 'MV000', 'MV000', 45, 0, 'Creep', 'Creep Hang Đá.']),
  monRow_(['C007', 'Chillix', 'Ice', 430, 48, 42, 40, 5, 6, 0, 'MV000', 'MV000', 45, 0, 'Creep', 'Creep Đỉnh Băng.']),
  monRow_(['C008', 'Spookle', 'Ghost', 380, 50, 36, 46, 5, 6, 0, 'MV000', 'MV000', 45, 0, 'Creep', 'Creep Đỉnh Băng.']),
  monRow_(['C009', 'Drakelet', 'Dragon', 450, 52, 42, 42, 5, 6, 0, 'MV000', 'MV000', 45, 0, 'Creep', 'Creep Đỉnh Băng.'])
];

var SEED_STAGES = [
  ['S1', 'Rừng Lá', 1, 60, 3, 3, 4, 4, 4, 5, 'C001,C002,C003', 'Màn nhập môn.'],
  ['S2', 'Hang Đá', 2, 120, 4, 5, 5, 6, 5, 7, 'C004,C005,C006', 'Creep cứng, cần hệ Nước hoặc Cỏ.'],
  ['S3', 'Đỉnh Băng', 3, 200, 5, 7, 6, 8, 6, 9, 'C007,C008,C009', 'Boss wave 3, nên mang chiêu hệ Lửa.']
];
var SEED_WEATHER = [
  ['sun', 'Nắng gắt', 'dame30~Fire; hurt-30~Water', 'sun', 'Grass/Fire miễn recharge.'],
  ['rain', 'Mưa', 'dame30~Water; hurt-30~Fire', 'rain', 'Electric luôn trúng; xóa và chặn burn.'],
  ['storm', 'Giông bão', 'dame30~Electric; dame-30~Fire', 'storm', 'Electric luôn trúng; giảm SPE trừ Water; 5%/s para.'],
  ['sand', 'Bão cát', 'dame30~Rock~Ground; acc-1', 'sand', 'Damage môi trường theo mode.'],
  ['hail', 'Mưa đá', 'dame30~Ice; dame-30~Grass', 'hail', 'Damage môi trường; Flying nhận gấp đôi.'],
  ['snow', 'Tuyết rơi', 'dame30~Ice; spe-1', 'snow', 'Damage môi trường; Dragon nhận gấp đôi; khóa tan băng.'],
  ['fog', 'Sương mù', 'dame20~Psychic~Fairy~Ghost; eva+1', 'fog', 'Chặn confuse, taunt, sleep mới.']
];

/** Bảng khắc hệ chuẩn: s = x2, h = x0.5, z = x0 */
var TYPE_RULES = {
  Normal: { h: ['Rock', 'Steel'], z: ['Ghost'] },
  Fire: { s: ['Grass', 'Ice', 'Bug', 'Steel'], h: ['Fire', 'Water', 'Rock', 'Dragon'] },
  Water: { s: ['Fire', 'Ground', 'Rock'], h: ['Water', 'Grass', 'Dragon'] },
  Electric: { s: ['Water', 'Flying'], h: ['Electric', 'Grass', 'Dragon'], z: ['Ground'] },
  Grass: { s: ['Water', 'Ground', 'Rock'], h: ['Fire', 'Grass', 'Poison', 'Flying', 'Bug', 'Dragon', 'Steel'] },
  Ice: { s: ['Grass', 'Ground', 'Flying', 'Dragon'], h: ['Fire', 'Water', 'Ice', 'Steel'] },
  Fighting: { s: ['Normal', 'Ice', 'Rock', 'Dark', 'Steel'], h: ['Poison', 'Flying', 'Psychic', 'Bug', 'Fairy'], z: ['Ghost'] },
  Poison: { s: ['Grass', 'Fairy'], h: ['Poison', 'Ground', 'Rock', 'Ghost'], z: ['Steel'] },
  Ground: { s: ['Fire', 'Electric', 'Poison', 'Rock', 'Steel'], h: ['Grass', 'Bug'], z: ['Flying'] },
  Flying: { s: ['Grass', 'Fighting', 'Bug'], h: ['Electric', 'Rock', 'Steel'] },
  Psychic: { s: ['Fighting', 'Poison'], h: ['Psychic', 'Steel'], z: ['Dark'] },
  Bug: { s: ['Grass', 'Psychic', 'Dark'], h: ['Fire', 'Fighting', 'Poison', 'Flying', 'Ghost', 'Steel', 'Fairy'] },
  Rock: { s: ['Fire', 'Ice', 'Flying', 'Bug'], h: ['Fighting', 'Ground', 'Steel'] },
  Ghost: { s: ['Psychic', 'Ghost'], h: ['Dark'], z: ['Normal'] },
  Dragon: { s: ['Dragon'], h: ['Steel'], z: ['Fairy'] },
  Dark: { s: ['Psychic', 'Ghost'], h: ['Fighting', 'Dark', 'Fairy'] },
  Steel: { s: ['Ice', 'Rock', 'Fairy'], h: ['Fire', 'Water', 'Electric', 'Steel'] },
  Fairy: { s: ['Fighting', 'Dragon', 'Dark'], h: ['Fire', 'Poison', 'Steel'] }
};

function typeChartRows_() {
  var rows = [['ATK \\ DEF'].concat(TYPES)];
  TYPES.forEach(function (a) {
    var r = TYPE_RULES[a] || {};
    rows.push([a].concat(TYPES.map(function (d) {
      if (r.z && r.z.indexOf(d) >= 0) return 0;
      if (r.s && r.s.indexOf(d) >= 0) return 2;
      if (r.h && r.h.indexOf(d) >= 0) return 0.5;
      return 1;
    })));
  });
  return rows;
}

/* ---------------- Hàm chính ---------------- */

function setupAllSheets() {
  try { clearGameCache(); } catch (e) { }
  var ss;
  try { ss = SpreadsheetApp.getActiveSpreadsheet(); } catch (e) { ss = null; }
  if (!ss) {
    var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID') || CFG.FALLBACK_SHEET_ID;
    if (!id) throw new Error('Script chưa gắn với bảng tính. Hãy mở Apps Script từ menu Tiện ích mở rộng > Apps Script trong Google Sheet, hoặc gọi setSheetId("ID_BẢNG_TÍNH").');
    ss = SpreadsheetApp.openById(id);
  }
  // Ghi nhớ bảng tính để web app (không có "active spreadsheet") luôn tìm thấy.
  PropertiesService.getScriptProperties().setProperty('SHEET_ID', ss.getId());
  ssCache_ = ss;

  var log = [], ps = getPS_();      // các tab người chơi tạo/kiểm tra ở file PlayerInfo, không tạo ở file game
  var p = ensureSheet_(ps, 'NguoiChoi', HEADERS.NguoiChoi, log);
  migratePlayerSheet_(p);
  seedRows_(ensureSheet_(ss, 'Minimon', HEADERS.Minimon, log), SEED_MINIMON, log, 'Minimon', HEADERS.Minimon, true);
  seedRows_(ensureSheet_(ss, 'Move', HEADERS.Move, log), SEED_MOVES, log, 'Move', null, true);
  if (!ss.getSheetByName('Movesheet') && !ss.getSheetByName('Move Pool') && !ss.getSheetByName('MovePool') && !ss.getSheetByName('Move_Pool')) {
    var mp = ensureSheet_(ss, 'Move Pool', ['MinimonID', 'Moves'], log);
    mp.getRange(2, 1, 3, 2).setValues([['M001', 'MV003, MV005'], ['M002', 'MV001, MV009'], ['M003', 'MV002, MV011']]);
    log.push('Move Pool: đã tạo sheet mẫu (cột 1 = ID Minimon, cột 2 = các Move ID có thể học, cách nhau dấu phẩy).');
  }
  seedRows_(ensureSheet_(ss, 'Stage', HEADERS.Stage, log), SEED_STAGES, log, 'Stage', null, true);
  seedRows_(ensureSheet_(ss, 'Weather', HEADERS.Weather, log), SEED_WEATHER, log, 'Weather', HEADERS.Weather, true);
  seedRows_(ensureSheet_(ss, 'Item', HEADERS.Item, log), SEED_ITEMS, log, 'Item', null, true);
  seedRows_(ensureSheet_(ss, 'Item', HEADERS.Item, log), seedHoldItems_(), log, 'Item (vật phẩm cầm)', HEADERS.Item, false);
  ensureSheet_(ps, 'KhoItem', HEADERS.KhoItem, log);
  seedRows_(ensureSheet_(ss, 'PhongHuanLuyen', HEADERS.PhongHuanLuyen, log), [['R1', 'Phòng tập cơ bản', '', '', 'Phòng mặc định. Dán ID ảnh nền vào ImageId, ảnh bia tập vào BiaId.']], log, 'PhongHuanLuyen', null, true);
  ensureSheet_(ps, 'PhongNguoiChoi', HEADERS.PhongNguoiChoi, log);
  ensureSheet_(ss, 'Asset', HEADERS.Asset, log);
  seedRows_(ensureSheet_(ss, 'Config', HEADERS.Config, log), [['TypeIconsId', ''], ['TypeIconsCols', 6], ['TypeIconsRows', 3], ['TypeIconsOrder', ''], ['EvoBonus', '10%'], ['GrowHp', ''], ['GrowOff', ''], ['GrowSpe', ''], ['LvBonusMul', 1], ['EvoRecover', 0.5], ['EvoRecoverSpe', 0.75], ['EvoRecoverCrit', 1], ['RpgEliteGrow', 7], ['RpgBossGrow', 8], ['RpgFirstCreepFloors', 1], ['RpgNoBossFloors', 2], ['ArenaCreepOff', -3], ['ArenaBossTop', 2], ['ArenaBossOff', 0], ['ArenaStageStep', 1], ['TdMonChance', 0.3], ['TdMonCap', 7], ['TdCarHp', 60], ['TdCarStat', 50], ['TdCarSpe', 40], ['TdCarGrow', 3], ['TdCarSpeed', 0.9], ['TdCarTd', 0.5], ['ArenaLvRamp', 0], ['ArenaSpeRef', 50], ['ArenaSpeTop', 430], ['ArenaSpeMinCd', 0.6], ['ArenaSpeMaxCd', 1.6], ['ArenaMoveRef', 110], ['ArenaMoveMin', 60], ['ArenaMoveMax', 170], ['ArenaMeleeRange', 25], ['ArenaChaseMul', 1.25], ['ArenaKiteMul', 0.7], ['ArenaKiteCap', 0.85], ['ArenaKiteSec', 2], ['ArenaKiteRest', 1.5], ['XPcharge', 200], ['LearnCostMV', 200], ['LearnCostSM', 600], ['LearnCostUL', 1500], ['Movecostperlevel', 0], ['IvChangeCost', 500], ['StabPct', 20], ['DanPct', 10], ['DanPerStat', 10], ['DanTotal', 20], ['TrainRoomBase', 500], ['TrainRoomStep', 200], ['TrainRoomSpeed', 2], ['TrainRoomItemPct', 40], ['TrainRoomMaxHours', 24], ['TrainRoomGoldMin', 3], ['TrainRoomGoldMax', 8], ['TsCooldownMin', 60], ['TsHpMul', 1], ['TsDmgMul', 3], ['RoomMaxLevel', 5], ['RoomUpBase', 400], ['RoomUpStep', 400], ['RoomUpSpeed', 0.5], ['RoomUpItemPct', 5], ['RoomUpGold', 25], ['RoomUpHours', 6], ['RoomSlot3Level', 5], ['XpBase', 100], ['XpGrowth', 30], ['KillXpBase', 20], ['KillXpGrowth', 25], ['KillGoldBase', 8], ['KillGoldPerLv', 2.5], ['KillBossMul', 5], ['KillRarityMul', 'Creep:1,Common:1,Uncommon:1.25,Rare:1.5,Epic:2,Legendary:3'], ['RoomXpMul', 0.4], ['RoomSyncMin', 10], ['RoomGoldMul', 0.4], ['FurnPrice', 1500], ['FurnPct', 10], ['RobotHp', 195000], ['RobotSpdMin', 0.8], ['RobotSpdMax', 1.25], ['RoomXpHour', 40], ['RoomUpRobotPrice', 20], ['RoomUpRobotHp', 20], ['RoomUpRobotGold', 20], ['RoomUpXp', 20], ['RobotDmgPerPower', 0.1], ['RobotPrice', 100], ['RobotGoldMin', 150], ['RobotGoldMax', 200], ['RobotXp', 400], ['ArenaTackleSec', 0.9], ['ArenaFoeTackleSec', 1], ['ArenaMoveCdMul', 0.6], ['ActionTackleSec', 1.5], ['ActionMoveCdMul', 0.35], ['PushMul', 2], ['RpgDoorMons', 4], ['RpgTreasurePct', 15], ['RpgTreasureGold', 3], ['RpgTreasureXp', 20], ['TsXpKillWeight', 1], ['TsBoss', 1], ['TsBossLvAdd', 3], ['TsBossHpMul', 4], ['TsBossGoldMul', 4], ['TsSpawnMinDist', 3], ['TsStepDiv', 10], ['TsTileSheet', ''], ['TsCdSec', 5], ['TsWaveHeal', 20], ['TsMaxTurns', 40], ['TsEnemyMul', 0.5], ['TsRewardMul', 1], ['RpgDropStart', 50], ['RpgDropStep', 10], ['LvBonusStartLv', 20], ['LvBonusStep', 10], ['LvBonusHpMul', 10], ['RpgMinHp', 30], ['RpgHpMin', 1], ['RpgPpMin', 15], ['RpgGoldBase', 10], ['RpgGoldStep', 4], ['RpgFoeLvOffset', -2], ['RpgFleeMax', 20], ['RpgFleeSafe', 0], ['RpgDmgMul', 2], ['RpgHealMul', 2], ['RpgBgId', ''], ['VfxSheetId', ''], ['VfxTypeMap', 'Fire=F101.1,Water=F101.2,Rock=F101.3,Flying=F101.4,Electric=F101.5,Ice=F101.6']], log, 'Config');
  seedRows_(ensureSheet_(ss, 'Config', HEADERS.Config, log), [['DungeonDayCap', 6000], ['DungeonDailyRunLimit', 10], ['DungeonDailyMinimonLimit', 1]], log, 'Dungeon Config', null, false);
  ensureSheet_(ss, 'Evolution', HEADERS.Evolution, log);
  ensureSheet_(ps, 'KhoNguoiChoi', HEADERS.KhoNguoiChoi, log);
  migrateInventorySheet_(invWrap_(ps.getSheetByName('KhoNguoiChoi')));
  migrateSpecialStats_(ss, log);

  var tc = ss.getSheetByName('TypeChart');
  if (!tc) tc = ss.insertSheet('TypeChart');
  if (tc.getLastRow() < 2) {
    var rows = typeChartRows_();
    tc.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
    tc.setFrozenRows(1); tc.setFrozenColumns(1);
    tc.getRange(1, 1, 1, rows[0].length).setFontWeight('bold').setBackground('#202839').setFontColor('#ffffff');
    log.push('TypeChart: đã tạo bảng 18 hệ.');
  }

  var def = ss.getSheetByName('Sheet1') || ss.getSheetByName('Trang tính1');
  if (def && def.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(def);

  log.push('Bảng tính: ' + ss.getName() + ' (' + ss.getId() + ')');
  log.push('Xong. Bước tiếp theo: Triển khai > Ứng dụng web, rồi đăng ký tài khoản đầu tiên (tự là Admin).');
  Logger.log(log.join('\n'));
  return { success: true, log: log };
}

/** Dùng khi Apps Script là dự án độc lập (không mở từ Google Sheet). */
function setSheetId(id) {
  SpreadsheetApp.openById(id);   // báo lỗi ngay nếu ID sai hoặc chưa có quyền
  PropertiesService.getScriptProperties().setProperty('SHEET_ID', id);
  Logger.log('Đã lưu SHEET_ID. Giờ hãy chạy setupAllSheets().');
}

/** Giữ lại tên cũ để mã cũ không lỗi. */
function createNguoiChoiSheet() { return setupAllSheets(); }

/** Nạp lại dữ liệu mẫu: xóa Minimon / Move / Stage / TypeChart hiện có. KHÔNG đụng vào NguoiChoi và Kho. */
function resetSampleData() {
  setupAllSheets();
  var ss = getSS_();
  ['Minimon', 'Move', 'Stage', 'Item', 'TypeChart'].forEach(function (n) {
    var sh = ss.getSheetByName(n);
    if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).clearContent();
  });
  var tc = ss.getSheetByName('TypeChart');
  if (tc) tc.clearContents();
  return setupAllSheets();
}

/* ---------------- Tiện ích ---------------- */

function ensureSheet_(ss, name, headers, log) {
  var sh = ss.getSheetByName(name);
  var created = false;
  if (!sh) { sh = ss.insertSheet(name); created = true; }
  if (headers) {
    var cur = sh.getLastRow() >= 1 ? sh.getRange(1, 1, 1, headers.length).getValues()[0] : [];
    var empty = cur.every(function (c) { return c === '' || c === null; });
    if (empty || created) {
      sh.getRange(1, 1, 1, headers.length).setValues([headers]);
      log.push((created ? 'Đã tạo sheet ' : 'Đã thêm tiêu đề cho sheet ') + name + '.');
    } else {
      // Bổ sung tiêu đề còn thiếu ở các cột cuối (sheet cũ có ít cột hơn)
      for (var i = 0; i < headers.length; i++) {
        if (cur[i] === '' || cur[i] === undefined || cur[i] === null) sh.getRange(1, i + 1).setValue(headers[i]);
      }
    }
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#202839').setFontColor('#ffffff');
  }
  return sh;
}

/** headers (tùy chọn): thứ tự cột của dữ liệu mẫu. Có thì xếp lại theo tiêu đề THẬT của sheet (bạn đổi thứ tự cột vẫn đúng). */
/** onlyEmpty: chỉ chèn dòng mẫu khi sheet chưa có dữ liệu (không tự thêm lại dòng người dùng đã xóa/đổi). */
/** Vật phẩm cầm mẫu: 7 món +20% chỉ số, 18 món +20% sát thương theo hệ (thêm nếu chưa có ID). Giá/GiaTri chỉnh tùy ý. */
var HOLD_STATS = [['HP', 'Hạt Sinh Lực', 'hp', 'HP tối đa'], ['ATK', 'Móng Vuốt Sắc', 'atk', 'ATK'], ['DEF', 'Vảy Cứng', 'def', 'DEF'], ['SATK', 'Bùa Phép Thuật', 'satk', 'SATK'],
  ['SDEF', 'Chuông Hộ Pháp', 'sdef', 'SDEF'], ['SPE', 'Giày Cánh Gió', 'spe', 'SPE'], ['CRIT', 'Mắt Chim Ưng', 'crit', 'tỉ lệ chí mạng']];
var HOLD_TYPES = { Normal: 'Thường', Fire: 'Lửa', Water: 'Nước', Electric: 'Điện', Grass: 'Cỏ', Ice: 'Băng', Fighting: 'Giác đấu', Poison: 'Độc', Ground: 'Đất', Flying: 'Bay',
  Psychic: 'Siêu năng', Bug: 'Bọ', Rock: 'Đá', Ghost: 'Ma', Dragon: 'Rồng', Dark: 'Bóng tối', Steel: 'Thép', Fairy: 'Tiên' };
function seedHoldItems_() {
  var rows = [];
  HOLD_STATS.forEach(function (h) { rows.push(['HOLD_' + h[0], h[1], 'HOLD', 800, 20, h[2], 'Cầm theo: +20% ' + h[3] + '.', 0]); });
  TYPES.forEach(function (t) { rows.push(['HOLD_T_' + t.toUpperCase(), 'Ngọc hệ ' + HOLD_TYPES[t], 'HOLD', 1000, 20, 'dame:' + t, 'Cầm theo: +20% sát thương chiêu thức hệ ' + HOLD_TYPES[t] + '.', 0]); });
  return rows;
}
function seedRows_(sh, rows, log, label, headers, onlyEmpty) {
  if (onlyEmpty && sh.getLastRow() > 1) return;
  var have = {}, idCol = 1;
  if (headers && sh.getLastColumn() >= 1) {
    var hr = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim().toLowerCase(); });
    if (hr.indexOf('id') >= 0) idCol = hr.indexOf('id') + 1;
  }
  if (sh.getLastRow() > 1) {
    sh.getRange(2, idCol, sh.getLastRow() - 1, 1).getValues().forEach(function (r) { have[String(r[0]).trim()] = true; });
  }
  var add = rows.filter(function (r) { return !have[String(r[0])]; });
  if (add.length && headers) {
    var cur = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), headers.length)).getValues()[0].map(function (h) { return String(h).trim().toLowerCase(); });
    var pos = headers.map(function (h) { return cur.indexOf(h.toLowerCase()); });
    var width = Math.max(cur.length, headers.length);
    add = add.map(function (r) { var o = []; for (var i = 0; i < width; i++) o.push(''); pos.forEach(function (p, j) { if (p >= 0 && j < r.length) o[p] = r[j]; }); return o; });
  }
  if (add.length) {
    sh.getRange(sh.getLastRow() + 1, 1, add.length, add[0].length).setValues(add);
    log.push(label + ': đã thêm ' + add.length + ' dòng mẫu.');
  }
}

/** NguoiChoi cũ: cột 6 từng là "Cap". Bảo đảm có Salt (E), DoiHinh (G), NgayTao (H). */
function migratePlayerSheet_(sh) {
  if (sh.getLastRow() < 2) return;
  var n = sh.getLastRow() - 1;
  var rng = sh.getRange(2, 1, n, 9), vals = rng.getValues(), changed = false;
  for (var i = 0; i < vals.length; i++) {
    if (!vals[i][0]) continue;
    if (vals[i][3] === '' || vals[i][3] === null) { vals[i][3] = CFG.START_GOLD; changed = true; }
    if (vals[i][5] === '' || vals[i][5] === null) { vals[i][5] = 1; changed = true; }
    if (vals[i][6] === '' || vals[i][6] === null) { vals[i][6] = '[]'; changed = true; }
    if (vals[i][8] === '' || vals[i][8] === null) { vals[i][8] = CFG.INV_CAP; changed = true; }
  }
  if (changed) rng.setValues(vals);
}

/** KhoNguoiChoi cũ chỉ có 16 cột: điền Grow / EvoLev / IV từ sheet Minimon. */
function migrateInventorySheet_(sh) {
  if (!sh || sh.getLastRow() < 2) return;
  var mons = {};
  var msh = getSS_().getSheetByName('Minimon');
  if (msh && msh.getLastRow() > 1) {
    minimonList_().forEach(function (s) { mons[s.id] = [0, 0, 0, 0, 0, 0, 0, 0, s.grow, s.evoLev]; });
  }
  var n = sh.getLastRow() - 1;
  var rng = sh.getRange(2, 1, n, 21), vals = rng.getValues(), changed = false;
  for (var i = 0; i < vals.length; i++) {
    var m = mons[String(vals[i][2])];
    if (!m) continue;
    if (vals[i][16] === '' || vals[i][16] === null) { vals[i][16] = m[8]; changed = true; }
    if (vals[i][17] === '' || vals[i][17] === null) { vals[i][17] = m[9]; changed = true; }
    if (vals[i][19] === '' || vals[i][19] === null) { vals[i][19] = 0; changed = true; }
    if (vals[i][20] === '' || vals[i][20] === null) { vals[i][20] = 1; changed = true; }
  }
  if (changed) rng.setValues(vals);
}

/** Cột SATK_base / SDEF_base (Minimon) và SATK / SDEF (KhoNguoiChoi): ô trống thì tự copy từ ATK / DEF. Chạy lại nhiều lần vẫn an toàn (không đè ô đã có số). */
function migrateSpecialStats_(ss, log) {
  var fixed = 0;
  var msh = ss.getSheetByName('Minimon');
  if (msh && msh.getLastRow() > 1) {
    var c = colIdx_('Minimon', MINI_LEGACY), iS = c('SATK_base'), iD = c('SDEF_base'), iA = c('ATK_base'), iF = c('DEF_base'), iId = c('ID');
    var need = Math.max(iS, iD, iA, iF, iId) + 1;
    if (msh.getMaxColumns() < need) msh.insertColumnsAfter(msh.getMaxColumns(), need - msh.getMaxColumns());
    var n = msh.getLastRow() - 1, rng = msh.getRange(2, 1, n, need), v = rng.getValues(), ch = false;
    for (var i = 0; i < n; i++) {
      if (!String(v[i][iId]).trim()) continue;
      if (v[i][iS] === '' || v[i][iS] === null) { v[i][iS] = v[i][iA]; ch = true; fixed++; }
      if (v[i][iD] === '' || v[i][iD] === null) { v[i][iD] = v[i][iF]; ch = true; fixed++; }
    }
    if (ch) rng.setValues(v);
  }
  var ish = getPS_().getSheetByName('KhoNguoiChoi'); if (ish) ish = invWrap_(ish);
  if (ish && ish.getMaxColumns() < 28) ish.insertColumnsAfter(ish.getMaxColumns(), 28 - ish.getMaxColumns());
  if (ish && ish.getLastRow() > 1) {
    var m = ish.getLastRow() - 1, r2 = ish.getRange(2, 1, m, 28), w = r2.getValues(), c2 = false;
    for (var j = 0; j < m; j++) {
      if (!String(w[j][1]).trim()) continue;
      if (w[j][26] === '' || w[j][26] === null) { w[j][26] = w[j][6]; c2 = true; fixed++; }
      if (w[j][27] === '' || w[j][27] === null) { w[j][27] = w[j][7]; c2 = true; fixed++; }
    }
    if (c2) r2.setValues(w);
  }
  if (fixed) log.push('Đã copy ' + fixed + ' ô SATK/SDEF từ ATK/DEF.');
}


/* ====================================================================================================
 *  MOVESHEET: bảng tích chọn chiêu học được
 *  Cột B = Move ID (từ dòng 3), dòng 2 = Minimon ID (từ cột C). Cột A = tên chiêu, dòng 1 = tên Minimon (hàm tự điền, chỉ để nhìn).
 *  Ô giao nhau:  x = học được (bạn tự đánh)  |  b = chiêu cơ bản (Move1/Move2 trong sheet Minimon)  |  y = chiêu cơ bản của bản tiến hóa trước
 *  Chạy hàm setupMovesheet() từ Apps Script mỗi khi thêm Minimon / Move mới hoặc đổi Move1, Move2, đường tiến hóa:
 *    - thêm cột cho Minimon chưa có, thêm dòng cho Move chưa có (không xóa gì của bạn)
 *    - tính lại toàn bộ ô b và y (ô x của bạn được giữ nguyên; ô nào là b thì ghi đè x)
 *    - lần đầu (chưa có sheet) tự chuyển dữ liệu từ sheet cũ "Move Pool" sang thành ô x
 * ==================================================================================================== */
function setupMovesheet() {
  var ss = getSS_(), log = [], sh = ss.getSheetByName('Movesheet'), fresh = !sh;
  if (!sh) sh = ss.insertSheet('Movesheet');
  var mons = minimonList_(), moves = moveList_(), evo = evoTable_(), monMap = {};
  mons.forEach(function (m) { monMap[m.id] = m; });

  // 1) đọc bố cục hiện có
  var R = Math.max(sh.getLastRow(), 2), C = Math.max(sh.getLastColumn(), 2), v = sh.getRange(1, 1, R, C).getValues();
  var monIds = [], moveIds = [], cell = {};                 // cell['moveId|monId'] = chữ trong ô
  for (var c = 2; c < C; c++) { var mid = str_(v[1][c]); if (mid && monIds.indexOf(mid) < 0) monIds.push(mid); }
  for (var r = 2; r < R; r++) { var vid = str_(v[r][1]); if (vid && moveIds.indexOf(vid) < 0) moveIds.push(vid); }
  for (r = 2; r < R; r++) for (c = 2; c < C; c++) {
    var mv0 = str_(v[r][1]), mn0 = str_(v[1][c]), t = String(v[r][c]).trim().toLowerCase();
    if (mv0 && mn0 && t) cell[mv0 + '|' + mn0] = t;
  }

  // 2) quét thêm Minimon / Move chưa có
  var addMon = 0, addMove = 0;
  mons.forEach(function (m) { if (monIds.indexOf(m.id) < 0) { monIds.push(m.id); addMon++; } });
  moves.forEach(function (m) { if (moveIds.indexOf(m.id) < 0) { moveIds.push(m.id); addMove++; } });

  // 3) lần đầu: nhập dữ liệu từ sheet cũ "Move Pool"
  var imported = 0;
  if (fresh) {
    var old = ss.getSheetByName('Move Pool') || ss.getSheetByName('MovePool') || ss.getSheetByName('Move_Pool');
    if (old && old.getLastRow() >= 2) old.getRange(2, 1, old.getLastRow() - 1, 2).getValues().forEach(function (row) {
      var mn = str_(row[0]); if (!mn) return;
      String(row[1] == null ? '' : row[1]).split(/[,;|\s]+/).forEach(function (mvid) {
        mvid = mvid.trim(); if (!mvid) return;
        if (moveIds.indexOf(mvid) < 0) moveIds.push(mvid);
        if (monIds.indexOf(mn) < 0) monIds.push(mn);
        if (!cell[mvid + '|' + mn]) { cell[mvid + '|' + mn] = 'x'; imported++; }
      });
    });
  }

  // 4) tính lại b và y
  Object.keys(cell).forEach(function (k) { if (cell[k] === 'b' || cell[k] === 'y') delete cell[k]; });
  var nb = 0, ny = 0;
  monIds.forEach(function (mn) {
    var m = monMap[mn]; if (!m) return;
    [m.move1, m.move2].forEach(function (mvid) {
      if (!mvid) return;
      if (moveIds.indexOf(mvid) < 0) { moveIds.push(mvid); addMove++; }
      cell[mvid + '|' + mn] = 'b'; nb++;
    });
    var cur = mn, guard = 0;
    while (guard++ < 10) {                                  // đi ngược chuỗi tiến hóa: chiêu cơ bản của các bản trước = y
      var par = evo.filter(function (e) { return e.to === cur; })[0]; if (!par) break;
      var pm = monMap[par.from];
      if (pm) [pm.move1, pm.move2].forEach(function (mvid) {
        if (!mvid) return;
        if (moveIds.indexOf(mvid) < 0) { moveIds.push(mvid); addMove++; }
        var k = mvid + '|' + mn; if (!cell[k]) { cell[k] = 'y'; ny++; }
      });
      cur = par.from;
    }
  });

  // 5) ghi lại toàn bộ bảng
  var moveName = {}; moves.forEach(function (m) { moveName[m.id] = m.ten; });
  var rows = moveIds.length + 2, cols = monIds.length + 2, out = [], i, j;
  for (i = 0; i < rows; i++) { out.push([]); for (j = 0; j < cols; j++) out[i].push(''); }
  out[0][0] = 'Tên chiêu \\ Minimon'; out[1][0] = 'Tên chiêu'; out[1][1] = 'Move ID \\ Minimon ID';
  monIds.forEach(function (mn, jj) { out[0][jj + 2] = monMap[mn] ? monMap[mn].ten : '(không có trong sheet Minimon)'; out[1][jj + 2] = mn; });
  moveIds.forEach(function (mvid, ii) {
    out[ii + 2][0] = moveName[mvid] || '(không có trong sheet Move)'; out[ii + 2][1] = mvid;
    monIds.forEach(function (mn, jj) { var t = cell[mvid + '|' + mn]; if (t) out[ii + 2][jj + 2] = t; });
  });
  sh.getRange(1, 1, Math.max(sh.getMaxRows(), rows), Math.max(sh.getMaxColumns(), cols)).clearContent();
  if (sh.getMaxRows() < rows) sh.insertRowsAfter(sh.getMaxRows(), rows - sh.getMaxRows());
  if (sh.getMaxColumns() < cols) sh.insertColumnsAfter(sh.getMaxColumns(), cols - sh.getMaxColumns());
  sh.getRange(1, 1, rows, cols).setValues(out);
  sh.setFrozenRows(2); sh.setFrozenColumns(2);
  sh.getRange(1, 3, 1, cols - 2).setFontWeight('bold').setHorizontalAlignment('center').setWrap(true);
  sh.getRange(2, 1, 1, cols).setFontWeight('bold').setBackground('#e8eef7');
  sh.getRange(3, 1, rows - 2, 2).setBackground('#f5f7fb');
  sh.getRange(3, 3, rows - 2, cols - 2).setHorizontalAlignment('center');
  var rng = sh.getRange(3, 3, rows - 2, cols - 2);
  sh.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('x').setBackground('#b7e1cd').setRanges([rng]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('b').setBackground('#a4c2f4').setRanges([rng]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('y').setBackground('#ffe599').setRanges([rng]).build()
  ]);
  rng.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['x', 'b', 'y'], true).setAllowInvalid(true).build());
  log.push('Movesheet: ' + moveIds.length + ' chiêu x ' + monIds.length + ' Minimon. Thêm ' + addMon + ' cột Minimon, ' + addMove + ' dòng Move' + (imported ? ', nhập ' + imported + ' ô x từ sheet Move Pool cũ' : '') + '. Ô b = ' + nb + ', ô y = ' + ny + '.');
  Logger.log(log.join('\n'));
  return log;
}
