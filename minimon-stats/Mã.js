/* =====================================================================
 *  MINIMON BALANCE LAB  -  web app riêng (Apps Script độc lập, KHÔNG gắn vào file Sheet)
 *  Đọc dữ liệu từ file Sheet của game qua SHEET_ID. Chỉ ĐỌC, không đụng dữ liệu người chơi.
 *
 *  Các sheet được đọc: Minimon, Move, Evolution, Config, TypeChart, Ability, Item, Asset, AssetDuo.
 *
 *  Cách cài:
 *   1. script.google.com > Dự án mới. Dán file này vào Code.gs.
 *   2. Tạo 2 file HTML: "Index" (dán Index.html) và "Engine" (dán Engine.html).
 *   3. Chạy thử hàm testRead() một lần để cấp quyền (đọc Sheet, Drive, UrlFetch).
 *   4. Triển khai > Ứng dụng web > Thực thi với tư cách: TÔI | Ai có quyền truy cập: theo nhu cầu.
 *   5. Mỗi lần sửa code phải Triển khai > Quản lý > Chỉnh sửa > Phiên bản mới.
 *
 *  Dữ liệu được đệm CACHE_SEC giây. Nút "Tải lại" trên giao diện bỏ qua bộ đệm.
 * ===================================================================== */

var SHEET_ID = '1Ql9KiPPXTg1Fq5542O3d7vOiSieX_od49AWSRY99mr0';
var START_LEVEL = 5;      // level Minimon lúc nhận (CFG.START_LEVEL của game)
var MAX_LEVEL = 50;       // level tối đa (CFG.MAX_LEVEL của game)
var CACHE_SEC = 300;
var CACHE_KEY = 'mbl_data_v5';

function include(name) { return HtmlService.createHtmlOutputFromFile(name).getContent(); }

function doGet(e) {
  if (e && e.parameter && e.parameter.runtime === '1') {
    var rt = HtmlService.createTemplateFromFile('RuntimeLab');
    rt.params = JSON.stringify(e.parameter || {}).replace(/</g, '\u003c');
    return rt.evaluate()
      .setTitle('Minimon Arena Runtime Lab')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }
  var indexTemplate = HtmlService.createTemplateFromFile('Index');
  indexTemplate.runtimeUrl = ScriptApp.getService().getUrl() + '?runtime=1';
  return indexTemplate.evaluate()
    .setTitle('Minimon Balance Lab')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/** URL /exec của web app (VFX Lab dùng để mở trang mô phỏng ở tab mới). */
function getScriptUrl() { return ScriptApp.getService().getUrl(); }

/** Gọi từ giao diện. force = true bỏ qua bộ đệm. */
function getData(force) {
  var cache = CacheService.getScriptCache();
  if (!force) {
    var head = cache.get(CACHE_KEY + '_n');
    if (head) {
      var n = parseInt(head, 10), parts = [];
      for (var i = 0; i < n; i++) parts.push(cache.get(CACHE_KEY + '_' + i) || '');
      var s = parts.join('');
      if (s) { try { return JSON.parse(s); } catch (e) { } }
    }
  }
  var d = readAll_();
  try {
    var js = JSON.stringify(d), size = 90000, n2 = Math.ceil(js.length / size), kv = {};
    for (var j = 0; j < n2; j++) kv[CACHE_KEY + '_' + j] = js.substr(j * size, size);
    kv[CACHE_KEY + '_n'] = String(n2);
    cache.putAll(kv, CACHE_SEC);
  } catch (e2) { }
  return d;
}

function testRead() {
  var d = getData(true);
  Logger.log('Minimon: ' + d.mons.length + ' | Move: ' + Object.keys(d.moves).length + ' | Evolution: ' + d.evo.length +
    ' | Ability: ' + d.abilities.length + ' | Asset: ' + Object.keys(d.assets).length + ' | Hệ: ' + Object.keys(d.chart).length);
}

/* ---------- tiện ích đọc sheet ---------- */
function norm_(h) { return String(h == null ? '' : h).toLowerCase().replace(/[\s_]/g, ''); }
function str_(v) { return v == null ? '' : String(v).trim(); }
function num_(v, d) {
  if (v === '' || v == null) return d;
  var n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.'));
  return isFinite(n) ? n : d;
}
function table_(ss, name) {
  var sh = ss.getSheetByName(name);
  if (!sh || sh.getLastRow() < 2) return [];
  var v = sh.getDataRange().getValues(), head = v[0].map(norm_), out = [];
  for (var i = 1; i < v.length; i++) {
    var o = {};
    for (var c = 0; c < head.length; c++) if (head[c]) o[head[c]] = v[i][c];
    out.push(o);
  }
  return out;
}
function driveId_(s) {
  s = str_(s);
  if (!s) return '';
  if (/^https?:\/\//i.test(s) && !/drive\.google\.com|docs\.google\.com|googleusercontent\.com/i.test(s)) return s;
  var m = s.match(/\/d\/([A-Za-z0-9_-]+)/) || s.match(/[?&]id=([A-Za-z0-9_-]+)/);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]{15,}$/.test(s) ? s : '';
}
function githubRaw_(url, base) {
  url = str_(url);
  if (!url) return '';
  if (!/^https?:\/\//i.test(url)) { base = str_(base).replace(/\/+$/, ''); return base ? base + '/' + url.replace(/^\/+/, '') : ''; }
  var m = url.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/(?:blob|raw|tree)\/(.+?)(?:[?#].*)?$/i);
  return m ? 'https://raw.githubusercontent.com/' + m[1] + '/' + m[2] + '/' + encodeURI(m[3]) : url;
}

/* ---------- bản ghi "dạng game" cho VFX Lab: khớp Code.js (minimonList_/moveList_) của game chính ---------- */
function gScale_(v) {
  if (v === '' || v == null) return 1;
  if (typeof v === 'number') return isFinite(v) ? (v >= 10 ? v / 100 : v) : 1;
  var s = String(v).trim(), pc = s.indexOf('%') >= 0;
  s = s.replace('%', '').replace(',', '.');
  var n = Number(s);
  if (!isFinite(n)) return 1;
  return (pc || n >= 10) ? n / 100 : n;
}
function gTypes_(v) {
  var out = [];
  String(v == null ? '' : v).split(/[\/,;|\s]+/).forEach(function (t) {
    t = t.trim(); if (!t) return;
    t = t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
    if (out.indexOf(t) < 0 && out.length < 2) out.push(t);
  });
  return out.length ? out : ['Normal'];
}
function gSafeId_(v) {
  var s = str_(v); if (!s) return '';
  if (/^https?:\/\//i.test(s)) { var m = s.match(/\/d\/([A-Za-z0-9_-]+)/) || s.match(/[?&]id=([A-Za-z0-9_-]+)/); return m ? m[1] : ''; }
  return s.replace(/[^A-Za-z0-9_-]/g, '');
}
function gFxRef_(v) {
  var s = str_(v), n = 6, m = s.match(/:(\d{1,3})$/);
  if (m) { n = Math.max(1, +m[1]); s = s.slice(0, m.index).trim(); }
  return { id: gSafeId_(s), frames: n };
}
function gVfxCode_(v) { return str_(v).replace(/[^A-Za-z0-9_.\/\-:@~#*+{}\[\]&]/g, '').substring(0, 160); }
function gVfxMode_(v) { var s = str_(v).toLowerCase().replace(/\s+/g, ''); return (s === 'tl' || s === 'timeline') ? 'tl' : ''; }
function gVfxTl_(v) { return str_(v).replace(/[^A-Za-z0-9.\/\-:@~#*+{}\[\]&>(),=_|;]/g, '').substring(0, 600); }
function gVfxFlow_(v) { return str_(v).replace(/[^A-Za-z0-9.\/\-:@~#*+{}\[\]&>(),=_|]/g, '').substring(0, 400); }

function gMon_(r) {
  var ts = gTypes_(r.he), sid = gSafeId_(r.spritesheetid);
  return {
    id: str_(r.id), ten: str_(r.ten), he: ts[0], he2: ts[1] || '', iconId: str_(r.iconid),
    hp_base: num_(r.hpbase, 450), atk_base: num_(r.atkbase, 40), def_base: num_(r.defbase, 40),
    satk_base: num_(r.satkbase, num_(r.atkbase, 40)), sdef_base: num_(r.sdefbase, num_(r.defbase, 40)),
    spe_base: num_(r.spebase, 40), crit_base: num_(r.critbase, 5), grow: num_(r.grow, 7), evoLev: num_(r.evolev, 0),
    move1: str_(r.move1), move2: str_(r.move2), range_basic: num_(r.rangebasic, 50), gia: num_(r.giamua, 100),
    doHiem: str_(r.dohiem) || 'Common', moTa: str_(r.mota),
    spriteSheetId: sid, spriteSheetUrl: sid ? 'https://drive.google.com/uc?export=view&id=' + sid : '',
    sizeScale: Math.max(0.3, Math.min(4, gScale_(r.sizescale) || 1)),
    animFps: num_(r.animfps, 8), frameW: num_(r.framew, 256), frameH: num_(r.frameh, 256),
    sheetCols: num_(r.sheetcols, 4), sheetRows: num_(r.sheetrows, 6),
    stateRows: { front: 0, side: 1, back: 2, attack: 3, hurt: 4, die: 5 }
  };
}
function gMove_(r) {
  var cast = gFxRef_(r.castfxid), proj = gFxRef_(r.projfxid);
  return {
    id: str_(r.id), ten: str_(r.ten), he: gTypes_(r.he)[0], power: num_(r.power, 0), accuracy: num_(r.accuracy, 100),
    category: str_(r.category) || 'Physical', range: num_(r.range, 50), cooldown: num_(r.cooldown, 3),
    pp: num_(r.pp, 20), priority: num_(r.priority, 0), effect: str_(r.effect), target: str_(r.target) || 'Single', moTa: str_(r.mota),
    fxSheetId: gSafeId_(r.fxsheetid), fxFrames: Math.max(1, num_(r.fxframes, 6)),
    fxFrameW: Math.max(16, num_(r.fxframew, 128)), fxFrameH: Math.max(16, num_(r.fxframeh, 128)),
    castFxId: cast.id, castFxFrames: cast.frames, projFxId: proj.id, projFxFrames: proj.frames,
    castTime: (r.casttime === '' || r.casttime == null) ? null : num_(r.casttime, 0),
    lvr: Math.max(0, num_(r.lvr, 0)),
    vfxCast: gVfxCode_(r.vfxcast), vfxProj: gVfxCode_(r.vfxproj), vfxHit: gVfxCode_(r.vfxhit), vfxFlow: gVfxFlow_(r.vfxflow),
    vfxMode: gVfxMode_(r.vfxmode), vfxTl: gVfxTl_(r.vfxtl),
    srange: str_(r.staticrange),
    actionType: str_(r.actiontype).toLowerCase(), actionSpeed: Math.max(0, num_(r.actionspeed, 0)), actionRadius: Math.max(0, num_(r.actionradius, 0))
  };
}

/* ---------- đọc toàn bộ ---------- */
function readAll_() {
  var ss = SpreadsheetApp.openById(SHEET_ID);

  var cfg = {};                                   // giữ nguyên chuỗi thô; engine tự phân tích như game
  table_(ss, 'Config').forEach(function (r) { var k = str_(r.key); if (k && cfg[k] === undefined) cfg[k] = (r.value == null ? '' : r.value); });

  var mons = table_(ss, 'Minimon').map(function (r) {
    var atk = num_(r.atkbase, 0), def = num_(r.defbase, 0), he = str_(r.he);
    var sheetId = str_(r.spritesheetid);
    return {
      id: str_(r.id), ten: str_(r.ten), he: he, types: he.split('/').map(function (s) { return s.trim(); }).filter(Boolean),
      hp: num_(r.hpbase, 0), atk: atk, def: def, spe: num_(r.spebase, 0),
      satk: num_(r.satkbase, atk), sdef: num_(r.sdefbase, def), crit: num_(r.critbase, 0),
      grow: num_(r.grow, 0), evoLev: Math.max(0, Math.floor(num_(r.evolev, 0))),
      move1: str_(r.move1), move2: str_(r.move2), range: num_(r.rangebasic, 0),
      price: num_(r.giamua, 0), rarity: str_(r.dohiem) || 'Common', size: str_(r.sizescale),
      icon: str_(r.iconid) || (sheetId ? sheetId + '#' + Math.max(1, Math.floor(num_(r.sheetcols, 4))) + 'x' + Math.max(1, Math.floor(num_(r.sheetrows, 6))) + ':1.1' : ''),
      spriteSheetId: sheetId, sheetCols: Math.max(1, Math.floor(num_(r.sheetcols, 0))), sheetRows: Math.max(1, Math.floor(num_(r.sheetrows, 0))),
      g: gMon_(r)
    };
  }).filter(function (m) { return m.id; });

  var moves = {};
  table_(ss, 'Move').forEach(function (r) {
    var id = str_(r.id); if (!id || moves[id]) return;
    moves[id] = {
      id: id, ten: str_(r.ten), he: str_(r.he), power: num_(r.power, 0), acc: num_(r.accuracy, 100), cat: str_(r.category) || 'Physical',
      range: num_(r.range, 0), cd: num_(r.cooldown, 8), effect: str_(r.effect), target: str_(r.target).toLowerCase() || 'single', castT: num_(r.casttime, 0), vfxMode: str_(r.vfxmode).toLowerCase(), vfxTl: str_(r.vfxtl), icon: str_(r.iconid), g: gMove_(r)
    };
  });

  var evo = table_(ss, 'Evolution').map(function (r) {
    return { from: str_(r.fromid), to: str_(r.toid), item: str_(r.itemrequired) };
  }).filter(function (e) { return e.from && e.to; });

  var chart = {};                                 // chart[hệ tấn công][hệ phòng thủ]
  var tcs = ss.getSheetByName('TypeChart');
  if (tcs && tcs.getLastRow() > 1) {
    var tv = tcs.getDataRange().getValues(), th = tv[0].map(str_);
    for (var i = 1; i < tv.length; i++) {
      var a = str_(tv[i][0]); if (!a) continue;
      chart[a] = {};
      for (var j = 1; j < th.length; j++) if (th[j]) chart[a][th[j]] = num_(tv[i][j], 1);
    }
  }

  var abilities = table_(ss, 'Ability').map(function (r) {
    return { id: str_(r.id), ten: str_(r.ten), mota: str_(r.mota), effect: str_(r.effect), rule: str_(r.rule), weight: num_(r.weight, 1) };
  }).filter(function (a) { return a.id; });

  // Weather: mặc định đồng bộ WXL_DEF của Arena; sheet Weather (nếu có) ghi đè theo Code.
  var weather = [
    { code: 'sun', name: 'Nắng gắt', effect: 'dame30~Fire; hurt-30~Water', vfx: 'sun' },
    { code: 'rain', name: 'Mưa', effect: 'dame30~Water; hurt-30~Fire', vfx: 'rain' },
    { code: 'storm', name: 'Giông bão', effect: 'dame30~Electric; dame-30~Fire', vfx: 'storm' },
    { code: 'sand', name: 'Bão cát', effect: 'dame30~Rock~Ground; acc-1', vfx: 'sand' },
    { code: 'hail', name: 'Mưa đá', effect: 'dame30~Ice; dame-30~Grass', vfx: 'hail' },
    { code: 'snow', name: 'Tuyết rơi', effect: 'dame30~Ice; spe-1', vfx: 'snow' },
    { code: 'fog', name: 'Sương mù', effect: 'dame30~Fairy~Ghost; eva+1', vfx: 'fog' }
  ];
  table_(ss, 'Weather').forEach(function (r) {
    var code = str_(r.code).toLowerCase().replace(/\\s+/g, '');
    if (!code) return;
    var rule = weather.filter(function (w) { return w.code === code; })[0];
    var row = { code: code, name: str_(r.name) || code, effect: str_(r.effect), vfx: str_(r.vfx).toLowerCase() || code };
    if (rule) { rule.name = row.name; if (row.effect) rule.effect = row.effect; rule.vfx = row.vfx; }
    else weather.push(row);
  });

  // Move Pool: ưu tiên Movesheet (ô x = Minimon học được), fallback sheet Move Pool cũ.
  var movePool = {}, moveLearnLevels = {}, hasMovesheet = false;
  // Sheet Learn (nguồn chuẩn): MinimonID | MoveID | LearnType | RequiredLevel. Hỗ trợ Any, hệ, Category; luật cụ thể thắng luật chung.
  var learnSh = ss.getSheetByName('Learn'), learnWarn = [];
  if (learnSh) {
    hasMovesheet = true;
    var lVals = learnSh.getDataRange().getValues(), lIx = {};
    (lVals.length ? lVals[0] : []).forEach(function (h, i) { lIx[String(h || '').trim().toLowerCase()] = i; });
    if (['minimonid', 'moveid', 'learntype', 'requiredlevel'].some(function (k) { return lIx[k] === undefined; })) {
      learnWarn.push('Sheet Learn thiếu cột MinimonID / MoveID / LearnType / RequiredLevel.');
    } else {
      var lMonIds = mons.map(function (m) { return m.id; }), lMoves = Object.keys(moves).map(function (k) { return moves[k]; }), lCand = {};
      for (var lr = 1; lr < lVals.length; lr++) {
        var lRow = lVals[lr], lSid = str_(lRow[lIx.minimonid]), lSel = str_(lRow[lIx.moveid]), lType = str_(lRow[lIx.learntype]).toLowerCase();
        var lTxt = String(lRow[lIx.requiredlevel] == null ? '' : lRow[lIx.requiredlevel]).trim();
        if (!lSid || !lSel || lType === 'b' || lType === 'y') continue;   // b/y suy ra từ Minimon + Evolution
        var lBad = '', lLvl = /^[1-9][0-9]*$/.test(lTxt) ? Number(lTxt) : 0, lAny = lSid.toLowerCase() === 'any', lSelL = lSel.toLowerCase(), lHit = [];
        if (lType !== '' && lType !== 'x') lBad = 'LearnType không hợp lệ: ' + lType;
        else if (lTxt && !/^(0|[1-9][0-9]*)$/.test(lTxt)) lBad = 'RequiredLevel phải là số nguyên không âm';
        else if (lType === 'x' && lLvl) lBad = 'LearnType=x không được kèm RequiredLevel';
        else if (!lAny && lMonIds.indexOf(lSid) < 0) lBad = 'MinimonID không tồn tại: ' + lSid;
        if (!lBad) {
          if (lSelL === 'any') lHit = lMoves;
          else if (moves[lSel]) lHit = [moves[lSel]];
          else {
            lHit = lMoves.filter(function (m) { return String((m.g && m.g.he) || m.he || '').toLowerCase() === lSelL || String((m.g && m.g.category) || m.cat || '').toLowerCase() === lSelL; });
            if (!lHit.length) lBad = 'MoveID/hệ/Category không hợp lệ: ' + lSel;
          }
        }
        if (lBad) { learnWarn.push('Learn dòng ' + (lr + 1) + ': ' + lBad); continue; }
        if (lType !== 'x' && !lLvl) continue;                             // trống/0 = không có quyền
        var lSpec = (lAny ? 0 : 2) + (lSelL === 'any' ? 0 : (moves[lSel] ? 2 : 1));
        (lAny ? lMonIds : [lSid]).forEach(function (monId) {
          lHit.forEach(function (m) {
            var key = monId + '|' + m.id, prev = lCand[key];
            if (!prev || lSpec > prev.spec) lCand[key] = { lvl: lLvl, spec: lSpec, row: lr + 1 };
            else if (lSpec === prev.spec && prev.lvl !== lLvl) learnWarn.push('Learn: xung đột cho ' + key + ' (dòng ' + prev.row + ' và ' + (lr + 1) + '), giữ dòng đầu.');
          });
        });
      }
      Object.keys(lCand).forEach(function (key) {
        var p = key.split('|');
        (movePool[p[0]] || (movePool[p[0]] = [])).push(p[1]);
        if (lCand[key].lvl > 0) (moveLearnLevels[p[0]] || (moveLearnLevels[p[0]] = {}))[p[1]] = lCand[key].lvl;
      });
    }
  }
  var ms = learnSh ? null : ss.getSheetByName('Movesheet');
  if (ms && ms.getLastRow() >= 3 && ms.getLastColumn() >= 3) {
    hasMovesheet = true;
    var mvGrid = ms.getRange(1, 1, ms.getLastRow(), ms.getLastColumn()).getValues();
    for (var mc = 2; mc < mvGrid[1].length; mc++) {
      var monId = str_(mvGrid[1][mc]);
      if (!monId) continue;
      for (var mr = 2; mr < mvGrid.length; mr++) {
        var mark = String(mvGrid[mr][mc] == null ? '' : mvGrid[mr][mc]).trim().toLowerCase();
        if (mark !== 'x' && !/^[1-9][0-9]*$/.test(mark)) continue;   // b/y xử lý riêng; chỉ x hoặc số nguyên dương là chiêu học được
        var moveId = str_(mvGrid[mr][1]);
        if (moveId && mark !== 'x') (moveLearnLevels[monId] || (moveLearnLevels[monId] = {}))[moveId] = Number(mark);
        if (!moveId) continue;
        var ml = movePool[monId] || (movePool[monId] = []);
        if (ml.indexOf(moveId) < 0) ml.push(moveId);
      }
    }
  } else if (!learnSh) {
    var mp = ss.getSheetByName('Move Pool') || ss.getSheetByName('MovePool') || ss.getSheetByName('Move_Pool');
    if (mp && mp.getLastRow() >= 2) {
      mp.getRange(2, 1, mp.getLastRow() - 1, 2).getValues().forEach(function (row) {
        var monId = str_(row[0]);
        if (!monId) return;
        var ml = movePool[monId] || (movePool[monId] = []);
        String(row[1] == null ? '' : row[1]).split(/[,;|\\s]+/).forEach(function (moveId) {
          moveId = moveId.trim();
          if (moveId && ml.indexOf(moveId) < 0) ml.push(moveId);
        });
      });
    }
  }
  // Bỏ Move ID không tồn tại trong bảng Move để UI không sinh lựa chọn hỏng.
  Object.keys(movePool).forEach(function (monId) {
    movePool[monId] = movePool[monId].filter(function (moveId) { return !!moves[moveId]; });
  });

  var items = {};                                 // chỉ cần vật phẩm cầm (HOLD)
  table_(ss, 'Item').forEach(function (r) {
    var id = str_(r.id); if (!id || str_(r.loai).toUpperCase() !== 'HOLD') return;
    var cs = str_(r.chiso).toLowerCase(), pct = num_(r.giatri, 0), hold = null;
    if (cs.indexOf('dame:') === 0) hold = { k: 'dame', type: str_(r.chiso).slice(5), pct: pct };
    else if (cs) hold = { k: 'stat', stat: cs, pct: pct };
    if (hold) items[id] = { ten: str_(r.ten) || id, hold: hold };
  });

  // ---- Asset registry: nạp toàn bộ asset để LAB có thể duyệt và preview ----
  var assets = {};
  table_(ss, 'Asset').forEach(function (r) {
    var id = str_(r.assetid); if (!id || assets[id]) return;
    assets[id] = {
      id: id, name: str_(r.assetname) || str_(r.ten) || id,
      cols: Math.max(0, Math.floor(num_(r.cols, 0))),
      rows: Math.max(0, Math.floor(num_(r.rows, 0))),
      fw: Math.max(0, Math.floor(num_(r.framew, 0))),
      fh: Math.max(0, Math.floor(num_(r.frameh, 0))),
      type: str_(r.type) || str_(r.category) || '',
      src: str_(r.src), has: !!(githubRaw_(r.src, cfg.AssetGithubBase) || driveId_(r.src))
    };
  });
  var assetDuo = [];
  table_(ss, 'AssetDuo').forEach(function (r) {
    var id = str_(r.assetname); if (!id) return;
    assetDuo.push([id, str_(r.driveid), str_(r.githuburl), str_(r.lh3)]);
    var a = assets[id] || (assets[id] = { id: id, name: id, cols: 0, rows: 0, fw: 0, fh: 0, type: '' });
    a.has = a.has || !!(githubRaw_(r.githuburl, cfg.AssetGithubBase) || driveId_(r.driveid) || driveId_(r.lh3));
  });
  Object.keys(assets).forEach(function (k) { if (assets[k].has === undefined) assets[k].has = false; });


  return {
    cfg: cfg, startLevel: START_LEVEL, maxLevel: MAX_LEVEL,
    mons: mons, moves: moves, movePool: movePool, moveLearnLevels: moveLearnLevels, hasMovesheet: hasMovesheet, learnWarnings: learnWarn, evo: evo, chart: chart, abilities: abilities, weather: weather, items: items, assets: assets,
    assetDuo: assetDuo, assetCfg: { base: str_(cfg.AssetGithubBase), server: 'github' }, ts: new Date().getTime()
  };
}

/* ---------- ảnh icon: phục vụ qua máy chủ để trình duyệt không phải truy cập Drive/GitHub ---------- */
/** Chạy một lần trong Apps Script để cấp quyền Drive/UrlFetch cho cơ chế tải icon. */
function testAssetAccess() {
  var ss = SpreadsheetApp.openById(SHEET_ID), rows = table_(ss, 'Minimon'), key = '';
  for (var i = 0; i < rows.length && !key; i++) { var icon = str_(rows[i].iconid); if (icon) key = icon.split(/[:#@~]/)[0]; }
  if (!key) throw new Error('Không tìm thấy IconId trong sheet Minimon.');
  var r = getAssetImage(key);
  Logger.log('Asset: ' + key + ' | OK: ' + r.ok + ' | MIME: ' + (r.mimeType || '') + ' | Size: ' + (r.size || 0) + ' | ' + (r.message || ''));
  if (!r.ok) throw new Error(r.message || 'Không đọc được ảnh.');
  return { ok: true, assetId: key, mimeType: r.mimeType, size: r.size };
}

function getAssetImage(assetKey) {
  assetKey = str_(assetKey);
  if (!assetKey) return { ok: false, message: 'Thiếu mã ảnh.' };
  var cache = CacheService.getScriptCache();
  var cacheKey = 'mbl_img_' + Utilities.base64EncodeWebSafe(assetKey).slice(0, 180);
  var hit = cache.get(cacheKey);
  if (hit) { try { return JSON.parse(hit); } catch (e) { } }

  var ss = SpreadsheetApp.openById(SHEET_ID);
  var cfg = {};
  table_(ss, 'Config').forEach(function (r) { var k = str_(r.key); if (k && cfg[k] === undefined) cfg[k] = r.value; });
  var mons = table_(ss, 'Minimon');
  var moves = table_(ss, 'Move');
  var allowed = mons.some(function (r) { return str_(r.iconid).split(/[:#@~]/)[0] === assetKey || str_(r.spritesheetid) === assetKey; }) ||
    moves.some(function (r) { return str_(r.iconid).split(/[:#@~]/)[0] === assetKey; });
  var ar = table_(ss, 'Asset').filter(function (r) { return str_(r.assetid) === assetKey; })[0];
  var dr = table_(ss, 'AssetDuo').filter(function (r) { return str_(r.assetname) === assetKey; })[0];
  if (!allowed && !ar && !dr) return { ok: false, message: 'Mã ảnh không nằm trong danh sách asset được phép.' };

  var cands = [];                                 // thứ tự thử: GitHub (nhanh) -> Drive -> lh3
  function add(v) { v = str_(v); if (v && cands.indexOf(v) < 0) cands.push(v); }
  if (dr) { add(githubRaw_(dr.githuburl, cfg.AssetGithubBase)); add(dr.driveid); add(dr.lh3); }
  if (ar) add(githubRaw_(ar.src, cfg.AssetGithubBase) || ar.src);
  if (!cands.length && /^[A-Za-z0-9_-]{15,}$/.test(assetKey)) add(assetKey);

  var blob = null, lastError = '';
  for (var i = 0; i < cands.length && !blob; i++) {
    var src = cands[i];
    try {
      if (/^https?:\/\//i.test(src) && !/drive\.google\.com|docs\.google\.com|googleusercontent\.com/i.test(src)) {
        var resp = UrlFetchApp.fetch(src, { muteHttpExceptions: true, followRedirects: true });
        if (resp.getResponseCode() >= 200 && resp.getResponseCode() < 300) blob = resp.getBlob(); else lastError = 'HTTP ' + resp.getResponseCode();
      } else {
        var id = driveId_(src);
        if (id) blob = DriveApp.getFileById(id).getBlob();
      }
    } catch (e) { lastError = e && e.message ? e.message : String(e); }
  }
  if (!blob) return { ok: false, message: 'Máy chủ không đọc được ảnh: ' + lastError };

  var mime = String(blob.getContentType() || 'image/png').toLowerCase();
  if (mime.indexOf('image/') !== 0) return { ok: false, message: 'Tệp asset không phải ảnh (' + mime + ').' };
  var bytes = blob.getBytes();
  var result = { ok: true, dataUrl: 'data:' + mime + ';base64,' + Utilities.base64Encode(bytes), mimeType: mime, size: bytes.length };
  if (result.dataUrl.length < 95000) { try { cache.put(cacheKey, JSON.stringify(result), 1800); } catch (e2) { } }
  return result;
}