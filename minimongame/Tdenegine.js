/* =====================================================================
 *  THÁP THỦ (TOWER DEFENSE) - BỘ MÁY TÍNH MỘT WAVE (chạy ở cả trình duyệt và máy chủ; máy chủ quyết định kết quả)
 *  Dùng lại bộ máy Chiến thuật: tsAttack_ (chiêu, tầm đánh, trạng thái, ability), rpgCalc, tsMakeUnit.  File này phải có cùng TsEngine.gs + RpgEngine.gs trong dự án.
 *  Thuần phép tính (không đụng Sheet/DOM). Ô: chỉ số = hàng*10 + cột như Chiến thuật (bản đồ tối đa 10x10).
 *
 *  Bản đồ (sheet TD cột B), mỗi hàng 1 dòng, ký tự:  B = block | W = đường đi | M = chỗ đặt Minimon | S = điểm xuất phát | E = đích (S/E là đường đi, tùy chọn)
 *  Không có S/E: 2 đầu mút của đường W (ô chỉ có 1 hàng xóm đường) được dùng, đầu trên-trái là xuất phát.
 *
 *  THỜI GIAN THỰC: mô phỏng theo bước 0,25 giây (TD_DT). Cooldown chiêu tính theo giây thật; creep đi liên tục (pf = vị trí thực số trên đường).
 *  Người chơi đặt / nâng cấp / gỡ / đổi ưu tiên ngay khi đang chạy: mỗi thao tác ghi kèm số bước s. Trình duyệt chạy trực tiếp, máy chủ phát lại đúng chuỗi thao tác đó
 *  bằng cùng mã này (file js_tdengine.html là bản sao của file này) rồi tự tính thưởng, nên kết quả luôn do máy chủ quyết định.
 * ===================================================================== */

var TD_ENG = 3;
var TD_DT = 0.25;          // 1 bước mô phỏng = 0,25 giây
var TD_PRIO = ['first', 'last', 'strong', 'weak'];

/** Phân tích bản đồ -> { rows, cols, cells: chuỗi 100 ký tự (B W M S E), path: [ô...], slots: [ô M...] } hoặc { err } */
function tdParseMap(code) {
  var rows = String(code == null ? '' : code).split(/\r?\n|\//).map(function (r) { return r.replace(/[\s,;|]/g, '').toUpperCase(); }).filter(Boolean);
  if (!rows.length) return { err: 'Bản đồ trống.' };
  if (rows.length > TS_N) return { err: 'Bản đồ tối đa ' + TS_N + ' hàng.' };
  var cols = 0, i, c, r;
  rows.forEach(function (x) { cols = Math.max(cols, x.length); });
  if (cols > TS_N) return { err: 'Bản đồ tối đa ' + TS_N + ' cột.' };
  var cells = [];
  for (i = 0; i < TS_N * TS_N; i++) cells.push('B');
  for (r = 0; r < rows.length; r++) for (c = 0; c < rows[r].length; c++) {
    var ch = rows[r].charAt(c);
    if ('BWMSE'.indexOf(ch) < 0) return { err: 'Ký tự "' + ch + '" không hợp lệ (chỉ B W M S E).' };
    cells[r * TS_N + c] = ch;
  }
  var isP = function (k) { return k >= 0 && k < TS_N * TS_N && 'WSE'.indexOf(cells[k]) >= 0; };
  var nb = function (k) {
    var o = [], rr = Math.floor(k / TS_N), cc = k % TS_N;
    for (var q = 0; q < 4; q++) { var r2 = rr + TS_DR[q], c2 = cc + TS_DC[q]; if (r2 >= 0 && c2 >= 0 && r2 < TS_N && c2 < TS_N && isP(r2 * TS_N + c2)) o.push(r2 * TS_N + c2); }
    return o;
  };
  var P = [], S = -1, E = -1, slots = [];
  for (i = 0; i < cells.length; i++) {
    if (isP(i)) { P.push(i); if (cells[i] === 'S') S = S < 0 ? i : S; if (cells[i] === 'E') E = E < 0 ? i : E; }
    if (cells[i] === 'M') slots.push(i);
  }
  if (P.length < 2) return { err: 'Cần ít nhất 2 ô đường đi (W).' };
  if (!slots.length) return { err: 'Cần ít nhất 1 ô M để đặt Minimon.' };
  var ends = P.filter(function (k) { return nb(k).length === 1; });
  if (S < 0 && E < 0) { if (ends.length < 2) return { err: 'Không tìm thấy 2 đầu đường đi: hãy đánh dấu S và E.' }; S = ends[0]; E = ends[ends.length - 1]; }
  else if (S < 0) { var o1 = ends.filter(function (k) { return k !== E; }); if (!o1.length) return { err: 'Thiếu ô xuất phát S.' }; S = o1[0]; }
  else if (E < 0) { var o2 = ends.filter(function (k) { return k !== S; }); if (!o2.length) return { err: 'Thiếu ô đích E.' }; E = o2[o2.length - 1]; }
  // BFS ngắn nhất S -> E
  var prev = {}, q2 = [S], seen = {}; seen[S] = 1;
  while (q2.length) {
    var cur = q2.shift(); if (cur === E) break;
    nb(cur).forEach(function (x) { if (!seen[x]) { seen[x] = 1; prev[x] = cur; q2.push(x); } });
  }
  if (!seen[E]) return { err: 'Đường đi không nối được từ S tới E.' };
  var path = [], k2 = E; while (k2 !== undefined) { path.unshift(k2); k2 = prev[k2]; }
  return { rows: rows.length, cols: cols, cells: cells.join(''), path: path, slots: slots };
}

/** Giá nâng 1 cấp tháp đang ở cấp tl (tl -> tl+1). c = cấu hình TD. */
function tdUpCost(c, tl) { return Math.max(1, Math.round(c.upBase * Math.pow(Math.max(1, tl), c.upPow))); }

/** Chuỗi tiến hóa (đời đầu -> loài hiện tại) và loài hiện hình ở cấp tl. evo = [{from,to}], mons = {id:{evoLev}} */
function tdLineage(sid, evo) {
  var par = {}; (evo || []).forEach(function (e) { if (!par[e.to]) par[e.to] = e.from; });
  var chain = [sid], cur = sid, g = 0;
  while (par[cur] && g++ < 8 && chain.indexOf(par[cur]) < 0) { cur = par[cur]; chain.unshift(cur); }
  return chain;
}
function tdShownSid(chain, mons, tl) {
  var idx = 0;
  for (var i = 0; i < chain.length - 1; i++) {
    var m = mons[chain[i]];
    if (m && m.evoLev > 0 && tl >= m.evoLev) idx = i + 1; else break;
  }
  return chain[idx];
}

/* ---------------- Wave ---------------- */
function tdRarKind_(m) {
  var r = String((m && m.doHiem) || 'common').toLowerCase();
  return (r === 'rare' || r === 'epic' || r === 'legendary') ? 'e' : 'c';
}
/** Danh sách creep của wave: [{sid, lv, tier:'c'|'e'|'b', hpMul}] */
function tdWaveSpec(D, S, wave, st) {
  // Chuẩn hóa đầu vào để tránh lỗi khi pool chứa ID cũ hoặc dữ liệu Minimon rỗng.
  D = D || {}; S = S || {};
  var mons = D.mons && typeof D.mons === 'object' ? D.mons : {};
  var allIds = Object.keys(mons).filter(function (id) { return !!mons[id]; });
  var poolIds = Array.isArray(S.pool) && S.pool.length ? S.pool : allIds;
  var ids = poolIds.filter(function (id) { return !!mons[id]; });
  // Không có Minimon hợp lệ: wave không sinh creep, tuyệt đối không chọn phần tử mảng rỗng.
  if (!ids.length) return [];

  var c = D.td || {};
  var com = ids.filter(function (id) { return tdRarKind_(mons[id]) === 'c'; });
  var eli = ids.filter(function (id) { return tdRarKind_(mons[id]) === 'e'; });
  if (!com.length) com = ids;
  if (!eli.length) eli = com;

  var n = Math.min(c.maxCreeps, Math.max(1, Math.round((c.creepBase + c.creepPerWave * (wave - 1)) * (S.creepMul || 1))));
  var lv = Math.max(1, Math.round((c.baseLv + c.lvPerWave * (wave - 1)) * (S.lvMul || 1))) + (S.lvAdd || 0);
  var hpw = Math.pow(1 + c.hpWave, wave - 1) * (S.hpMul || 1);
  var boss = c.bossEvery > 0 && wave % c.bossEvery === 0;
  var pe = wave >= c.eliteFrom ? Math.min(c.eliteMax, (wave - c.eliteFrom + 1) * c.eliteStep) : 0;
  var list = [], i, pick, bossSid;
  if (boss) n = Math.max(1, Math.round(n * 0.5));
  // Creep "đoàn xe" (tier 'v'): chỉ số cố định theo wave, hệ ngẫu nhiên, không phải Minimon thật -> nhẹ khi vẽ. c.monChance = tỉ lệ Minimon thật (chưa cấu hình / 1 = như cũ).
  var mc = (c.monChance === undefined || c.monChance === null) ? 1 : c.monChance, types = Object.keys(D.chart || {});
  if (!types.length) types = ['Normal'];
  for (i = 0; i < n; i++) {
    if (mc < 1 && rpgRand(st) >= mc) {
      list.push({ sid: '', type: types[Math.min(types.length - 1, Math.floor(rpgRand(st) * types.length))], lv: lv, tier: 'v', hpMul: hpw * (c.creepHp || 1) });
      continue;
    }
    if (eli.length && rpgRand(st) < pe) {
      pick = Math.min(eli.length - 1, Math.floor(rpgRand(st) * eli.length));
      list.push({ sid: eli[pick], lv: lv, tier: 'e', hpMul: hpw * c.eliteHp * (c.creepHp || 1) });
    } else {
      pick = Math.min(com.length - 1, Math.floor(rpgRand(st) * com.length));
      list.push({ sid: com[pick], lv: lv, tier: 'c', hpMul: hpw * (c.creepHp || 1) });
    }
  }
  if (boss) {
    bossSid = tsBossSid_(D, eli.length ? eli : ids);
    // Nếu cấu hình boss không trả về ID hợp lệ, dùng một Minimon hợp lệ thay vì tạo creep lỗi.
    if (!mons[bossSid]) bossSid = (eli.length ? eli : ids)[0];
    list.push({ sid: bossSid, lv: lv + (c.bossLvAdd || 0), tier: 'b', hpMul: hpw * c.bossHp });
  }
  return list;
}

/** Creep đoàn xe: chỉ số cố định (cùng cấp thì y hệt nhau), tăng theo level wave; chỉ khác hệ. */
function tdCarSp_(c, type) {
  var b = c.carStat > 0 ? c.carStat : 50;
  return { id: 'CAR', ten: 'Đoàn xe', he: type, he2: '', hp_base: c.carHp > 0 ? c.carHp : 60, atk_base: b, def_base: b, satk_base: b, sdef_base: b, spe_base: c.carSpe > 0 ? c.carSpe : 40, crit_base: 0, grow: c.carGrow >= 0 ? c.carGrow : 3, move1: '', move2: '' };
}
function tdMakeCreep_(st, D, uid, e, path) {
  if (e.tier === 'v') {
    var csp = tdCarSp_(D.td, e.type), cst = tsScaledStats(csp, e.lv);
    cst.hp = Math.max(1, Math.round(cst.hp * e.hpMul));
    var cu = tsMakeUnit(st, D, uid, 'e', csp, e.lv, cst, [], path[0]);
    cu.pi = 0; cu.acc = 0; cu.tier = 'v'; cu.tdb = 0; cu.car = 1; cu.sv = {}; cu.sg = {};
    return cu;
  }
  var sp = D.mons[e.sid], stats = tsScaledStats(sp, e.lv);
  stats.hp = Math.max(1, Math.round(stats.hp * e.hpMul));
  var u = tsMakeUnit(st, D, uid, 'e', sp, e.lv, stats, [sp.move1, sp.move2], path[0]);
  u.pi = 0; u.acc = 0; u.tier = e.tier; u.tdb = e.tier === 'b' ? 1 : 0; u.sv = {}; u.sg = {};
  return u;
}
/** t: { iid, sid (loài đang hiện), lv, stats, move1, move2, hd, ab, cell, pr } */
function tdMakeTower_(st, D, t, idx) {
  var sp = D.mons[t.sid]; if (!sp) return null;
  var u = tsMakeUnit(st, D, 't' + idx, 'p', sp, t.lv, t.stats, [t.move1, t.move2], t.cell);
  u.iid = t.iid; u.home = t.cell; u.prio = TD_PRIO.indexOf(t.pr) >= 0 ? t.pr : 'first'; u.hd = t.hd || null; if (t.ab) u.ab = t.ab;
  return u;
}

/* Hiệu ứng trên creep: không có hiệu ứng vĩnh viễn; boss giảm D.td.bossCut (90%) thời gian mọi hiệu ứng */
function tdNormCreep_(u, keepMul) {
  var F = RPG_FX, k, v, g, q;
  for (k in u.s) {
    v = u.s[k];
    if (!(v > 0)) { delete u.sv[k]; continue; }
    if (v >= F.FIGHT) v = u.s[k] = F.turns[k] || 3;
    if (keepMul < 1 && k !== 'burn' && k !== 'poison' && (u.sv[k] === undefined || v > u.sv[k])) v = u.s[k] = /^(freeze|sleep|flinch|confuse|silent|taunt|fear|blind)$/.test(k) ? Math.ceil(v / 2) : Math.max(1, Math.round(v * keepMul));      // Boss: mất lượt còn một nửa
    u.sv[k] = v;
  }
  for (k in u.sv) if (!(u.s[k] > 0)) delete u.sv[k];
  for (q = 0; q < RPG_STG.length; q++) {
    k = RPG_STG[q]; g = u.stg[k];
    if (!(g.t > 0)) { delete u.sg[k]; continue; }
    if (g.t >= F.FIGHT) g.t = F.stageTurns;
    if (keepMul < 1 && (u.sg[k] === undefined || g.t > u.sg[k])) g.t = Math.max(1, Math.round(g.t * keepMul));
    u.sg[k] = g.t;
  }
}

function tdTarget_(prio, cands) {
  var best = null;
  cands.forEach(function (c) {
    if (!best) { best = c; return; }
    var better = false;
    if (prio === 'last') better = c.pi < best.pi;
    else if (prio === 'strong') better = c.hp > best.hp;
    else if (prio === 'weak') better = c.hp < best.hp;
    else better = c.pi > best.pi;
    if (better || (c.pi === best.pi && c.hp === best.hp && c.uid < best.uid)) best = c;
  });
  return best;
}
/** Tháp chọn chiêu + mục tiêu: chiêu sẵn sàng có điểm cao nhất (sát thương x hệ x trúng; AoE nhân theo số creep trong tầm). */
/* Như tsHitCell nhưng không cấp phát mảng cho đơn vị 1 ô. */
function tdHitCell_(info, from, u) {
  if (info.self) return -1;
  if (u.big) return tsHitCell(info, from, u);
  return tsInShape(info.shape.t, info.shape.r, from, u.pos) ? u.pos : -1;
}
function tdPick_(st, D, a, creeps) {
  var alive = [], ai;
  for (ai = 0; ai < creeps.length; ai++) if (creeps[ai].hp > 0 && !creeps[ai].leaked) alive.push(creeps[ai]);
  if (!alive.length) return null;
  var best = null, bs = -1;
  [1, 2, 0].forEach(function (mi) {
    if (!a.mv[mi]) return;
    if (tsBlock(st, D, a, mi)) return;
    var info = tsMoveInfo(st, D, a, mi), mv = info.mv, sc;
    if (info.self) {
      if (!alive.some(function (c) { return tsDist(a.pos, c.pos) <= 4; })) return;
      sc = mv.power > 0 ? mv.power * 0.5 : 18;
      if (sc > bs) { bs = sc; best = { mi: mi, d: null }; }
      return;
    }
    var cands = [], ci;
    for (ci = 0; ci < alive.length; ci++) if (tdHitCell_(info, a.pos, alive[ci]) >= 0) cands.push(alive[ci]);
    if (!cands.length) return;
    var d = tdTarget_(a.prio, cands), acc = (mv.accuracy === undefined || mv.accuracy === null) ? 100 : mv.accuracy;
    sc = mv.power > 0 ? mv.power * rpgTypeMult(D.chart, mv.he, d.type, d.type2) * acc / 100 : (20 + (info.fx.length ? 5 : 0));
    if (mv.power > 0 && (a.type === mv.he || a.type2 === mv.he)) sc *= 1.2;
    if (info.aoe) sc *= 1 + 0.5 * (Math.min(cands.length, 4) - 1);
    if (sc > bs) { bs = sc; best = { mi: mi, d: d }; }
  });
  return best;
}

function tdSpeed_(D, u, S) {
  var c = D.td, base = u.car ? (c.carSpeed > 0 ? c.carSpeed : 0.9) : Math.min(c.speedMax, Math.max(c.speedMin, (D.mons[u.sid].spe_base || 40) / c.speedDiv));
  var r = rpgEff(u, 'spe') / Math.max(1, u.spe);
  r = Math.min(2, Math.max(0.3, r));
  if (u.s.para > 0) r *= 0.5;
  return 2 * base * r * (u.tdb ? c.bossSpeed : 1) * (S.speedMul || 1); // creep di chuyển nhanh gấp đôi
}
function tdKillTd_(c, u, S) {
  var v = (c.killTdBase + c.killTdPerLv * u.lv) * (u.tier === 'b' ? c.bossTd : (u.tier === 'e' ? c.eliteTd : 1)) * S.tdMul;
  if (u.car) v *= (c.carTd > 0 ? c.carTd : 0.5);
  return Math.max(1, Math.round(v));
}


/* ---------------- Mô phỏng thời gian thực ---------------- */
/**
 * Dựng 1 wave (đang chờ gọi, n = 0).
 *  run  = { S, wave, td, lives, seed }
 *  pool = [{ iid, sid (loài gốc), lin:[{sid,ev}], cap, tk:[khóa chỉ số], tr:[[giá trị theo cấp 1..cap]], move1, move2, hd, ab }]
 *  ps   = { iid: { tl, cell, pr } }  (trạng thái hiện tại, được copy)
 */
function tdSimNew(D, run, pool, ps, wave) {
  var c = D.td, S = run.S, path = S.path;
  var st = { dm: c.dmgMul > 0 ? c.dmgMul : 1, hm: D.cfg.healMul > 0 ? D.cfg.healMul : 1, rng: (run.seed ^ Math.imul(wave, 2654435761)) | 0, turn: 1, wave: wave, phase: 'p', over: false, result: '',
    noSize: 1, tdMode: 1, n: 0, terrain: '', starts: [], zone: [], units: [], queue: [], kills: [], tot: 0, nid: 1, cp: [], ch: 0, wx: null,
    wxCycle: { phase: 'off', left: Math.max(TD_DT, Number(S.weatherOff) || 10) }, wxEnvT: 0 };      // noSize: Size Shift không chạy ở TD
  var terr = [], i; for (i = 0; i < TS_N * TS_N; i++) terr.push('M'); path.forEach(function (k) { terr[k] = '.'; }); st.terrain = terr.join('');
  var sim = { D: D, c: c, S: S, st: st, path: path, L: path.length - 1, wave: wave, n: 0, td: run.td, td0: run.td, lives: run.lives, lives0: run.lives, done: false, over: false,
    pm: {}, order: [], queue: tdWaveSpec(D, S, wave, st), nid: 0, creeps: [], live: [], kills: 0, killsN: 0, bossK: 0, leaked: 0, tdGain: 0, xp: 0, dd: {}, nCreeps: 0, boss: false, keep: 1 - c.bossCut,
    slots: {}, spawnSteps: Math.max(1, Math.round(c.spawnSec / TD_DT)), statSteps: Math.max(1, Math.round(c.statusSec / TD_DT)), maxSteps: Math.round(c.maxSec / TD_DT) };
  sim.nCreeps = sim.queue.length; sim.boss = sim.queue.some(function (e) { return e.tier === 'b'; });
  S.slots.forEach(function (k) { sim.slots[k] = 1; });
  pool.forEach(function (p) {
    var q = ps[p.iid] || { tl: 1, cell: -1, pr: 'first' };
    var pm = { iid: p.iid, sid: p.sid, lin: p.lin, cap: p.cap, tk: p.tk, tr: p.tr, move1: p.move1, move2: p.move2, hd: p.hd || null, ab: p.ab || null, tl: q.tl, cell: q.cell, pr: q.pr, u: null, cdT: [0, 0, 0] };
    sim.pm[p.iid] = pm; sim.order.push(p.iid); sim.dd[p.iid] = 0;
    if (pm.cell >= 0) tdTowerBuild_(sim, pm);
  });
  return sim;
}
function tdShownOf_(lin, tl) { var idx = 0; for (var i = 0; i < lin.length - 1; i++) { if (lin[i].ev > 0 && tl >= lin[i].ev) idx = i + 1; else break; } return lin[idx].sid; }
/** (Tạo lại) đơn vị tháp theo cấp hiện tại, giữ hồi chiêu đang chạy. */
function tdTowerBuild_(sim, pm) {
  var D = sim.D, st = sim.st, sid = tdShownOf_(pm.lin, pm.tl), sp = D.mons[sid] || D.mons[pm.sid], row = pm.tr[Math.max(0, Math.min(pm.tr.length - 1, pm.tl - 1))], stats = {}, k;
  for (k = 0; k < pm.tk.length; k++) stats[pm.tk[k]] = row[k];
  var u = tsMakeUnit(st, D, 'T' + pm.iid, 'p', sp, pm.tl, stats, [pm.move1, pm.move2], pm.cell);
  u.iid = pm.iid; u.home = pm.cell; u.prio = TD_PRIO.indexOf(pm.pr) >= 0 ? pm.pr : 'first'; u.hd = pm.hd || null; if (pm.ab) u.ab = pm.ab; u.dd = sim.dd[pm.iid] || 0;
  if (pm.u && pm.u.entered) u.entered = 1;      // nâng cấp không kích hoạt lại ON_ENTER
  if (pm.u) st.units = st.units.filter(function (x) { return x !== pm.u; });
  st.units.push(u); pm.u = u;
  return u;
}
/** Áp 1 thao tác: { k:'place', iid, cell } | { k:'remove', iid } | { k:'up', iid, n } | { k:'prio', iid, p }. Trả '' nếu ổn, ngược lại thông báo lỗi. */
function tdAct_(sim, a) {
  var pm = a && sim.pm[String(a.iid)], c = sim.c, i, cost;
  if (!pm) return 'Có Minimon không thuộc ván này.';
  if (a.k === 'place') {
    var cell = Math.floor(Number(a.cell));
    if (pm.cell >= 0) return 'Minimon đã được đặt rồi.';
    if (!sim.slots[cell]) return 'Ô đặt không hợp lệ.';
    for (i = 0; i < sim.order.length; i++) if (sim.pm[sim.order[i]].cell === cell) return 'Ô đặt đã có Minimon.';
    if (sim.td < c.placeCost) return 'Không đủ TD để đặt Minimon.';
    sim.td -= c.placeCost; pm.cell = cell; pm.tl = 1; pm.cdT = [0, 0, 0]; tdTowerBuild_(sim, pm); return '';
  }
  if (a.k === 'remove') {
    if (pm.cell < 0) return 'Minimon chưa được đặt.';
    sim.dd[pm.iid] = pm.u ? (pm.u.dd || 0) : (sim.dd[pm.iid] || 0);
    sim.st.units = sim.st.units.filter(function (x) { return x !== pm.u; }); pm.u = null; pm.cell = -1; pm.tl = 1; return '';
  }
  if (a.k === 'up') {
    if (pm.cell < 0) return 'Minimon chưa được đặt.';
    var n = Math.max(1, Math.min(200, Math.floor(Number(a.n) || 1))), done = 0;
    for (i = 0; i < n; i++) { cost = tdUpCost(c, pm.tl); if (pm.tl >= pm.cap || sim.td < cost) break; sim.td -= cost; pm.tl++; done++; }
    if (!done) return pm.tl >= pm.cap ? 'Đã đạt cấp tối đa.' : 'Không đủ TD để nâng cấp.';
    sim.dd[pm.iid] = pm.u ? (pm.u.dd || 0) : 0; tdTowerBuild_(sim, pm); return '';
  }
  if (a.k === 'prio') {
    if (pm.cell < 0 || TD_PRIO.indexOf(a.p) < 0) return 'Không đổi được ưu tiên.';
    pm.pr = a.p; if (pm.u) pm.u.prio = a.p; return '';
  }
  return 'Thao tác không hợp lệ.';
}
function tdSweep_(sim, ev) {
  var c = sim.c, live = sim.live, i, u;
  for (i = 0; i < live.length; i++) {
    u = live[i];
    if (u.hp > 0 || u.tdDone) continue;
    u.tdDone = 1; sim.kills++; if (u.tdb) sim.bossK = 1; else sim.killsN++;
    var tv = tdKillTd_(c, u, sim.S); sim.td += tv; sim.tdGain += tv; sim.xp += rpgKillReward_(sim.D, u.lv, u.sid, u.tdb).xp * (u.car ? (c.carTd > 0 ? c.carTd : 0.5) : 1); ev.push({ t: 'kill', who: u.uid, td: tv });
  }
}
/* Bỏ creep đã chết / lọt khỏi danh sách đang sống và khỏi st.units (mọi vòng quét sau đó chỉ duyệt creep còn sống). */
function tdPrune_(sim) {
  var live = sim.live, out = [], i, u, gone = false;
  for (i = 0; i < live.length; i++) { u = live[i]; if (u.hp > 0 && !u.leaked) out.push(u); else if (u.tdDone) gone = true; else out.push(u); }
  sim.live = out;
  if (gone) sim.st.units = sim.st.units.filter(function (x) { return !(x.side === 'e' && x.tdDone); });
}
function tdWxCleanseUnit_(u, st, ev) {
  if (!u || u.hp <= 0 || !st.wx) return;
  if (st.wx.code === 'sun' && rpgWxHasType_(u, ['Grass', 'Fire']) && u.s.recharge > 0) {
    delete u.s.recharge; ev.push({ t: 'cure', who: u.uid, code: 'recharge' });
  }
  if (st.wx.code === 'rain' && u.s.burn > 0) {
    delete u.s.burn; ev.push({ t: 'cure', who: u.uid, code: 'burn' });
  }
}
function tdWxTick_(sim, ev) {
  var st = sim.st, S = sim.S, D = sim.D, cyc = st.wxCycle;
  if (!cyc || st.over) return;
  var weatherOn = Math.max(TD_DT, Number(S.weatherOn) || 10);
  var weatherOff = Math.max(TD_DT, Number(S.weatherOff) || 10);
  cyc.left -= TD_DT;
  if (cyc.left <= 1e-9) {
    if (cyc.phase === 'on') {
      if (st.wx && st.wx.stage) rpgWxEnd_(st, 'time', ev);
      cyc.phase = 'off'; cyc.left = weatherOff;
    } else if (st.wx && !st.wx.stage) {
      cyc.left = TD_DT;
    } else {
      var code = tsWxPick_(S.weather, st);
      cyc.phase = 'on'; cyc.left = weatherOn;
      if (code) {
        var rule = rpgWxRules_(D)[code];
        if (rule) {
          st.wx = { code: code, left: RPG_FX.PERM, mult: 1, src: 'stage', stage: true };
          ev.push({ t: 'wx', code: code, name: rule.name, vfx: rule.vfx, turns: Math.ceil(weatherOn / RPG_FX.secPerTurn), mult: 1, who: 'stage' });
          st.units.forEach(function (u) { tdWxCleanseUnit_(u, st, ev); });
        } else ev.push({ t: 'wxerror', code: code });
      }
    }
  }
  var activeWx = rpgWxAct_(st);
  if (!activeWx) { st.wxEnvT = 0; st.wxEnvCode = ''; return; }
  if (st.wxEnvCode !== activeWx.code) { st.wxEnvCode = activeWx.code; st.wxEnvT = 0; }
  st.wxEnvT = (st.wxEnvT || 0) + TD_DT;
  var stormParaTime = Math.max(1, Math.ceil(5 / Math.max(TD_DT, sim.statSteps * TD_DT))) * RPG_FX.secPerTurn;
  while (st.wxEnvT >= 1 - 1e-9) {
    st.wxEnvT -= 1;
    var w = rpgWxAct_(st); if (!w) continue;
    st.units.slice().forEach(function (u) {
      if (!u || u.hp <= 0) return;
      if ((u.type || u.type2) && ['sand', 'hail', 'snow'].indexOf(w.code) >= 0) {
        var immune = w.code === 'sand' ? ['Ground', 'Rock'] : ['Ice'];
        var extra = (w.code === 'hail' && rpgWxHasType_(u, ['Flying'])) || (w.code === 'snow' && rpgWxHasType_(u, ['Dragon']));
        if (!rpgWxHasType_(u, immune)) {
          var amount = u.maxhp * .02 * (extra ? 2 : 1);
          u.wxEnvAcc = u.wxEnvCode === w.code ? (u.wxEnvAcc || 0) + amount : amount; u.wxEnvCode = w.code;
          var loss = Math.min(u.hp, Math.floor(u.wxEnvAcc + 1e-9));
          if (loss > 0) { u.wxEnvAcc -= loss; u.hp -= loss; ev.push({ t: 'wxhp', who: u.uid, code: w.code, n: loss, hp: u.hp }); }
          if (u.hp <= 0 && u.side === 'e') { u.tdDone = 0; }
          if (u.hp <= 0 && u.side === 'p') {
            var pm = Object.keys(sim.pm).map(function (k) { return sim.pm[k]; }).filter(function (x) { return x.u === u; })[0];
            if (pm) { pm.u = null; pm.cell = -1; st.units = st.units.filter(function (x) { return x !== u; }); ev.push({ t: 'faint', who: u.uid }); }
          }
        } else { u.wxEnvAcc = 0; u.wxEnvCode = w.code; }
      } else { u.wxEnvAcc = 0; u.wxEnvCode = w.code; }
      if (w.code === 'storm' && !rpgWxHasType_(u, ['Electric']) && rpgRand(st) < .05) {
        rpgApplyOne(st, u, u.uid, u, u.uid, { k: 'status', code: 'para', rate: 100, time: stormParaTime, scopes: ['self'], scope: 'self' }, 0, ev);
      }
    });
  }
}
/** Tiến 1 bước (0,25 giây). Trả danh sách sự kiện để vẽ. Gọi lại khi sim.done là vô nghĩa. */
function tdSimStep(sim) {
  var D = sim.D, c = sim.c, st = sim.st, S = sim.S, path = sim.path, L = sim.L, ev = [], n = ++sim.n, i;
  RPG_CURD = D; RPG_CURST = st;
  var tws = [];
  tdPrune_(sim);
  sim.order.forEach(function (id) { var pm = sim.pm[id]; if (pm.u && pm.cell >= 0) tws.push(pm); });
  function fix() { tws.forEach(function (pm) { pm.u.pos = pm.cell; }); sim.live.forEach(function (u) { if (!u.leaked) u.pos = path[u.pi]; }); }
  function norm() { sim.live.forEach(function (u) { if (u.hp > 0) tdNormCreep_(u, u.tdb ? sim.keep : 1); }); }
  tsAbEnterAll_(st, ev);      // Ability: tháp mới đặt vào trận
  st.units.forEach(function (u) { tdWxCleanseUnit_(u, st, ev); });
  // 1. creep mới ra
  if (sim.queue.length && (n - 1) % sim.spawnSteps === 0) {
    var qi = 0;
    if (c.monCap > 0 && sim.queue[0].tier !== 'v') {      // giới hạn số Minimon thật đang chạy: đủ rồi thì cho creep đoàn xe ra trước, không có thì chờ
      var mon = 0, k; for (k = 0; k < sim.live.length; k++) if (!sim.live[k].car && sim.live[k].hp > 0 && !sim.live[k].leaked) mon++;
      if (mon >= c.monCap) { qi = -1; for (k = 1; k < sim.queue.length; k++) if (sim.queue[k].tier === 'v') { qi = k; break; } }
    }
    if (qi >= 0) {
      var e = sim.queue.splice(qi, 1)[0], cu = tdMakeCreep_(st, D, 'c' + (++sim.nid), e, path);
      cu.pf = 0; sim.creeps.push(cu); sim.live.push(cu); st.units.push(cu); tdWxCleanseUnit_(cu, st, ev); ev.push({ t: 'spawn', uid: cu.uid, sid: cu.sid, lv: cu.lv, hp: cu.hp, max: cu.maxhp, tier: cu.tier, type: cu.car ? cu.type : undefined });
    }
  }
  // 2. tháp đánh khi chiêu đã hồi (cooldown theo giây thật)
  var alive = sim.live.some(function (u) { return u.hp > 0 && !u.leaked; });
  if (alive) tws.forEach(function (pm) {
    var a = pm.u; if (a.hp <= 0 || a.s.flinch > 0 || a.s.recharge > 0) return;      // flinch / recharge: tháp không bắn được
    var mi, any = false; for (mi = 0; mi < 3; mi++) if (a.mv[mi]) { a.mv[mi].cd = pm.cdT[mi] > n ? 1 : 0; if (!a.mv[mi].cd) any = true; }
    if (!any) return;
    var act = tdPick_(st, D, a, sim.live); if (!act) return;
    tsAttack_(st, D, a, act.mi, act.d, ev);
    var cdSec = Math.max(0.25, (D.moves[a.mv[act.mi].id] && D.moves[a.mv[act.mi].id].cooldown > 0 ? D.moves[a.mv[act.mi].id].cooldown : c.baseCd) * c.cdMul);
    pm.cdT[act.mi] = n + Math.ceil(cdSec / TD_DT); a.mv[act.mi].cd = 0;
    fix(); norm();
  });
  // Weather chạy theo thời gian thực 0,25 giây; damage tích lũy và RNG dùng seed của ván.
  tdWxTick_(sim, ev);
  // 3. nhịp hiệu ứng (sát thương theo thời gian, trừ thời gian hiệu ứng)
  if (n % sim.statSteps === 0) {
    RPG_CURD = D; RPG_CURST = st;
    tsEndPhase_(st, D, 'p', ev); tsStartPhase_(st, 'p'); tsEndPhase_(st, D, 'e', ev); tsStartPhase_(st, 'e'); norm();
  }
  tdSweep_(sim, ev);
  // 4. creep đi liên tục (xa nhất đi trước)
  sim.live.filter(function (u) { return u.hp > 0 && !u.leaked; }).sort(function (a, b) { return b.pf - a.pf; }).forEach(function (u) {
    if (u.s.freeze > 0 || u.s.sleep > 0 || u.s.flinch > 0 || u.s.recharge > 0 || u.s.blind > 0 || u.s.fear > 0) return;      // đứng yên: đóng băng / ngủ / flinch / recharge / blind (trói chân)
    u.pf = Math.min(L, u.pf + tdSpeed_(D, u, S) * c.moveMul * TD_DT);
    u.pi = Math.min(L, Math.floor(u.pf)); u.pos = path[u.pi];
    if (u.pf >= L) {
      u.leaked = 1; u.tdDone = 1; u.hp = 0; sim.leaked++;
      var cost = u.tdb ? c.bossLives : 1; sim.lives -= cost; ev.push({ t: 'leak', who: u.uid, n: cost });
    }
  });
  // 5. kết thúc wave?
  if (sim.lives <= 0) { sim.over = true; sim.done = true; }
  else if (!sim.queue.length && !sim.live.some(function (u) { return u.hp > 0 && !u.leaked; })) sim.done = true;
  else if (n >= sim.maxSteps) {      // quá giờ: creep còn sống coi như lọt
    sim.live.forEach(function (u) { if (u.hp > 0 && !u.leaked) { u.leaked = 1; u.hp = 0; sim.leaked++; sim.lives -= u.tdb ? c.bossLives : 1; ev.push({ t: 'leak', who: u.uid, n: u.tdb ? c.bossLives : 1 }); } });
    sim.done = true; if (sim.lives <= 0) sim.over = true;
  }
  if (sim.done) sim.lives = Math.max(0, sim.lives);
  return ev;
}
/** Kết quả wave (sau khi sim.done). */
function tdSimResult(sim) {
  var dd = {}; sim.order.forEach(function (id) { var pm = sim.pm[id]; dd[id] = Math.round(pm.u ? (pm.u.dd || 0) : (sim.dd[id] || 0)); });
  return { td: sim.tdGain, tdEnd: sim.td, kills: sim.kills, killsN: sim.killsN, bossKilled: sim.bossK, leaked: sim.leaked, lives: sim.lives, over: sim.over, dd: dd, xp: sim.xp, creeps: sim.nCreeps, boss: sim.boss, nNorm: sim.nCreeps - (sim.boss ? 1 : 0), steps: sim.n };
}
/** Máy chủ: phát lại chuỗi thao tác acts = [{s, k, ...}] (đã sắp theo s) tới hết wave. Trả { err } hoặc { res }. */
function tdSimReplay(sim, acts) {
  if (!sim || typeof sim !== 'object' || !sim.pm || !Array.isArray(sim.order))
    return { err: 'Trạng thái mô phỏng không hợp lệ.' };

  // Không truyền acts được hiểu là không có thao tác; giá trị sai kiểu phải báo lỗi rõ ràng.
  if (acts == null) acts = [];
  if (!Array.isArray(acts)) return { err: 'Danh sách thao tác acts phải là một mảng.' };

  // Kiểm tra từng thao tác và sắp xếp ổn định theo bước mô phỏng (không sửa mảng gốc).
  var ordered = [], i, a, step, err;
  for (i = 0; i < acts.length; i++) {
    a = acts[i];
    if (!a || typeof a !== 'object' || Array.isArray(a))
      return { err: 'Thao tác thứ ' + (i + 1) + ' không hợp lệ.' };
    step = Number(a.s);
    if (!isFinite(step) || step < 0 || Math.floor(step) !== step)
      return { err: 'Số bước s của thao tác thứ ' + (i + 1) + ' phải là số nguyên không âm.' };
    ordered.push({ a: a, s: step, i: i });
  }
  ordered.sort(function (x, y) { return x.s - y.s || x.i - y.i; });

  i = 0;
  for (;;) {
    while (i < ordered.length && ordered[i].s <= sim.n) {
      err = tdAct_(sim, ordered[i].a);
      if (err) return { err: err };
      i++;
    }
    if (sim.done) break;
    tdSimStep(sim);
  }
  // Không âm thầm bỏ qua thao tác được lên lịch sau khi wave đã kết thúc.
  if (i < ordered.length) return { err: 'Có thao tác được lên lịch sau khi wave đã kết thúc (bước ' + ordered[i].s + ').' };
  return { res: tdSimResult(sim) };
}