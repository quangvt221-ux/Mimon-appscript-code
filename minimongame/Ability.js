/* =====================================================================
 *  ABILITY (thiên phú ẩn): mỗi Minimon (instance) có 1 ability, lưu ở cột AF "Ability" của KhoNguoiChoi.
 *  Sheet Ability: ID | Ten | MoTa | Effect | Rule | Weight (+ MaCode, ChiSo1.. : xem abilityRead_)
 *  Sheet AbilityOnly (tùy chọn): MonID | AbilityOnly — Minimon chỉ được quay trong danh sách (mã ngăn cách ';')
 *    Effect (nhiều hiệu ứng ngăn cách bằng ';'):
 *      stat:atk+14            tăng/giảm % chỉ số khi chiến đấu (hp/atk/def/satk/sdef/spe). crit = cộng ĐIỂM (tỉ lệ %)
 *      gain:gold+25[@arena|@ts|@rpg]   tăng % xu nhận được (không có @ = mọi chế độ)
 *      gain:xp+30[@...]       tăng % XP (chỉ con mang ability nhận)
 *      immune:burn/poison     miễn nhiễm trạng thái (mã trạng thái, ngăn cách '/')
 *      absorb:electric+25     chiêu thuộc hệ đó đánh vào mình: sát thương 0 và hồi N% HP tối đa (hệ/hệ+N; bỏ +N = 25)
 *      immune:stat-           chặn bị KẺ KHÁC giảm bất kỳ chỉ số nào (atk def satk sdef spe acc eva crit); immune:atk- chỉ chặn ATK (tự giảm bản thân vẫn được)
 *      acc:+12                cộng điểm % xác suất trúng của chiêu mình
 *      acc:-12@in             trừ điểm % xác suất bị trúng
 *      dmgout:+50[~hệ/hệ][?đk,đk]   sát thương chiêu mình gây ra +50%   (vd Overgrow: dmgout:+50~grass?hp<34)
 *      dmgin:-50[~hệ/hệ][?đk,đk]    sát thương mình nhận vào -50%    (vd Thick Fat: dmgin:-50~fire/ice)
 *      critdmg:+50[?đk]             sát thương chí mạng +50 điểm % (mặc định x1.5 -> x2.0)
 *      stab:+30[?đk]                STAB cộng thêm 30 điểm % (Adaptability)
 *      critblock:1                  không bị chí mạng (Battle Armor / Shell Armor)
 *        đk (nhiều đk ngăn cách ','; tất cả phải đúng): hp<N hp>N (HP% của chủ ability) | super (hiệu quả) | resisted (kém hiệu quả)
 *          | pow<=N pow>=N pow<N pow>N (sức mạnh chiêu) | status (chủ ability đang dính trạng thái bất lợi)
 *      ON_CONTACT%30: para@target&2   TRIGGER: khi sự kiện xảy ra, tung %30 rồi áp hiệu ứng (cú pháp hiệu ứng của sheet Move: name[giá trị]@phạm vi%tỉ lệ&thời gian)
 *        ON_CONTACT = bị đánh bởi chiêu có Range <= 10 (tiếp xúc; Range chiêu cộng với Range_basic) | ON_HIT = bị trúng đòn gây sát thương (mọi tầm) | ON_DEAL = mình gây sát thương | ON_KO = mình hạ gục mục tiêu
 *        @self = chủ ability, @target (hoặc @attacker/@victim) = bên còn lại của sự kiện; không ghi @ thì dùng phạm vi mặc định của hiệu ứng
 *        ON_ENTER = vào trận (@target = mọi đối thủ đang có mặt) | ON_TURN_END = cuối mỗi lượt/nhịp (Phiêu lưu, Chiến thuật: cuối lượt; TD, Đấu trường: mỗi 2,5 giây)
 *        thêm điều kiện sau %tỉ lệ: ON_HIT%100?hp<50: atk+1@self ; chỉ cho hiệu ứng trạng thái/chỉ số/hồi máu (không dùng ko, hpo, fix, re, drain, recoil)
 *    Cột G..J (Arena | TS | RPG | TD): ghi đè SỐ cho từng chế độ, dạng 'chance=20;dur=1' (để trống = dùng giá trị chung ở Effect)
 *      chance=N  tỉ lệ kích hoạt của MỌI trigger ON_* (0-100) | val=N  độ lớn của dmgout/dmgin/critdmg/stab (giữ dấu +/-)
 *      dur=N     thời gian (giây) của hiệu ứng trong trigger (thay/thêm &N) | statx=M  nhân các stat:  | gainx=M  nhân các gain:
 *      off=1     tắt hẳn Ability ở chế độ đó
 *    Điều kiện ?tag=Punch: chỉ áp khi chiêu thuộc nhóm đó trong sheet SpecialType (dmgout:+20?tag=Punch ; ON_DEAL?tag=Claw: ...)
 *    Rule: OA:M001;M002 (chỉ các Minimon này) | Ban:M008 (trừ các Minimon này) | OAT:Fire (chỉ hệ) | BanT:Ice (trừ hệ)
 *    Weight: trọng số khi quay ngẫu nhiên (lớn = dễ ra)
 * ===================================================================== */
var AB_SHEET = 'Ability', AB_COL = 32, SPECIAL_SHEET = 'SpecialType';
/** Sheet SpecialType: cột A = tên nhóm (Punch, Claw...), cột B = mã Move (MV002;MV051 ...). -> { 'MV002': ['punch'], ... } */
function specialRead_() {
  var sh, map = {};
  try { sh = sheet_(SPECIAL_SHEET); } catch (e) { return map; }
  table_(SPECIAL_SHEET).forEach(function (r) {
    var t = str_(r[0]).toLowerCase().replace(/\s+/g, ''); if (!t) return;
    String(r[1] == null ? '' : r[1]).split(/[;,\s]+/).forEach(function (id) {
      id = id.trim(); if (!id) return;
      (map[id] = map[id] || []);
      if (map[id].indexOf(t) < 0) map[id].push(t);
    });
  });
  return map;
}
function specialMap_() { return memo_('special', CACHE_TTL, specialRead_); }
/** Nhóm của 1 move (mảng chữ thường, rỗng nếu không thuộc nhóm nào) */
function moveTags_(id) { return specialMap_()[id] || []; }
function specialNames_() { var o = {}; var m = specialMap_(); Object.keys(m).forEach(function (k) { m[k].forEach(function (t) { o[t] = 1; }); }); return o; }
var AB_STATS = ['hp', 'atk', 'def', 'satk', 'sdef', 'spe', 'crit'];
/** Sheet Weather: A = Code (sun, rain, storm, sand, hail, snow, fog...), B = Name (tên hiển thị), C = Effect (luật: dame30~Fire; hurt-30~Water; acc-1; spe-1; eva+1...), D = Vfx (mã hình: rain|storm|sun|sand|hail|snow|fog, trống = giống Code), E = ghi chú.
 *  Không có sheet / dòng trống: client dùng bảng mặc định trong code (js_status.html, WXL_DEF). Dòng có cùng Code sẽ GHI ĐÈ mặc định. */
var WEATHER_SHEET = 'Weather', WEATHER_VFX = ['rain', 'storm', 'sun', 'sand', 'hail', 'snow', 'fog'];
function weatherRead_() {
  var sh, list = [];
  try { sh = sheet_(WEATHER_SHEET); } catch (e) { return list; }
  if (!sh) return list;
  table_(WEATHER_SHEET).forEach(function (r) {
    var c = str_(r[0]).toLowerCase().replace(/\s+/g, ''); if (!c) return;
    list.push({ code: c, name: str_(r[1]) || c, effect: str_(r[2]), vfx: (str_(r[3]) || c).toLowerCase() });
  });
  return list;
}
function weatherList_() { return memo_('weather', CACHE_TTL, weatherRead_); }

/* Cột đọc theo TÊN tiêu đề nên chèn/xóa/đổi chỗ cột không làm lệch dữ liệu.
 * MaCode (tùy chọn): giống Effect nhưng số lấy từ cột ChiSo1, ChiSo2...: {1} = giữ nguyên, {+1} = luôn kèm dấu.
 *   vd MaCode 'stat:atk{+1}; stat:def{+2}', ChiSo1 = 14, ChiSo2 = -6 -> 'stat:atk+14; stat:def-6'.
 * MaCode trống hoặc thiếu ChiSo -> dùng cột Effect như cũ.
 * MaCode_<chế độ> (Arena|TS|RPG|TD|Dungeon|Raid, tùy chọn): cùng cú pháp, THAY toàn bộ hiệu ứng ở chế độ đó. */
function abKey_(v) { return String(v).toLowerCase().replace(/[\s_]/g, ''); }
function abResolve_(code, nums) {
  var miss = [];
  var effect = code.replace(/\{(\+?)(\d+)\}/g, function (tok, sign, n) {
    if (nums[n] === undefined) { miss.push('ChiSo' + n); return tok; }
    return (sign && nums[n] >= 0 ? '+' : '') + nums[n];
  });
  if (/[{}]/.test(effect) && !miss.length) miss.push('dấu { } sai cú pháp');
  return { effect: effect, miss: miss };
}
function abilityRead_() {
  var sh;
  try { sh = sheet_(AB_SHEET); } catch (e) { return []; }
  if (!sh) return [];
  var v = sh.getDataRange().getValues(), col = {}, list = [];
  if (v.length < 2) return list;
  v[0].forEach(function (h, i) { col[abKey_(h)] = i; });
  v.slice(1).forEach(function (r) {
    var get = function (name) { return col[name] === undefined ? '' : r[col[name]]; };
    var id = str_(get('id'));
    if (!id) return;
    var nums = {};
    Object.keys(col).forEach(function (k) {
      var m = /^chiso(\d+)$/.exec(k), s = m ? str_(get(k)).replace(',', '.') : '';
      if (s !== '' && isFinite(Number(s))) nums[m[1]] = Number(s);
    });
    var code = str_(get('macode')), t = abResolve_(code, nums), miss = code ? t.miss.slice() : [], modeFx = {};
    ['arena', 'ts', 'rpg', 'td', 'dungeon', 'raid'].forEach(function (md) {
      var c = str_(get('macode' + md));
      if (!c) return;
      var f = abResolve_(c, nums);
      if (f.miss.length) miss = miss.concat(f.miss); else modeFx[md] = f.effect;
    });
    list.push({ id: id, ten: str_(get('ten'), id), mota: str_(get('mota')), rule: str_(get('rule')),
      effect: code && !t.miss.length ? t.effect : str_(get('effect')), codeError: miss.join(', '), modeFx: modeFx,
      weight: Math.max(0, num_(get('weight'), 1)),
      modes: { arena: str_(get('arena')), ts: str_(get('ts')), rpg: str_(get('rpg')), td: str_(get('td')) } });
  });
  return list;
}
function abilityList_() { return memo_('abil', CACHE_TTL, abilityRead_); }
function abilityMap_() { var m = {}; abilityList_().forEach(function (a) { m[a.id] = a; }); return m; }

var AB_MODS = ['dmgout', 'dmgin', 'critdmg', 'stab', 'critblock'];
var AB_TRIGS = ['contact', 'hit', 'deal', 'ko', 'enter', 'turnend', 'clear', 'statdrop'];
/** on_stat_drop: bị KẺ KHÁC giảm chỉ số (Defiant: ON_STAT_DROP: atk+2@self). Bị chặn bởi immune:stat- thì không kích hoạt. */
/** on_wave_end / on_floor_clear / on_battle_end / on_clear: cùng 1 sự kiện 'clear' (hết wave Arena, qua tầng Phiêu lưu). TS/TD không giữ trạng thái giữa các ván/wave nên không kích hoạt. */
/** Chuỗi điều kiện 'hp<34,super' -> {c:[...]} hoặc {err} */
/** 'rain' | 'sun/rain' | '!rain' | 'any' | 'none' -> {neg, list} (giống wxCondParse ở js_core.html) */
function wxCondParse_(t) {
  t = String(t || '').trim().toLowerCase();
  var neg = t.charAt(0) === '!'; if (neg) t = t.slice(1);
  var l = t.split('/').map(function (x) { return x.trim(); }).filter(Boolean);
  return l.length ? { neg: neg, list: l } : null;
}
function abConds_(str) {
  var c = [], cs = str ? String(str).split(',') : [];
  for (var i = 0; i < cs.length; i++) {
    var s = cs[i].trim().toLowerCase(), q;
    if (!s) continue;
    if (s === 'super' || s === 'resisted' || s === 'status') c.push({ f: s });
    else if ((q = /^(hp|pow)\s*(<=|>=|<|>)\s*(\d+(?:\.\d+)?)$/.exec(s))) c.push({ f: q[1], op: q[2], n: parseFloat(q[3]) });
    else if ((q = /^tag\s*=\s*([\w\-]+)$/.exec(s))) c.push({ f: 'tag', v: q[1] });
    else if ((q = /^wx\s*=\s*(!?[\w\/]+)$/.exec(s))) c.push({ f: 'wx', w: wxCondParse_(q[1]) });      // wx=rain, wx=sun/rain, wx=!rain, wx=any, wx=none      // move thuộc nhóm trong sheet SpecialType (Punch, Claw...)
    else return { err: 'điều kiện lạ "' + s + '"' };
  }
  return { c: c };
}
/** Trigger: kind='on_contact%30?hp<50', body='para@target&2' -> {trig:{on,rate,c,fx}} | {err} | null nếu không phải trigger */
function abTrig_(kind, body) {
  var m = /^on_(\w+)(?:%(\d+(?:\.\d+)?))?(?:\?(.+))?$/.exec(kind);
  if (!m) return null;
  m[1] = m[1].replace(/_/g, '');      // on_turn_end = on_turnend
  if (m[1] === 'waveend' || m[1] === 'floorclear' || m[1] === 'battleend') m[1] = 'clear';
  if (AB_TRIGS.indexOf(m[1]) < 0) return { err: 'sự kiện lạ "' + kind.split(/[%?]/)[0] + '" (có: on_contact, on_hit, on_deal, on_ko, on_enter, on_turn_end, on_wave_end/on_floor_clear/on_battle_end, on_stat_drop)' };
  var cc = abConds_(m[3]);
  if (cc.err) return { err: cc.err };
  if (!String(body || '').trim()) return { err: 'thiếu hiệu ứng sau ":"' };
  return { trig: { on: m[1], rate: m[2] === undefined ? 100 : Math.min(100, parseFloat(m[2])), c: cc.c, fx: String(body).trim() } };
}
/** 1 hiệu ứng sửa sát thương: 'kind:body' -> {mod:{k,v,ty:[],c:[{f,op,n}]}} hoặc {err:'lý do'} */
function abMod_(kind, body) {
  var m = /^([+-]?\s*[\d.]+)\s*(?:~([\w\/]+))?\s*(?:\?(.+))?$/.exec(String(body || '').trim());
  if (!m) return { err: 'sai cú pháp (cần +N[~hệ][?điều kiện])' };
  var mod = { k: kind, v: parseFloat(m[1].replace(/\s/g, '')), ty: m[2] ? m[2].toLowerCase().split('/').filter(Boolean) : [], c: [] };
  if (isNaN(mod.v)) return { err: 'giá trị không phải số' };
  var cc = abConds_(m[3]);
  if (cc.err) return { err: cc.err };
  mod.c = cc.c;
  return { mod: mod };
}

var AB_OVR = ['chance', 'val', 'dur', 'statx', 'gainx', 'off'];
/** 'chance=20;dur=1' -> {ov:{chance:20,dur:1}, errs:[...]} (ô trống -> ov = null) */
function abOvr_(str) {
  var ov = {}, errs = [], any = false;
  String(str == null ? '' : str).split(/[;,]/).forEach(function (p) {
    p = p.trim(); if (!p) return;
    var m = /^(\w+)\s*=\s*(-?[\d.]+)$/.exec(p);
    if (!m) { errs.push('"' + p + '" sai cú pháp (cần tên=số)'); return; }
    var k = m[1].toLowerCase();
    if (AB_OVR.indexOf(k) < 0) { errs.push('khóa lạ "' + k + '" (có: ' + AB_OVR.join(', ') + ')'); return; }
    ov[k] = parseFloat(m[2]); any = true;
  });
  return { ov: any ? ov : null, errs: errs };
}
function abSetDur_(fx, d) {
  return String(fx).split(',').map(function (t) {
    t = t.trim();
    if (/&[\d.]+/.test(t)) return t.replace(/&[\d.]+/, '&' + d);
    var i = t.search(/[\^~#]/);
    return i < 0 ? t + '&' + d : t.slice(0, i) + '&' + d + t.slice(i);
  }).join(', ');
}
function abApplyOvr_(o, ov) {
  if (!ov) return o;
  if (ov.off) return { stat: {}, gain: [], immune: [], accOut: 0, accIn: 0, mods: [], trig: [], absorb: [], wx: [], wxhp: [], wxImmune: false, wxNull: false, wxMaster: 1 };
  if (ov.statx != null) Object.keys(o.stat).forEach(function (k) { o.stat[k] *= ov.statx; });
  if (ov.gainx != null) o.gain.forEach(function (g) { g.pct *= ov.gainx; });
  if (ov.val != null) o.mods.forEach(function (m) { if (m.k !== 'critblock') m.v = (m.v < 0 ? -1 : 1) * Math.abs(ov.val); });
  if (ov.chance != null) o.trig.forEach(function (t) { t.rate = Math.max(0, Math.min(100, ov.chance)); });
  if (ov.dur != null) o.trig.forEach(function (t) { t.fx = abSetDur_(t.fx, ov.dur); });
  return o;
}
/** Phân tích chuỗi Effect -> {stat:{k:%}, gain:[{k,pct,scope}], immune:[mã], accOut:n, accIn:n} */
function abParse_(effect, ov) {
  var o = { stat: {}, gain: [], immune: [], accOut: 0, accIn: 0, mods: [], trig: [], absorb: [], wx: [], wxhp: [], wxImmune: false, wxNull: false, wxMaster: 1 };
  String(effect == null ? '' : effect).split(';').forEach(function (part) {
    part = part.trim();
    var i = part.indexOf(':');
    if (i < 0) return;
    var kind = part.slice(0, i).trim().toLowerCase(), body = part.slice(i + 1).trim(), m;
    if (kind.indexOf('on_') === 0) { var tg = abTrig_(kind, body); if (tg && tg.trig) o.trig.push(tg.trig); return; }
    if (kind === 'stat') {
      m = /^(\w+)\s*([+-]\s*[\d.]+)$/.exec(body);
      if (m && AB_STATS.indexOf(m[1].toLowerCase()) >= 0) { var k = m[1].toLowerCase(); o.stat[k] = (o.stat[k] || 0) + parseFloat(m[2].replace(/\s/g, '')); }
    } else if (kind === 'gain') {
      m = /^(\w+)\s*([+-]\s*[\d.]+)(?:@(\w+))?$/.exec(body);
      if (m && (m[1].toLowerCase() === 'gold' || m[1].toLowerCase() === 'xp')) o.gain.push({ k: m[1].toLowerCase(), pct: parseFloat(m[2].replace(/\s/g, '')), scope: (m[3] || '').toLowerCase() });
    } else if (kind === 'immune') {
      body.split('/').forEach(function (c) { c = c.trim().toLowerCase(); if (c) o.immune.push(c); });
    } else if (kind === 'acc') {
      m = /^([+-]\s*[\d.]+)(?:@(\w+))?$/.exec(body);
      if (m) { var v = parseFloat(m[1].replace(/\s/g, '')); if ((m[2] || '').toLowerCase() === 'in') o.accIn += v; else o.accOut += v; }
    } else if (kind === 'absorb') {      // absorb:electric+25 = chiêu hệ Điện vào mình: sát thương 0, hồi 25% HP tối đa (bỏ +N = 25)
      m = /^([\w\/]+)\s*(?:\+\s*(\d+(?:\.\d+)?))?$/.exec(body);
      if (m) o.absorb.push({ ty: m[1].toLowerCase().split('/').filter(Boolean), pct: m[2] === undefined ? 25 : parseFloat(m[2]) });
    } else if (kind === 'wxnull') { if (parseFloat(body) !== 0) o.wxNull = true;      // Nice Weather: còn con sống giữ ability này thì không có thời tiết nào
    } else if (kind === 'wximmune') { if (parseFloat(body) !== 0) o.wxImmune = true;
    } else if (kind === 'wxmaster') { var wm = parseFloat(body); if (wm > 1) o.wxMaster = wm;
    } else if (kind === 'wx') { m = /^([\w\/*]+)\s*=\s*(.+)$/.exec(body); if (m) o.wx.push({ w: m[1].toLowerCase().split('/').filter(Boolean), fx: m[2] });      // wx:rain=spe+2
    } else if (kind === 'wxhp') { body.split(',').forEach(function (p) { var q = /^\s*([\w\/*]+)\s*=\s*([+-]?[\d.]+)\s*$/.exec(p); if (q) o.wxhp.push({ w: q[1].toLowerCase().split('/').filter(Boolean), pct: parseFloat(q[2]) }); });      // wxhp:rain=1,sun=-1 (% máu tối đa / giây)
    } else if (AB_MODS.indexOf(kind) >= 0) {
      var md = abMod_(kind, body);
      if (md.mod) o.mods.push(md.mod);
    }
  });
  return abApplyOvr_(o, ov);
}

/** Rule hợp lệ cho loài mon (có id, he, he2)? Nhiều Rule ngăn cách bằng ' | ' cũng được (tất cả phải thỏa). */
function abRuleOk_(rule, mon) {
  rule = String(rule || '').trim();
  if (!rule) return true;
  var ok = true;
  rule.split('|').forEach(function (r) {
    var i = r.indexOf(':');
    if (i < 0) return;
    var k = r.slice(0, i).trim().toUpperCase(), vs = r.slice(i + 1).split(';').map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean);
    var id = String(mon.id || '').toLowerCase(), ts = [String(mon.he || '').toLowerCase(), String(mon.he2 || '').toLowerCase()].filter(Boolean);
    var hasT = ts.some(function (t) { return vs.indexOf(t) >= 0; });
    if (k === 'OA' && vs.indexOf(id) < 0) ok = false;
    else if (k === 'BAN' && vs.indexOf(id) >= 0) ok = false;
    else if (k === 'OAT' && !hasT) ok = false;
    else if (k === 'BANT' && hasT) ok = false;
  });
  return ok;
}

/** Sheet AbilityOnly -> { monId (chữ thường): [mã ability] }. Không có sheet = không giới hạn thêm. */
function abOnlyRead_() {
  var map = {};
  try {
    var v = sheet_('AbilityOnly').getDataRange().getValues(), head = v[0].map(abKey_);
    var cMon = head.indexOf('monid'), cList = head.indexOf('abilityonly');   // theo tên cột, giống Vercel
    v.slice(1).forEach(function (r) {
      var mon = str_(r[cMon]).toLowerCase();
      var ids = str_(r[cList]).split(/[;,\s]+/).filter(Boolean);
      if (mon && ids.length) map[mon] = (map[mon] || []).concat(ids);
    });
  } catch (e) { /* chưa có sheet */ }
  return map;
}
function abOnlyMap_() { return memo_('abilonly', CACHE_TTL, abOnlyRead_); }

/** Ability mà loài mon được quay: hợp Rule, Weight > 0, và nằm trong AbilityOnly nếu loài có khai.
 *  Danh sách AbilityOnly không còn mã hợp lệ nào (gõ sai) thì bỏ qua để Minimon vẫn có ability. */
function abPool_(mon) {
  var pool = abilityList_().filter(function (a) { return a.weight > 0 && abRuleOk_(a.rule, mon); });
  var only = abOnlyMap_()[String(mon.id || '').toLowerCase()];
  if (!only) return pool;
  var limited = pool.filter(function (a) { return only.indexOf(a.id) >= 0; });
  return limited.length ? limited : pool;
}

/** Quay theo Weight. excludeId: không trùng ability hiện tại (dùng cho item đổi). */
function abRoll_(mon, excludeId) {
  var pool = abPool_(mon).filter(function (a) { return a.id !== excludeId; });
  if (!pool.length) return '';
  var sum = 0; pool.forEach(function (a) { sum += a.weight; });
  var x = Math.random() * sum;
  for (var i = 0; i < pool.length; i++) { x -= pool[i].weight; if (x < 0) return pool[i].id; }
  return pool[pool.length - 1].id;
}

/** Sheet KhoNguoiChoi cũ chưa có cột Ability (AF). */
function abEnsureCol_(sh) {
  var mc = sh.getMaxColumns();
  if (mc < AB_COL) sh.insertColumnsAfter(mc, AB_COL - mc);
  if (!String(sh.getRange(1, AB_COL).getValue())) sh.getRange(1, AB_COL).setValue('Ability');
}

/** Minimon chưa có ability (hoặc ability không còn / bị Rule cấm cho loài hiện tại) thì quay cho nó và ghi vào sheet. Sửa trực tiếp inv[]. */
function abFill_(pid, inv, mons) {
  if (!inv || !inv.length || !abilityList_().length) return inv;
  var amap = abilityMap_(), monMap = {};
  (mons || minimonList_()).forEach(function (m) { monMap[m.id] = m; });
  var need = [];
  inv.forEach(function (it) {
    var a = amap[it.ability], mon = monMap[it.minimonId];
    if (!mon) return;
    if (!a || !abRuleOk_(a.rule, mon)) need.push(it);
  });
  if (!need.length) return inv;
  var sh = sheet_(SH.INV); abEnsureCol_(sh);
  need.forEach(function (it) {
    var row = findInstRow_(pid, it.instanceId);
    if (row < 0) return;
    var id = abRoll_(monMap[it.minimonId], '');
    if (!id) return;
    sh.getRange(row, AB_COL).setValue(id);
    it.ability = id;
  });
  return inv;
}
/** Đổi ability của 1 instance (dùng khi tiến hóa vào loài bị Rule cấm hoặc item Đổi Ability). Trả id mới. */
function abReroll_(pid, instanceId, mon, excludeId) {
  var id = abRoll_(mon, excludeId || '');
  if (!id) return '';
  var row = findInstRow_(pid, instanceId);
  if (row < 0) return '';
  var sh = sheet_(SH.INV); abEnsureCol_(sh);
  sh.getRange(row, AB_COL).setValue(id);
  return id;
}

/** Ability đã phân tích của 1 instance (hoặc null). */
function abOf_(it, mode) {
  var a = it && abilityMap_()[it.ability];
  return a ? abParse_((a.modeFx && a.modeFx[mode]) || a.effect, mode && a.modes ? abOvr_(a.modes[mode]).ov : null) : null;
}
/** Trần % xu cộng thêm từ ability cho cả đội (Config AbilityGoldCap, mặc định 100). */
function abGoldCap_() {
  var v = parseFloat(String(configGet_('AbilityGoldCap')).replace('%', '').replace(',', '.'));
  return isFinite(v) && v >= 0 ? v : 100;
}
/** Hệ số nhận thưởng (1 = không đổi) của một đội ở chế độ mode ('arena'|'ts'|'rpg'): xu = cộng của MỌI con ra sân, XP = chỉ con được hỏi. */
function abGoldMul_(team, mode) {
  var pct = 0;
  (team || []).forEach(function (it) {
    var p = abOf_(it, mode);
    if (p) p.gain.forEach(function (g) { if (g.k === 'gold' && (!g.scope || g.scope === mode)) pct += g.pct; });
  });
  return Math.max(0, 1 + Math.min(pct, abGoldCap_()) / 100);
}
function abXpMul_(it, mode) {
  var p = abOf_(it, mode), pct = 0;
  if (p) p.gain.forEach(function (g) { if (g.k === 'xp' && (!g.scope || g.scope === mode)) pct += g.pct; });
  return Math.max(0, 1 + pct / 100);
}
/** Áp ability vào chỉ số (đã nhân theo Level) của 1 đơn vị lúc chiến đấu: {hp,atk,def,satk,sdef,spe,crit} -> cùng dạng. */
function abApplyStats_(st, it, mode) {
  var p = abOf_(it, mode);
  if (!p) return st;
  Object.keys(p.stat).forEach(function (k) {
    if (st[k] === undefined) return;
    if (k === 'crit') st.crit = Math.max(0, st.crit + p.stat.crit);
    else st[k] = st[k] * (1 + p.stat[k] / 100);
  });
  if (p.stat.hp) st.hp = Math.round(st.hp);
  return st;
}
/** Phần ability gửi vào engine (Phiêu lưu / Chiến thuật): chỉ các hiệu ứng engine tự xử lý (trúng, miễn nhiễm) + % xu/XP của chế độ mode. */
function abUnit_(it, mode) {
  var p = abOf_(it, mode);
  if (!p) return null;
  var o = { accOut: p.accOut, accIn: p.accIn, immune: p.immune.slice(), mods: p.mods.slice(), trig: p.trig.slice(), absorb: (p.absorb || []).slice(), gold: 0, xp: 0, id: it.ability };
  if (p.wx.length) o.wx = p.wx.slice(); if (p.wxhp.length) o.wxhp = p.wxhp.slice();      // thời tiết (Phiêu lưu): engine tự xử lý
  if (p.wxImmune) o.wxImmune = true; if (p.wxNull) o.wxNull = true; if (p.wxMaster > 1) o.wxMaster = p.wxMaster;
  p.gain.forEach(function (g) { if (!g.scope || g.scope === mode) o[g.k] += g.pct; });
  return o;
}

/** Kiểm tra sheet Ability: chạy trong Apps Script editor (Run > abilityDoctor), xem Execution log. Trả {ok, issues[]}. Không sửa gì. */
function abilityDoctor() {
  clearGameCache();
  var rows = abilityRead_(), issues = [], seen = {}, types = {}, monIds = {};
  minimonList_().forEach(function (m) { if (m.he) types[String(m.he).toLowerCase()] = 1; if (m.he2) types[String(m.he2).toLowerCase()] = 1; monIds[String(m.id).toLowerCase()] = 1; });
  var kinds = ['stat', 'gain', 'immune', 'acc', 'absorb', 'wximmune', 'wxnull', 'wxmaster', 'wx', 'wxhp'].concat(AB_MODS), fxCodes = {};
  var wxCodes = {}; ['sun', 'rain', 'storm', 'sand', 'hail', 'snow', 'fog'].forEach(function (c) { wxCodes[c] = 1; });
  try { weatherList_().forEach(function (r) { wxCodes[r.code] = 1; }); } catch (e) { /* chưa có sheet Weather */ }
  try { Object.keys(RPG_FX.turns).forEach(function (k) { fxCodes[k] = 1; }); fxCodes.push = 1; /* push: engine tự kiểm tra immune:push dù không nằm trong RPG_FX.turns */ } catch (e) { fxCodes = null; }
  rows.forEach(function (a) {
    var w = function (msg) { issues.push('[' + a.id + '] ' + msg); };
    if (seen[a.id]) w('ID trùng'); seen[a.id] = 1;
    if (a.codeError) w('MaCode lỗi (' + a.codeError + '), đang dùng cột Effect');
    if (!a.effect) w('Effect và MaCode đều trống (ability không có tác dụng)');
    String(a.effect).split(';').forEach(function (part) {
      part = part.trim(); if (!part) return;
      var i = part.indexOf(':');
      if (i < 0) { w('"' + part + '": thiếu ":"'); return; }
      var kind = part.slice(0, i).trim().toLowerCase(), body = part.slice(i + 1).trim(), m;
      if (kind.indexOf('on_') === 0) {
        var tg = abTrig_(kind, body);
        if (tg.err) { w(kind + ': ' + tg.err); return; }
        var wxTok = body.split(',').filter(function (x) { return /^\s*(weather~|wxclear)/i.test(x); });
        wxTok.forEach(function (x) { var wm = /^\s*weather~(\w+)/i.exec(x); if (/^\s*weather/i.test(x) && (!wm || !wxCodes[wm[1].toLowerCase()])) w(kind + ': thời tiết lạ "' + x.trim() + '" (mã có sẵn: ' + Object.keys(wxCodes).join(', ') + ')'); });
        if (wxTok.length) body = body.split(',').filter(function (x) { return !/^\s*(weather~|wxclear)/i.test(x); }).join(',');
        if (body.trim() && typeof rpgParseFx === 'function') {
          var pf = rpgParseFx(body);
          if (!pf.length) w(kind + ': không hiểu hiệu ứng "' + body + '"');
          pf.forEach(function (f) { if (['status', 'stat', 'dmod', 'heal', 'clear', 'clean', 'hp', 'push'].indexOf(f.k) < 0) w(kind + ': hiệu ứng "' + f.code + '" không dùng được trong trigger'); });
          if (pf.length && body.split(',').filter(function (x) { return x.trim(); }).length > pf.length) w(kind + ': có hiệu ứng không hiểu trong "' + body + '"');
        }
        return;
      }
      if (kinds.indexOf(kind) < 0) { w('loại hiệu ứng lạ "' + kind + '"'); return; }
      if (kind === 'stat') { m = /^(\w+)\s*([+-]\s*[\d.]+)$/.exec(body); if (!m || AB_STATS.indexOf(m[1].toLowerCase()) < 0) w('stat sai: "' + body + '"'); }
      else if (kind === 'gain') { m = /^(\w+)\s*([+-]\s*[\d.]+)(?:@(\w+))?$/.exec(body); if (!m || ['gold', 'xp'].indexOf(m[1].toLowerCase()) < 0) w('gain sai: "' + body + '"'); else if (m[3] && ['arena', 'ts', 'rpg', 'td'].indexOf(m[3].toLowerCase()) < 0) w('gain: chế độ lạ "' + m[3] + '"'); }
      else if (kind === 'immune') { body.split('/').forEach(function (c) { c = c.trim().toLowerCase(); if (!c) w('immune: mã rỗng'); else if (fxCodes && !fxCodes[c] && !/^(stat|atk|def|satk|sdef|spe|acc|eva|crit)-$/.test(c)) w('immune: mã trạng thái lạ "' + c + '"'); }); }
      else if (kind === 'absorb') {
        var am = /^([\w\/]+)\s*(?:\+\s*(\d+(?:\.\d+)?))?$/.exec(body);
        if (!am) w('absorb sai: "' + body + '" (cần absorb:hệ[/hệ]+N, ví dụ absorb:electric+25)');
        else am[1].toLowerCase().split('/').forEach(function (t) { if (TYPES.map(function (x) { return x.toLowerCase(); }).indexOf(t) < 0) w('absorb: hệ lạ "' + t + '"'); });
      }
      else if (kind === 'acc') { if (!/^([+-]\s*[\d.]+)(?:@(\w+))?$/.test(body)) w('acc sai: "' + body + '"'); }
      else if (kind === 'wxnull') { if (isNaN(parseFloat(body))) w('wxnull: cần số, ví dụ wxnull:1'); }
      else if (kind === 'wximmune') { if (isNaN(parseFloat(body))) w('wximmune: cần số, ví dụ wximmune:1'); }
      else if (kind === 'wxmaster') { if (!(parseFloat(body) > 1)) w('wxmaster: cần hệ số > 1, ví dụ wxmaster:2'); }
      else if (kind === 'wx') {
        var xm = /^([\w\/*]+)\s*=\s*(.+)$/.exec(body);
        if (!xm) w('wx sai: "' + body + '" (cần wx:mã[/mã]=hiệu ứng, ví dụ wx:rain=spe+2)');
        else {
          xm[1].toLowerCase().split('/').forEach(function (c) { if (c !== '*' && !wxCodes[c]) w('wx: thời tiết lạ "' + c + '"'); });
          if (typeof rpgParseFx === 'function') {
            var xf = rpgParseFx(xm[2]);
            if (!xf.length) w('wx: không hiểu hiệu ứng "' + xm[2] + '"');
            else if (xm[2].split(',').filter(function (x) { return x.trim(); }).length > xf.length) w('wx: có hiệu ứng không hiểu trong "' + xm[2] + '"');
            xf.forEach(function (f) { if (f.k !== 'stat' && f.k !== 'dmod') w('wx: chỉ nhận chỉ số (spe+2, eva+1...) và dame/hurt, không nhận "' + f.code + '"'); });
          }
        }
      }
      else if (kind === 'wxhp') {
        body.split(',').forEach(function (p) {
          var hm = /^\s*([\w\/*]+)\s*=\s*([+-]?[\d.]+)\s*$/.exec(p);
          if (!hm) { w('wxhp sai: "' + p.trim() + '" (cần wxhp:mã=±N, ví dụ wxhp:rain=1,sun=-1)'); return; }
          hm[1].toLowerCase().split('/').forEach(function (c) { if (c !== '*' && !wxCodes[c]) w('wxhp: thời tiết lạ "' + c + '"'); });
        });
      }
      else {
        var md = abMod_(kind, body);
        if (md.err) w(kind + ': ' + md.err + ' ("' + body + '")');
        else {
          md.mod.ty.forEach(function (t) { if (!types[t]) w(kind + ': hệ "' + t + '" không có Minimon nào dùng'); });
          if (kind === 'critblock' && md.mod.v === 0) w('critblock:0 là vô nghĩa');
        }
      }
    });
    String(a.rule).split('|').forEach(function (r) {
      r = r.trim(); if (!r) return;
      var j = r.indexOf(':'); if (j < 0) { w('Rule thiếu ":" -> "' + r + '"'); return; }
      var k = r.slice(0, j).trim().toUpperCase(), vs = r.slice(j + 1).split(';').map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean);
      if (['OA', 'BAN', 'OAT', 'BANT'].indexOf(k) < 0) w('Rule lạ "' + k + '"');
      else vs.forEach(function (v) { if ((k === 'OA' || k === 'BAN') && !monIds[v]) w('Rule ' + k + ': không có Minimon "' + v + '"'); if ((k === 'OAT' || k === 'BANT') && !types[v]) w('Rule ' + k + ': hệ "' + v + '" không có Minimon nào dùng'); });
    });
    if (!(a.weight > 0)) w('Weight = 0: không bao giờ quay ra (chỉ gán tay)');
    var base = abParse_(a.effect);
    try {
      var sn = specialNames_(), tg = String(a.effect).match(/tag\s*=\s*[\w\-]+/gi) || [];
      tg.forEach(function (x) { var n = x.split('=')[1].trim().toLowerCase(); if (!sn[n]) w('tag="' + n + '" không có trong sheet SpecialType (hoặc nhóm đó chưa có move nào)'); });
    } catch (e) {}
    ['arena', 'ts', 'rpg', 'td'].forEach(function (md) {
      var cell = a.modes && a.modes[md]; if (!cell) return;
      var q = abOvr_(cell);
      q.errs.forEach(function (e) { w('cột ' + md.toUpperCase() + ': ' + e); });
      var ov = q.ov; if (!ov) return;
      if (ov.chance != null && (ov.chance < 0 || ov.chance > 100)) w('cột ' + md.toUpperCase() + ': chance phải 0-100');
      if (ov.off != null && ov.off !== 0 && ov.off !== 1) w('cột ' + md.toUpperCase() + ': off chỉ nhận 0 hoặc 1');
      if (ov.chance != null && !base.trig.length) w('cột ' + md.toUpperCase() + ': chance không có tác dụng (Effect không có trigger ON_*)');
      if (ov.dur != null && !base.trig.length) w('cột ' + md.toUpperCase() + ': dur không có tác dụng (Effect không có trigger ON_*)');
      if (ov.val != null && !base.mods.length) w('cột ' + md.toUpperCase() + ': val không có tác dụng (Effect không có dmgout/dmgin/critdmg/stab)');
      if (ov.statx != null && !Object.keys(base.stat).length) w('cột ' + md.toUpperCase() + ': statx không có tác dụng (Effect không có stat:)');
      if (ov.gainx != null && !base.gain.length) w('cột ' + md.toUpperCase() + ': gainx không có tác dụng (Effect không có gain:)');
    });
  });
  var only = abOnlyRead_();
  Object.keys(only).forEach(function (mon) {
    if (!monIds[mon]) issues.push('[AbilityOnly] không có Minimon "' + mon + '"');
    only[mon].forEach(function (id) { if (!seen[id]) issues.push('[AbilityOnly ' + mon + '] không có ability "' + id + '"'); });
  });
  minimonList_().forEach(function (m) {
    var pool = abPool_(m), list = only[String(m.id).toLowerCase()];
    if (!pool.length) issues.push('[' + m.id + '] không có ability nào quay được');
    else if (list && !pool.every(function (a) { return list.indexOf(a.id) >= 0; })) issues.push('[AbilityOnly ' + m.id + '] không mã nào hợp Rule, đang bỏ qua danh sách');
  });
  try {
    var wseen = {};
    weatherList_().forEach(function (r) {
      var w = function (msg) { issues.push('[Weather ' + r.code + '] ' + msg); };
      if (wseen[r.code]) w('Code trùng'); wseen[r.code] = 1;
      if (WEATHER_VFX.indexOf(r.vfx) < 0) w('Vfx "' + r.vfx + '" không có (dùng: ' + WEATHER_VFX.join(', ') + ')');
      if (!r.effect) return;
      if (typeof rpgParseFx === 'function') {
        var pf = rpgParseFx(r.effect);
        if (!pf.length) w('không hiểu Effect "' + r.effect + '"');
        else if (r.effect.split(/[;,|]/).filter(function (x) { return x.trim(); }).length > pf.length) w('Effect có phần không hiểu: "' + r.effect + '"');
        pf.forEach(function (f) { if (f.k !== 'stat' && f.k !== 'dmod') w('chỉ nhận dame/hurt và chỉ số (acc, eva, spe...), không nhận "' + f.code + '"'); });
      }
    });
  } catch (e) { /* chưa có sheet Weather: dùng mặc định */ }
  Logger.log(issues.length ? ('abilityDoctor: ' + rows.length + ' ability, ' + issues.length + ' vấn đề:\n' + issues.join('\n')) : ('abilityDoctor: ' + rows.length + ' ability, không phát hiện lỗi'));
  return { ok: !issues.length, count: rows.length, issues: issues };
}