/* =====================================================================
 *  PHIÊU LƯU (RPG TURN-BASED) - BỘ MÁY TÍNH LƯỢT DÙNG CHUNG
 *  File này CHỈ chứa phép tính thuần (không đụng Sheet/DOM) và được dùng ở 2 nơi:
 *    - máy chủ : RpgEngine.gs   (file này)
 *    - trình duyệt: js_rpgengine.html (bản sao Y HỆT, chỉ khác dòng ghi chú đầu)
 *  Cùng một hạt giống (seed) + cùng dãy lựa chọn => cả hai nơi ra cùng kết quả.
 *  Vì vậy KHÔNG sửa một bên mà bỏ quên bên kia. Mọi hàm đều bắt đầu bằng rpg.
 *
 *  Trạng thái st (JSON thuần): { rng, floor, gold, n, over, reason, baseLv, me, foe }
 *  Dữ liệu D: { moves:{id:{...}}, mons:{id:{...}}, ids:[...], chart:{...}, cfg:{goldBase,goldStep} }
 *  Chiêu: mv[0] luôn là Tackle (vô hạn), mv[1], mv[2] là 2 chiêu của Minimon (có PP).
 * ===================================================================== */

var RPG_FX = {
  aoeMul: 1.2, doubleHit2: 0.5,   // chiêu AoE: +20% sát thương; chiêu Double: đánh 2 lần, lần 2 còn 50%
  stageMax: 6, stageTurns: 4, secPerTurn: 3,   // bậc kiểu Pokémon: xem rpgStgMult / rpgAccMul / rpgCritPct
  critTab: [0, 10, 20, 30, 40, 50, 60], critRef: 0,   // % chí mạng theo bậc crit 0..+6 (mỗi bậc 10%, tối đa 60%); critRef = chỉ số crit của Minimon coi là "chuẩn" (chênh so với critRef được cộng/trừ thẳng vào %)
  burnDot: 0.03, poisonDot: 0.03, blindDot: 0.03, burnAtkMul: 0.5,   // Burn: ATK x0,5 (tính trong rpgEff)
  slowMul: 0.5, paraSkip: 0.3, paraAccMul: 0.5,
  sleepWake0: 0.3, sleepWakeStep: 0.1, confuseSelf: 0.5, confuseDmg: 0.1,
  PERM: 999,      // &0: giữ đến hết lượt phiêu lưu
  FIGHT: 500,     // mặc định: giữ đến hết trận với Minimon đó (sang tầng sau thì xóa)
  sizeMin: 0.5, sizeMax: 2, sizeTurns: 2, sizeHitPer: 20, sizeHitMax: 20,      // Size Shift: scale kẹp 0,5x..2,0x; mặc định 2 lượt; &giây đổi ra lượt như các hiệu ứng khác (ceil(giây / secPerTurn)); SizeHitBonus = clamp((Scale-1) x sizeHitPer, -sizeHitMax, +sizeHitMax) điểm %
  freezeThaw0: 0.25, confuseRecover0: 0.3, recoverStep: 0.1,   // đóng băng/choáng: mỗi lần tới lượt tung xác suất hết (tăng dần), ngủ dùng sleepWake0/Step
  turns: { burn: 4, poison: 5, slow: 4, para: 4, freeze: 3, hidden: 1, shield: 1, sleep: 4, confuse: 4, silent: 4, taunt: 4, fear: 1, thorn: 4, mirror: 2, recharge: 1, flinch: 1, blind: 2, reflect: 2, armor: 2 }
};
var RPG_DEBUFF = ['burn', 'poison', 'slow', 'para', 'freeze', 'sleep'];     // chỉ dính 1 trạng thái bất lợi cùng lúc (cùng loại: kéo dài; burn làm tan freeze)
var RPG_TIMED = { taunt: 1, fear: 1, thorn: 1, mirror: 1, recharge: 1, flinch: 1, blind: 1, reflect: 1, armor: 1 };     // trạng thái có thời gian mặc định riêng (thorn 10s, mirror 5s) thay vì 'hết trận'
var RPG_STG = ['atk', 'def', 'satk', 'sdef', 'spe', 'acc', 'eva', 'crit'];
var RPG_TACKLE = { id: 'TACKLE', ten: 'Tackle', he: 'Normal', power: 40, accuracy: 100, effect: '', priority: 0, pp: -1, target: 'single', category: 'Physical' };
var RPG_ALIAS = { paralysis: 'para', paralyze: 'para', stun: 'para', silence: 'silent', dmg: 'dame', damage: 'dame', dam: 'dame', taken: 'hurt', dmgtaken: 'hurt' };
var RPG_SCOPES = { self: 'self', target: 'target', foe: 'target', all: 'all', ali: 'ali', ally: 'ali', attacker: 'target', victim: 'target', owner: 'self' };
var RPG_DEFSCOPE = { summon: 'self', weather: 'self', wxclear: 'self', mpow: 'self', msure: 'self', mtype: 'self', recharge: 'self', flinch: 'target', blind: 'target', reflect: 'self', armor: 'self', fix: 'target', move: 'self', heal: 'self', drain: 'target', recoil: 'self', hp: 'target', push: 'target', taunt: 'self', thorn: 'self', mirror: 'self' };
var RPG_SUMMON = { rate: 0.5, sec: 20 };      // Summon (giáp + sát thương cộng thêm): SummonStatRate mặc định khi Config thiếu/sai/<=0; &giây mặc định (như Clone/Đấu trường)
var RPG_DEFN = { heal: 50, drain: 50, recoil: 25, movecrit: 10, hp: 10, ko: 10, hpo: 10, push: 1, thorn: 30, fix: 10, reflect: 10, armor: 10 };

/* =====================================================================
 *  THỜI TIẾT (Phiêu lưu): chỉ 1 thời tiết một lúc (st.wx = {code, left lượt, mult, src}); cái sau thay cái trước.
 *  Tung bằng hiệu ứng  weather~mã&giây  (đổi ra lượt: ceil(giây/2.5); &0 = hết lượt phiêu lưu; bỏ trống = 30 giây)  hoặc  wxclear.
 *  Luật mỗi thời tiết lấy từ D.weather (sheet Weather) ghi đè bảng mặc định dưới đây. Luật tính ĐỘNG (không dán buff lên từng con).
 *  Sang tầng mới thì thời tiết tan (trừ &0). Ability: wximmune / wxmaster / wxnull / wx:mã=hiệu ứng / wxhp:mã=±% (mỗi giây, nhân 2.5 mỗi lượt) / điều kiện wx=...
 *  Điều kiện trong Effect của chiêu: ?sun ?rain/storm ?!rain ?any ?none ; token chiêu: pow+N?cond · sure?cond · mtype~hệ?cond
 * ===================================================================== */
var RPG_WXL_DUR = 30;
var RPG_WXL_DEF = [
  { code: 'sun', name: 'Nắng gắt', effect: 'dame30~Fire; hurt-30~Water', vfx: 'sun' },
  { code: 'rain', name: 'Mưa', effect: 'dame30~Water; hurt-30~Fire', vfx: 'rain' },
  { code: 'storm', name: 'Giông bão', effect: 'dame30~Electric; dame-30~Fire', vfx: 'storm' },
  { code: 'sand', name: 'Bão cát', effect: 'dame30~Rock~Ground; acc-1', vfx: 'sand' },
  { code: 'hail', name: 'Mưa đá', effect: 'dame30~Ice; dame-30~Grass', vfx: 'hail' },
  { code: 'snow', name: 'Tuyết rơi', effect: 'dame30~Ice; spe-1', vfx: 'snow' },
  { code: 'fog', name: 'Sương mù', effect: 'dame20~Psychic~Fairy~Ghost; eva+1', vfx: 'fog' }
];
var RPG_CURD = null, RPG_CURST = null, RPG_SUMD = null;      // ngữ cảnh đang tính (đặt ở rpgNew / rpgStep): các hàm chỉ số không có tham số st / D
var RPG_WXR = { d: null, src: null, map: null }, RPG_WXFXC = {};
function rpgWxRules_(D) {
  var src = (D && D.weather) || null;
  if (RPG_WXR.map && RPG_WXR.d === D && RPG_WXR.src === src) return RPG_WXR.map;
  var map = {};
  RPG_WXL_DEF.concat(src || []).forEach(function (r) {
    var c = String(r.code || '').trim().toLowerCase(); if (!c) return;
    map[c] = { code: c, name: String(r.name || c), vfx: String(r.vfx || c).trim().toLowerCase(), fx: rpgParseFx(r.effect || '').filter(function (f) { return (f.k === 'dmod' || f.k === 'stat') && !f.pts; }) };
  });
  RPG_WXR = { d: D, src: src, map: map };
  return map;
}
function rpgWxCondParse(t) {
  t = String(t || '').trim().toLowerCase(); var neg = t.charAt(0) === '!'; if (neg) t = t.slice(1);
  var l = t.split('/').map(function (x) { return x.trim(); }).filter(Boolean);
  return l.length ? { neg: neg, list: l } : null;
}
function rpgWxNullHolder_(st) { var u = st && st.me; return (u && u.hp > 0 && u.ab && u.ab.wxNull) ? u : null; }      // chỉ con của người chơi có ability (kẻ địch không có)
function rpgWxAct_(st) { return (st && st.wx && !rpgWxNullHolder_(st)) ? st.wx : null; }
function rpgWxHasType_(u, types) { return !!u && (types.indexOf(u.type) >= 0 || types.indexOf(u.type2) >= 0); }
function rpgWxStatusBlocked_(st, u, code) { var w = rpgWxAct_(st); if (!w) return false;
  if (w.code === 'sun' && code === 'recharge' && rpgWxHasType_(u, ['Grass', 'Fire'])) return true;
  if (w.code === 'rain' && code === 'burn') return true;
  return w.code === 'fog' && ['confuse', 'taunt', 'sleep'].indexOf(code) >= 0;
}
function rpgWxSnow_(st) { var w = rpgWxAct_(st); return !!w && w.code === 'snow'; }
function rpgWxCondOk(st, c) {
  if (!c) return true;
  if (typeof c === 'string') c = rpgWxCondParse(c); if (!c) return true;
  var w0 = rpgWxAct_(st), cur = w0 ? w0.code : '', ok;
  if (c.list.length === 1 && c.list[0] === 'any') ok = cur !== '';
  else if (c.list.length === 1 && c.list[0] === 'none') ok = cur === '';
  else ok = c.list.indexOf(cur) >= 0;
  return c.neg ? !ok : ok;
}
function rpgWxFxOf_(s) { return RPG_WXFXC[s] || (RPG_WXFXC[s] = rpgParseFx(s).filter(function (f) { return (f.k === 'dmod' || f.k === 'stat') && !f.pts; })); }
function rpgWxOwn_(u, code) {
  var l = u && u.ab && u.ab.wx; if (!l || !l.length) return [];
  var o = []; l.forEach(function (e) { if (e.w.indexOf(code) >= 0 || e.w.indexOf('*') >= 0) o = o.concat(rpgWxFxOf_(e.fx)); });
  return o;
}
/* bậc chỉ số cộng thêm do thời tiết (luật x mult, trừ khi miễn nhiễm) + ability */
function rpgWxStep(u, k) {
  var w0 = rpgWxAct_(RPG_CURST); if (!w0) return 0;
  var rule = rpgWxRules_(RPG_CURD)[w0.code], n = 0, imm = !!(u.ab && u.ab.wxImmune);
  if (rule && !imm) rule.fx.forEach(function (f) { if (f.k === 'stat' && f.code === k) n += f.n * w0.mult; });
  if (w0.code === 'storm' && k === 'spe' && !rpgWxHasType_(u, ['Water'])) n -= 1;
  rpgWxOwn_(u, w0.code).forEach(function (f) { if (f.k === 'stat' && f.code === k) n += f.n; });
  return n;
}
function rpgStgN(u, k) { var n = u.stg[k].n, w = rpgWxStep(u, k); return w ? rpgClamp(n + w, -RPG_FX.stageMax, RPG_FX.stageMax) : n; }
/* nhân sát thương do thời tiết: Dame của a, Hurt của d. Miễn nhiễm (wximmune): bỏ mọi luật, trừ Dame TĂNG */
function rpgWxMul(st, a, d, type, cat) {
  var w0 = rpgWxAct_(st); if (!w0) return 1;
  var rule = rpgWxRules_(RPG_CURD)[w0.code], t = String(type || '').toLowerCase(), c = cat === 'Special' ? 'Special' : 'Physical', m = 1;
  var ai = !!(a.ab && a.ab.wxImmune), di = !!(d.ab && d.ab.wxImmune);
  if (rule) rule.fx.forEach(function (f) {
    if (f.k !== 'dmod' || !rpgModOk(f, t, c)) return; var v = f.n * w0.mult;
    if (f.code === 'dame') { if (ai && v <= 0) return; m *= Math.max(0, 1 + v / 100); }
    else if (!di) m *= Math.max(0, 1 + v / 100);
  });
  rpgWxOwn_(a, w0.code).forEach(function (f) { if (f.k === 'dmod' && f.code === 'dame' && rpgModOk(f, t, c)) m *= Math.max(0, 1 + f.n / 100); });
  rpgWxOwn_(d, w0.code).forEach(function (f) { if (f.k === 'dmod' && f.code === 'hurt' && rpgModOk(f, t, c)) m *= Math.max(0, 1 + f.n / 100); });
  return m;
}
/* lọc hiệu ứng của chiêu theo thời tiết lúc dùng; trả {fx, pow(%), sure, mt} */
function rpgWxMoveFx(st, fx) {
  var o = { fx: [], pow: 0, sure: false, mt: null };
  (fx || []).forEach(function (f) {
    if (f.wxc && !rpgWxCondOk(st, f.wxc)) return;
    if (f.k === 'mpow') { o.pow += f.n; return; }
    if (f.k === 'msure') { o.sure = true; return; }
    if (f.k === 'mtype') { o.mt = f.mt; return; }
    o.fx.push(f);
  });
  return o;
}
function rpgWxStart_(st, a, aside, f, ev) {
  var rule = rpgWxRules_(RPG_CURD)[f.wx]; if (!rule) return;
  var nh = rpgWxNullHolder_(st);
  if (nh) { ev.push({ t: 'abil', who: 'me', id: nh.ab.id }); ev.push({ t: 'wxblock', code: f.wx, name: rule.name }); return; }      // Nice Weather: không có thời tiết nào
  var turns = f.time === 0 ? RPG_FX.PERM : Math.max(1, Math.floor((f.time === null ? RPG_WXL_DUR : f.time) / RPG_FX.secPerTurn));
  var mult = Math.max(1, (a && a.ab && a.ab.wxMaster) || 1);
  st.wx = { code: rule.code, left: turns, mult: mult, src: aside };
  if (rule.code === 'sun' || rule.code === 'rain') {
    var units = st.units ? st.units.slice() : [st.me, st.foe];
    units.forEach(function (u) { if (!u || u.hp <= 0) return; var side = u.uid || (u === st.me ? 'me' : 'foe');
    if (rule.code === 'sun' && rpgWxHasType_(u, ['Grass', 'Fire'])) { if (u.s.recharge > 0) { delete u.s.recharge; ev.push({ t: 'cure', who: side, code: 'recharge' }); } }
    if (rule.code === 'rain' && u.s.burn > 0) { delete u.s.burn; ev.push({ t: 'cure', who: side, code: 'burn' }); }
    });
  }
  ev.push({ t: 'wx', code: rule.code, name: rule.name, vfx: rule.vfx, turns: turns, mult: mult, who: aside });
}
function rpgWxEnd_(st, why, ev) {
  if (!st.wx) return false;
  var c = st.wx.code; delete st.wx; ev.push({ t: 'wxend', code: c, why: why });
  return true;
}
/* cuối lượt: ability wxhp, Nice Weather xóa thời tiết đang có, rồi đếm lượt */
function rpgWxTurnEnd_(st, ev) {
  if (!st.wx) return;
  var nh = rpgWxNullHolder_(st);
  if (nh) { ev.push({ t: 'abil', who: 'me', id: nh.ab.id }); rpgWxEnd_(st, 'null', ev); return; }
  ['me', 'foe'].forEach(function (side) {
    var u = st[side]; if (u.hp <= 0) return;
    if ((u.type || u.type2) && ['sand', 'hail', 'snow'].indexOf(st.wx.code) >= 0) {
      var immune = st.wx.code === 'sand' ? ['Ground', 'Rock'] : ['Ice'];
      var extra = (st.wx.code === 'hail' && rpgWxHasType_(u, ['Flying'])) || (st.wx.code === 'snow' && rpgWxHasType_(u, ['Dragon']));
      if (!rpgWxHasType_(u, immune)) { var loss = Math.min(u.hp, Math.max(1, Math.round(u.maxhp * .08 * (extra ? 2 : 1)))); u.hp -= loss; ev.push({ t: 'wxhp', who: side, code: st.wx.code, n: loss, hp: u.hp }); }
    }
    if (st.wx.code === 'storm' && !rpgWxHasType_(u, ['Electric']) && rpgRand(st) < Math.min(1, .05 * RPG_FX.secPerTurn)) {
      rpgApplyOne(st, u, side, u, side, { k: 'status', code: 'para', rate: 100, time: 5, scopes: ['self'], scope: 'self' }, 0, ev);
    }
    if (u.hp <= 0) return;
    var l = (u.ab && u.ab.wxhp) || [], p = 0;
    l.forEach(function (e) { if (e.w.indexOf(st.wx.code) >= 0 || e.w.indexOf('*') >= 0) p += e.pct; });
    if (!p) return;
    var n = Math.max(1, Math.round(u.maxhp * Math.abs(p) * RPG_FX.secPerTurn / 100));
    if (p > 0) rpgHeal(u, side, n, ev);
    else { u.hp = Math.max(0, u.hp - n); ev.push({ t: 'wxhp', who: side, n: n, hp: u.hp }); }
  });
  if (st.wx.left < RPG_FX.PERM) { st.wx.left--; if (st.wx.left <= 0) rpgWxEnd_(st, 'time', ev); }
}

function rpgClamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function rpgRand(st) {
  st.rng = (st.rng + 0x6D2B79F5) | 0;
  var t = Math.imul(st.rng ^ (st.rng >>> 15), 1 | st.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function rpgRange(st, a, b) { return a + (b - a) * rpgRand(st); }
/* Chỉ số trận ở level lv từ chỉ số LƯU b và Grow của loài hiện tại.
   Grow V2: nếu Config GrowHp / GrowOff / GrowSpe > 0 thì nhóm đó tăng TỈ LỆ với chỉ số lưu:  chỉ số = lưu x (1 + Grow x g x (lv-1)).
   Nhóm trống / 0 vẫn dùng công thức cộng phẳng cũ (lưu + Grow x hệ số x (lv-1)); hệ số cũ: HP 10, ATK/DEF/SATK/SDEF 0.6, SPE 0.2.
   rpgGrowCfg_() do từng bên định nghĩa (máy chủ: Rpg.gs, trình duyệt: js_ui.html), trả {hp, off, spe} hoặc null. */
function rpgScaled(b, lv) {
  var L = lv - 1, g = (typeof rpgGrowCfg_ === 'function') ? rpgGrowCfg_() : null, gr = b.grow;
  function up(v, c, gk) { return (g && g[gk] > 0) ? v * (1 + gr * g[gk] * L) : v + gr * c * L; }
  var sa = b.satk != null ? b.satk : b.atk, sd = b.sdef != null ? b.sdef : b.def;
  return { hp: Math.round(up(b.hp, 10, 'hp')), atk: up(b.atk, 0.6, 'off'), def: up(b.def, 0.6, 'off'), satk: up(sa, 0.6, 'off'), sdef: up(sd, 0.6, 'off'), spe: up(b.spe, 0.2, 'spe'), crit: b.crit };
}
function rpgTypeMult(chart, a, d, d2) {
  var c = chart && chart[a], m = 1;
  if (!c) return 1;
  if (c[d] !== undefined) m *= c[d];
  if (d2 && c[d2] !== undefined) m *= c[d2];
  return m;
}

/* Hồi theo thời gian (dùng lười): cur rỗng/null = đầy. Trả {v, at}. unit = ms cho mỗi điểm hồi. */
function rpgRegen(cur, at, max, unit, now) {
  if (cur === null || cur === undefined || cur === '' || cur >= max) return { v: max, at: now };
  var g = Math.max(0, Math.floor((now - (at || now)) / unit)), v = Math.min(max, cur + g);
  return { v: v, at: v >= max ? now : (at || now) + g * unit };
}

/* PP: 2 chiêu dùng chung 1 mốc thời gian, mỗi lần hồi +1 PP cho mỗi chiêu chưa đầy */
function rpgRegenPP(cur, max, at, unit, now) {
  var out = [], g = Math.max(0, Math.floor((now - (at || now)) / unit)), full = true;
  for (var i = 0; i < max.length; i++) {
    var c = cur[i];
    if (c === null || c === undefined || c === '' || c >= max[i]) { out.push(max[i]); continue; }
    var v = Math.min(max[i], c + g); out.push(v); if (v < max[i]) full = false;
  }
  return { pp: out, at: full ? now : (at || now) + g * unit };
}

/* ---- Đọc cú pháp hiệu ứng (giống js_status.html) ---- */
function rpgLegacy(t) {
  var m;
  if ((m = t.match(/^(self|target):(atk|def|spe|acc)([+-]\d+)(?:@(\d+))?$/))) return m[2] + m[3] + '@' + m[1] + (m[4] ? '%' + m[4] : '');
  if ((m = t.match(/^([+-]\d+)(atk|def|spe|acc)$/))) return m[2] + m[1] + '@' + (parseInt(m[1], 10) > 0 ? 'self' : 'target');
  if ((m = t.match(/^(burn|poison|slow|paralysis|para|stun|freeze)@(\d+)$/))) return m[1] + '%' + m[2];
  if ((m = t.match(/^(burn|poison|slow|paralysis|para|stun|freeze)(\d+)$/))) return m[1] + '%' + m[2];
  return t;
}
function rpgParseFx(str) {
  var out = [];
  String(str || '').split(/[;,|]/).forEach(function (raw) {
    var tok = rpgLegacy(raw.trim().toLowerCase().replace(/\s+/g, '')); if (!tok) return;
    // stack[x]: cộng dồn hiệu ứng tối đa x lần (mặc định 5; armor: x = % máu tối đa giáp được cộng tới, mặc định 50). Dùng cho hurt/dame, burn/poison, flinch, armor: hurt20stack3 · burn%80stack5 · armor20-5stack50
    var stk = null, sm = tok.match(/stack(\d*\.?\d*)/); if (sm) { stk = sm[1] === '' ? -1 : parseFloat(sm[1]); tok = tok.replace(sm[0], ''); }
    // dame[x]by[burn/poison/...]: gây thêm x% sát thương nếu mục tiêu (mặc định) đang có một trong các trạng thái liệt kê
    var by = null, bm = tok.match(/^(dame|dmg|damage|dam)([+-]?\d+(?:\.\d+)?)?by([a-z\/]+)((?:[@%&#^~?].*)?)$/);
    if (bm) {
      by = []; bm[3].split('/').forEach(function (b) { b = RPG_ALIAS[b] || b; if (RPG_FX.turns[b] !== undefined && by.indexOf(b) < 0) by.push(b); });
      if (!by.length) return; tok = 'dame' + (bm[2] || '') + bm[4];
    }
    // <mã>by<điều kiện>: chỉ áp lên người nhận khi người đó đang có một trong các trạng thái / hệ liệt kê (a/b = HOẶC); by đặt ngay sau mã/số hoặc ở cuối: hp-10bysleep · flinch&5bypara · burn%80byhidden
    var cnd = null;
    if (!by) { var cm = tok.match(/^([a-z][^]*?)by([a-z]+(?:\/[a-z]+)*)((?:[@%&#^~?].*)?)$/); if (cm) { cnd = rpgByParse_(cm[2].split('/')); if (!cnd) return; tok = cm[1] + cm[3]; } }
    // reflect[x]-[y]-[P/S] (x giây, y %) và armor[x]-[y] (x % máu tối đa, y giây)
    var px = null, pm = tok.match(/^(reflect|armor)(\d*\.?\d*)(?:-(\d*\.?\d*))?(?:-([ps]))?((?:[@%&#^~?].*)?)$/);
    if (pm) { px = { a: pm[2] === '' ? null : parseFloat(pm[2]), b: (pm[3] === undefined || pm[3] === '') ? null : parseFloat(pm[3]), c: pm[4] || null }; tok = pm[1] + pm[5]; }
    // summon-N(Mxxx)[%tỉ_lệ][&giây]: N = số cấp thấp hơn người tung (>= 0), (Mxxx) = ID Minimon. Thiếu N / thiếu hoặc sai ID / N âm hoặc không phải số / có @ bị bỏ qua. Ở Phiêu lưu / Chiến thuật: giáp + sát thương cộng thêm (không tạo đơn vị).
    var smn = null, smid = null, spm = tok.match(/^summon((?:-[^(@%&#^~?]*)?)((?:\([^)]*\))?)((?:[@%&#^~?].*)?)$/);
    if (spm) {
      if (!/^-\d+$/.test(spm[1]) || !/^\(m\d+\)$/.test(spm[2]) || spm[3].indexOf('@') >= 0) return;
      smn = parseInt(spm[1].slice(1), 10); smid = spm[2].slice(1, -1).toUpperCase(); tok = 'summon' + spm[3];
    }
    var m = tok.match(/^([a-z]+)([+-]?\d+(?:\.\d+)?)?(p)?((?:[@%&#^~?][^@%&#^~?]*)*)$/); if (!m) return;
    var tcat = null, code0 = m[1];
    if (code0 === 'thornp' || code0 === 'thorns') { tcat = code0 === 'thornp' ? 'Physical' : 'Special'; code0 = 'thorn'; }
    var code = RPG_ALIAS[code0] || code0, num = m[2] === undefined ? null : parseFloat(m[2]), pts = !!m[3];
    var f = { k: '', code: code, n: num, pts: pts, scope: null, scopes: [], cat: null, types: [], rate: 100, time: null, cnd: cnd }, mm, re = /([@%&#^~?])([^@%&#^~?]*)/g;
    while ((mm = re.exec(m[4] || ''))) {
      if (mm[1] === '@') { var sc = RPG_SCOPES[mm[2]] || null; f.scope = sc; if (sc && f.scopes.indexOf(sc) < 0) f.scopes.push(sc); }
      else if (mm[1] === '^') { if (/^p/.test(mm[2])) f.cat = (f.cat === null || f.cat === 'Physical') ? 'Physical' : null; else if (/^s/.test(mm[2])) f.cat = (f.cat === null || f.cat === 'Special') ? 'Special' : null; }
      else if (mm[1] === '~') { if (mm[2] && f.types.indexOf(mm[2]) < 0) f.types.push(mm[2]); }
      else if (mm[1] === '%') f.rate = rpgClamp(parseFloat(mm[2]) || 0, 0, 100);
      else if (mm[1] === '&') f.time = Math.max(0, parseFloat(mm[2]) || 0);
      else if (mm[1] === '?') f.wxc = rpgWxCondParse(mm[2]);      // ?sun ?rain/storm ?!rain ?any ?none
      else if (mm[1] === '#') f.order = (mm[2] === 'after') ? 'after' : 'before';
    }
    if (code === 'fix') { f.k = 'fix'; f.n = Math.max(1, Math.round(f.n === null ? RPG_DEFN.fix : Math.abs(f.n))); }      // fix[x]: sát thương cố định tuyệt đối
    else if (code === 'summon') { if (smn === null || smid === null) return; f.k = 'summon'; f.n = null; f.sn = smn; f.sid = smid; }
    else if (RPG_FX.turns[code] !== undefined) {
      f.k = 'status';
      if (code === 'thorn') f.tc = tcat;
      else if (code === 'reflect') { var rx = px || {}; f.n = rpgClamp(rx.b == null ? RPG_DEFN.reflect : rx.b, 0, 1000); if (f.time === null) f.time = rx.a == null ? 5 : Math.max(0, rx.a); f.rc = rx.c === 'p' ? 'Physical' : rx.c === 's' ? 'Special' : null; }
      else if (code === 'armor') { var ax = px || {}; f.n = rpgClamp(ax.a == null ? RPG_DEFN.armor : ax.a, 1, 1000); if (f.time === null) f.time = ax.b == null ? 5 : Math.max(0, ax.b); }
      else if (f.time === null && f.n !== null && !f.pts && (code === 'recharge' || code === 'flinch' || code === 'blind' || code === 'fear')) { f.time = Math.max(0, f.n); f.n = null; }
      else if (code === 'taunt' && f.n !== null && !f.pts) { f.mult = rpgClamp(f.n, 1, 3); f.n = null; }
    }
    else if (RPG_STG.indexOf(code) >= 0) { f.k = 'stat'; if (f.n === null) f.n = 1; }
    else if (code === 'heal' || code === 'drain' || code === 'recoil' || code === 'movecrit' || code === 'hp') {
      f.k = code; if (f.n === null) f.n = RPG_DEFN[code] || 0;
      if (code === 'hp' && m[2] && !/^[+-]/.test(m[2])) f.n = Math.abs(f.n);
    } else if (code === 'push') { f.k = 'push'; f.n = rpgClamp(Math.round(f.n === null ? 1 : Math.abs(f.n)), 1, 10); }       // push[x]: lùi x ô (Chiến thuật) / chậm lượt x vòng (Phiêu lưu) / x * hệ số * độ rộng (Đấu trường)
    else if (code === 're') { f.k = 're'; f.n = rpgClamp(Math.round(f.n === null ? 1 : f.n), 1, 10); }       // re[x]: tấn công thêm x lần, xác suất lần i = %rate - 10*(i-1)
    else if (code === 'ko' || code === 'hpo') { f.k = code; f.n = rpgClamp(f.n === null ? RPG_DEFN[code] : Math.abs(f.n), 0, 100); }   // ko[x]: x% diệt ngay | hpo[x]: mất thêm x% máu hiện tại
    else if (code === 'clear' || code === 'clean') f.k = code;                  // clear: xóa mọi hiệu ứng | clean: chỉ xóa trạng thái, giữ tăng/giảm chỉ số
    else if (code === 'weather') { f.wx = String(f.types[0] || '').toLowerCase(); f.types = []; if (!f.wx) return; f.k = 'weather'; }      // weather~sun&30: đặt thời tiết (1 thời tiết một lúc)
    else if (code === 'wxclear') f.k = 'wxclear';      // xóa sạch thời tiết
    else if (code === 'pow' || code === 'power') { if (f.n === null || f.n === 0) return; f.k = 'mpow'; }      // pow+50?sun: sức mạnh chiêu +50%
    else if (code === 'sure' || code === 'nomiss') f.k = 'msure';      // sure?rain: không bao giờ trượt
    else if (code === 'mtype') { var mt0 = String(f.types[0] || ''); if (!mt0) return; f.mt = mt0.charAt(0).toUpperCase() + mt0.slice(1); f.types = []; f.k = 'mtype'; }      // mtype~fire?sun: đổi hệ chiêu
    else if (code === 'move') { f.k = 'move'; f.n = rpgClamp(f.n === null ? 1 : f.n, -10, 10); if (!f.n) return; }       // move[x]: tiến x ô về phía mục tiêu (x<0 lùi); chỉ Đấu trường và Chiến thuật có vị trí, Phiêu lưu bỏ qua
    else if (code === 'size') { if (f.n === null || !isFinite(f.n)) return; f.k = 'size'; }      // size+50 · size-30 · size0 (reset); thiếu số = bỏ qua. Không chạy ở TD (st.noSize)
    else if (code === 'dame' && by) { f.k = 'dby'; f.by = by; f.n = f.n === null ? 10 : Math.abs(f.n); if (!f.n) return; }
    else if (code === 'dame' || code === 'hurt') { if (f.n === null || f.n === 0) return; f.k = 'dmod'; }
    else return;
    if (stk !== null && (f.k === 'dmod' || (f.k === 'status' && (code === 'burn' || code === 'poison' || code === 'flinch' || code === 'armor')))) f.stack = code === 'armor' ? rpgClamp(stk > 0 ? stk : 50, 1, 1000) : rpgClamp(Math.round(stk > 0 ? stk : 5), 1, 99);
    if (!f.scope) f.scope = (f.k === 'status' && RPG_DEFSCOPE[f.code]) || RPG_DEFSCOPE[f.k] || 'target';
    if (!f.scopes.length) f.scopes = [f.scope];
    out.push(f);
  });
  // chiêu có điều kiện byhidden (vd Lightstar): xuyên qua trạng thái hidden, mọi hiệu ứng của chiêu đều chạm được mục tiêu đang ẩn
  if (out.some(function (f) { return f.cnd && f.cnd.st.indexOf('hidden') >= 0; })) out.forEach(function (f) { f.pierce = true; });
  return out;
}
/* danh sách sau 'by': tên trạng thái -> st, còn lại coi là tên hệ -> ty */
function rpgByParse_(names) {
  var st = [], ty = [];
  names.forEach(function (b) { b = RPG_ALIAS[b] || b; if (RPG_FX.turns[b] !== undefined) { if (st.indexOf(b) < 0) st.push(b); } else if (ty.indexOf(b) < 0) ty.push(b); });
  return (st.length || ty.length) ? { st: st, ty: ty } : null;
}
function rpgCondOk_(c, u) {
  if (!c) return true;
  if (c.st.some(function (s) { return u.s[s] > 0; })) return true;
  var t1 = String(u.type || '').toLowerCase(), t2 = String(u.type2 || '').toLowerCase();
  return c.ty.some(function (x) { return x === t1 || x === t2; });
}

/* ---- Chỉ số ---- */
/* Bậc kiểu Pokémon: n >= 0: (2+n)/2 ; n < 0: 2/(2+|n|). Dùng cho atk/def/satk/sdef/spe (acc/eva/crit có bảng riêng bên dưới) */
function rpgStgMult(u, k) { var n = rpgStgN(u, k); return n >= 0 ? (2 + n) / 2 : 2 / (2 + Math.abs(n)); }
/* Độ trúng: bậc hiệu dụng s = bậc acc người đánh - bậc eva mục tiêu (kẹp +-6); s >= 0: (3+s)/3 ; s < 0: 3/(3+|s|) */
function rpgAccMul(a, d) { var s = rpgClamp(rpgStgN(a, 'acc') - rpgStgN(d, 'eva'), -RPG_FX.stageMax, RPG_FX.stageMax); return s >= 0 ? (3 + s) / 3 : 3 / (3 + Math.abs(s)); }
/* % trúng = (Accuracy chiêu + điểm p acc người đánh - điểm p eva mục tiêu + accOut/accIn ability) x hệ số bậc x hệ số tê liệt, kẹp 0..100 */
function rpgHitPct(a, d, acc, type) {
  var w = rpgWxAct_(RPG_CURST);
  if (w && (w.code === 'rain' || w.code === 'storm') && String(type || '').toLowerCase() === 'electric') return 100;
  if (d.s.fear > 0) return 100;
  var abM = (1 + ((a.ab && a.ab.accOut) || 0) / 100) * (1 + ((d.ab && d.ab.accIn) || 0) / 100);
  var stM = 1;
  if (d.s.slow > 0) stM *= 1.1;
  if (d.s.para > 0) stM *= 1.3;
  if (d.s.blind > 0) stM *= 1.3;
  if (d.s.sleep > 0) stM *= 1.5;
  if (d.s.freeze > 0) stM *= 1.5;
  var base = acc + a.stg.acc.p - d.stg.eva.p;
  return rpgClamp(base * rpgAccMul(a, d) * abM * (a.s.para > 0 ? RPG_FX.paraAccMul : 1) * stM + rpgSzHitBonus(d), 0, 100);
}
/* % chí mạng thống nhất (TASK #44):
   CritRate = Clamp((5 + CritStage*10 + MoveCrit) * IVMultiplier * AbilityMultiplier * ItemMultiplier * OtherMultiplier, 0, 100)
   Lưu ý TASK Ability: AbilityMultiplier tạm thời = 1.0; IVMultiplier/ItemMultiplier/OtherMultiplier mặc định = 1.0 (chưa tích hợp nguồn dữ liệu riêng). */
function rpgCritRate(critStageN, moveCrit, opts) {
  var o = opts || {};
  var stg = rpgClamp(Number(critStageN) || 0, -6, 6) * 10;
  var mv = Number(moveCrit) || 0;
  var ivM = o.ivMul != null ? Number(o.ivMul) : 1.0;
  var abM = 1.0; // TASK Ability: tích hợp AbilityMultiplier tại đây
  var itM = o.itemMul != null ? Number(o.itemMul) : 1.0;
  var otM = o.otherMul != null ? Number(o.otherMul) : 1.0;
  return rpgClamp((5 + stg + mv) * ivM * abM * itM * otM, 0, 100);
}
function rpgCritDmgMult(opts) {
  var o = opts || {};
  var abB = 0; // TASK Ability: tích hợp AbilityBonus tại đây
  var mvB = Number(o.moveBonus) || 0;
  var blk = Number(o.critBlock) || 0; // CritBlock giảm phần cộng thêm, không tự động hủy Crit
  return 1 + 0.5 + abB + mvB - blk;
}
function rpgCritPct(a, critB, opts) { return rpgCritRate(rpgStgN(a, 'crit'), critB, opts); }
function rpgEff(u, k) {
  if (k === 'spe' && u.pushT > 0) return 0;          // bị push: coi như tốc độ 0 (đi sau) trong x vòng
  var v = (u[k] + u.stg[k].p) * (k === 'crit' ? 1 : rpgStgMult(u, k));   // atk/def chỉ cho Physical, satk/sdef chỉ cho Special
  if (k === 'atk' && u.s.burn > 0) v *= RPG_FX.burnAtkMul;   // Burn giảm 50% ATK (sau hệ số bậc)
  if (k === 'spe' && u.s.slow > 0) v *= RPG_FX.slowMul;
  return Math.max(k === 'crit' ? 0 : 1, v);
}
function rpgNewStg() { return { atk: { n: 0, p: 0, t: 0 }, def: { n: 0, p: 0, t: 0 }, satk: { n: 0, p: 0, t: 0 }, sdef: { n: 0, p: 0, t: 0 }, spe: { n: 0, p: 0, t: 0 }, acc: { n: 0, p: 0, t: 0 }, eva: { n: 0, p: 0, t: 0 }, crit: { n: 0, p: 0, t: 0 } }; }
function rpgView(u) { return { sid: u.sid, ten: u.ten, lv: u.lv, type: u.type, type2: u.type2, hp: u.hp, maxhp: u.maxhp }; }

/* Tạo 1 đơn vị. ids = [move1, move2]; pps = [pp1, pp2] hiện có (null = đầy). */
/* Thưởng khi hạ 1 kẻ địch (cùng công thức với killReward_ phía máy chủ; cấu hình ở D.cfg.kill do máy chủ gửi). */
function rpgKillReward_(D, lv, sid, boss) {
  var K = D.cfg.kill;
  if (!K) return { xp: 0, gold: D.cfg.goldBase + D.cfg.goldStep * Math.max(1, lv) };
  var L = Math.max(1, Math.floor(lv) || 1), mon = D.mons[sid] || {}, r = K.rar[String(mon.doHiem || 'common').toLowerCase()], m = (r === undefined ? 1 : r) * (boss ? K.boss : 1);
  return { xp: Math.round(K.kxp * Math.pow(1 + K.kxpG / 100, Math.max(0, L - K.start)) * m), gold: Math.round((K.kgold + K.kgoldLv * L) * m) };
}
function rpgMakeUnit(sp, lv, s, ids, pps, D) {
  var mv = [{ id: 'TACKLE', slot: -1, pp: -1, max: -1 }];
  for (var i = 0; i < ids.length; i++) {
    var m = D.moves[ids[i]]; if (!m) continue;
    var mx = m.pp > 0 ? m.pp : 20, cur = (pps && pps[i] !== null && pps[i] !== undefined && pps[i] !== '') ? Math.min(pps[i], mx) : mx;
    mv.push({ id: ids[i], slot: i, pp: cur, max: mx });
  }
  return { sid: sp.id, ten: sp.ten, lv: lv, type: sp.he, type2: sp.he2 || '', hp: s.hp, maxhp: s.hp, atk: s.atk, def: s.def, spe: s.spe, crit: s.crit,
    satk: s.satk, sdef: s.sdef,
    mv: mv, stg: rpgNewStg(), s: {}, mods: [], sleepRolls: 0, rolls: {}, protN: 0, charge: null, late: {} };
}
/* inst: { sid, lv, stats:{hp,atk,def,spe,crit}, curHp, move1, move2, pps:[a,b] } */
function rpgNew(D, inst, seed) {
  RPG_CURD = D; RPG_SUMD = null;
  var sp = D.mons[inst.sid], me = rpgMakeUnit(sp, inst.lv, inst.stats, [inst.move1, inst.move2], inst.pps, D);
  me.hp = rpgClamp(Math.round(inst.curHp), 1, me.maxhp);
  var st = { dm: D.cfg.dmgMul > 0 ? D.cfg.dmgMul : 1, hm: D.cfg.healMul > 0 ? D.cfg.healMul : 1, rng: seed | 0, floor: 1, gold: 0, n: 0, over: false, reason: '', phase: 'fight', endInfo: null, baseLv: inst.lv + (D.cfg.foeLvOffset === undefined ? -2 : D.cfg.foeLvOffset), me: me, foe: null };
  /* Mượn ngẫu nhiên 1 chiêu cùng hệ (không trùng 2 chiêu đang có, không phải Tackle), PP 5. Không có chiêu cùng hệ thì mượn chiêu hệ Normal. */
  var okMv = function (id) { var m = D.moves[id]; return m && id !== 'MV000' && String(m.ten).toLowerCase() !== 'tackle' && id !== inst.move1 && id !== inst.move2; };
  var cand = Object.keys(D.moves).sort().filter(function (id) { var m = D.moves[id]; return okMv(id) && (m.he === sp.he || (sp.he2 && m.he === sp.he2)); });
  if (!cand.length) cand = Object.keys(D.moves).sort().filter(function (id) { return okMv(id) && D.moves[id].he === 'Normal'; });   // không có chiêu cùng hệ: mượn chiêu hệ Normal
  if (cand.length) me.mv.push({ id: cand[Math.floor(rpgRand(st) * cand.length)], slot: -2, pp: 5, max: 5, borrowed: true });
  rpgSpawn(st, D);        // st.foe chỉ là chỗ giữ (giao diện làm mờ khi phase = 'door'); đối thủ thật được chọn khi qua cửa
  rpgDoors_(st, D);
  return st;
}
/* Mỗi tầng có 2 cánh cửa, mỗi cửa lộ ~cfg.doorMons (4) loài; qua cửa nào thì gặp NGẪU NHIÊN 1 trong số đó.
   Có cfg.treasurePct % cơ hội cửa là kho báu (không đánh): cfg.treasureGold xu + cfg.treasureXp XP, nhân (số tầng đã vượt + 1). */
function rpgPoolIds_(st, D) {
  var maxTier = Math.min(4, Math.max(1, Math.floor(Number(st && st.floor) || 1)));
  var allowed = { common: 1, rare: 2, ultra: 3, legend: 4, legendary: 4 };
  return (D.ids || []).filter(function (id) {
    var mon = D.mons && D.mons[id], rarity = String(mon && mon.doHiem || '').trim().toLowerCase();
    return !!mon && (allowed[rarity] || 99) <= maxTier;
  });
}
function rpgDoors_(st, D) {
  var available = rpgPoolIds_(st, D);
  if (!available.length) throw new Error('Không có Minimon phù hợp pool RPG ở lượt ' + st.floor + '. Kiểm tra cột Độ hiếm.');
  var n = Math.max(1, Math.min(available.length, Math.round(D.cfg.doorMons > 0 ? D.cfg.doorMons : 4))), doors = [];
  for (var d = 0; d < 2; d++) {
    var pool = available.slice(), arr = [];
    for (var k = 0; k < n; k++) {
      if (!pool.length) pool = available.slice();
      arr.push(pool.splice(Math.floor(rpgRand(st) * pool.length), 1)[0]);
    }
    doors.push(arr);
  }
  st.doors = doors; st.phase = 'door';
  return { t: 'doors', doors: doors, floor: st.floor, lv: Math.max(1, Math.round(st.baseLv + st.floor)) };
}
function rpgSpawn(st, D, forceId) {
  var available = rpgPoolIds_(st, D);
  if (!available.length) throw new Error('Không có Minimon phù hợp pool RPG ở lượt ' + st.floor + '.');
  var id = forceId || available[Math.floor(rpgRand(st) * available.length)], sp = D.mons[id], lv = Math.max(1, Math.round(st.baseLv + st.floor));
  var s = rpgScaled({ hp: sp.hp_base, atk: sp.atk_base, def: sp.def_base, satk: sp.satk_base, sdef: sp.sdef_base, spe: sp.spe_base, crit: sp.crit_base, grow: sp.grow }, lv);
  st.foe = rpgMakeUnit(sp, lv, s, [sp.move1, sp.move2], null, D);
  return { t: 'newfoe', foe: rpgView(st.foe) };
}
function rpgSig(st) { return [st.n, st.floor, st.gold, st.me.hp, st.foe.hp, st.over ? 1 : 0, st.phase].join('|'); }

/** Đòn thường (mv[0]): lấy power/hệ/loại/chính xác từ dòng MV000 của sheet Move; thiếu dòng hoặc power <= 0 thì dùng RPG_TACKLE mặc định (40). */
function rpgTackle_(D) {
  var t = D && D.moves && D.moves.MV000;
  if (!t || !(t.power > 0)) return RPG_TACKLE;
  return { id: 'TACKLE', ten: t.ten || 'Tackle', he: t.he || 'Normal', power: t.power * 2, accuracy: t.accuracy > 0 ? t.accuracy : 100, effect: '', priority: 0, pp: -1, target: 'single', category: t.category === 'Special' ? 'Special' : 'Physical' };
}
function rpgMoveOf(u, i, D) {
  if (i <= 0 || u.s.silent > 0) return rpgTackle_(D);
  var slot = u.mv[i]; return (slot && D.moves[slot.id]) || rpgTackle_(D);
}
/* Lý do không dùng được chiêu i (rỗng = dùng được), để UI khóa nút */
function rpgBlock(st, i, D) {
  var slot = st.me.mv[i];
  if (!slot) return 'none';
  if (st.phase !== 'fight') return 'phase';
  if (st.me.charge) return i === st.me.charge.mi ? '' : 'charge';
  if (i > 0 && st.me.s.silent > 0) return 'silent';
  if (i > 0 && slot.pp <= 0) return 'pp';
  if (i > 0 && st.foe && st.foe.s.taunt > 0 && !rpgTauntImmune(st.me)) { var DD = D || RPG_CURD; if (DD && DD.moves && !rpgIsDamageMove_(DD.moves[slot.id])) return 'taunt'; }      // bị khiêu khích: chỉ dùng chiêu gây sát thương
  return '';
}

/* Dame/Hurt: nhân sát thương gây ra của a và gánh chịu của d, lọc theo loại đòn (^P ^S) và hệ (~) */
function rpgModOk(x, t, c) { return (!x.cat || x.cat === c) && (!x.types.length || x.types.indexOf(t) >= 0); }
function rpgModMul(a, d, type, cat) {
  var t = String(type || '').toLowerCase(), c = cat === 'Special' ? 'Special' : 'Physical', m = 1;
  (a.mods || []).forEach(function (x) { if (x.code === 'dame' && rpgModOk(x, t, c)) m *= Math.max(0, 1 + x.n / 100); });
  (d.mods || []).forEach(function (x) { if (x.code === 'hurt' && rpgModOk(x, t, c)) m *= Math.max(0, 1 + x.n / 100); });
  return m;
}
function rpgAddMod(u, f, turns) {
  var sig = f.code + f.n + '|' + (f.cat || '') + '|' + f.types.join(','); u.mods = u.mods || [];
  var e = u.mods.filter(function (x) { return x.sig === sig; })[0];
  if (e) { e.t = (e.t >= RPG_FX.PERM) ? e.t : (turns >= RPG_FX.PERM ? turns : Math.max(e.t, turns)); if (f.stack) { e.c = Math.min(f.stack, (e.c || 1) + 1); e.n = f.n * e.c; } }      // stack: n = giá trị gốc x số tầng (hiển thị và tính toán dùng thẳng n)
  else { u.mods.push({ sig: sig, code: f.code, n: f.n, c: 1, cat: f.cat, types: f.types.slice(), t: turns }); if (u.mods.length > 8) u.mods.shift(); }
}
/* dame[x]by[...]: nhân (1 + tổng x%/100) nếu bên được kiểm tra (mặc định mục tiêu, @self = người tung) đang có trạng thái. Trả về tổng % cộng thêm. */
function rpgDbyPct_(st, fx, a, d) {
  var pct = 0;
  (fx || []).forEach(function (f) {
    if (f.k !== 'dby') return;
    var u = f.scopes.indexOf('self') >= 0 && f.scopes.indexOf('target') < 0 ? a : d;
    if (!f.by.some(function (c) { return u.s[c] > 0; })) return;
    if (f.rate < 100 && rpgRand(st) * 100 >= f.rate) return;
    pct += f.n;
  });
  return pct;
}
/* ---- Ability: sửa sát thương (dmgout/dmgin/critdmg/stab/critblock). u.ab.mods = [{k,v,ty:[hệ],c:[{f,op,n}]}] (cú pháp: Ability.gs) ---- */
function rpgAbCmp_(x, op, n) { return op === '<' ? x < n : op === '>' ? x > n : op === '<=' ? x <= n : op === '>=' ? x >= n : x === n; }
function rpgAbCond_(u, c, ctx) {
  if (c.f === 'hp') return rpgAbCmp_(u.hp / Math.max(1, u.maxhp || u.hp) * 100, c.op, c.n);
  if (c.f === 'super') return ctx.mult > 1;
  if (c.f === 'resisted') return ctx.mult > 0 && ctx.mult < 1;
  if (c.f === 'pow') return rpgAbCmp_(ctx.power, c.op, c.n);
  if (c.f === 'tag') return (ctx.tags || []).indexOf(c.v) >= 0;
  if (c.f === 'wx') return rpgWxCondOk(RPG_CURST, c.w);
  if (c.f === 'status') return RPG_DEBUFF.some(function (k) { return u.s && u.s[k] > 0; });
  return false;
}
function rpgAbMods_(a, d, ctx) {
  var o = { mul: 1, critAdd: 0, stabAdd: 0, critBlock: false };
  if (a === d) return o;
  var t = String(ctx.type || '').toLowerCase();
  [[a, 'dmgout'], [d, 'dmgin']].forEach(function (q) {
    var u = q[0], mods = u && u.ab && u.ab.mods; if (!mods) return;
    mods.forEach(function (m) {
      if (m.k === 'critblock') { if (q[1] === 'dmgin') o.critBlock = true; return; }
      if (q[1] === 'dmgin' && m.k !== 'dmgin') return;
      if (q[1] === 'dmgout' && m.k === 'dmgin') return;
      if (m.ty && m.ty.length && m.ty.indexOf(t) < 0) return;
      for (var i = 0; i < (m.c || []).length; i++) if (!rpgAbCond_(u, m.c[i], ctx)) return;
      if (m.k === 'dmgout' || m.k === 'dmgin') o.mul *= Math.max(0, 1 + m.v / 100);
      else if (m.k === 'critdmg') o.critAdd += m.v;
      else if (m.k === 'stab') o.stabAdd += m.v;
    });
  });
  return o;
}
/* ---- Ability: TRIGGER (u.ab.trig = [{on:'contact'|'hit'|'deal'|'ko', rate, c:[điều kiện], fx:'chuỗi hiệu ứng'}]) ---- */
function rpgAbList_(o) { return o ? (Array.isArray(o) ? o : [o]) : []; }
function rpgAbTrig_(st, kind, own, ownId, oth, othId, ctx, ev) {
  var tr = own && own.ab && own.ab.trig; if (!tr || !tr.length) return;
  for (var i = 0; i < tr.length; i++) {
    var t = tr[i]; if (t.on !== kind) continue;
    var ok = true; for (var j = 0; j < (t.c || []).length; j++) if (!rpgAbCond_(own, t.c[j], ctx)) { ok = false; break; }
    if (!ok) continue;
    if (t.rate < 100 && rpgRand(st) * 100 >= t.rate) continue;
    ev.push({ t: 'abil', who: ownId, id: own.ab.id });
    rpgParseFx(t.fx).forEach(function (f) {
      if (['status', 'stat', 'dmod', 'heal', 'clear', 'clean', 'hp', 'push', 'weather', 'wxclear'].indexOf(f.k) < 0) return;      // không cho sát thương trực tiếp: tránh vòng lặp trigger
      if (f.wxc && !rpgWxCondOk(st, f.wxc)) return;
      if (f.k === 'weather' || f.k === 'wxclear') { rpgApplyOne(st, own, ownId, own, ownId, f, 0, ev); return; }
      var toO = false, toT = false;
      f.scopes.forEach(function (sc) { if (sc === 'self' || sc === 'ali') toO = true; else if (sc === 'target') toT = true; else if (sc === 'all') { toO = true; toT = true; } });
      if (toO) rpgApplyOne(st, own, ownId, own, ownId, f, 0, ev);
      if (toT) rpgAbList_(oth).forEach(function (o) { rpgApplyOne(st, own, ownId, o, typeof othId === 'function' ? othId(o) : othId, f, 0, ev); });
    });
  }
}
/* Sau khi a gây n sát thương lên d bằng chiêu mv (tackle = đòn thường): ON_HIT/ON_CONTACT của d, ON_DEAL/ON_KO của a. Tiếp xúc = Range <= 100 (hoặc đòn thường). */
function rpgAbHit_(st, a, aid, d, did, n, r, mv, tackle, ev) {
  if (!st || !(n > 0) || a === d) return;
  var ctx = { mult: r ? r.mult : 1, power: mv ? mv.power : 0, tags: mv ? mv.tags : null };
  var contact = !!tackle || !mv || mv.range === undefined || mv.range === null || mv.range <= 10;      // tiếp xúc: tầm chiêu <= 10 (tương đương Range cũ <= 100 trước khi chuyển sang tầm cơ bản + tầm chiêu)
  rpgAbTrig_(st, 'hit', d, did, a, aid, ctx, ev);
  if (contact) rpgAbTrig_(st, 'contact', d, did, a, aid, ctx, ev);
  rpgAbTrig_(st, 'deal', a, aid, d, did, ctx, ev);
  if (d.hp <= 0) rpgAbTrig_(st, 'ko', a, aid, d, did, ctx, ev);
}
/* Ability absorb:hệ+N của người nhận: trả % hồi máu (0 nếu không có / không khớp hệ chiêu) */
function rpgAbAbsorb_(d, type) {
  var l = d && d.ab && d.ab.absorb; if (!l || !l.length || !type) return 0;
  var t = String(type).toLowerCase(), p = 0;
  l.forEach(function (x) { if (x.ty.indexOf(t) >= 0) p += x.pct; });
  return p;
}
/* hồi máu cho người hấp thụ (gọi sau khi chiêu bị hấp thụ: sát thương = 0) */
function rpgAbAbsorbHeal_(d, did, r, ev) {
  if (!r || !(r.ab > 0) || d.hp <= 0) return;
  ev.push({ t: 'abil', who: did, id: d.ab && d.ab.id });
  rpgHeal(d, did, d.maxhp * r.ab / 100, ev);
}
/* Base Damage dùng chung DamageCore; hệ số đặc thù của mode áp ở lớp ngoài. */
function rpgBaseDamage_(level, power, attack, defense, D) {
  var cfg = (D && D.cfg) || {};
  var result = damageCoreCalculateBaseDamage({ level: level, power: power, attack: attack, defense: defense,
    formulaConfig: { divisor: cfg.damageFormulaDivisor, levelCoefficient: cfg.damageLevelCoefficient } });
  if (result.status !== 'OK') throw new Error('DamageCore Base Damage invalid: ' + JSON.stringify(result.errors || []));
  return result.baseDamage;
}
function rpgCalc(st, D, a, d, power, type, isTackle, critB, cat, fx, tags) {
  var sp_ = cat === 'Special';
  var mult = rpgTypeMult(D.chart, type, d.type, d.type2);
  var absP = (a !== d) ? rpgAbAbsorb_(d, type) : 0; if (absP > 0) mult = 0;      // Ability hấp thụ hệ: không nhận sát thương
  var crit = rpgRand(st) * 100 < rpgCritPct(a, critB);
  var base = rpgBaseDamage_(a.lv, power, rpgEff(a, sp_ ? 'satk' : 'atk'), rpgEff(d, sp_ ? 'sdef' : 'def'), D);
  var mm = rpgModMul(a, d, type, cat) * rpgWxMul(st, a, d, type, cat); if (mm === 0) mult = 0;
  var ab = rpgAbMods_(a, d, { type: type, power: power, mult: mult, cat: cat, tags: tags });   // TASK Ability: không thực thi critBlock/critdmg cũ trong luồng Crit mới
  var hd = (a.hd && a.hd.type === type) ? 1 + a.hd.pct / 100 : 1;      // vật phẩm cầm tăng sát thương chiêu cùng hệ
  var stab = (type && (a.type === type || a.type2 === type)) ? 1 + (((D.cfg && D.cfg.stab != null) ? D.cfg.stab : 20) + ab.stabAdd) / 100 : 1;   // STAB: chiêu cùng hệ với Minimon (Config StabPct, mặc định +20%)
  var dby = rpgDbyPct_(st, fx, a, d);
  var dmg = base * mult * (crit ? rpgCritDmgMult() : 1) * rpgRange(st, 0.85, 1) * (st.dm || 1) * mm * hd * stab * (1 + dby / 100) * ab.mul;
  return { dmg: Math.max(mult === 0 ? 0 : 1, Math.round(dmg)), mult: mult, crit: crit, dby: dby, ab: absP };
}
function rpgApplyStat(u, stat, n, pts, turns) {
  var s = u.stg[stat];
  if (pts) s.p += n; else s.n = rpgClamp(s.n + n, -RPG_FX.stageMax, RPG_FX.stageMax);
  s.t = (s.t >= RPG_FX.PERM) ? s.t : (turns >= RPG_FX.PERM ? turns : Math.max(s.t || 0, turns));
}
/* Thời gian hiệu lực ở Phiêu lưu: hidden/shield luôn 1 lượt; &0 = hết lượt chơi; trạng thái có thời gian riêng (RPG_TIMED, gồm taunt) đổi &giây ra số vòng, không ghi thì dùng mặc định; còn lại (&giây bị bỏ qua) = hết trận với Minimon đó */
function rpgTurns(f) {
  if (f.k === 'status' && (f.code === 'hidden' || f.code === 'shield')) return 1;
  // Khựng / Choáng / Câm / Khiêu khích / Sợ / Trói: &N = N lượt, có trần
  var mx = f.k === 'status' && { flinch: 2, confuse: 4, silent: 4, taunt: 5, fear: 2, blind: 4 }[f.code];
  if (mx) return f.time === 0 ? (f.code === 'flinch' ? mx : RPG_FX.PERM) : (f.time > 0 ? Math.min(mx, Math.max(1, Math.ceil(f.time))) : RPG_FX.turns[f.code]);
  if (f.k === 'status' && RPG_TIMED[f.code]) return f.time === 0 ? RPG_FX.PERM : (f.time > 0 ? Math.max(1, Math.floor(f.time / RPG_FX.secPerTurn)) : RPG_FX.turns[f.code]);
  // Tê liệt / Làm chậm / Đóng băng / Ngủ: đếm lượt ở mọi chế độ theo lượt (&N = N lượt)
  if (f.k === 'status' && (f.code === 'para' || f.code === 'slow' || f.code === 'freeze' || f.code === 'sleep')) return f.time === 0 ? RPG_FX.PERM : (f.time > 0 ? Math.max(1, Math.ceil(f.time)) : RPG_FX.turns[f.code]);
  return f.time === 0 ? RPG_FX.PERM : RPG_FX.FIGHT;
}
/* Sang tầng sau: xóa mọi hiệu ứng, chỉ giữ cái &0 (PERM) */
function rpgKeepPerm_(u) {
  var s = {}; Object.keys(u.s).forEach(function (c) { if (u.s[c] >= RPG_FX.PERM) s[c] = u.s[c]; }); u.s = s;
  RPG_STG.forEach(function (k) { var g = u.stg[k]; if (!(g.t >= RPG_FX.PERM)) { g.n = 0; g.p = 0; g.t = 0; } });
  u.mods = (u.mods || []).filter(function (x) { return x.t >= RPG_FX.PERM; });
  u.sleepRolls = 0; u.rolls = {}; u.protN = 0; u.charge = null; u.late = {}; u.pushT = 0; u.pushLate = 0; if (!(u.s.armor > 0)) { u.armorHp = 0; delete u.sm; }
}
function rpgCancelCharge_(a, side, ev) {
  if (a.charge) { a.charge = null; delete a.s.hidden; ev.push({ t: 'cure', who: side, code: 'hidden' }); }
}
function rpgHeal(u, side, amt, ev) {
  amt = Math.round(Math.min(amt, u.maxhp - u.hp)); if (amt <= 0) return;
  u.hp += amt; ev.push({ t: 'heal', who: side, n: amt, hp: u.hp });
}
/* Miễn nhiễm trạng thái theo hệ: Lửa không bị Bỏng, Độc không bị Nhiễm độc, Điện không bị Tê liệt, Tâm linh không bị Rối loạn, Nước không bị Chậm */
var RPG_IMMUNE = { burn: 'Fire', poison: 'Poison Steel', para: 'Electric', confuse: 'Psychic', slow: 'Water', blind: 'Flying', fear: 'Ghost', freeze: 'Ice' };      // nhiều hệ: cách nhau bằng dấu cách
function rpgImmuneType_(code, u) { return String(RPG_IMMUNE[code] || '').split(' ').filter(function (x) { return x && (u.type === x || u.type2 === x); })[0] || ''; }
// Taunt gắn lên người khiêu khích: hệ Dark (hoặc immune:taunt) là không bị ép, không phải không gắn được
function rpgTauntImmune(u) { return !!(u && ((u.ab && u.ab.immune && u.ab.immune.indexOf('taunt') >= 0) || u.type === 'Dark' || u.type2 === 'Dark')); }
function rpgImmune(code, u) { if (code === 'taunt') return false; if (u.ab && u.ab.immune && u.ab.immune.indexOf(code) >= 0) return true; return !!rpgImmuneType_(code, u); }
function rpgAbAcc(a, d) { return ((a.ab && a.ab.accOut) || 0) + ((d.ab && d.ab.accIn) || 0); }
function rpgAbMul(u, k) { return 1 + ((u.ab && u.ab[k]) || 0) / 100; }
/* ---- Summon (Phiêu lưu / Chiến thuật): KHÔNG tạo đơn vị. Giáp = HP(Minimon M-ID ở cấp max(1, cấp người tung - N)) x SummonStatRate (dùng đúng hệ giáp armor: s.armor = số lượt, armorHp, rpgAbsorb_)
   + sát thương cộng thêm = sát thương(Minimon đó, mạnh nhất trong Tackle / chiêu 1 / chiêu 2) x SummonStatRate, cộng RIÊNG cho từng đòn trúng (từng mục tiêu) trong rpgDeal_, chỉ khi giáp còn.
   Hết giờ (giây / 2,5 = lượt; &0 = vô thời hạn) hoặc giáp vỡ => cả hai mất. Giáp Summon mới thay giáp cũ (như armor không stack). Minimon được triệu hồi không tung được Summon/Clone: chiêu có Summon/Clone bị loại khỏi tính sát thương. ---- */
function rpgSummonRate_(D) { var c = (D && D.cfg) ? parseFloat(D.cfg.summonStatRate) : NaN; return (isFinite(c) && c > 0) ? c : RPG_SUMMON.rate; }
function rpgBansSummon_(mv) { return !!mv && /(^|[;,|])\s*(summon|clone)/i.test(String(mv.effect || '')); }
function rpgSummonApply_(st, a, aside, t, tside, f, ev) {
  if (t !== a) return;
  var D = RPG_SUMD || RPG_CURD, sp = D && D.mons && D.mons[f.sid]; if (!sp) return;      // RPG_SUMD: Chiến thuật đặt D riêng (tsAttack_)      // ID không tồn tại: bỏ qua an toàn
  var lv = Math.max(1, Math.round(a.lv) - f.sn), R = rpgSummonRate_(D);
  var s = rpgScaled({ hp: sp.hp_base, atk: sp.atk_base, def: sp.def_base, satk: sp.satk_base, sdef: sp.sdef_base, spe: sp.spe_base, crit: sp.crit_base, grow: sp.grow }, lv);
  var ms = [], tk = rpgTackle_(D);
  [tk, D.moves && D.moves[sp.move1], D.moves && D.moves[sp.move2]].forEach(function (m) {
    if (!m || !(m.power > 0) || rpgBansSummon_(m)) return;
    ms.push({ p: m.power, he: m.he, sp: m.category === 'Special', aoe: String(m.target || '').toLowerCase() === 'aoe' });
  });
  var sec = f.time === null ? RPG_SUMMON.sec : f.time, tn = sec === 0 ? RPG_FX.PERM : Math.max(1, Math.floor(sec / RPG_FX.secPerTurn)), ahp = Math.max(1, Math.round(s.hp * ((D.cfg && D.cfg.hpMul > 0) ? D.cfg.hpMul : 1) * R));      // hpMul: Chiến thuật nhân HP mọi Minimon (TsHpMul); Phiêu lưu không có (=1)
  t.s.armor = tn; t.armorHp = ahp;
  t.sm = { sid: f.sid, lv: lv, R: R, atk: s.atk, satk: s.satk, he: sp.he, he2: sp.he2 || '', ms: ms };
  if (st.act && st.act[tside === 'me' ? 'foe' : 'me']) { t.late = t.late || {}; t.late.armor = 1; }
  ev.push({ t: 'status', who: tside, code: 'armor', turns: tn, summon: f.sid, lv: lv, hp: ahp });
}
/* Sát thương cộng thêm của giáp Summon lên mục tiêu d (không dùng RNG: client và máy chủ luôn ra cùng kết quả). 0 nếu không có giáp Summon còn hiệu lực. */
function rpgSummonBonus_(st, a, d, D) {
  var sm = a.sm; if (!sm || !(a.s.armor > 0) || !(a.armorHp > 0) || !D) return 0;
  var best = 0, stab = 1 + (((D.cfg && D.cfg.stab != null) ? D.cfg.stab : 20)) / 100;
  sm.ms.forEach(function (m) {
    var v = rpgBaseDamage_(sm.lv, m.p * (m.aoe ? RPG_FX.aoeMul : 1), (m.sp ? sm.satk : sm.atk), rpgEff(d, m.sp ? 'sdef' : 'def'), D)
      * rpgTypeMult(D.chart, m.he, d.type, d.type2) * ((m.he && (m.he === sm.he || m.he === sm.he2)) ? stab : 1) * (st && st.dm || 1);
    if (v > best) best = v;
  });
  return best > 0 ? Math.max(1, Math.round(best * sm.R)) : 0;
}
/* ---- Size Shift: chỉ đổi kích thước VẼ + % bị đánh trúng (SizeHitBonus, cộng sau Acc/Eva vào rpgHitPct). Không đổi chỉ số, tầm, vị trí, sát thương. Boss miễn nhiễm; TD không dùng (st.noSize). Hết hạn/clear/clean/KO: u.s.size bị xóa nên scale về 1. ---- */
function rpgSzScale(u) { return (u && !u.boss && u.s && u.s.size > 0 && u.szS > 0) ? u.szS : 1; }
function rpgSzHitBonus(u) { var s = rpgSzScale(u); return s === 1 ? 0 : rpgClamp((s - 1) * RPG_FX.sizeHitPer, -RPG_FX.sizeHitMax, RPG_FX.sizeHitMax); }
function rpgSizeShift_(st, t, tside, f, ev) {
  if (st.noSize || t.boss) return;
  if (f.n === 0) { delete t.s.size; t.szS = 1; ev.push({ t: 'size', who: tside, scale: 1, turns: 0 }); return; }
  var sc = rpgClamp(1 + f.n / 100, RPG_FX.sizeMin, RPG_FX.sizeMax), tn = f.time === 0 ? (st.units ? RPG_FX.PERM : RPG_FX.FIGHT) : (f.time === null ? RPG_FX.sizeTurns : Math.max(1, Math.floor(f.time / RPG_FX.secPerTurn)));
  t.szS = sc; t.s.size = tn;      // thay thế hiệu ứng cũ, tính lại thời hạn (&0 = hết trận: FIGHT ở Phiêu lưu; trên lưới Static là PERM = hết wave vì tsNorm_ đổi FIGHT thành số lượt; không đếm ngược)
  ev.push({ t: 'size', who: tside, scale: sc, turns: tn });
}
function rpgApplyOne(st, a, aside, t, tside, f, dmg, ev) {
  if (t.hp <= 0) return;
  if (f.k === 'summon') { var sk = st.n + ':' + f.sid + ':' + f.sn; if (t.smTry === sk) return; t.smTry = sk; }      // một lần tung Summon = một lần thử (kể cả khi chiêu đánh nhiều mục tiêu / re[x] gọi hiệu ứng nhiều lần): không áp lại, không rút thêm RNG
  if (f.rate < 100 && rpgRand(st) * 100 >= f.rate) return;
  if (f.k === 'weather') { rpgWxStart_(st, a, aside, f, ev); return; }
  if (f.k === 'wxclear') { rpgWxEnd_(st, 'clear', ev); return; }
  if (t !== a && ((t.s.hidden > 0 && !f.pierce) || (t.s.shield > 0 && f.k !== 'drain' && f.k !== 'recoil'))) return;
  if (t !== a && t.s.mirror > 0 && (f.k === 'ko' || f.k === 'hpo' || (f.k === 'hp' && f.n < 0))) { ev.push({ t: 'mirror', who: tside }); return; }
  if (f.k === 'summon') { rpgSummonApply_(st, a, aside, t, tside, f, ev); return; }
  if (f.k === 'status') {
    if (rpgWxStatusBlocked_(st, t, f.code)) return;
    // Taunt trong Phiêu lưu: khi Minimon tự khiêu khích, đối thủ chỉ được chọn chiêu gây sát thương trong 5 lượt.
    if (rpgImmune(f.code, t)) { ev.push({ t: 'immune', who: tside, code: f.code, type: rpgImmuneType_(f.code, t) || undefined }); return; }
    if (RPG_DEBUFF.indexOf(f.code) >= 0) {
      if (f.code === 'burn' && t.s.freeze > 0 && !rpgWxSnow_(st)) { delete t.s.freeze; ev.push({ t: 'cure', who: tside, code: 'freeze' }); }
      var oth = RPG_DEBUFF.filter(function (c) { return c !== f.code && t.s[c] > 0; })[0];
      if (oth) { ev.push({ t: 'immune', who: tside, code: f.code, busy: oth }); return; }      // đang dính hiệu ứng bất lợi khác
    }
    var tn = rpgTurns(f);
    if ((st.units || st.turnDot) && (f.code === 'burn' || f.code === 'poison')) tn = f.time === 0 ? RPG_FX.PERM : (f.time > 0 ? Math.max(1, Math.ceil(f.time)) : RPG_FX.turns[f.code]);      // Chiến thuật / Tháp thủ: bỏng, độc đếm lượt, &N = N lượt
    if (t.boss && /^(freeze|sleep|flinch|confuse|silent|taunt|fear|blind)$/.test(f.code) && tn < RPG_FX.FIGHT) tn = Math.ceil(tn / 2);      // Boss: mất lượt ngắn đi một nửa
    var had = t.s[f.code] > 0, curS = t.s[f.code] || 0; t.s[f.code] = (t.s[f.code] >= RPG_FX.PERM) ? t.s[f.code] : Math.max(t.s[f.code] || 0, tn);
    if (f.code === 'flinch' && f.stack && had && curS < RPG_FX.PERM && tn < RPG_FX.PERM) t.s.flinch = Math.min(curS + tn, tn * f.stack, 2);      // stack: cộng dồn thời gian, tối đa x lần
    if (f.code === 'burn' || f.code === 'poison') { t.stk = t.stk || {}; if (!had) t.stk[f.code] = 1; else if (f.stack) t.stk[f.code] = Math.min(f.stack, (t.stk[f.code] || 1) + 1); }      // stack: mỗi lần dính thêm 1 tầng, sát thương mất máu nhân theo số tầng
    if (f.code === 'sleep') t.sleepRolls = 0;
    else if (f.code === 'freeze' || f.code === 'confuse') { t.rolls = t.rolls || {}; t.rolls[f.code] = 0; }
    else if (f.code === 'taunt') { t.tauntMul = f.mult || 2; }
    else if (f.code === 'fear') { t.fearSrc = a.uid || a.sid; }
    else if (f.code === 'thorn') { t.thornN = f.n === null ? RPG_DEFN.thorn : Math.max(0, f.n); t.thornCat = f.tc || null; }
    else if (f.code === 'reflect') { t.reflN = f.n === null ? RPG_DEFN.reflect : Math.max(0, f.n); t.reflCat = f.rc || null; }
    else if (f.code === 'armor') { delete t.sm; var ad = Math.round(t.maxhp * (f.n === null ? RPG_DEFN.armor : Math.max(0, f.n)) / 100); t.armorHp = f.stack ? Math.min(Math.round(t.maxhp * f.stack / 100), ((had && t.armorHp > 0) ? t.armorHp : 0) + ad) : ad; }      // stack: giáp cộng dồn, trần x% máu tối đa
    else if (f.code === 'flinch' && t !== a) rpgCancelCharge_(t, tside, ev);      // flinch lên đối phương: hủy đòn đang chuẩn bị
    if (f.code === 'taunt' && st.act && !st.units) { t.late = t.late || {}; t.late.taunt = 1; }      // taunt chỉ ảnh hưởng lượt chọn chiêu của vòng sau: không trừ vòng đang tung
    else if ((f.code === 'hidden' || f.code === 'shield' || f.code === 'mirror' || f.code === 'thorn' || f.code === 'reflect' || f.code === 'armor') && st.act && st.act[tside === 'me' ? 'foe' : 'me']) { t.late = t.late || {}; t.late[f.code] = 1; }
    else if ((f.code === 'recharge' || f.code === 'flinch' || f.code === 'blind' || f.code === 'fear') && ((st.act && st.act[tside]) || (st.units && st.phase === t.side))) { t.late = t.late || {}; t.late[f.code] = 1; }      // người bị dính đã hành động xong vòng này: hiệu lực từ vòng sau   // người kia đã ra đòn xong vòng này: bảo vệ tính từ vòng sau
    ev.push({ t: 'status', who: tside, code: f.code, turns: tn });
  } else if (f.k === 'push') {
    if (!st.units && rpgImmune('push', t)) ev.push({ t: 'immune', who: tside, code: 'push' }); else if (!st.units) { t.pushT = f.n; t.pushLate = 1; ev.push({ t: 'push', who: tside, n: f.n }); }       // Chiến thuật tự xử lý push theo ô
  } else if (f.k === 'stat') {
    if (t !== a && f.n < 0 && (rpgImmune('stat-', t) || rpgImmune(f.code + '-', t))) { ev.push({ t: 'immune', who: tside, code: f.code }); return; }      // Ability chặn bị giảm chỉ số từ kẻ khác (immune:stat- | immune:atk- ...)
    rpgApplyStat(t, f.code, f.n, f.pts, rpgTurns(f));
    ev.push({ t: 'stat', who: tside, stat: f.code, n: f.n, pts: f.pts });
    if (t !== a && f.n < 0 && t.hp > 0) rpgAbTrig_(st, 'statdrop', t, tside, a, aside, { mult: 1, power: 0 }, ev);      // Ability: bị kẻ khác giảm chỉ số
  } else if (f.k === 'dmod') {
    var dt = rpgTurns(f); rpgAddMod(t, f, dt);
    ev.push({ t: 'dmod', who: tside, code: f.code, n: f.n, cat: f.cat, types: f.types, turns: dt });
  } else if (f.k === 'heal') rpgHeal(t, tside, t.maxhp * f.n / 100 * (st.hm || 1), ev);
  else if (f.k === 'drain') { if (dmg > 0) rpgHeal(a, aside, dmg * f.n / 100, ev); }
  else if (f.k === 'recoil') {
    if (dmg > 0) { var rc = Math.round(dmg * f.n / 100); if (rc > 0 && a.hp > 1) { a.hp = Math.max(1, a.hp - rc); ev.push({ t: 'recoil', who: aside, n: rc, hp: a.hp }); } }
  } else if (f.k === 'ko') {
    if (rpgRand(st) * 100 < f.n) { var lost = Math.round(t.hp); t.hp = 0; ev.push({ t: 'dmg', who: tside, n: lost, crit: false, mult: 1, hp: 0, ko: true }); }
  } else if (f.k === 'hpo') {
    var ls = Math.min(t.hp, Math.max(1, Math.round(t.hp * f.n / 100))); t.hp -= ls; ev.push({ t: 'dmg', who: tside, n: Math.round(ls), crit: false, mult: 1, hp: t.hp, extra: true });
  } else if (f.k === 'size') rpgSizeShift_(st, t, tside, f, ev);
  else if (f.k === 'clear' || f.k === 'clean') rpgClearFx_(t, tside, f.k === 'clean', ev);
  else if (f.k === 'hp') {
    var ch = Math.round(t.hp * f.n / 100);
    if (ch > 0) rpgHeal(t, tside, ch * (st.hm || 1), ev);
    else if (ch < 0) { var loss = Math.min(-ch, t.hp - 1); if (loss > 0) { t.hp -= loss; ev.push({ t: 'recoil', who: tside, n: loss, hp: t.hp }); } }
  }
}
/* Số đòn tấn công thêm từ các hiệu ứng re: mỗi token re[x] là một chuỗi, lần i có xác suất rate-10*(i-1); hỏng giữa chừng thì dừng chuỗi đó. Nhiều token re độc lập nhau. */
function rpgReCount(st, fx) {
  var n = 0;
  fx.forEach(function (f) { if (f.k !== 're') return; for (var i = 0; i < f.n; i++) { if (rpgRand(st) * 100 >= Math.max(0, f.rate - 10 * i)) break; n++; } });
  return n;
}
function rpgClearFx_(u, side, onlyStatus, ev) {
  var frozen = u.s.freeze > 0 && rpgWxSnow_(RPG_CURST);
  Object.keys(u.s).forEach(function (c) { if (u.s[c] > 0 && !(c === 'freeze' && frozen)) ev.push({ t: 'cure', who: side, code: c }); });
  u.s = frozen ? { freeze: u.s.freeze } : {}; u.szS = 1; u.armorHp = 0; delete u.sm; u.sleepRolls = 0; u.rolls = {}; u.charge = null; u.late = {};
  if (!onlyStatus) {
    RPG_STG.forEach(function (k) { var g = u.stg[k]; g.n = 0; g.p = 0; g.t = 0; });
    u.mods = []; u.protN = 0;
  }
  ev.push({ t: 'clear', who: side, all: !onlyStatus });
}
function rpgFx(st, a, aside, d, dside, fx, dmg, ev) {
  // điều kiện by: chụp trạng thái 2 bên NGAY LÚC chiêu trúng, trước khi áp hiệu ứng nào của chiêu này
  var snap = fx.map(function (f) { return f.cnd ? { a: rpgCondOk_(f.cnd, a), d: rpgCondOk_(f.cnd, d) } : null; });
  for (var i = 0; i < fx.length; i++) {
    var f = fx[i]; if (f.k === 'movecrit' || f.k === 're' || f.k === 'dby' || f.k === 'move' || f.k === 'fix' || f.k === 'mpow' || f.k === 'msure' || f.k === 'mtype') continue;
    if (f.wxc && !rpgWxCondOk(st, f.wxc)) continue;
    if (f.k === 'weather' || f.k === 'wxclear') { rpgApplyOne(st, a, aside, a, aside, f, dmg, ev); continue; }
    var toA = false, toD = false;
    f.scopes.forEach(function (sc) { if (sc === 'self' || sc === 'ali') toA = true; else if (sc === 'target') toD = true; else if (sc === 'all') { toA = true; toD = true; } });
    if (toA && (!snap[i] || snap[i].a)) rpgApplyOne(st, a, aside, a, aside, f, dmg, ev);
    if (toD && (!snap[i] || snap[i].d)) rpgApplyOne(st, a, aside, d, dside, f, dmg, ev);
  }
}

/* Một đòn của 1 bên */
function rpgAct_(st, D, side, mi, ev) {
  var oside = side === 'me' ? 'foe' : 'me', a = st[side], d = st[oside], F = RPG_FX;
  if (a.hp <= 0 || d.hp <= 0) return;
  var wasProt = a.protN || 0; a.protN = 0; a.rolls = a.rolls || {};   // chuỗi Protect liên tiếp: bị ngắt nếu bỏ lượt hoặc dùng chiêu khác
  if (a.s.flinch > 0 && rpgEff(a, 'spe') < rpgEff(d, 'spe')) { ev.push({ t: 'skip', who: side, why: 'flinch' }); rpgCancelCharge_(a, side, ev); return; }      // flinch: ngừng mọi hành động, hủy đòn đang chuẩn bị
  if (a.s.recharge > 0) { ev.push({ t: 'skip', who: side, why: 'recharge' }); return; }
  if (a.s.fear > 0) { ev.push({ t: 'skip', who: side, why: 'fear' }); rpgCancelCharge_(a, side, ev); return; }      // recharge: nghỉ nạp lại
  if (a.s.sleep > 0) {
    if (a.s.sleep >= F.PERM) { ev.push({ t: 'skip', who: side, why: 'sleep' }); rpgCancelCharge_(a, side, ev); return; }
    var p = F.sleepWake0 + F.sleepWakeStep * a.sleepRolls; a.sleepRolls++;
    if (rpgRand(st) < p) { a.s.sleep = 0; ev.push({ t: 'wake', who: side }); }
    else { ev.push({ t: 'skip', who: side, why: 'sleep' }); rpgCancelCharge_(a, side, ev); return; }
  }
  if (a.s.freeze > 0) {
    var thaw = false;
    if (!rpgWxSnow_(st) && a.s.freeze < F.PERM) {
      var pf = F.freezeThaw0 + F.recoverStep * (a.rolls.freeze || 0); a.rolls.freeze = (a.rolls.freeze || 0) + 1;
      if (rpgRand(st) < pf) { delete a.s.freeze; ev.push({ t: 'cure', who: side, code: 'freeze' }); thaw = true; }
    }
    if (!thaw) { ev.push({ t: 'skip', who: side, why: 'freeze' }); rpgCancelCharge_(a, side, ev); return; }
  }
  if (a.s.para > 0 && rpgRand(st) < F.paraSkip) { ev.push({ t: 'skip', who: side, why: 'para' }); rpgCancelCharge_(a, side, ev); return; }
  var charged = !!a.charge;      // đang ở vòng 2 của đòn "ẩn rồi ra đòn": bắt buộc tung chiêu đã chuẩn bị
  if (charged) mi = a.charge.mi;
  else if (a.s.silent > 0 && mi > 0) { mi = 0; ev.push({ t: 'silenced', who: side }); }
  var slot = a.mv[mi] || a.mv[0], mv = mi === 0 ? rpgTackle_(D) : (D.moves[slot.id] || rpgTackle_(D));
  if (a.s.confuse > 0) {
    if (a.s.confuse < F.PERM) {
      var pc = F.confuseRecover0 + F.recoverStep * (a.rolls.confuse || 0); a.rolls.confuse = (a.rolls.confuse || 0) + 1;
      if (rpgRand(st) < pc) { delete a.s.confuse; ev.push({ t: 'cure', who: side, code: 'confuse' }); }
    }
    if (a.s.confuse > 0 && rpgRand(st) < F.confuseSelf) {
      var cr = rpgCalc(st, D, a, a, Math.max(mv.power, 40), mv.he, false, 0), cd = Math.max(1, Math.round(cr.dmg * F.confuseDmg));
      a.hp = Math.max(0, a.hp - cd); ev.push({ t: 'confused', who: side, n: cd, hp: a.hp }); rpgCancelCharge_(a, side, ev); return;
    }
  }
  if (!charged && side === 'me' && slot.pp > 0) slot.pp--;
  var fx = rpgParseFx(mv.effect), tgt = String(mv.target || '').toLowerCase();
  var wm = rpgWxMoveFx(st, fx); fx = wm.fx;      // ?điều kiện thời tiết: lọc hiệu ứng, pow / sure / mtype
  if (wm.pow || wm.mt) { mv = Object.assign({}, mv); if (wm.pow) mv.power = Math.max(0, mv.power * (1 + wm.pow / 100)); if (wm.mt) mv.he = wm.mt; }
  var fixF = fx.filter(function (f) { return f.k === 'fix'; })[0];
  var strike2 = mv.power > 0 && fx.some(function (f) { return f.k === 'status' && f.code === 'hidden' && f.order === 'after'; });
  if (charged) { delete a.s.hidden; a.charge = null; ev.push({ t: 'emerge', who: side, name: mv.ten }); fx = fx.filter(function (f) { return !(f.k === 'status' && f.code === 'hidden'); }); fixF = fx.filter(function (f) { return f.k === 'fix'; })[0]; }
  ev.push({ t: 'use', who: side, mv: mv.id, name: mv.ten, type: mv.he, pp: slot.pp });
  if (!charged && strike2) {     // vòng 1: ẩn mình, vòng sau tự ra đòn
    a.s.hidden = F.FIGHT; a.charge = { mi: mi, id: mv.id }; ev.push({ t: 'charge', who: side, name: mv.ten }); return;
  }
  if (mv.power <= 0 && fx.some(function (f) { return f.k === 'status' && (f.code === 'hidden' || f.code === 'shield'); })) {   // Protect liên tiếp: lần n còn 1/2^(n-1)
    if (wasProt > 0 && !(rpgRand(st) < Math.pow(0.5, wasProt))) { ev.push({ t: 'protfail', who: side }); return; }
    a.protN = wasProt + 1;
  }
  var selfMv = tgt === 'self' || (mv.power <= 0 && fx.length > 0 && fx.every(function (f) { return f.k === 'movecrit' || f.scopes.every(function (s) { return s === 'self' || s === 'ali'; }); }));
  if (!selfMv) {
    if (d.s.hidden > 0 && !fx.some(function (f) { return f.pierce; })) { ev.push({ t: 'miss', who: side, why: 'hidden' }); return; }
    if (d.s.shield > 0) { ev.push({ t: 'shield', who: oside }); return; }
    var acc = (mv.accuracy === undefined || mv.accuracy === null) ? 100 : mv.accuracy;
    var wxSure = st.wx && (st.wx.code === 'rain' || st.wx.code === 'storm') && String(mv.he || '').toLowerCase() === 'electric';
    var pr = (wm.sure || wxSure) ? 1 : rpgHitPct(a, d, acc, mv.he) / 100;
    if (!(rpgRand(st) < pr)) { ev.push({ t: 'miss', who: side, why: 'miss' }); return; }
  }
  var dmg = 0, extra = 0, mirrored = !selfMv && mi !== 0 && d.s.mirror > 0 && (mv.power > 0 || !!fixF);
  if (mirrored) ev.push({ t: 'mirror', who: oside });      // mirror: miễn nhiễm sát thương của mọi chiêu (trừ Tackle), hiệu ứng khác vẫn áp
  var cb = 0;
  if ((mv.power > 0 || fixF) && !mirrored) { fx.forEach(function (f) { if (f.k === 'movecrit') cb += f.n; });
    var pw = mv.power * (tgt === 'aoe' ? F.aoeMul : 1);
    var r = fixF ? { dmg: fixF.n, crit: false, mult: 1, fix: true } : rpgCalc(st, D, a, d, pw, mv.he, mi === 0, cb, mv.category, fx, mv.tags);
    dmg = rpgDeal_(a, side, d, oside, r, ev, mv.category, undefined, st, mv, mi === 0);
    if (tgt === 'double' && d.hp > 0 && !fixF) {      // lần đánh thứ 2 (tính lại tung chí mạng), chỉ còn 50% sát thương
      var r2 = rpgCalc(st, D, a, d, pw * F.doubleHit2, mv.he, false, cb, mv.category, fx, mv.tags);
      dmg += rpgDeal_(a, side, d, oside, r2, ev, mv.category, undefined, st, mv, false);
    }
  }
  // Chiêu có Target = Self: hiệu ứng ghi "mặc định" (không có @) áp lên chính người tung, giống Đấu trường
  if ((mv.power > 0 || fixF) && !mirrored) extra = rpgReCount(st, fx);
  if (tgt === 'self') rpgFx(st, a, side, a, side, fx, dmg, ev); else rpgFx(st, a, side, d, oside, fx, dmg, ev);
  for (var xi = 0; xi < extra && d.hp > 0 && a.hp > 0; xi++) {      // re[x]: các đòn tấn công thêm (đã trúng nên không tung lại độ chính xác)
    var rx = fixF ? { dmg: fixF.n, crit: false, mult: 1, fix: true } : rpgCalc(st, D, a, d, mv.power * (tgt === 'aoe' ? F.aoeMul : 1), mv.he, mi === 0, cb, mv.category, fx, mv.tags);
    dmg = rpgDeal_(a, side, d, oside, rx, ev, mv.category, xi + 1, st, mv, mi === 0);
    rpgFx(st, a, side, d, oside, fx, dmg, ev);
  }
}
/* Giáp armor: hấp thụ sát thương trước khi trừ máu; trả về phần sát thương còn lại */
function rpgAbsorb_(d, did, dmg, ev) {
  if (!(d.s.armor > 0) || !(d.armorHp > 0) || !(dmg > 0)) return dmg;
  var ab = Math.min(d.armorHp, dmg); d.armorHp -= ab;
  var broke = d.armorHp <= 0; if (broke) { delete d.s.armor; d.armorHp = 0; delete d.sm; }
  ev.push({ t: 'armor', who: did, n: Math.round(ab), left: Math.round(d.armorHp), broke: broke, hp: d.hp });
  return dmg - ab;
}
/* Gây sát thương lên d (qua giáp), ghi sự kiện, rồi thorn/reflect. Trả về sát thương thực sự mất máu. */
function rpgDeal_(a, side, d, oside, r, ev, cat, again, st, mv, tackle) {
  var sb = (a !== d && !r.fix && r.dmg > 0) ? rpgSummonBonus_(st, a, d, RPG_CURD) : 0;      // giáp Summon của người đánh: cộng riêng cho đòn này (mục tiêu này), đúng 1 lần mỗi đòn
  if (sb > 0) r = Object.assign({}, r, { dmg: r.dmg + sb });
  var n = rpgAbsorb_(d, oside, r.dmg, ev);
  if (n > 0 || !(r.dmg > 0)) {
    d.hp = Math.max(0, d.hp - n);
    ev.push({ t: 'dmg', who: oside, n: n, crit: r.crit, mult: r.mult, hp: d.hp, again: again || undefined, dby: r.dby || undefined, sb: sb || undefined });
  }
  rpgAbAbsorbHeal_(d, oside, r, ev);      // Ability hấp thụ hệ: hồi máu
  rpgThorn_(a, side, d, oside, n, ev, cat);
  rpgAbHit_(st, a, side, d, oside, n, r, mv, tackle, ev);      // Ability: trigger
  return n;
}
/* thorn / reflect: phản % sát thương nhận vào (thật) cho người đánh; thornP/S và reflect P/S chỉ phản đúng loại (cat: Physical/Special) */
function rpgThorn_(a, aid, d, did, dealt, ev, cat) {
  if (!(dealt > 0) || a === d) return 0;
  cat = cat === 'Special' ? 'Special' : 'Physical';
  var tot = 0, list = [];
  if (d.s.thorn > 0 && (!d.thornCat || d.thornCat === cat)) list.push([d.thornN === undefined ? RPG_DEFN.thorn : d.thornN, 'thorn']);
  if (d.s.reflect > 0 && d.reflN > 0 && (!d.reflCat || d.reflCat === cat)) list.push([d.reflN, 'reflect']);
  list.forEach(function (q) {
    if (a.hp <= 0 || !(q[0] > 0)) return;
    var n = rpgAbsorb_(a, aid, Math.max(1, Math.round(dealt * q[0] / 100)), ev); if (n <= 0) return;
    a.hp = Math.max(0, a.hp - n); tot += n; ev.push({ t: 'thorn', who: aid, n: n, hp: a.hp, src: did, kind: q[1] });
  });
  return tot;
}
function rpgIsDamageMove_(mv) {
  if (!mv) return false;
  if (mv.power > 0) return true;
  return rpgParseFx(mv.effect).some(function (x) { return x.k === 'fix' || x.k === 'ko' || x.k === 'hpo' || (x.k === 'hp' && x.n < 0); });
}
function rpgFoeMove(st, D) {
  var f = st.foe; if (f.s.silent > 0 || f.mv.length < 2) return 0;
  var forcedDamage = st.me && st.me.s.taunt > 0 && !rpgTauntImmune(st.foe);
  var w = [0.6], tot = 0.6, i;
  for (i = 1; i < f.mv.length; i++) { var m = D.moves[f.mv[i].id]; if (forcedDamage && !rpgIsDamageMove_(m)) { w.push(0); continue; } w.push(1); tot += 1; }
  var r = rpgRand(st) * tot;
  for (i = 0; i < w.length; i++) { r -= w[i]; if (r < 0) return i; }
  return 0;
}
function rpgEndRound_(st, ev) {
  var F = RPG_FX, sides = ['me', 'foe'];
  sides.forEach(function (side) {
    var u = st[side]; if (u.hp <= 0) return;
    ['burn', 'poison', 'blind'].forEach(function (c) {
      if (u.s[c] > 0 && u.hp > 0) {
        var n = Math.max(1, Math.round(u.maxhp * (c === 'burn' ? F.burnDot : c === 'poison' ? F.poisonDot : F.blindDot) * ((u.stk && u.stk[c]) || 1)));
        if (c === 'burn' || c === 'poison' || c === 'blind') { if (u.s.shield > 0) { ev.push({ t: 'shield', who: side }); return; } n = rpgAbsorb_(u, side, n, ev); if (!(n > 0)) return; }      // khiên chặn nhịp bỏng/độc (hiệu ứng vẫn còn), giáp hấp thụ
        u.hp = Math.max(0, u.hp - n); ev.push({ t: 'dot', who: side, code: c, n: n, hp: u.hp });
      }
    });
  });
  sides.forEach(function (side) {
    var u = st[side]; if (u.hp <= 0) return;
    // Chỉ hidden/shield (1 lượt) còn bị trừ lượt; hiệu ứng khác (>= FIGHT) giữ đến hết trận / hết lượt chơi. Cờ late: bảo vệ mới áp sau khi đối thủ đã ra đòn nên chưa trừ vòng này.
    Object.keys(u.s).forEach(function (c) {
      if (c === 'freeze' && rpgWxSnow_(st)) return;
      if (u.s[c] > 0 && u.s[c] < F.FIGHT) {
        if (u.late && u.late[c]) { delete u.late[c]; return; }
        u.s[c]--; if (u.s[c] <= 0) { delete u.s[c]; ev.push({ t: 'cure', who: side, code: c }); }
      }
    });
    if (!(u.s.armor > 0)) { u.armorHp = 0; delete u.sm; }
    RPG_STG.forEach(function (k) { var g = u.stg[k]; if (g.t > 0 && g.t < F.FIGHT) { g.t--; if (g.t <= 0) { g.n = 0; g.p = 0; g.t = 0; } } });
    if (u.mods && u.mods.length) { u.mods.forEach(function (x) { if (x.t < F.FIGHT) x.t--; }); u.mods = u.mods.filter(function (x) { return x.t > 0; }); }
    if (u.pushT > 0) { if (u.pushLate) u.pushLate = 0; else u.pushT--; }
  });
  rpgWxTurnEnd_(st, ev);      // thời tiết: wxhp, Nice Weather, đếm lượt
  sides.forEach(function (side) {      // Ability: cuối lượt
    var u = st[side], os = side === 'me' ? 'foe' : 'me';
    if (u.hp > 0 && st[os].hp > 0) rpgAbTrig_(st, 'turnend', u, side, st[os], os, { mult: 1, power: 0 }, ev);
  });
}

/* act: {k:'move', i:0|1|2} hoặc {k:'retire'}. Trả {ev:[...]} hoặc {error:'...'} (lỗi thì st không đổi). */
function rpgStep(st, D, act) {
  RPG_CURD = D; RPG_CURST = st; RPG_SUMD = null;
  var ev = [];
  if (st.over) return { error: 'Lượt phiêu lưu đã kết thúc.' };
  if (!act || (act.k !== 'move' && act.k !== 'retire' && act.k !== 'next' && act.k !== 'door')) return { error: 'Hành động không hợp lệ.' };
  if (act.k === 'next') {
    if (st.phase !== 'cont') return { error: 'Chưa thể sang tầng kế.' };
    st.n++; ev.push(rpgDoors_(st, D));
    return { ev: ev };
  }
  if (act.k === 'door') {
    if (st.phase !== 'door') return { error: 'Chưa đến lúc chọn cửa.' };
    var di = Math.floor(Number(act.i)); if (di !== 0 && di !== 1) return { error: 'Cửa không hợp lệ.' };
    st.n++;
    if (rpgRand(st) * 100 < (D.cfg.treasurePct || 0)) {          // kho báu: không phải đánh
      var tm = st.floor, tg = Math.round((D.cfg.treasureGold == null ? 3 : D.cfg.treasureGold) * tm), tx = Math.round((D.cfg.treasureXp == null ? 20 : D.cfg.treasureXp) * tm); tg = Math.round(tg * rpgAbMul(st.me, 'gold')); tx = Math.round(tx * rpgAbMul(st.me, 'xp'));
      st.gold += tg; st.xp = (st.xp || 0) + tx;
      ev.push({ t: 'treasure', i: di, floor: st.floor, gold: tg, xp: tx, total: st.gold });
      st.floor++; st.phase = 'cont'; st.treasure = (st.treasure || 0) + 1; st.lastTreasure = 1;      // tầng vừa rồi là kho báu: giao diện hiện hình kho báu thay vì xác đối thủ cũ
      return { ev: ev };
    }
    var arr = st.doors[di], sid = arr[Math.floor(rpgRand(st) * arr.length)];
    st.phase = 'fight'; st.lastTreasure = 0; ev.push({ t: 'door', i: di, sid: sid }); ev.push(rpgSpawn(st, D, sid));
    rpgAbTrig_(st, 'enter', st.me, 'me', st.foe, 'foe', { mult: 1, power: 0 }, ev);      // Ability: vào trận
    return { ev: ev };
  }
  if (act.k === 'retire') {
    st.n++;
    var info = { fled: false, pct: 0, loss: 0 };
    if (st.phase === 'fight') {            // trốn khi đối thủ còn sống: bị đánh lén 0..fleeMax% máu tối đa (không xuống dưới 1)
      var fc = D.cfg, safe = rpgRand(st) * 100 < (fc.fleeSafe || 0), mx = fc.fleeMax == null ? 20 : fc.fleeMax;
      var pct = safe ? 0 : Math.floor(rpgRand(st) * (mx + 1)), loss = Math.min(Math.round(st.me.maxhp * pct / 100), st.me.hp - 1);
      st.me.hp -= loss; info = { fled: true, pct: pct, loss: loss };
      ev.push({ t: 'flee', pct: pct, loss: loss, hp: st.me.hp });
    }
    st.over = true; st.reason = 'retire'; st.endInfo = info;
    ev.push({ t: 'end', reason: 'retire', floor: st.floor - 1, gold: st.gold });
    return { ev: ev };
  }
  if (st.phase !== 'fight') return { error: 'Hãy chọn tiếp tục hoặc thoát.' };
  var mi = Math.floor(Number(act.i));
  if (st.foe && st.foe.s.taunt > 0 && !rpgTauntImmune(st.me) && mi > 0 && st.me.mv[mi] && !rpgIsDamageMove_(D.moves[st.me.mv[mi].id])) { var forced = -1; for (var fi0 = 1; fi0 < st.me.mv.length; fi0++) { var fm0 = D.moves[st.me.mv[fi0].id]; if (st.me.mv[fi0].pp > 0 && rpgIsDamageMove_(fm0)) { forced = fi0; break; } } mi = forced >= 0 ? forced : 0; }
  if (st.me.charge) mi = st.me.charge.mi;      // đang ẩn chờ ra đòn: không chọn được chiêu khác
  if (!(mi >= 0 && mi < st.me.mv.length)) return { error: 'Chiêu không tồn tại.' };
  if (!st.me.charge && mi > 0 && st.me.s.silent <= 0 && st.me.mv[mi].pp <= 0) return { error: 'Chiêu đã hết PP.' };
  st.n++;
  var fi = st.foe.charge ? st.foe.charge.mi : rpgFoeMove(st, D), mm = rpgMoveOf(st.me, mi, D), fm = rpgMoveOf(st.foe, fi, D);
  var mePri = mm.priority || 0, foePri = fm.priority || 0, meFirst;
  if (mePri !== foePri) meFirst = mePri > foePri; else meFirst = rpgEff(st.me, 'spe') >= rpgEff(st.foe, 'spe');
  var order = meFirst ? ['me', 'foe'] : ['foe', 'me'];
  ev.push({ t: 'order', first: order[0] });
  st.act = { me: false, foe: false };
  for (var k = 0; k < 2; k++) {
    if (st.me.hp <= 0 || st.foe.hp <= 0) break;
    st.act[order[k]] = true;
    rpgAct_(st, D, order[k], order[k] === 'me' ? mi : fi, ev);
  }
  if (st.me.hp > 0 && st.foe.hp > 0) rpgEndRound_(st, ev);
  var foeDead = st.foe.hp <= 0;
  if (foeDead) {
    var rw = rpgKillReward_(D, st.foe.lv, st.foe.sid, false); rw = { gold: Math.round(rw.gold * rpgAbMul(st.me, 'gold')), xp: Math.round(rw.xp * rpgAbMul(st.me, 'xp')) }; var g = rw.gold; st.gold += g; st.xp = (st.xp || 0) + rw.xp;
    ev.push({ t: 'faint', who: 'foe' });
    st.won = (st.won || 0) + 1;
    ev.push({ t: 'floor', floor: st.floor, gold: g, xp: rw.xp, total: st.gold, won: st.won });
    st.floor++;
    rpgKeepPerm_(st.me);
    if (st.wx && st.wx.left < RPG_FX.PERM) rpgWxEnd_(st, 'floor', ev);      // sang tầng mới: thời tiết tan (trừ &0)
    st.phase = 'cont';
    if (st.me.hp > 0) {      // thưởng thắng tầng: hồi 10..20% máu tối đa; PP mỗi chiêu hồi ngẫu nhiên 1..20% PP tối đa
      var hpct = 10 + Math.floor(rpgRand(st) * 11), hn = Math.min(Math.round(st.me.maxhp * hpct / 100), st.me.maxhp - st.me.hp);
      st.me.hp += hn;
      var ppg = [], ppPct = [];
      for (var q = 0; q < st.me.mv.length; q++) {
        var mq = st.me.mv[q];
        if (mq.max <= 0) { ppg.push(0); ppPct.push(0); continue; }
        var rate = 1 + Math.floor(rpgRand(st) * 20);
        var add = Math.min(Math.floor(mq.max * rate / 100), mq.max - mq.pp);
        mq.pp += add; ppg.push(add); ppPct.push(rate);
      }
      ev.push({ t: 'reward', pct: hpct, heal: hn, hp: st.me.hp, pp: ppg, ppPct: ppPct });
      rpgAbTrig_(st, 'clear', st.me, 'me', st.foe, 'foe', { mult: 1, power: 0 }, ev);      // Ability: qua tầng
    }
  }
  if (st.me.hp <= 0) {
    if (!foeDead) ev.push({ t: 'faint', who: 'me' });
    st.over = true; st.reason = 'faint'; st.endInfo = { fled: false, pct: 0, loss: 0 };
    ev.push({ t: 'end', reason: 'faint', floor: st.floor - 1, gold: st.gold });
  }
  return { ev: ev };
}