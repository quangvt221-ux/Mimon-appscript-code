/* =====================================================================
 *  CHIẾN THUẬT (TURN-BASED TRÊN LƯỚI 10x10) - BỘ MÁY TÍNH LƯỢT DÙNG CHUNG
 *  Chỉ chứa phép tính thuần (không đụng Sheet/DOM), dùng ở 2 nơi:
 *    - máy chủ    : TsEngine.gs        (file này)
 *    - trình duyệt: js_tsengine.html   (bản sao Y HỆT phần thân)
 *  Cùng hạt giống (seed) + cùng dãy hành động => cùng kết quả (máy chủ chạy lại cả ván để chốt thưởng).
 *  Dùng lại các hàm rpg* của RpgEngine.gs / js_rpgengine.html (tính sát thương, hiệu ứng, trạng thái). File này phải nằm SAU file đó.
 *
 *  Ô: chỉ số = hàng*10 + cột (hàng A..J = 0..9 từ trên xuống, cột 1..10 = 0..9 từ trái sang). Địa hình: . M N P Q R
 *  Hành động: { k:'act', u:uid, to:ô đến, mi:số chiêu hoặc -1 (không đánh), tg:ô mục tiêu } | { k:'end' } | { k:'quit' }
 *  Dữ liệu D: { moves:{id:{..,srange,cooldown}}, mons:{id:{..,spe_base}}, chart, cfg:{...}, stage:{id,map,waves:[{n,lv}],pool:[ids]} }
 *  Phản đòn: đơn vị bị một đòn gây sát thương nhắm vào (mục tiêu chính) đánh trả bằng Tackle nếu Tackle với tới; mỗi đơn vị 1 lần trong một lượt đối thủ; đòn phản không bị phản.
 *  Đi: 4 hướng (không chéo), số bước = cột StaticMove của Minimon (nếu có), không thì floor(spe_base / stepDiv), -1 khi slow, -1 khi chill (ô Băng), +1 khi có buff SPE, blind / sleep / freeze = đứng yên. Tầm đánh: theo cột StaticRange của chiêu: [Loại A-G][R 1-10] (xem tsInShape).
 * ===================================================================== */

var TS_N = 10;
var TS_ENG = 14;      // phiên bản luật chơi: máy chủ và trình duyệt phải cùng số này
var TS_DR = [-1, 1, 0, 0], TS_DC = [0, 0, -1, 1];
var TS_BAD = ['burn', 'poison', 'para', 'confuse', 'slow', 'freeze', 'sleep', 'silent', 'chill'];      // chill = ô Băng I: -1 bước đi

function tsRC(i) { return [Math.floor(i / TS_N), i % TS_N]; }
function tsDist(a, b) { return Math.max(Math.abs(Math.floor(a / TS_N) - Math.floor(b / TS_N)), Math.abs((a % TS_N) - (b % TS_N))); }
function tsCellName(i) { return String.fromCharCode(65 + Math.floor(i / TS_N)) + (i % TS_N + 1); }
function tsCellOf(s) {
  var m = /^([A-Ja-j])(\d{1,2})$/.exec(String(s || '').trim());
  if (!m) return -1;
  var r = m[1].toUpperCase().charCodeAt(0) - 65, c = parseInt(m[2], 10) - 1;
  return (c >= 0 && c < TS_N) ? r * TS_N + c : -1;
}
function tsAlive(u) { return u && u.hp > 0; }
/* Các ô một đơn vị chiếm: Minimon thường 1 ô; boss (u.big) chiếm khối 2x2, u.pos = ô trên-trái. */
function tsCells(u) { return u.big ? [u.pos, u.pos + 1, u.pos + TS_N, u.pos + TS_N + 1] : [u.pos]; }
function tsAt(st, i) {
  for (var k = 0; k < st.units.length; k++) {
    var u = st.units[k]; if (u.hp <= 0) continue;
    if (u.pos === i || (u.big && (i === u.pos + 1 || i === u.pos + TS_N || i === u.pos + TS_N + 1))) return u;
  }
  return null;
}
function tsUnit(st, uid) {
  for (var k = 0; k < st.units.length; k++) if (st.units[k].uid === uid) return st.units[k];
  return null;
}
function tsSide(st, side) { return st.units.filter(function (u) { return u.side === side && u.hp > 0; }); }

/* ---- Số bước đi và tầm đánh ---- */
function tsStepsOf(D, sid) {
  var sp = D.mons[sid] || {};
  if (sp.steps > 0) return Math.max(1, Math.min(10, Math.round(sp.steps)));      // cột StaticMove trong sheet Minimon
  return Math.max(1, Math.floor((sp.spe_base || 0) / Math.max(1, D.cfg.stepDiv || 10)));
}
/* StaticRange "[Phạm vi][R]-[Đối tượng]": A thoi | B vuông | C cộng | D chéo | E viền vuông | F toàn bản đồ. Đối tượng: (trống)=Single | S=Self | D=Double | O=AoE | L=Line(<=1ô) | Q=Beam(<=2ô) | P/PP/PPP=Splash thoi A1/A2/A3 | M/MM/MMM=Megablast vuông B1/B2/B3. */
function tsParseRange(str) {
  var m = /^\s*([A-Za-z])\s*(\d{1,2})?(?:\s*-\s*([A-Za-z]+))?\s*$/.exec(String(str === undefined || str === null ? '' : str)), t = m ? m[1].toUpperCase() : 'A';
  if (!m || 'ABCDEF'.indexOf(t) < 0) return { t: 'A', r: 1, pat: '' };
  var pat = m[3] ? m[3].toUpperCase() : '';
  return { t: t, r: t === 'F' ? 0 : rpgClamp(m[2] ? parseInt(m[2], 10) : 1, 1, 10), pat: pat };
}
function tsInShape(t, R, from, to) {
  if (from === to) return false;
  var dr = Math.abs(Math.floor(from / TS_N) - Math.floor(to / TS_N)), dc = Math.abs(from % TS_N - to % TS_N);
  switch (t) {
    case 'A': return dr + dc <= R;
    case 'B': return Math.max(dr, dc) <= R;
    case 'C': return (dr === 0 || dc === 0) && dr + dc <= R;
    case 'D': return dr === dc && dr <= R;
    case 'E': return Math.max(dr, dc) === R;
    case 'F': return true;
  }
  return false;
}
function tsLineBeamCells(t, R, from, to, halfW) {
  var r0 = Math.floor(from / TS_N), c0 = from % TS_N, r1 = Math.floor(to / TS_N), c1 = to % TS_N;
  var dx = c1 - c0, dy = r1 - r0, len = Math.hypot(dx, dy);
  if (len <= 0) return [];
  var ux = dx / len, uy = dy / len, out = [];
  for (var i = 0; i < TS_N * TS_N; i++) {
    if (i === from) continue;
    var r = Math.floor(i / TS_N), c = i % TS_N, vx = c - c0, vy = r - r0;
    var proj = vx * ux + vy * uy;
    if (proj <= 0) continue;
    if (t !== 'F' && Math.max(Math.abs(r - r0), Math.abs(c - c0)) > R) continue;
    if (t === 'E' && Math.max(Math.abs(r - r0), Math.abs(c - c0)) !== R) continue;
    var perp = Math.abs(vx * uy - vy * ux);
    if (perp <= halfW + 1e-6) out.push(i);
  }
  return out;
}
function tsShapeCells(t, R, from) {
  var out = []; for (var i = 0; i < TS_N * TS_N; i++) if (tsInShape(t, R, from, i)) out.push(i); return out;
}
function tsRangeName(sh) {
  var n = { A: 'Thoi', B: 'Vuông', C: 'Chữ thập', D: 'Chéo', E: 'Viền', F: 'Toàn bản đồ' }[sh.t] || 'Thoi';
  var base = sh.t === 'F' ? n : n + ' ' + sh.r;
  return sh.pat ? base + '-' + sh.pat : base;
}
function tsMoveDef(u, D, mi) {
  if (mi <= 0) {
    var t = D.moves.MV000;
    return t ? t : { id: 'TACKLE', ten: 'Tackle', he: 'Normal', power: 40, accuracy: 100, effect: '', priority: 0, target: 'single', category: 'Physical', range: 45, cooldown: 4.5, srange: 'A1' };
  }
  var slot = u.mv[mi];
  return (slot && D.moves[slot.id]) || tsMoveDef(u, D, 0);
}
function tsSelfMv(mv, fx) {
  var tgt = String(mv.target || '').toLowerCase();
  return tgt === 'self' || (mv.power <= 0 && fx.length > 0 && fx.every(function (f) { return f.k === 'movecrit' || f.scopes.every(function (s) { return s === 'self' || s === 'ali'; }); }));
}
function tsMoveInfo(st, D, u, mi) {
  var mv = tsMoveDef(u, D, mi), fx = rpgParseFx(mv.effect), sh = tsParseRange(mv.srange), slot = u.mv[mi] || u.mv[0];
  var self = sh.pat === 'S' || (!sh.pat && tsSelfMv(mv, fx));
  var pat = sh.pat || (String(mv.target || '').toLowerCase() === 'aoe' ? 'O' : '');
  return { mv: mv, fx: fx, self: self, shape: sh, pat: pat, rng: sh.t + (sh.t === 'F' ? '' : sh.r) + (sh.pat ? '-' + sh.pat : ''), splash: /^P+$|^M+$/.test(pat), aoe: pat === 'O' || pat === 'L' || pat === 'Q',
    cd: slot.cd || 0, cdTurns: mi <= 0 ? 0 : Math.max(1, Math.ceil((mv.cooldown > 0 ? mv.cooldown : 0) / D.cfg.cdSec)) };      // Tackle (mi 0) không có hồi chiêu
}
/* Chiêu (info) đánh tới ô to từ ô from? */
/* Đánh trúng đơn vị u (kể cả boss 2x2) từ ô from? Trả ô của u nằm trong tầm (ưu tiên ô đầu tiên) hoặc -1. */
function tsHitCell(info, from, u) {
  var cs = tsCells(u);
  for (var i = 0; i < cs.length; i++) if (!info.self && tsInShape(info.shape.t, info.shape.r, from, cs[i])) return cs[i];
  return -1;
}
function tsCanHit(info, from, to) { return !info.self && tsInShape(info.shape.t, info.shape.r, from, to); }
/* Lý do không dùng được chiêu mi ('' = dùng được) */
function tsBlock(st, D, u, mi) {
  var slot = u.mv[mi];
  if (!slot) return 'none';
  if (mi > 0 && u.s.silent > 0) return 'silent';
  if ((slot.cd || 0) > 0) return 'cd';
  return '';
}

/* ---- Bản đồ ---- */
function tsParseMap(code) {
  var out = { fixed: {}, rnd: [], starts: [], zone: -1 };
  String(code || '').split(/[\s,;]+/).forEach(function (raw) {
    var t = raw.trim(); if (!t) return;
    var m;
    if ((m = /^([A-Ja-j])(\d{1,2}):([MNPQRISEmnpqrise.])$/.exec(t))) { var c = tsCellOf(m[1] + m[2]); if (c >= 0) out.fixed[c] = m[3].toUpperCase(); }
    else if ((m = /^([MNPQRISEmnpqrise])[xX*](\d+)$/.exec(t))) out.rnd.push({ t: m[1].toUpperCase(), n: parseInt(m[2], 10) });
    else if ((m = /^start:(.+)$/i.exec(t))) m[1].split('+').forEach(function (s) { var c = tsCellOf(s); if (c >= 0 && out.starts.indexOf(c) < 0) out.starts.push(c); });
    else if ((m = /^zone:([A-Ja-j]\d{1,2})$/i.exec(t))) out.zone = tsCellOf(m[1]);
  });
  return out;
}
/* Cổng dịch chuyển: ô S (cổng vào, bẫy) ghép với ô E (cổng ra) theo thứ tự ô tăng dần: S thứ 1 -> E thứ 1... Dư S hoặc E thì phần dư vô tác dụng. */
function tsPortals_(terr) {
  var ss = [], es = [], i, out = {};
  for (i = 0; i < terr.length; i++) { var ch = terr.charAt(i); if (ch === 'S') ss.push(i); else if (ch === 'E') es.push(i); }
  for (i = 0; i < ss.length && i < es.length; i++) out[ss[i]] = es[i];
  return out;
}
function tsPassable(terr, i) { return terr.charAt(i) !== 'M'; }
function tsConnected(terr, from, need) {
  var seen = {}, q = [from], k = 0; seen[from] = 1;
  while (k < q.length) {
    var cur = q[k++], r = Math.floor(cur / TS_N), c = cur % TS_N;
    for (var d = 0; d < 4; d++) {
      var nr = r + TS_DR[d], nc = c + TS_DC[d]; if (nr < 0 || nc < 0 || nr >= TS_N || nc >= TS_N) continue;
      var ni = nr * TS_N + nc; if (seen[ni] || !tsPassable(terr, ni)) continue; seen[ni] = 1; q.push(ni);
    }
  }
  return need.every(function (i) { return seen[i]; });
}
function tsBuildMap(st, code) {
  var P = tsParseMap(code), N2 = TS_N * TS_N, i;
  var starts = P.starts.slice(0, 3);
  [tsCellOf('J3'), tsCellOf('J5'), tsCellOf('J7')].forEach(function (c) { if (starts.length < 3 && starts.indexOf(c) < 0) starts.push(c); });
  var zr = P.zone >= 0 ? Math.floor(P.zone / TS_N) : 0, zc = P.zone >= 0 ? P.zone % TS_N : 3;
  zr = rpgClamp(zr, 0, TS_N - 3); zc = rpgClamp(zc, 0, TS_N - 3);
  var zone = []; for (var a = 0; a < 3; a++) for (var b = 0; b < 3; b++) zone.push((zr + a) * TS_N + zc + b);
  var base = []; for (i = 0; i < N2; i++) base.push('.');
  Object.keys(P.fixed).forEach(function (k) { base[+k] = P.fixed[k]; });
  starts.concat(zone).forEach(function (c) { base[c] = '.'; });
  var need = starts.concat(zone), terr = base.join('');
  for (var attempt = 0; attempt < 30; attempt++) {
    var arr = base.slice(), free = [];
    for (i = 0; i < N2; i++) if (arr[i] === '.' && need.indexOf(i) < 0) free.push(i);
    P.rnd.forEach(function (rr) {
      for (var k = 0; k < rr.n && free.length; k++) {
        var j = Math.floor(rpgRand(st) * free.length); arr[free[j]] = rr.t; free.splice(j, 1);
      }
    });
    var t2 = arr.join('');
    if (tsConnected(t2, starts[0], need)) { terr = t2; break; }
    if (attempt === 29) terr = base.join('');      // không dựng được: bỏ phần ngẫu nhiên
  }
  return { terrain: terr, starts: starts, zone: zone };
}

/* Số bước đi hiện tại: u.steps (theo SPE gốc), -1 khi chill (ô Băng I), -1 khi slow, +1 khi đang có buff SPE, tối thiểu 1 */
function tsStepsNow(D, u) {
  var b = u.steps > 0 ? u.steps : tsStepsOf(D, u.sid);
  var cut = u.s ? ((u.s.chill > 0 ? 1 : 0) + (u.s.slow > 0 ? 1 : 0)) : 0, g = u.stg && u.stg.spe ? u.stg.spe : null;
  var up = (g && (g.n > 0 || g.p > 0)) || (u.ib && u.ib.some(function (x) { return x.k === 'spe'; })) ? 1 : 0;      // đang được buff SPE (chiêu hoặc vật phẩm): +1 bước, không cộng dồn
  return Math.max(1, b - cut + up);
}
/* ---- Di chuyển: 4 hướng (ngang/dọc), số bước = tsStepsNow, ô N (đầm lầy) vào là phải dừng, đi xuyên đồng đội, địch chặn đường ---- */
function tsReach(st, D, u) {
  var rem = {}, prev = {}, q = [u.pos], mp = (u.s.blind > 0 || u.s.sleep > 0 || u.s.freeze > 0) ? 0 : tsStepsNow(D, u);      // blind: bị trói chân; sleep / freeze: ngủ hoặc đóng băng thì đứng yên, không đi được
  rem[u.pos] = mp;
  while (q.length) {
    q.sort(function (x, y) { return rem[y] - rem[x]; });
    var cur = q.shift(), rc = rem[cur]; if (rc < 1) continue;
    var r = Math.floor(cur / TS_N), c = cur % TS_N;
    for (var d = 0; d < 4; d++) {
      var nr = r + TS_DR[d], nc = c + TS_DC[d]; if (nr < 0 || nc < 0 || nr >= TS_N || nc >= TS_N) continue;
      var ni = nr * TS_N + nc, tch = st.terrain.charAt(ni); if (tch === 'M') continue;
      var o = tsAt(st, ni); if (o && o.side !== u.side) continue;
      var nrem = tch === 'N' ? 0 : Math.max(0, rc - 1);      // đầm lầy N: bước vào là hết bước, phải dừng lại, lượt sau mới đi tiếp
      if (rem[ni] === undefined || nrem > rem[ni]) { rem[ni] = nrem; prev[ni] = cur; if (q.indexOf(ni) < 0) q.push(ni); }
    }
  }
  var dest = [];
  Object.keys(rem).forEach(function (k) { var i = +k, o = tsAt(st, i); if (!o || o === u) dest.push(i); });
  return { rem: rem, prev: prev, dest: dest };
}
function tsPath(reach, from, to) {
  var p = [to], cur = to, g = 0;
  while (cur !== from && reach.prev[cur] !== undefined && g++ < 40) { cur = reach.prev[cur]; p.push(cur); }
  return p.reverse();
}

/* ---- Tạo ván ---- */
function tsScaledStats(sp, lv) {
  return rpgScaled({ hp: sp.hp_base, atk: sp.atk_base, def: sp.def_base, satk: sp.satk_base, sdef: sp.sdef_base, spe: sp.spe_base, crit: sp.crit_base, grow: sp.grow }, lv);
}
function tsMakeUnit(st, D, uid, side, sp, lv, stats, ids, pos) {
  var s2 = {}; Object.keys(stats).forEach(function (k) { s2[k] = stats[k]; });
  s2.hp = Math.max(1, Math.round(stats.hp * (D.cfg.hpMul > 0 ? D.cfg.hpMul : 1)));
  var u = rpgMakeUnit(sp, lv, s2, ids, null, D);
  u.sid = u.sid || sp.id;
  u.uid = uid; u.side = side; u.pos = pos; u.done = false; u.steps = tsStepsOf(D, sp.id);
  u.mv.forEach(function (m) { m.cd = 0; m.max = -1; m.pp = -1; });
  return u;
}
/* team: [{iid, sid, lv, stats, move1, move2}] */
function tsNew(D, team, seed) {
  var cfg = D.cfg, S = D.stage;
  var st = { dm: cfg.dmgMul > 0 ? cfg.dmgMul : 1, hm: cfg.healMul > 0 ? cfg.healMul : 1, rng: seed | 0, turn: 1, wave: 1, phase: 'p', over: false, result: '', n: 0,
    terrain: '', starts: [], zone: [], units: [], queue: [], kills: [], tot: 0, nid: 1, cp: [], items: [], ic: { turns: cfg.itemTurns > 0 ? cfg.itemTurns : 5, heal: cfg.itemHeal >= 0 ? cfg.itemHeal : 30 }, ch: cfg.corpseHeal >= 0 ? cfg.corpseHeal : 10,
    wx: null, wxCycle: { phase: 'off', left: 5 } };
  RPG_CURD = D; RPG_CURST = st;
  var M = tsBuildMap(st, S.map);
  st.terrain = M.terrain; st.starts = M.starts; st.zone = M.zone; st.tp = tsPortals_(M.terrain);
  team.slice(0, 3).forEach(function (t, i) {
    var sp = D.mons[t.sid]; if (!sp) return;
    var u = tsMakeUnit(st, D, 'p' + i, 'p', sp, t.lv, t.stats, [t.move1, t.move2], st.starts[i]);
    u.iid = t.iid; u.hd = t.hd || null; if (t.ab) u.ab = t.ab; st.units.push(u);
  });
  if (S.arena) st.plan = tsPlanWaves_(st, D);
  (st.plan || S.waves || []).forEach(function (w) { if (Array.isArray(w)) w.forEach(function (q) { st.tot += q.boss ? 4 : 1; }); else st.tot += w.boss ? 4 : w.n; });
  tsQueueWave(st, D);
  tsFillZone(st, D, []);
  return st;
}
function tsQueueWave(st, D) {
  var w = (D.stage.waves || [])[st.wave - 1] || { n: 0, lv: 1 }, pool = D.stage.pool && D.stage.pool.length ? D.stage.pool : Object.keys(D.mons);
  st.queue = [];
  if (st.plan) { st.queue = (st.plan[st.wave - 1] || []).map(function (q) { return { sid: q.sid, lv: q.lv, boss: q.boss }; }); return; }
  if (w.boss) { st.queue.push({ sid: tsBossSid_(D, pool), lv: w.lv, boss: 1 }); return; }
  for (var i = 0; i < w.n; i++) st.queue.push({ sid: pool[Math.floor(rpgRand(st) * pool.length)], lv: w.lv });
}
/* Lập trước mọi wave theo luật Đấu trường (stageBuildWavePlan_): wave 1 toàn Common; wave 2 có 1 Rare; wave 3 có 1 Rare + boss Ultra/Legend.
   Số quái mỗi wave = số của màn x TsEnemyMul (boss tính thêm). Level creep = arena.creep + số thứ tự wave (0,1,2); boss = arena.boss.
   Chọn hệ theo trọng số Type Pool, không trùng loài trong 1 wave; thiếu loài đúng độ hiếm thì lấy loài bất kỳ trong pool (không làm hỏng ván). */
function tsPlanWaves_(st, D) {
  var S = D.stage, A = S.arena, pool = S.pool && S.pool.length ? S.pool : Object.keys(D.mons);
  var has = function (id, he) { var m = D.mons[id]; return [m.he, m.he2].some(function (h) { return String(h || '').trim().toLowerCase() === he; }); };
  function pick(rar, used) {
    var fit = pool.filter(function (id) { return D.mons[id] && rar.indexOf(String(D.mons[id].doHiem || '').trim().toLowerCase()) >= 0; });
    var list = fit.filter(function (id) { return !used[id]; });
    if (!list.length) list = fit;
    if (!list.length) return '';
    var buckets = [], total = 0;
    (S.typePool || []).forEach(function (tp) {
      var he = String(tp.type || '').trim().toLowerCase(), w = Number(tp.weight) > 0 ? Number(tp.weight) : 1;
      var c = list.filter(function (id) { return has(id, he); });
      if (c.length) { buckets.push({ w: w, c: c }); total += w; }
    });
    if (buckets.length) {
      var roll = rpgRand(st) * total; list = buckets[buckets.length - 1].c;
      for (var i = 0; i < buckets.length; i++) { roll -= buckets[i].w; if (roll < 0) { list = buckets[i].c; break; } }
    }
    var id = list[Math.floor(rpgRand(st) * list.length)]; used[id] = 1; return id;
  }
  return (S.waves || []).map(function (w, k, all) {
    var used = {}, out = [], rare = k > 0 ? 1 : 0;
    if (w.hasBoss && k === all.length - 1) out.push({ sid: pick(['ultra', 'legend', 'legendary'], used) || tsBossSid_(D, pool), lv: A.boss, boss: 1 });
    for (var i = 0; i < w.n; i++) {
      var sid = pick(i < w.n - rare ? ['common'] : ['rare'], used) || pool[Math.floor(rpgRand(st) * pool.length)];
      out.push({ sid: sid, lv: A.creep + k });
    }
    return out;
  });
}
/* Loài boss: loài mạnh nhất (tổng chỉ số gốc) trong danh sách quái của màn. */
function tsBossSid_(D, pool) {
  var best = null, bv = -1;
  pool.forEach(function (id) {
    var m = D.mons[id]; if (!m) return;
    var v = (m.hp_base || 0) / 10 + (m.atk_base || 0) + (m.def_base || 0) + (m.satk_base || 0) + (m.sdef_base || 0) + (m.spe_base || 0);
    if (v > bv || (v === bv && id < best)) { bv = v; best = id; }
  });
  return best || pool[0];
}
/* Ô trên-trái hợp lệ cho boss 2x2: trong bản đồ, không phải block, không có ai đứng, cách Minimon người chơi >= spawnMinDist ô (nới dần nếu không có). */
function tsBossAnchors_(st, D) {
  var minD = D.cfg.spawnMinDist >= 0 ? D.cfg.spawnMinDist : 3, ps = tsSide(st, 'p'), all = [];
  for (var r = 0; r < TS_N - 1; r++) for (var c = 0; c < TS_N - 1; c++) {
    var a = r * TS_N + c, cells = [a, a + 1, a + TS_N, a + TS_N + 1];
    if (cells.every(function (x) { return st.terrain.charAt(x) !== 'M' && !tsAt(st, x); })) all.push(cells);
  }
  for (var d = minD; d >= 0; d--) {
    var ok = all.filter(function (cells) { return ps.every(function (p) { return cells.every(function (x) { return tsDist(x, p.pos) >= d; }); }); });
    if (ok.length) return ok.map(function (cs) { return cs[0]; });
  }
  return all.map(function (cs) { return cs[0]; });
}
/* Quái xuất hiện NGẪU NHIÊN trên bản đồ: ô trống, địa hình thường (không phải ô hiệu ứng / block), cách mọi Minimon của người chơi tối thiểu cfg.spawnMinDist ô (Chebyshev, mặc định 3).
   Không có ô thỏa thì nới dần khoảng cách để vẫn xếp được quái. */
function tsSpawnCells_(st, D) {
  var minD = D.cfg.spawnMinDist >= 0 ? D.cfg.spawnMinDist : 3, ps = tsSide(st, 'p'), free = [], c, cps = tsCorpseSet_(st);
  for (c = 0; c < TS_N * TS_N; c++) if (st.terrain.charAt(c) === '.' && !tsAt(st, c)) free.push(c);
  for (var d = minD; d >= 0; d--) {
    var ok = free.filter(function (x) { return ps.every(function (p) { return tsDist(x, p.pos) >= d; }); });
    if (ok.length) { var nc = ok.filter(function (x) { return !cps[x]; }); return nc.length ? nc : ok; }
  }
  return free;
}
function tsFillZone(st, D, ev) {
  while (st.queue.length) {
    if (st.queue[0].boss) {
      var be = st.queue[0], bsp = D.mons[be.sid], anc = tsBossAnchors_(st, D); if (!anc.length || !bsp) { st.queue.shift(); continue; }
      st.queue.shift();
      var bcell = anc[Math.floor(rpgRand(st) * anc.length)], buid = 'e' + (st.nid++);
      var bu = tsMakeUnit(st, D, buid, 'e', bsp, be.lv, tsScaledStats(bsp, be.lv), [bsp.move1, bsp.move2], bcell);
      var bm = D.cfg.bossHpMul > 0 ? D.cfg.bossHpMul : 4; bu.hp = bu.maxhp = Math.max(1, Math.round(bu.maxhp * bm));
      bu.boss = 1; bu.big = 1; bu.qd = 0; bu.steps = D.cfg.bossSteps >= 0 ? D.cfg.bossSteps : 2;
      st.units.push(bu);
      ev.push({ t: 'spawn', uid: buid, sid: bsp.id, ten: bsp.ten, lv: be.lv, pos: bcell, hp: bu.hp, maxhp: bu.maxhp, type: bsp.he, type2: bsp.he2 || '', boss: 1, big: 1 }); tsEnter_(st, bu, ev);
      continue;
    }
    var free = tsSpawnCells_(st, D); if (!free.length) break;
    var e = st.queue.shift(), sp = D.mons[e.sid]; if (!sp) continue;
    var j = Math.floor(rpgRand(st) * free.length), cell = free[j], uid = 'e' + (st.nid++);
    var u = tsMakeUnit(st, D, uid, 'e', sp, e.lv, tsScaledStats(sp, e.lv), [sp.move1, sp.move2], cell);
    st.units.push(u);
    ev.push({ t: 'spawn', uid: uid, sid: sp.id, ten: sp.ten, lv: e.lv, pos: cell, hp: u.hp, maxhp: u.maxhp, type: sp.he, type2: sp.he2 || '' }); tsEnter_(st, u, ev);
  }
}

/* ---- Dự báo sát thương (không dùng RNG) ---- */
function tsForecast(st, D, a, d, mi) {
  RPG_CURD = D; RPG_CURST = st;
  var info = tsMoveInfo(st, D, a, mi), mv = info.mv;
  var fixF = info.fx.filter(function (f) { return f.k === 'fix'; })[0];
  if (info.self || !(mv.power > 0 || fixF)) return { dmg: 0, lo: 0, hi: 0, mult: 1, hit: 100, crit: 0, status: true };
  if (fixF) { var hitF = rpgHitPct(a, d, mv.accuracy == null ? 100 : mv.accuracy, mv.he); return { dmg: fixF.n, lo: fixF.n, hi: fixF.n, mult: 1, hit: Math.round(hitF), crit: 0, status: false }; }      // fix[x]: sát thương cố định
  var sp_ = mv.category === 'Special', mult = rpgTypeMult(D.chart, mv.he, d.type, d.type2);
  var base = (rpgEff(a, sp_ ? 'satk' : 'atk') * mv.power / Math.max(rpgEff(d, sp_ ? 'sdef' : 'def'), 1)) * (0.8 + a.lv * 0.05);
  var mm = rpgModMul(a, d, mv.he, mv.category), k = base * mult * st.dm * mm;
  var acc = (mv.accuracy == null ? 100 : mv.accuracy), hit = rpgHitPct(a, d, acc, mv.he);
  var lo = mult === 0 ? 0 : Math.max(1, Math.round(k * 0.85)), hi = mult === 0 ? 0 : Math.max(1, Math.round(k));
  var cr = rpgCritPct(a, cbAll_(info.fx));
  return { dmg: Math.round((lo + hi) / 2), lo: lo, hi: hi, mult: mult, hit: Math.round(hit), crit: Math.round(cr), status: false };
}

/* Trên lưới hiệu ứng không kéo dài "đến hết trận" như Phiêu lưu: đổi mốc FIGHT thành số lượt theo bảng RPG_FX.turns (mốc &0 = PERM giữ đến hết wave). */
function tsNorm_(u) {
  var F = RPG_FX;
  Object.keys(u.s).forEach(function (c) { if (u.s[c] === F.FIGHT) u.s[c] = F.turns[c] || 3; });
  RPG_STG.forEach(function (k) { var g = u.stg[k]; if (g.t === F.FIGHT) g.t = F.stageTurns; });
  (u.mods || []).forEach(function (x) { if (x.t === F.FIGHT) x.t = F.stageTurns; });
}
/* ---- Một đòn của đơn vị a lên d (d = null khi chiêu tự dùng) ---- */
/* Boss: mỗi 1/4 máu đã tiêu diệt = 1 "lần hạ" 1/4 phần thưởng (kills có q:0.25), không cần hạ hết. */
function tsBossQ_(st, d, by) {
  var q = d.hp <= 0 ? 4 : Math.min(3, Math.floor((1 - d.hp / Math.max(1, d.maxhp)) * 4 + 1e-9));
  while ((d.qd || 0) < q) { d.qd = (d.qd || 0) + 1; st.kills.push({ uid: d.uid, lv: d.lv, sid: d.sid, boss: 1, q: 0.25, mhp: Math.round(d.maxhp * 0.25), by: by && by.side === 'p' ? by.uid : '' }); }
}
function tsKill_(st, d, ev, by) {
  if (d.dead_) return; d.dead_ = 1;
  (st.cp = st.cp || []).push({ uid: d.uid, cells: tsCells(d) });      // xác nằm lại bản đồ tới khi có Minimon khác đi vào ô
  ev.push({ t: 'faint', who: d.uid, pos: d.pos });
  if (d.boss) { tsBossQ_(st, d, by); return; }
  if (d.side === 'e') st.kills.push({ uid: d.uid, lv: d.lv, sid: d.sid, boss: d.boss ? 1 : 0, mhp: d.maxhp, by: by && by.side === 'p' ? by.uid : '' });      // by = đơn vị hạ gục (rỗng nếu do độc/bỏng/phản đòn)
}
function tsHit_(st, D, a, d, mv, mi, pw, cb, ev, fx) {
  var fixF = fx.filter(function (f) { return f.k === 'fix'; })[0];
  var r = fixF ? { dmg: fixF.n, crit: false, mult: 1, fix: true } : rpgCalc(st, D, a, d, pw, mv.he, mi === 0, cb, mv.category, fx, mv.tags);
  var sb = (!r.fix && r.dmg > 0 && a !== d) ? rpgSummonBonus_(st, a, d, D) : 0;      // giáp Summon của người đánh: bonus riêng cho TỪNG mục tiêu / từng đòn trúng, đúng 1 lần (tsHit_ được gọi mỗi mục tiêu)
  if (sb > 0) r = Object.assign({}, r, { dmg: r.dmg + sb });
  var n = rpgAbsorb_(d, d.uid, r.dmg, ev), real = Math.min(n, d.hp);      // giáp armor hấp thụ trước
  d.hp = Math.max(0, d.hp - n);
  a.dd = (a.dd || 0) + real; d.dt = (d.dt || 0) + real;        // điểm đóng góp chia XP: sát thương gây ra / gánh chịu (máu thật mất, không tính phần thừa)
  if (n > 0 || !(r.dmg > 0)) ev.push({ t: 'dmg', who: d.uid, n: n, crit: r.crit, mult: r.mult, hp: d.hp, dby: r.dby || undefined, sb: sb || undefined });
  rpgAbAbsorbHeal_(d, d.uid, r, ev);      // Ability hấp thụ hệ: hồi máu
  if (d.boss && d.hp > 0) tsBossQ_(st, d, a);
  rpgThorn_(a, a.uid, d, d.uid, n, ev, mv.category);       // thorn / reflect: phản sát thương cho người đánh
  rpgAbHit_(st, a, a.uid, d, d.uid, n, r, mv, mi === 0, ev);      // Ability: trigger
  return n;
}
function cbAll_(fx) { var c = 0; fx.forEach(function (f) { if (f.k === 'movecrit') c += f.n; }); return c; }
/* push: đẩy tgt ra xa src n ô theo trục chính (dọc nếu bằng nhau); dừng khi gặp tường M / ô có người / mép bản đồ */
/* Minimon u vừa dừng ở ô mới: nếu ô đó (hoặc 1 ô của boss) có xác thì xác biến mất và u được hồi st.ch % máu tối đa (TsCorpseHeal, mặc định 10). */
function tsEnter_(st, u, ev) {
  var wx = rpgWxAct_(st);
  if (wx && wx.code === 'sun' && rpgWxHasType_(u, ['Grass', 'Fire']) && u.s.recharge > 0) { delete u.s.recharge; ev.push({ t: 'cure', who: u.uid, code: 'recharge' }); }
  if (wx && wx.code === 'rain' && u.s.burn > 0) { delete u.s.burn; ev.push({ t: 'cure', who: u.uid, code: 'burn' }); }
  tsPickItem_(st, u, ev);
  if (!st.cp || !st.cp.length || u.hp <= 0) return;
  var mine = tsCells(u), gone = [];
  st.cp = st.cp.filter(function (c) { var x = c.cells.some(function (k) { return mine.indexOf(k) >= 0; }); if (x) gone.push(c.uid); return !x; });
  if (!gone.length) return;
  var n = Math.round(Math.min(u.maxhp * (st.ch || 0) / 100, u.maxhp - u.hp)); if (n > 0) u.hp += n;
  ev.push({ t: 'corpse', who: u.uid, gone: gone, n: n, hp: u.hp });
}
/* ---- Item rơi trên bản đồ (chỉ Minimon của người chơi nhặt được, đứng dừng đúng ô có item) ----
   D.drops = [{id, k, m}]: k = hp/atk/def/satk/sdef/spe/crit (nhân chỉ số với m trong st.ic.turns lượt) hoặc 'heal' (hồi st.ic.heal % máu tối đa).
   st.items = [{pos, id, k, m}] ; u.ib = [{id, k, d, t}] (d = lượng đã cộng vào chỉ số, t = số lượt còn lại). */
function tsDropItems_(st, D, ev) {
  var cfg = D.cfg, pool = D.drops || []; if (!pool.length) return;
  var every = Math.max(1, Math.round(cfg.itemEvery || 2)); if (st.turn % every !== 0) return;
  var cap = Math.max(1, Math.round(cfg.itemCap || 6)), room = cap - st.items.length; if (room <= 0) return;
  var mn = Math.max(1, Math.round(cfg.itemMin || 1)), mx = Math.max(mn, Math.round(cfg.itemMaxDrop || 3));
  var n = Math.min(room, mn + Math.floor(rpgRand(st) * (mx - mn + 1)));
  var used = {}; st.items.forEach(function (x) { used[x.pos] = 1; }); (st.cp || []).forEach(function (c) { c.cells.forEach(function (k) { used[k] = 1; }); });
  var free = []; for (var i = 0; i < TS_N * TS_N; i++) if (!used[i] && st.terrain.charAt(i) !== 'M' && !tsAt(st, i)) free.push(i);
  var out = [];
  for (var k = 0; k < n && free.length; k++) {
    var pos = free.splice(Math.floor(rpgRand(st) * free.length), 1)[0], d = pool[Math.floor(rpgRand(st) * pool.length)];
    var it = { pos: pos, id: d.id, k: d.k, m: d.m }; st.items.push(it); out.push(it);
  }
  if (out.length) ev.push({ t: 'drop', items: out });
}
function tsPickItem_(st, u, ev) {
  if (!st.items || !st.items.length || u.side !== 'p' || u.hp <= 0) return;
  var mine = tsCells(u), got = [];
  st.items = st.items.filter(function (x) { if (mine.indexOf(x.pos) >= 0) { got.push(x); return false; } return true; });
  got.forEach(function (x) {
    if (x.k === 'heal') {
      var n = Math.round(Math.min(u.maxhp * st.ic.heal / 100, u.maxhp - u.hp)); if (n > 0) u.hp += n;
      ev.push({ t: 'pick', who: u.uid, id: x.id, pos: x.pos, k: 'heal', n: n, hp: u.hp }); return;
    }
    u.ib = u.ib || [];
    u.ib = u.ib.filter(function (b) { if (b.k !== x.k) return true; tsIbRevert_(u, b); return false; });      // cùng chỉ số: làm mới, không cộng dồn
    var d;
    if (x.k === 'hp') { d = Math.round(u.maxhp * (x.m - 1)); u.maxhp += d; u.hp += d; }
    else { d = Math.round(u[x.k] * (x.m - 1) * 100) / 100; u[x.k] += d; }
    u.ib.push({ id: x.id, k: x.k, d: d, t: st.ic.turns });
    ev.push({ t: 'pick', who: u.uid, id: x.id, pos: x.pos, k: x.k, d: d, turns: st.ic.turns, hp: u.hp, maxhp: u.maxhp });
  });
}
function tsIbRevert_(u, b) {
  if (b.k === 'hp') { u.maxhp = Math.max(1, u.maxhp - b.d); if (u.hp > u.maxhp) u.hp = u.maxhp; if (u.hp < 1 && u.hp !== 0) u.hp = 1; }
  else u[b.k] -= b.d;
}
/* Đầu mỗi lượt của người chơi: trừ 1 lượt buff, hết thì trả chỉ số về cũ. */
function tsTickItems_(st, ev) {
  st.units.forEach(function (u) {
    if (!u.ib || !u.ib.length) return;
    u.ib = u.ib.filter(function (b) {
      b.t--; if (b.t > 0) return true;
      tsIbRevert_(u, b); ev.push({ t: 'ibend', who: u.uid, id: b.id, k: b.k, hp: u.hp, maxhp: u.maxhp }); return false;
    });
  });
}
function tsCorpseSet_(st) { var s = {}; (st.cp || []).forEach(function (c) { c.cells.forEach(function (k) { s[k] = 1; }); }); return s; }
function tsPush_(st, src, tgt, n, ev) {
  if (tgt.big || tgt.s.blind > 0) return;        // boss đứng yên, không bị đẩy; đang blind (trói chân) cũng không bị đẩy (giống move)
  if (tgt.ab && tgt.ab.immune && tgt.ab.immune.indexOf('push') >= 0) { ev.push({ t: 'immune', who: tgt.uid, code: 'push' }); return; }
  var dr = Math.floor(tgt.pos / TS_N) - Math.floor(src.pos / TS_N), dc = tgt.pos % TS_N - src.pos % TS_N;
  if (!dr && !dc) return;
  var sr = 0, sc = 0; if (Math.abs(dr) >= Math.abs(dc)) sr = dr > 0 ? 1 : -1; else sc = dc > 0 ? 1 : -1;
  var path = [tgt.pos], r = Math.floor(tgt.pos / TS_N), c = tgt.pos % TS_N;
  for (var i = 0; i < n; i++) {
    var nr = r + sr, nc = c + sc; if (nr < 0 || nc < 0 || nr >= TS_N || nc >= TS_N) break;
    var ni = nr * TS_N + nc; if (st.terrain.charAt(ni) === 'M' || tsAt(st, ni)) break;
    r = nr; c = nc; path.push(ni);
  }
  if (path.length > 1) { tgt.pos = path[path.length - 1]; ev.push({ t: 'push', who: tgt.uid, path: path }); tsEnter_(st, tgt, ev); }
  else ev.push({ t: 'push', who: tgt.uid, path: path, blocked: true });
}
/* move: mover tiến n ô về phía ref (n<0: lùi ra xa ref) theo trục chính (dọc nếu bằng nhau); dừng khi gặp tường M / ô có người / mép bản đồ. Boss (2x2) không di chuyển. */
function tsMove_(st, mover, ref, n, ev) {
  if (mover.big || !ref || mover.s.blind > 0) return;      // đang bị blind: không bị dịch chuyển
  var dr = Math.floor(ref.pos / TS_N) - Math.floor(mover.pos / TS_N), dc = ref.pos % TS_N - mover.pos % TS_N;
  if (!dr && !dc) return;
  var sr = 0, sc = 0; if (Math.abs(dr) >= Math.abs(dc)) sr = dr > 0 ? 1 : -1; else sc = dc > 0 ? 1 : -1;
  if (n < 0) { sr = -sr; sc = -sc; }
  var steps = Math.max(1, Math.round(Math.abs(n))), path = [mover.pos], r = Math.floor(mover.pos / TS_N), c = mover.pos % TS_N;
  for (var i = 0; i < steps; i++) {
    var nr = r + sr, nc = c + sc; if (nr < 0 || nc < 0 || nr >= TS_N || nc >= TS_N) break;
    var ni = nr * TS_N + nc; if (st.terrain.charAt(ni) === 'M' || tsAt(st, ni)) break;
    r = nr; c = nc; path.push(ni);
  }
  if (path.length > 1) { mover.pos = path[path.length - 1]; ev.push({ t: 'move', who: mover.uid, path: path, n: n }); tsEnter_(st, mover, ev); }
  else ev.push({ t: 'move', who: mover.uid, path: path, n: n, blocked: true });
}
/* Thực hiện các hiệu ứng move của chiêu (order: 'after' = di chuyển trước khi gây dame, còn lại = sau khi gây dame). @self = người tung tiến/lùi so với mục tiêu d; @target = mục tiêu bị kéo lại gần người tung (x<0: đẩy ra xa) */
function tsDoMoves_(st, a, d, fx, order, ev) {
  fx.forEach(function (f) {
    if (f.k !== 'move' || (f.order === 'after') !== (order === 'after')) return;
    if (f.rate < 100 && rpgRand(st) * 100 >= f.rate) return;
    if (f.scopes.indexOf('self') >= 0 && a.hp > 0 && d) tsMove_(st, a, d, f.n, ev);
    if (f.scopes.indexOf('target') >= 0 && d && d.hp > 0 && !(d.s.hidden > 0 || d.s.shield > 0)) tsMove_(st, d, a, f.n, ev);
  });
}
/* Kẻ địch đang khiêu khích (taunt) mà u có thể đánh tới (từ ô nào đó u đi được, bằng chiêu dùng được): u buộc phải nhắm vào nhóm này */
function tsTaunters(st, D, u, reach) {
  var out = [], foes = tsSide(st, u.side === 'p' ? 'e' : 'p').filter(function (f) { return f.s.taunt > 0 && !(f.s.hidden > 0) && !rpgTauntImmune(u); });
  if (!foes.length) return out;
  reach = reach || tsReach(st, D, u);
  foes.forEach(function (f) {
    for (var mi = 0; mi < u.mv.length; mi++) {
      if (tsBlock(st, D, u, mi)) continue;
      var info = tsMoveInfo(st, D, u, mi); if (info.self) continue;
      for (var i = 0; i < reach.dest.length; i++) if (tsCanHit(info, reach.dest[i], f.pos)) { if (out.indexOf(f) < 0) out.push(f); return; }
    }
  });
  return out;
}
function tsAttack_(st, D, a, mi, d, ev) {
  RPG_CURD = D; RPG_CURST = st;
  var F = RPG_FX, uid = a.uid; RPG_SUMD = D;      // Summon (giáp + bonus) cần D (Minimon/chiêu/Config) khi áp hiệu ứng
  if (a.hp <= 0) return;
  var wasProt = a.protN || 0; a.protN = 0; a.rolls = a.rolls || {};
  if (a.s.flinch > 0) { ev.push({ t: 'skip', who: uid, why: 'flinch' }); return; }
  if (a.s.recharge > 0) { ev.push({ t: 'skip', who: uid, why: 'recharge' }); return; }
  if (a.s.fear > 0) { ev.push({ t: 'skip', who: uid, why: 'fear' }); return; }
  if (a.s.sleep > 0) {
    if (a.s.sleep >= F.PERM) { ev.push({ t: 'skip', who: uid, why: 'sleep' }); return; }
    var p = F.sleepWake0 + F.sleepWakeStep * a.sleepRolls; a.sleepRolls++;
    if (rpgRand(st) < p) { a.s.sleep = 0; ev.push({ t: 'wake', who: uid }); }
    else { ev.push({ t: 'skip', who: uid, why: 'sleep' }); return; }
  }
  if (a.s.freeze > 0) {
    var thaw = false;
    if (a.s.freeze < F.PERM) {
      var pf = F.freezeThaw0 + F.recoverStep * (a.rolls.freeze || 0); a.rolls.freeze = (a.rolls.freeze || 0) + 1;
      if (rpgRand(st) < pf) { delete a.s.freeze; ev.push({ t: 'cure', who: uid, code: 'freeze' }); thaw = true; }
    }
    if (!thaw) { ev.push({ t: 'skip', who: uid, why: 'freeze' }); return; }
  }
  if (a.s.para > 0 && rpgRand(st) < F.paraSkip) { ev.push({ t: 'skip', who: uid, why: 'para' }); return; }
  if (a.s.silent > 0 && mi > 0) { mi = 0; ev.push({ t: 'silenced', who: uid }); }
  var info = tsMoveInfo(st, D, a, mi), mv = info.mv, slot = a.mv[mi] || a.mv[0], fx = info.fx;
  if (a.s.confuse > 0) {
    if (a.s.confuse < F.PERM) {
      var pc = F.confuseRecover0 + F.recoverStep * (a.rolls.confuse || 0); a.rolls.confuse = (a.rolls.confuse || 0) + 1;
      if (rpgRand(st) < pc) { delete a.s.confuse; ev.push({ t: 'cure', who: uid, code: 'confuse' }); }
    }
    if (a.s.confuse > 0 && rpgRand(st) < F.confuseSelf) {
      var cr = rpgCalc(st, D, a, a, Math.max(mv.power, 40), mv.he, false, 0), cd = Math.max(1, Math.round(cr.dmg * F.confuseDmg));
      a.hp = Math.max(0, a.hp - cd); ev.push({ t: 'confused', who: uid, n: cd, hp: a.hp });
      if (a.hp <= 0) tsKill_(st, a, ev);
      return;
    }
  }
  // Không có kiểu "ẩn rồi ra đòn" trên lưới: bỏ hiệu ứng hidden đi kèm đòn gây sát thương
  if (mv.power > 0) fx = fx.filter(function (f) { return !(f.k === 'status' && f.code === 'hidden'); });
  slot.cd = info.cdTurns;
  var tgt = String(mv.target || '').toLowerCase();
  ev.push({ t: 'use', who: uid, mv: mv.id, name: mv.ten, type: mv.he, from: a.pos, to: d ? d.pos : a.pos, self: info.self, aoe: info.aoe ? 1 : 0 });
  if (mv.power <= 0 && fx.some(function (f) { return f.k === 'status' && (f.code === 'hidden' || f.code === 'shield'); })) {
    if (wasProt > 0 && !(rpgRand(st) < Math.pow(0.5, wasProt))) { ev.push({ t: 'protfail', who: uid }); return; }
    a.protN = wasProt + 1;
  }
  if (info.self || !d) {
    rpgFx(st, a, uid, a, uid, fx, 0, ev);
    fx.forEach(function (f) {       // push@self: tự lùi x ô khỏi kẻ địch gần nhất
      if (f.k !== 'push' || f.scopes.indexOf('self') < 0 || a.hp <= 0) return;
      var nf = null, nd = 99; tsSide(st, a.side === 'p' ? 'e' : 'p').forEach(function (o) { var dd = tsDist(a.pos, o.pos); if (dd < nd) { nd = dd; nf = o; } });
      if (nf) tsPush_(st, nf, a, f.n, ev);
    });
    fx.forEach(function (f) {       // move@self (chiêu tự dùng, không có mục tiêu): tiến/lùi so với kẻ địch gần nhất
      if (f.k !== 'move' || f.scopes.indexOf('self') < 0 || a.hp <= 0) return;
      if (f.rate < 100 && rpgRand(st) * 100 >= f.rate) return;
      var nf2 = null, nd2 = 99; tsSide(st, a.side === 'p' ? 'e' : 'p').forEach(function (o) { var dd = tsDist(a.pos, o.pos); if (dd < nd2) { nd2 = dd; nf2 = o; } });
      if (nf2) tsMove_(st, a, nf2, f.n, ev);
    });
    tsNorm_(a); return;
  }
  var acc = (mv.accuracy === undefined || mv.accuracy === null) ? 100 : mv.accuracy;
  function accPr_(x) { return rpgHitPct(a, x, acc, mv.he) / 100; }
  var victims = [d], vfx = {};
  var hasA2 = false, hasT2 = false;
  fx.forEach(function (f) { f.scopes.forEach(function (sc) { if (sc === 'ali') hasA2 = true; else if (sc === 'target') hasT2 = true; else if (sc === 'all') { hasA2 = true; hasT2 = true; } }); });
  var foeOk2 = hasT2 || !hasA2, allyOk2 = hasA2;
  if (info.pat === 'O') {
    var list = [];
    st.units.forEach(function (o) {
      if (o === a || o.hp <= 0 || o === d) return;
      if (!((o.side !== a.side && foeOk2) || (o.side === a.side && allyOk2))) return;
      if (tsHitCell(info, a.pos, o) >= 0) list.push(o);
    });
    list.sort(function (x, y) { return (tsDist(a.pos, x.pos) - tsDist(a.pos, y.pos)) || (x.uid < y.uid ? -1 : (x.uid > y.uid ? 1 : 0)); });
    list.forEach(function (o) { victims.push(o); vfx[o.uid] = 1; });
  } else if (info.pat === 'L' || info.pat === 'Q') {
    var halfW = info.pat === 'Q' ? 2 : 1;
    var lbCells = tsLineBeamCells(info.shape.t, info.shape.r, a.pos, d.pos, halfW);
    var lbSet = {}; lbCells.forEach(function (c) { lbSet[c] = 1; });
    st.units.forEach(function (o) {
      if (o === a || o.hp <= 0 || o === d) return;
      if (!((o.side !== a.side && foeOk2) || (o.side === a.side && allyOk2))) return;
      if (tsCells(o).some(function (c) { return !!lbSet[c]; })) { victims.push(o); vfx[o.uid] = 1; }
    });
  } else if (info.pat === 'D') {      // Double: chỉ tung độ trúng cho mục tiêu chính, trúng thì mục tiêu phụ trúng theo; ẩn thân không bị chọn (trừ pierce); khiên vẫn chặn riêng từng mục tiêu
    var pierce = fx.some(function (f) { return f.pierce; });
    if (d.s.hidden > 0 && !pierce) { ev.push({ t: 'miss', who: uid, why: 'hidden', tgt: d.uid }); return; }
    if (!(rpgRand(st) < accPr_(d))) { ev.push({ t: 'miss', who: uid, why: 'miss', tgt: d.uid }); return; }
    var dList = [];
    st.units.forEach(function (o) {
      if (o === a || o.hp <= 0 || o === d || (o.s.hidden > 0 && !pierce)) return;
      if (!((o.side !== a.side && foeOk2) || (o.side === a.side && allyOk2))) return;
      if (tsHitCell(info, a.pos, o) >= 0) dList.push(o);
    });
    if (dList.length > 0) {
      var pick = dList[Math.floor(rpgRand(st) * dList.length)];
      victims.push(pick); vfx[pick.uid] = 1;
    }
  } else {
    if (d.s.hidden > 0 && !fx.some(function (f) { return f.pierce; })) { ev.push({ t: 'miss', who: uid, why: 'hidden', tgt: d.uid }); return; }
    if (d.s.shield > 0) { ev.push({ t: 'shield', who: d.uid }); return; }
    if (!(rpgRand(st) < accPr_(d))) { ev.push({ t: 'miss', who: uid, why: 'miss', tgt: d.uid }); return; }
  }
  if (info.splash) {
    var spRad = info.pat.length, spType = info.pat[0] === 'M' ? 'B' : 'A';
    tsCells(d).forEach(function (dcell) {
      for (var ci = 0; ci < TS_N * TS_N; ci++) {
        if (!tsInShape(spType, spRad, dcell, ci)) continue;
        var o = tsAt(st, ci); if (!o || o === a || victims.indexOf(o) >= 0) continue;
        if ((o.side !== a.side && foeOk2) || (o.side === a.side && allyOk2)) { victims.push(o); vfx[o.uid] = 1; }
      }
    });
  }
  var fixM = fx.some(function (f) { return f.k === 'fix'; });
  var extra = (mv.power > 0 || fixM) ? rpgReCount(st, fx) : 0;       // re[x]: số đòn tấn công thêm (mỗi nạn nhân cùng số lần)
  victims.forEach(function (v) {
    if (v.hp <= 0 || a.hp <= 0) return;
    if (info.aoe) {
      ev.push({ t: 'aim', who: uid, tgt: v.uid });
      if (v.s.hidden > 0 && !fx.some(function (f) { return f.pierce; })) { ev.push({ t: 'miss', who: uid, why: 'hidden', tgt: v.uid }); return; }
      if (v.s.shield > 0) { ev.push({ t: 'shield', who: v.uid }); return; }
      if (!(rpgRand(st) < accPr_(v))) { ev.push({ t: 'miss', who: uid, why: 'miss', tgt: v.uid }); return; }
    } else if (info.pat === 'D') {
      ev.push({ t: 'aim', who: uid, tgt: v.uid });
      if (v.s.shield > 0) { ev.push({ t: 'shield', who: v.uid }); return; }
    }
    var fxv = fx;
    if (vfx[v.uid]) fxv = fx.filter(function (f) { return f.scopes.some(function (sc) { return sc === 'all' || (v.side === a.side ? sc === 'ali' : sc === 'target'); }); }).map(function (f) { var g = {}; Object.keys(f).forEach(function (k) { g[k] = f[k]; }); g.scopes = ['target']; return g; });
    if (v === d) tsDoMoves_(st, a, d, fx, 'after', ev);       // move#after: di chuyển trước rồi mới gây dame
    var dmg = 0, mir = (mv.power > 0 || fixM) && mi !== 0 && v.s.mirror > 0;
    if (mir) ev.push({ t: 'mirror', who: v.uid });       // mirror: miễn nhiễm sát thương chiêu (trừ Tackle)
    if ((mv.power > 0 || fixM) && !mir) {
      var cb = 0; fx.forEach(function (f) { if (f.k === 'movecrit') cb += f.n; });
      dmg = tsHit_(st, D, a, v, mv, mi, mv.power, cb, ev, fxv);
      if (v.hp <= 0 && !v.faint_) { v.faint_ = 1; tsKill_(st, v, ev, a); }
    }
    if (v.hp > 0 || mv.power <= 0) rpgFx(st, a, uid, v, v.uid, fxv, dmg, ev);
    for (var xi = 0; xi < extra && v.hp > 0 && a.hp > 0 && !mir; xi++) {
      dmg = tsHit_(st, D, a, v, mv, mi, mv.power * (tgt === 'aoe' ? F.aoeMul : 1), cbAll_(fx), ev, fxv);
      if (v.hp > 0) rpgFx(st, a, uid, v, v.uid, fxv, dmg, ev);
    }
    if (v === d) tsDoMoves_(st, a, d, fx, 'before', ev);       // move (mặc định): gây dame xong mới di chuyển
    fxv.forEach(function (f) {       // push[x]: lùi x ô (mặc định đẩy mục tiêu ra xa người đánh; @self = người đánh lùi khỏi mục tiêu)
      if (f.k !== 'push' || (f.rate < 100 && rpgRand(st) * 100 >= f.rate)) return;
      if (f.scopes.indexOf('target') >= 0 && v.hp > 0 && !(v.s.hidden > 0 || v.s.shield > 0)) tsPush_(st, a, v, f.n, ev);
      if (f.scopes.indexOf('self') >= 0 && a.hp > 0) tsPush_(st, v, a, f.n, ev);
    });
    if (v.hp <= 0 && !v.faint_) { v.faint_ = 1; tsKill_(st, v, ev, a); }       // ko / hpo / re có thể hạ mục tiêu
    if (a.hp <= 0) tsKill_(st, a, ev);
    tsNorm_(v);
  });
  tsNorm_(a);
}

/* ---- Phản đòn bằng Tackle ---- */
/* d (đứng ở ô của nó) có đánh trả được a khi a đứng ở ô aPos không? mi = chiêu a vừa dùng. */
function tsCounterCan(st, D, a, d, mi, aPos) {
  if (!d || d.hp <= 0 || d.side === a.side || d.ct) return false;
  if (d.s.sleep > 0 || d.s.freeze > 0 || d.s.flinch > 0 || d.s.recharge > 0 || d.s.fear > 0) return false;
  var info = tsMoveInfo(st, D, a, mi); if (info.self) return false;
  if (!(info.mv.power > 0 || info.fx.some(function (f) { return f.k === 'fix'; }))) return false;      // chiêu trạng thái không bị phản
  var sh = tsParseRange(tsMoveDef(d, D, 0).srange), at = a.big ? tsBossCells_(aPos === undefined ? a.pos : aPos) : [aPos === undefined ? a.pos : aPos];
  return tsCells(d).some(function (from) { return at.some(function (to) { return tsInShape(sh.t, sh.r, from, to); }); });
}
function tsCounter_(st, D, d, a, ev) {
  RPG_CURD = D; RPG_CURST = st; RPG_SUMD = D;
  var mv = tsMoveDef(d, D, 0), fx = rpgParseFx(mv.effect);
  d.ct = 1;
  ev.push({ t: 'counter', who: d.uid, tgt: a.uid, from: d.pos, to: a.pos, type: mv.he, name: mv.ten });
  if (a.s.hidden > 0 && !fx.some(function (f) { return f.pierce; })) { ev.push({ t: 'miss', who: d.uid, why: 'hidden', tgt: a.uid }); return; }
  if (a.s.shield > 0) { ev.push({ t: 'shield', who: a.uid }); return; }
  var acc = (mv.accuracy === undefined || mv.accuracy === null) ? 100 : mv.accuracy;
  if (!(rpgRand(st) < rpgHitPct(d, a, acc, mv.he) / 100)) { ev.push({ t: 'miss', who: d.uid, why: 'miss', tgt: a.uid }); return; }
  var dmg = tsHit_(st, D, d, a, mv, 0, mv.power, cbAll_(fx), ev, fx);
  if (a.hp > 0) rpgFx(st, d, d.uid, a, a.uid, fx, dmg, ev);
  if (a.hp <= 0 && !a.faint_) { a.faint_ = 1; tsKill_(st, a, ev, d); }
  if (d.hp <= 0 && !d.faint_) { d.faint_ = 1; tsKill_(st, d, ev, a); }      // gai / phản sát thương
  tsNorm_(a); tsNorm_(d);
}

/* ---- Quét hết lượt của một phe: sát thương theo thời gian, hiệu ứng ô P/Q/R, trừ lượt hộ vệ ---- */
/* Ability: ON_ENTER (lần đầu đơn vị có mặt ở một nhịp/hành động) và ON_TURN_END (cuối phase / nhịp hiệu ứng TD). Đối thủ = mọi đơn vị còn sống của phe kia. */
function tsAbId_(o) { return o.uid; }
function tsAbEnterAll_(st, ev) {
  st.units.forEach(function (u) {
    if (!u.ab || u.entered || u.hp <= 0) return;
    u.entered = 1; rpgAbTrig_(st, 'enter', u, u.uid, tsSide(st, u.side === 'p' ? 'e' : 'p'), tsAbId_, { mult: 1, power: 0 }, ev);
  });
}
function tsAbTurnEnd_(st, side, ev) {
  tsSide(st, side).forEach(function (u) { if (u.ab) rpgAbTrig_(st, 'turnend', u, u.uid, tsSide(st, side === 'p' ? 'e' : 'p'), tsAbId_, { mult: 1, power: 0 }, ev); });
}
function tsEndPhase_(st, D, side, ev) {
  RPG_CURD = D; RPG_CURST = st;
  var F = RPG_FX, us = tsSide(st, side);
  tsAbEnterAll_(st, ev); tsAbTurnEnd_(st, side, ev);      // Ability
  us.forEach(function (u) {
    ['burn', 'poison', 'blind'].forEach(function (c) {
      if (u.s[c] > 0 && u.hp > 0) {
        var n = Math.max(1, Math.round(u.maxhp * (c === 'burn' ? F.burnDot : c === 'poison' ? F.poisonDot : F.blindDot) * ((u.stk && u.stk[c]) || 1)));
        if (u.s.shield > 0) { ev.push({ t: 'shield', who: u.uid }); return; } n = rpgAbsorb_(u, u.uid, n, ev); if (!(n > 0)) return;      // bỏng, độc 3%/lượt; khiên chặn nhịp, giáp hấp thụ
        u.hp = Math.max(0, u.hp - n); ev.push({ t: 'dot', who: u.uid, code: c, n: n, hp: u.hp });
        if (u.hp <= 0) tsKill_(st, u, ev);
      }
    });
  });
  tsSide(st, side).forEach(function (u) {
    var t = u.boss ? '.' : st.terrain.charAt(u.pos);      // boss miễn nhiễm hiệu ứng ô sân (chỉ bị chặn bởi ô block)
    if (t === 'P' || t === 'Q') {
      var code = t === 'P' ? 'burn' : 'poison';
      ev.push({ t: 'terrain', who: u.uid, kind: t });
      rpgApplyOne(st, u, u.uid, u, u.uid, { k: 'status', code: code, rate: 100, scopes: ['self'], scope: 'self' }, 0, ev); tsNorm_(u);
      if (u.s[code] > 0) { u.late = u.late || {}; u.late[code] = 1; }      // bỏng/độc từ ô sân: không trừ lượt ngay trong phase vừa dính
    } else if (t === 'I') {
      ev.push({ t: 'terrain', who: u.uid, kind: 'I' }); u.s.chill = 4;      // 4 vì cuối phase này trừ 1 ngay: còn 3 lượt bị chậm
    } else if (t === 'R') {
      var cured = [];
      TS_BAD.forEach(function (c) { if (u.s[c] > 0 && !(c === 'freeze' && rpgWxSnow_(st))) { delete u.s[c]; cured.push(c); } });
      RPG_STG.forEach(function (k) { var g = u.stg[k]; if (g.n < 0) { g.n = 0; cured.push('stat'); } });
      u.sleepRolls = 0; u.rolls = {};
      if (cured.length) ev.push({ t: 'terrain', who: u.uid, kind: 'R', cured: cured });
    }
    if (t === 'S' && st.tp && st.tp[u.pos] !== undefined) tsTeleport_(st, u, st.tp[u.pos], ev);
    Object.keys(u.s).forEach(function (c) {
      if (c === 'freeze' && rpgWxSnow_(st)) return;
      if (c === 'hidden' || c === 'shield' || c === 'mirror' || c === 'thorn' || c === 'taunt' || c === 'reflect' || c === 'armor') return;      // hộ vệ trừ ở đầu lượt kế của chủ, để che qua cả lượt địch
      if (u.late && u.late[c]) { delete u.late[c]; return; }      // recharge/flinch/blind vừa áp trong phase của chính chủ: chưa trừ, hiệu lực từ phase sau
      if (u.s[c] > 0 && u.s[c] < F.FIGHT) { u.s[c]--; if (u.s[c] <= 0) { delete u.s[c]; ev.push({ t: 'cure', who: u.uid, code: c }); } }
    });
    RPG_STG.forEach(function (k) { var g = u.stg[k]; if (g.t > 0 && g.t < F.FIGHT) { g.t--; if (g.t <= 0) { g.n = 0; g.p = 0; g.t = 0; } } });
    if (u.mods && u.mods.length) { u.mods.forEach(function (x) { if (x.t < F.FIGHT) x.t--; }); u.mods = u.mods.filter(function (x) { return x.t > 0; }); }
  });
  if (side === 'e') tsWxTurnEnd_(st, D, ev);
}
function tsWxPick_(str, st) {
  var slots = String(str || '').split(',').map(function (x) { return x.trim().toLowerCase(); }).filter(Boolean);
  if (!slots.length) return '';
  var s = slots[Math.floor(rpgRand(st) * slots.length)]; if (s === 'none' || s === '0' || s === '-') return '';
  var choices = s.split('/').map(function (x) { return x.trim(); }).filter(Boolean);
  return choices.length ? choices[Math.floor(rpgRand(st) * choices.length)] : '';
}
function tsWxTurnEnd_(st, D, ev) {
  if (st.tdMode) {
    if (st.wx && !st.wx.stage && st.wx.left < RPG_FX.PERM) { st.wx.left--; if (st.wx.left <= 0) rpgWxEnd_(st, 'time', ev); }
    return;
  }
  var w = rpgWxAct_(st);
  if (w) st.units.forEach(function (u) {
    if (u.hp <= 0) return;
    if ((u.type || u.type2) && ['sand', 'hail', 'snow'].indexOf(w.code) >= 0) {
      var immune = w.code === 'sand' ? ['Ground', 'Rock'] : ['Ice'];
      var extra = (w.code === 'hail' && rpgWxHasType_(u, ['Flying'])) || (w.code === 'snow' && rpgWxHasType_(u, ['Dragon']));
      if (!rpgWxHasType_(u, immune)) { var loss = Math.min(u.hp, Math.max(1, Math.round(u.maxhp * .04 * (extra ? 2 : 1)))); u.hp -= loss; ev.push({ t: 'wxhp', who: u.uid, code: w.code, n: loss, hp: u.hp }); if (u.hp <= 0) tsKill_(st, u, ev); }
    }
    if (w.code === 'storm' && !rpgWxHasType_(u, ['Electric']) && rpgRand(st) < Math.min(1, .05 * RPG_FX.secPerTurn))
      rpgApplyOne(st, u, u.uid, u, u.uid, { k: 'status', code: 'para', rate: 100, time: 5, scopes: ['self'], scope: 'self' }, 0, ev);
  });
  if (st.wx && st.wx.left < RPG_FX.PERM && !st.wx.stage) { st.wx.left--; if (st.wx.left <= 0) rpgWxEnd_(st, 'time', ev); }
  var c = st.wxCycle, stage = D.stage || {}; if (!c || !stage.weather || st.over) return;
  if (--c.left > 0) return;
  if (c.phase === 'on') {
    if (st.wx && st.wx.stage) rpgWxEnd_(st, 'time', ev);
    c.phase = 'off'; c.left = 5; return;
  }
  if (st.wx) { c.left = 1; return; }
  var code = tsWxPick_(stage.weather, st); c.phase = 'on'; c.left = 5;
  if (!code) return;
  var rule = rpgWxRules_(D)[code]; if (!rule) { ev.push({ t: 'wxerror', code: code }); return; }
  st.wx = { code: code, left: c.left, mult: 1, src: 'stage', stage: true };
  ev.push({ t: 'wx', code: code, name: rule.name, vfx: rule.vfx, turns: c.left, mult: 1, who: 'stage' });
  if (code === 'sun' || code === 'rain') st.units.forEach(function (u) {
    if (code === 'sun' && rpgWxHasType_(u, ['Grass', 'Fire']) && u.s.recharge > 0) { delete u.s.recharge; ev.push({ t: 'cure', who: u.uid, code: 'recharge' }); }
    if (code === 'rain' && u.s.burn > 0) { delete u.s.burn; ev.push({ t: 'cure', who: u.uid, code: 'burn' }); }
  });
}
/* Đứng lại cuối lượt trên cổng S: dịch chuyển tới cổng E đã ghép; E đang có người đứng thì sang ô trống gần E nhất */
function tsTeleport_(st, u, to, ev) {
  var cands = [to], seen = {}, k = 0, dest = -1; seen[to] = 1;
  while (k < cands.length && dest < 0) {
    var cur = cands[k++], r = Math.floor(cur / TS_N), c = cur % TS_N;
    if (st.terrain.charAt(cur) !== 'M' && !tsAt(st, cur) && !(st.cp || []).some(function (x) { return x.cells.indexOf(cur) >= 0; })) { dest = cur; break; }
    for (var d = 0; d < 4; d++) {
      var nr = r + TS_DR[d], nc = c + TS_DC[d]; if (nr < 0 || nc < 0 || nr >= TS_N || nc >= TS_N) continue;
      var ni = nr * TS_N + nc; if (!seen[ni]) { seen[ni] = 1; cands.push(ni); }
    }
  }
  if (dest < 0) return;
  var from = u.pos; u.pos = dest; ev.push({ t: 'tp', who: u.uid, from: from, to: dest });
  if (typeof tsPickItem_ === 'function') tsPickItem_(st, u, ev);
}
function tsStartPhase_(st, side) {
  st.units.forEach(function (u) { delete u.ct; });      // phản đòn: mỗi lượt đối thủ được 1 lần
  st.units.forEach(function (u) {
    if (u.side !== side || u.hp <= 0) return;
    u.done = false;
    ['hidden', 'shield', 'mirror', 'thorn', 'taunt', 'reflect', 'armor'].forEach(function (c) { if (u.s[c] > 0 && u.s[c] < RPG_FX.FIGHT) { u.s[c]--; if (u.s[c] <= 0) delete u.s[c]; } });
    if (!(u.s.armor > 0)) { u.armorHp = 0; delete u.sm; }
    u.mv.forEach(function (m) { if (m.cd > 0) m.cd--; });
  });
}

/* ---- Thắng / thua / sang wave ---- */
function tsCheck_(st, D, ev) {
  if (st.over) return;
  if (!tsSide(st, 'p').length) {
    st.over = true; st.result = 'lose'; ev.push({ t: 'end', result: 'lose', kills: st.kills.length }); return;
  }
  if (!tsSide(st, 'e').length && !st.queue.length) {
    if (st.wave >= (D.stage.waves || []).length) {
      st.over = true; st.result = 'win'; ev.push({ t: 'end', result: 'win', kills: st.kills.length }); return;
    }
    st.wave++;
    var hp = D.cfg.waveHeal || 0, heals = [];
    tsSide(st, 'p').forEach(function (u) {
      rpgKeepPerm_(u);
      var n = Math.round(Math.min(u.maxhp * hp / 100, u.maxhp - u.hp)); if (n > 0) { u.hp += n; heals.push({ who: u.uid, n: n, hp: u.hp }); }
    });
    ev.push({ t: 'wave', wave: st.wave, heals: heals });
    tsQueueWave(st, D); tsFillZone(st, D, ev);
  }
}

/* ---- Thực hiện: đi (tùy chọn) rồi đánh (tùy chọn) ---- */
function tsDoAct_(st, D, u, to, mi, tgPos, ev, reach) {
  if (to !== u.pos) {
    var path = tsPath(reach || tsReach(st, D, u), u.pos, to);
    ev.push({ t: 'move', who: u.uid, path: path });
    u.pos = to; tsEnter_(st, u, ev);
  }
  u.done = true;
  if (mi >= 0) {
    var info = tsMoveInfo(st, D, u, mi), d = info.self ? null : tsAt(st, tgPos);
    // chỉ phản khi đòn thật sự được tung ra (không bị ngủ / tê / rối tự đánh...)
    var n0 = ev.length, cmi = mi;
    tsAttack_(st, D, u, mi, d, ev);
    if (!d || u.hp <= 0 || d.hp <= 0) return;
    var used = false;
    for (var k = n0; k < ev.length; k++) { if (ev[k].t === 'silenced') cmi = 0; if (ev[k].t === 'use' && ev[k].who === u.uid) used = true; }
    if (used && tsCounterCan(st, D, u, d, cmi)) tsCounter_(st, D, d, u, ev);
  }
}

/* ---- Trí tuệ nhân tạo cơ bản của quái ---- */
function tsBfsDist_(st, srcs) {
  var dist = {}, q = [];
  srcs.forEach(function (s) { dist[s] = 0; q.push(s); });
  var k = 0;
  while (k < q.length) {
    var cur = q[k++], r = Math.floor(cur / TS_N), c = cur % TS_N;
    for (var d = 0; d < 4; d++) {
      var nr = r + TS_DR[d], nc = c + TS_DC[d]; if (nr < 0 || nc < 0 || nr >= TS_N || nc >= TS_N) continue;
      var ni = nr * TS_N + nc; if (dist[ni] !== undefined || st.terrain.charAt(ni) === 'M') continue;
      dist[ni] = dist[cur] + 1; q.push(ni);
    }
  }
  return dist;
}
/* Vai trò chiến đấu của đơn vị (tự suy từ chiêu mạnh nhất + số bước đi; u.ai = 'melee' | 'range' | 'skirm' ép vai trò):
   range = đánh từ xa (tầm >= 3): giữ khoảng cách, đứng ô ít bị đánh trả nhất | skirm = cấu rỉa (tầm 2 hoặc đi nhanh >= 4 bước): chọn mục tiêu yếu, đứng ô an toàn, mất máu nhiều thì rút lui
   melee = áp sát: xông thẳng tới mục tiêu, hành vi như bản cũ. */
function tsRoleOf_(st, D, e) {
  if (e.ai === 'melee' || e.ai === 'range' || e.ai === 'skirm') return e.ai;
  var best = -1, rng = 0, mi;
  for (mi = 0; mi < e.mv.length; mi++) {
    if (!e.mv[mi]) continue;
    var info = tsMoveInfo(st, D, e, mi); if (info.self || !(info.mv.power > 0)) continue;
    var pw = info.mv.power * (info.mv.accuracy === undefined || info.mv.accuracy === null ? 100 : info.mv.accuracy) / 100;
    if (pw > best) { best = pw; rng = info.shape.t === 'F' ? 9 : info.shape.r; }
  }
  if (rng >= 3) return 'range';
  if (rng === 2 || tsStepsNow(D, e) >= 4) return 'skirm';
  return 'melee';
}
/* Kế hoạch hành động của một đơn vị (dùng cho quái và cho nút Auto): { to, mi, tg } — mi = -1 nghĩa là chỉ đi/chờ. Không đổi trạng thái, không tiêu RNG. */
function tsAiPlan(st, D, e) {
  var reach = tsReach(st, D, e), foes = tsSide(st, e.side === 'p' ? 'e' : 'p'), mi, i, j;
  if (st.tp) { var safe = reach.dest.filter(function (c) { return st.terrain.charAt(c) !== 'S' || st.tp[c] === undefined; }); if (safe.length) reach.dest = safe; }      // AI tránh đứng lại trên cổng S (sẽ bị dịch chuyển)
  var tnt = tsTaunters(st, D, e, reach); if (tnt.length) foes = tnt;       // taunt: buộc phải nhắm kẻ khiêu khích nếu đánh tới được
  var role = tsRoleOf_(st, D, e), thr = role === 'melee' ? null : tsThreatMap(st, D, e.side), mp = tsStepsNow(D, e), cands = [], best = null;
  for (mi = 0; mi < e.mv.length; mi++) {
    if (tsBlock(st, D, e, mi)) continue;
    var info = tsMoveInfo(st, D, e, mi); if (info.self) continue;
    for (i = 0; i < reach.dest.length; i++) {
      var dc = reach.dest[i];
      for (j = 0; j < foes.length; j++) {
        var p = foes[j]; if (!tsCanHit(info, dc, p.pos)) continue;
        var fc = tsForecast(st, D, e, p, mi), val = fc.status ? 5 : fc.dmg * fc.hit / 100;
        if (!fc.status && fc.dmg >= p.hp) val += 1000;
        else if (tsCounterCan(st, D, e, p, mi, dc)) { var cf = tsForecast(st, D, p, e, 0), cv = cf.status ? 0 : cf.dmg * cf.hit / 100; val -= Math.min(val * 0.8, cv * 0.35) + (cv >= e.hp ? val * 0.15 : 0); }      // trừ điểm nếu sẽ ăn đòn phản
        val -= tsDist(dc, p.pos) * 0.01;
        cands.push({ val: val, to: dc, mi: mi, tg: p.pos, hp: p.hp, ratio: p.hp / Math.max(1, p.maxhp), cost: Math.max(0, mp - (reach.rem[dc] === undefined ? mp : reach.rem[dc])), d: tsDist(dc, p.pos) });
      }
    }
  }
  if (cands.length) {
    if (role === 'melee') {      // áp sát: sát thương cao nhất, hòa thì đánh kẻ ít máu hơn (như bản cũ)
      cands.forEach(function (c) { if (!best || c.val > best.val + 1e-9 || (Math.abs(c.val - best.val) <= 1e-9 && c.hp < best.hp)) best = c; });
    } else {      // từ xa / cấu rỉa: giữ các phương án gần mức sát thương cao nhất (có hạ gục thì chỉ giữ các phương án hạ gục), rồi chọn ô ít bị đánh trả
      var top = -1e9; cands.forEach(function (c) { if (c.val > top) top = c.val; });
      var cut = top >= 1000 ? 1000 : top * (role === 'range' ? 0.85 : 0.7);
      cands.forEach(function (c) {
        if (c.val < cut) return;
        var tc = thr[c.to] || 0;
        c.key = (role === 'range' && tc > 0) ? [-tc, c.d, -c.ratio, -c.cost, c.val] : [-tc, -c.ratio, -c.d, -c.cost, c.val];
        if (!best || tsKeyGt_(c.key, best.key)) best = c;
      });
    }
    return { to: best.to, mi: best.mi, tg: best.tg, reach: reach };
  }
  // không đánh được ai trong lượt này: di chuyển
  var dist = tsBfsDist_(st, foes.map(function (p) { return p.pos; })), bt = e.pos, bd = dist[e.pos] === undefined ? 999 : dist[e.pos];
  function advance() { reach.dest.forEach(function (c) { var dd = dist[c] === undefined ? 999 : dist[c]; if (dd < bd) { bd = dd; bt = c; } }); return bt; }
  if (role === 'melee') return { to: advance(), mi: -1, tg: -1, reach: reach };
  if ((e.idle || 0) >= 2) return { to: advance(), mi: -1, tg: -1, reach: reach };      // chờ đủ 2 lượt mà không ai tới: tiến lên, không đứng đợi mãi
  if (e.hp < e.maxhp * 0.4) {      // yếu máu: rút về ô ít bị đánh nhất, xa kẻ địch nhất
    var fb = null;
    reach.dest.forEach(function (c) { var k = [-(thr[c] || 0), dist[c] === undefined ? 0 : dist[c]]; if (!fb || tsKeyGt_(k, fb.k)) fb = { k: k, c: c }; });
    return { to: fb ? fb.c : e.pos, mi: -1, tg: -1, reach: reach };
  }
  var sc = reach.dest.filter(function (c) { return !(thr[c] > 0); });      // giữ khoảng cách: tiến tới sát ranh giới tầm đánh của đối phương nhưng chưa bị đánh tới
  if (sc.length) { sc.forEach(function (c) { var dd = dist[c] === undefined ? 999 : dist[c]; if (dd < bd || (dd === bd && c === e.pos)) { bd = dd; bt = c; } }); return { to: bt, mi: -1, tg: -1, reach: reach }; }
  return { to: advance(), mi: -1, tg: -1, reach: reach };
}
/* Số kẻ địch (của phe đối diện u) có thể đánh tới từng ô (sau khi họ đi): dùng để chọn ô đứng ít bị đánh trả. Trả {ô: số}. */
function tsThreatMap(st, D, side) {
  var thr = {};
  tsSide(st, side === 'p' ? 'e' : 'p').forEach(function (f) {
    var reach = f.big ? tsBossReach_(st, D, f) : tsReach(st, D, f), hit = {};
    for (var mi = 0; mi < f.mv.length; mi++) {
      if (f.mv[mi] && f.mv[mi].cd > 1) continue;
      var info = tsMoveInfo(st, D, f, mi); if (info.self) continue;
      (f.big ? [].concat.apply([], reach.dest.map(tsBossCells_)) : reach.dest).forEach(function (d) { for (var c = 0; c < TS_N * TS_N; c++) if (tsInShape(info.shape.t, info.shape.r, d, c)) hit[c] = 1; });
    }
    Object.keys(hit).forEach(function (c) { thr[c] = (thr[c] || 0) + 1; });
  });
  return thr;
}
/* Kế hoạch đánh mục tiêu tgPos của u: chiêu gây sát thương lớn nhất (trong số chiêu dùng được, lọc theo onlyMi nếu >=0) và ô đứng có lợi nhất
   (đánh được -> ít bị đánh trả -> ít bước nhất -> gần nhất). from: nếu cho trước thì chỉ xét ô đó. Trả {mi,to} hoặc null. */
function tsPlanAttack(st, D, u, tgPos, reach, onlyMi, from, thr) {
  var foe = tsAt(st, tgPos); if (!foe) return null;
  var best = null, mi, i;
  thr = thr || tsThreatMap(st, D, u.side);
  for (mi = 0; mi < u.mv.length; mi++) {
    if (onlyMi >= 0 && mi !== onlyMi) continue;
    if (tsBlock(st, D, u, mi)) continue;
    var info = tsMoveInfo(st, D, u, mi); if (info.self) continue;
    var fc = tsForecast(st, D, u, foe, mi), val = fc.status ? 5 : fc.dmg * fc.hit / 100;
    var cells = from !== undefined && from !== null && from >= 0 ? [from] : reach.dest;
    for (i = 0; i < cells.length; i++) {
      var c = cells[i], tc = tsHitCell(info, c, foe); if (tc < 0) continue;
      var cost = reach.rem[c] === undefined ? 0 : (u.steps - reach.rem[c]), key = [val, tsCounterCan(st, D, u, foe, mi, c) ? 0 : 1, -(thr[c] || 0), -cost, -tsDist(c, tc)];      // cùng sát thương: ưu tiên ô không bị phản
      if (!best || tsKeyGt_(key, best.key)) best = { mi: mi, to: c, tg: tc, key: key };
    }
  }
  return best ? { mi: best.mi, to: best.to, tg: best.tg } : null;
}
function tsKeyGt_(a, b) {
  for (var i = 0; i < a.length; i++) { if (Math.abs(a[i] - b[i]) > 1e-9) return a[i] > b[i]; }
  return false;
}
/* Minimon u còn hành động được không? (còn chỗ đi, hoặc đánh được từ chỗ đứng, hoặc có chiêu tự dùng) */
function tsCanAct(st, D, u) {
  if (u.done || u.hp <= 0 || u.s.flinch > 0 || u.s.recharge > 0 || u.s.fear > 0) return false;      // flinch / recharge: không hành động được
  var reach = tsReach(st, D, u); if (reach.dest.length > 1) return true;
  var foes = tsSide(st, u.side === 'p' ? 'e' : 'p');
  for (var mi = 0; mi < u.mv.length; mi++) {
    if (tsBlock(st, D, u, mi)) continue;
    var info = tsMoveInfo(st, D, u, mi);
    if (info.self) return true;
    for (var j = 0; j < foes.length; j++) if (tsCells(foes[j]).some(function (c) { return tsCanHit(info, u.pos, c); })) return true;
  }
  return false;
}
/* Boss (khối 2x2, u.pos = ô trên-trái = "neo"): đi theo từng neo, mỗi bước 1 ô, tối đa u.steps (TsBossSteps) bước; mọi ô của khối phải trong bản đồ, không phải block, không có người khác (bỏ qua chi phí bùn). */
function tsBossFits_(st, e, a) {
  var r = Math.floor(a / TS_N), c = a % TS_N; if (r < 0 || c < 0 || r >= TS_N - 1 || c >= TS_N - 1) return false;
  return [a, a + 1, a + TS_N, a + TS_N + 1].every(function (x) { if (st.terrain.charAt(x) === 'M') return false; var o = tsAt(st, x); return !o || o === e; });
}
function tsBossReach_(st, D, e) {
  var rem = {}, prev = {}, q = [e.pos], k = 0; rem[e.pos] = e.s.blind > 0 ? 0 : (e.steps > 0 ? e.steps : 0);
  while (k < q.length) {
    var cur = q[k++], rc = rem[cur]; if (rc < 1) continue;
    var r = Math.floor(cur / TS_N), c = cur % TS_N;
    for (var d = 0; d < 4; d++) {
      var nr = r + TS_DR[d], nc = c + TS_DC[d]; if (nr < 0 || nc < 0 || nr >= TS_N || nc >= TS_N) continue;
      var ni = nr * TS_N + nc; if (rem[ni] !== undefined || !tsBossFits_(st, e, ni)) continue;
      rem[ni] = rc - 1; prev[ni] = cur; q.push(ni);
    }
  }
  return { rem: rem, prev: prev, dest: Object.keys(rem).map(Number) };
}
function tsBossCells_(a) { return [a, a + 1, a + TS_N, a + TS_N + 1]; }
/* Boss: mỗi lượt quái boss ĐI (tối đa TsBossSteps ô) rồi đánh. Chọn (neo, chiêu, mục tiêu) có sát thương dự báo cao nhất (đánh từ bất kỳ ô nào của khối 2x2), ít bước hơn thì ưu tiên, rồi mục tiêu ít máu;
   không đánh được ai thì tiến tới gần Minimon người chơi nhất (và dùng chiêu tự dùng nếu có). Nhờ vậy không thể đứng xa bắn mãi mà boss không phản ứng. TsBossSteps = 0: boss đứng yên như bản cũ. */
function tsBossAct_(st, D, e, ev) {
  var reach = tsBossReach_(st, D, e), foes = tsSide(st, 'p'), best = null, selfMi = -1, mi, i, j;
  var plans = [];
  for (mi = 0; mi < e.mv.length; mi++) {
    if (tsBlock(st, D, e, mi)) continue;
    var info = tsMoveInfo(st, D, e, mi);
    if (info.self) { if (selfMi < 0) selfMi = mi; continue; }
    for (i = 0; i < reach.dest.length; i++) {
      var an = reach.dest[i], cells = tsBossCells_(an);
      for (j = 0; j < foes.length; j++) {
        var f = foes[j];
        if (!cells.some(function (c) { return tsCanHit(info, c, f.pos); })) continue;
        plans.push({ mi: mi, an: an, f: f, info: info });
      }
    }
  }
  var tnt = plans.filter(function (p) { return p.f.s.taunt > 0 && !(p.f.s.hidden > 0) && !rpgTauntImmune(e); }).map(function (p) { return p.f; });
  if (tnt.length) plans = plans.filter(function (p) { return tnt.indexOf(p.f) >= 0; });
  plans.forEach(function (p) {
    var fc = tsForecast(st, D, e, p.f, p.mi), cost = (e.steps > 0 ? e.steps : 0) - reach.rem[p.an];
    var key = [fc.status ? 5 : fc.dmg * Math.min(100, fc.hit) / 100 + (!fc.status && fc.dmg >= p.f.hp ? 1000 : 0), -cost, -p.f.hp];
    if (!best || tsKeyGt_(key, best.key)) best = { mi: p.mi, an: p.an, tg: p.f.pos, key: key };
  });
  if (best) { tsDoAct_(st, D, e, best.an, best.mi, best.tg, ev, reach); return; }
  var to = e.pos;
  if (foes.length && reach.dest.length > 1) {
    var dist = tsBfsDist_(st, foes.map(function (p) { return p.pos; })), bd = 999, bc = 0;
    reach.dest.forEach(function (an) {
      var dd = Math.min.apply(null, tsBossCells_(an).map(function (c) { return dist[c] === undefined ? 999 : dist[c]; })), cost = reach.rem[an];
      if (dd < bd || (dd === bd && cost > bc)) { bd = dd; bc = cost; to = an; }
    });
  }
  tsDoAct_(st, D, e, to, selfMi, to, ev, reach);
}
/* Phong cách chiến đấu của Minimon Global Champion (u.gc): 'run' = đánh rồi rút lui | 'spell' = đứng xa, bắn chiêu liên tục, áp sát thì chạy. Khác/trống = đánh thẳng như quái thường. */
function tsGcAct_(st, D, e, ev) {
  var foes = tsSide(st, 'p'); if (!foes.length) { e.done = true; return; }
  var pl = null, reach = tsReach(st, D, e), dist = tsBfsDist_(st, foes.map(function (p) { return p.pos; }));
  function dOf(c) { return dist[c] === undefined ? 0 : dist[c]; }
  function flee() { var bt = e.pos, bd = dOf(e.pos); reach.dest.forEach(function (c) { var dd = dOf(c); if (dd > bd) { bd = dd; bt = c; } }); return bt; }
  if (e.gc === 'run') {
    if (e.hr) { e.hr = 0; tsDoAct_(st, D, e, flee(), -1, -1, ev, reach); return; }
    pl = tsAiPlan(st, D, e); if (pl.mi >= 0) e.hr = 1;
    tsDoAct_(st, D, e, pl.to, pl.mi, pl.tg, ev, pl.reach); return;
  }
  var tnt = tsTaunters(st, D, e, reach), fs = tnt.length ? tnt : foes, best = null, mi, i, j;
  for (mi = 0; mi < e.mv.length; mi++) {
    if (tsBlock(st, D, e, mi)) continue;
    var info = tsMoveInfo(st, D, e, mi); if (info.self) continue;
    for (i = 0; i < reach.dest.length; i++) for (j = 0; j < fs.length; j++) {
      var dc = reach.dest[i], p = fs[j]; if (!tsCanHit(info, dc, p.pos)) continue;
      var fc = tsForecast(st, D, e, p, mi), val = fc.status ? 5 : fc.dmg * fc.hit / 100, key = [Math.min(dOf(dc), 4), val];
      if (!best || tsKeyGt_(key, best.key)) best = { key: key, to: dc, mi: mi, tg: p.pos };
    }
  }
  if (best) { tsDoAct_(st, D, e, best.to, best.mi, best.tg, ev, reach); return; }
  var near = dOf(e.pos) <= 2, to = near ? flee() : e.pos;
  if (!near) { var bd = dOf(e.pos); reach.dest.forEach(function (c) { var dd = dOf(c); if (dd >= 3 && dd < bd) { bd = dd; to = c; } }); }
  tsDoAct_(st, D, e, to, -1, -1, ev, reach);
}
function tsAiAct_(st, D, e, ev) {
  if (e.s.flinch > 0 || e.s.recharge > 0 || e.s.fear > 0) { ev.push({ t: 'skip', who: e.uid, why: e.s.flinch > 0 ? 'flinch' : e.s.fear > 0 ? 'fear' : 'recharge' }); e.done = true; return; }
  if (e.big) { tsBossAct_(st, D, e, ev); return; }
  if (e.gc === 'run' || e.gc === 'spell') { tsGcAct_(st, D, e, ev); return; }
  var pl = tsAiPlan(st, D, e);
  e.idle = pl.mi >= 0 ? 0 : (e.idle || 0) + 1;      // số lượt liên tiếp không đánh được (AI từ xa / cấu rỉa hết kiên nhẫn sau 2 lượt)
  tsDoAct_(st, D, e, pl.to, pl.mi, pl.tg, ev, pl.reach);
}

/* act: {k:'act',...} | {k:'end'} | {k:'quit'}. Trả {ev} hoặc {error} (lỗi thì st không đổi). */
function tsStep(st, D, act) {
  RPG_CURD = D; RPG_CURST = st;
  var ev = [];
  if (st.over) return { error: 'Ván đã kết thúc.' };
  if (!act) return { error: 'Hành động không hợp lệ.' };
  if (act.k === 'quit') {
    st.n++; st.over = true; st.result = 'quit'; ev.push({ t: 'end', result: 'quit', kills: st.kills.length }); return { ev: ev };
  }
  if (st.phase !== 'p') return { error: 'Chưa tới lượt bạn.' };
  if (act.k === 'act') {
    var u = tsUnit(st, String(act.u));
    if (!u || u.side !== 'p' || u.hp <= 0) return { error: 'Minimon không hợp lệ.' };
    if (u.done) return { error: 'Minimon này đã hành động.' };
    if (u.s.flinch > 0 || u.s.recharge > 0 || u.s.fear > 0) return { error: 'Minimon này không thể hành động lúc này.' };
    var to = Math.floor(Number(act.to)), mi = act.mi === undefined || act.mi === null ? -1 : Math.floor(Number(act.mi));
    if (!(to >= 0 && to < TS_N * TS_N)) return { error: 'Ô đến không hợp lệ.' };
    var reach = tsReach(st, D, u);
    if (reach.dest.indexOf(to) < 0) return { error: 'Không đi được tới ô đó.' };
    var tg = Math.floor(Number(act.tg));
    if (mi >= 0) {
      if (!(mi < u.mv.length)) return { error: 'Chiêu không tồn tại.' };
      var why = tsBlock(st, D, u, mi); if (why) return { error: why === 'cd' ? 'Chiêu đang hồi.' : 'Không dùng được chiêu này.' };
      var info = tsMoveInfo(st, D, u, mi);
      if (!info.self) {
        var d0 = tsAt(st, tg);
        if (!d0 || d0.side !== 'e') return { error: 'Chưa chọn mục tiêu hợp lệ.' };
        if (!tsCanHit(info, to, tg)) return { error: 'Mục tiêu ngoài tầm đánh.' };
        var tnt = tsTaunters(st, D, u, reach);
        if (tnt.length && tnt.indexOf(d0) < 0) return { error: 'Đang bị khiêu khích: phải đánh ' + tnt[0].ten + '.' };
      }
    }
    st.n++;
    u.idle = mi >= 0 ? 0 : (u.idle || 0) + 1;      // đếm lượt không đánh, như quái: để Tự động của người chơi cũng hết kiên nhẫn mà tiến lên
    tsAbEnterAll_(st, ev);      // Ability: vào trận
    tsDoAct_(st, D, u, to, mi, tg, ev, reach);
    tsCheck_(st, D, ev);
    if (!st.over && !tsSide(st, 'p').some(function (x) { return tsCanAct(st, D, x); })) { ev.push({ t: 'auto' }); tsEndPlayer_(st, D, ev); }
    return { ev: ev };
  }
  if (act.k === 'end') {
    st.n++;
    tsEndPlayer_(st, D, ev);
    return { ev: ev };
  }
  return { error: 'Hành động không hợp lệ.' };
}
/* Kết thúc phase người chơi, chạy phase quái, mở phase mới. Nếu phase mới mà không ai hành động được thì tự hết tiếp (tối đa maxTurns). */
function tsEndPlayer_(st, D, ev) {
  for (var guard = 0; guard < 60; guard++) {
    tsEndPhase_(st, D, 'p', ev);
    tsCheck_(st, D, ev);
    if (st.over) return;
    st.phase = 'e'; ev.push({ t: 'phase', side: 'e', turn: st.turn });
    tsStartPhase_(st, 'e');
    var es = tsSide(st, 'e').sort(function (a, b) { return a.uid < b.uid ? -1 : (a.uid > b.uid ? 1 : 0); });
    for (var k = 0; k < es.length; k++) {
      if (es[k].hp <= 0) continue;
      if (!tsSide(st, 'p').length) break;
      tsAiAct_(st, D, es[k], ev);
      tsCheck_(st, D, ev);
      if (st.over) return;
    }
    tsEndPhase_(st, D, 'e', ev);
    tsCheck_(st, D, ev);
    if (st.over) return;
    st.turn++;
    if (st.turn > (D.cfg.maxTurns || 40)) { st.over = true; st.result = 'lose'; ev.push({ t: 'end', result: 'lose', why: 'timeout', kills: st.kills.length }); return; }
    st.phase = 'p'; ev.push({ t: 'phase', side: 'p', turn: st.turn });
    tsStartPhase_(st, 'p');
    tsTickItems_(st, ev);
    tsFillZone(st, D, ev);
    tsDropItems_(st, D, ev);
    if (tsSide(st, 'p').some(function (u) { return tsCanAct(st, D, u); })) return;
  }
}