// Chấm điểm POW/TANK mới + 6 chế độ Auto chiêu. Chạy sau apply-learnset-fix.mjs: node apply-score2-fix.mjs
import fs from 'node:fs';
const fail = (m) => { console.error('KHÔNG GHI GÌ: ' + m); process.exit(1); };
const raw = {}, F = {}, crlf = {};
for (const f of ['Engine.html', 'Index.html']) { raw[f] = fs.readFileSync(f, 'utf8'); crlf[f] = raw[f].includes('\r\n'); F[f] = raw[f].replace(/\r\n/g, '\n'); }
if (F['Engine.html'].includes('function autoMoves(')) { console.log('Đã vá rồi.'); process.exit(0); }
if (!F['Engine.html'].includes('function learnable(')) fail('chưa chạy apply-learnset-fix.mjs');
const rep = (f, find, to) => { if (F[f].split(find).length !== 2) fail(f + ' không khớp đúng 1 chỗ: ' + find.slice(0, 80)); F[f] = F[f].replace(find, () => to); };
const E = 'Engine.html', I = 'Index.html';

rep(E, 'status: .5, recoil: 1 };', 'status: .5, recoil: 1, buffPerm: 1, defBuff: .8, defBuffPerm: 1, cap: 2, speW: .5, castDefault: .7 };');
/* Mức cộng dồn bậc tối đa khi chấm điểm */
{ const a = F[E].indexOf('function stageLin('), b = F[E].indexOf('function reHits(');
  if (a < 0 || b < a) fail('không tìm thấy stageLin/reHits');
  F[E] = F[E].slice(0, a) + 'function capV() { return SCORE.cap > 0 ? SCORE.cap : 6; }\n  ' + F[E].slice(a, b).split('-6, 6').join('-capV(), capV()') + F[E].slice(b); }
/* chu kỳ dùng chiêu = hồi chiêu + thời gian niệm; ghi lại từng hiệu ứng tăng chỉ số (tạm / vĩnh viễn) */
rep(E, 'var mv = s.mv, p = s.period, hitP =', 'var mv = s.mv, p = s.period, pe = p + castOf(M, mv, s.tackle), hitP =');
rep(E, "u.selfCrit += clamp(stageLin(f.n, cSelf, dur, p, H), 0, 6) * 10; return; }", "u.selfCrit += clamp(stageLin(f.n, cSelf, dur, pe, H), 0, 6) * 10; return; }");
rep(E, "if (toSelf) u.selfStg[key] *= stageAvg(f.n, cSelf, dur, p, H, key === 'acc' || key === 'eva');", "if (toSelf) { var sm = stageAvg(f.n, cSelf, dur, pe, H, key === 'acc' || key === 'eva'); u.selfStg[key] *= sm; (u.stgRec = u.stgRec || []).push({ key: key, m: sm, perm: dur === Infinity }); }");
rep(E, "if (toOpp) u.oppStg[key] *= stageAvg(f.n, cOpp, dur, p, H, key === 'acc' || key === 'eva');", "if (toOpp) u.oppStg[key] *= stageAvg(f.n, cOpp, dur, pe, H, key === 'acc' || key === 'eva');");
rep(E, 'M.moveLvr = {};\n    Object.keys(data.moves || {}).forEach(function (id) { var m = data.moves[id] || {}; M.moveLvr[id] = +((m.g && m.g.lvr) || m.lvr || 0); });',
  'M.moveLvr = {}; M.castT = {};\n    Object.keys(data.moves || {}).forEach(function (id) { var m = data.moves[id] || {}; M.moveLvr[id] = +((m.g && m.g.lvr) || m.lvr || 0); var ct = m.g ? m.g.castTime : null; M.castT[id] = ct == null ? null : +ct; });');

/* Công thức mới */
{ const a = F[E].indexOf('function scoreParts(P) {'), b = F[E].indexOf('/* Chọn 2 chiêu');
  if (a < 0 || b < a) fail('không tìm thấy scoreParts/rating');
  F[E] = F[E].slice(0, a) + `function castOf(M, mv, tackle) { if (tackle) return 0; var c = (M.castT || {})[mv.id]; return c == null ? SCORE.castDefault : c; }
  /* POW: tăng Atk/Satk (theo tỉ lệ sát thương vật lý/phép của con đó) và Spe; TANK: tăng Def/SpDef. Buff tạm và vĩnh viễn (&0) tách riêng. */
  function scoreParts(P, sh) {
    var a = { bT: (P.selfCrit || 0) / 100, bP: 0, dT: 0, dP: 0, debuff: 0, reflect: 0, thorn: 0, status: 0 };
    var wp = { atk: sh.phys, satk: sh.spec, spe: SCORE.speW }, wd = { def: .5, sdef: .5 };
    (P.stgRec || []).forEach(function (e) {
      var up = Math.max(0, e.m - 1);
      if (wp[e.key] != null) a[e.perm ? 'bP' : 'bT'] += wp[e.key] * up;
      else if (wd[e.key] != null) a[e.perm ? 'dP' : 'dT'] += wd[e.key] * up;
    });
    Object.keys(P.oppStg).forEach(function (k) { a.debuff += Math.max(0, 1 - P.oppStg[k]); });
    (P.reflectPS || []).forEach(function (r) { a[r.k || 'reflect'] += r.pct * r.up; });
    Object.keys(ST_W).forEach(function (k) { a.status += (P.oppSt[k] || 0) * ST_W[k]; });
    return a;
  }
  function rating(M, P, ref, tw, ps, F) {
    var Q = copy(P);
    Q.selfStg = emptyStg(); Q.oppStg = emptyStg(); Q.selfCrit = 0; Q.shield = 0; Q.reflectPS = []; Q.dotPS = 0; Q.statusOff = 0; Q.cloneDpsMul = 0; Q.src = P.src.map(function (s) { var n = copy(s); n.recoil = 0; return n; });
    var r = ratingBase(M, Q, ref, tw, ps, F), parts = r.parts || [], tot = 0, ph = 0, tk = 0, occ = 0;
    parts.forEach(function (p) { tot += p.dps; if (p.cat === 'Physical') ph += p.dps; });
    P.src.forEach(function (s, i) { if (s.tackle) tk += parts[i] ? parts[i].dps : 0; else if (s.period > 0) occ += castOf(M, s.mv, false) / s.period; });
    var sh = { phys: tot > 0 ? ph / tot : .5 }; sh.spec = 1 - sh.phys;
    var a = scoreParts(P, sh), base = Math.max(0, r.off - tk * Math.min(.5, occ));   /* niệm chiêu làm mất lượt Tackle */
    var refl = SCORE.reflect * a.reflect + SCORE.thorn * a.thorn, rec = 0, clone = 0;
    P.src.forEach(function (s) {
      if (!s.tackle) rec += s.recoil || 0;
      if (s.clonePct) parts.forEach(function (p, i) { if (P.src[i] !== s) clone += s.clonePct * p.dps; });
    });
    var buffPow = SCORE.buff * a.bT + SCORE.buffPerm * a.bP;
    r.off = clone + base * (1 + buffPow + SCORE.burnPow * (P.oppSt.burn || 0) + SCORE.poison * (P.oppSt.poison || 0) + refl + (P.support || 0));
    r.ehp = r.ehp * (1 + SCORE.shield * (P.shield || 0) + SCORE.debuff * a.debuff + SCORE.status * a.status + SCORE.defBuff * a.dT + SCORE.defBuffPerm * a.dP);
    r.ehp *= Math.max(0, 1 - SCORE.recoil * rec); r.buffPow = buffPow; r.cloneDps = clone; r.reflectDps = base * refl; r.statusOffDps = base * (P.support || 0);
    var x = F && F.wOff != null ? F.wOff : .5, y = F && F.wEhp != null ? F.wEhp : .5;
    r.power = Math.pow(Math.max(r.off, 1e-9), x) * Math.pow(Math.max(r.ehp, 1e-9), y);
    return r;
  }

  ` + F[E].slice(b); }

/* Auto chiêu */
rep(E, 'function makeProfile(M, stats, mon, lv, opt) {', `/* Auto chiêu: dame | dps | balance | mixdame | strongest | tank */
  function autoMoves(M, stats, mon, lv, opt, mode) {
    var ids = learnIds(M, mon, lv), ref = { hp: 1000, atk: stats.atk, def: stats.def, satk: stats.satk, sdef: stats.sdef, spe: stats.spe }, tw = {};
    TYPES.forEach(function (t) { tw[t] = 1 / TYPES.length; });
    var info = ids.map(function (id) {
      var m = copy(mon); m.move1 = id; m.move2 = id;
      var r = rating(M, makeProfile0(M, stats, m, lv, opt || {}), ref, tw, .5, {});
      var part = (r.parts || []).filter(function (p) { return p.id === id; })[0];
      return { id: id, power: M.moves[id].power || 0, dps: part ? part.dps : 0, tank: r.ehp, buff: r.buffPow || 0 };
    });
    function top(key, skip, need) {
      var best = null;
      info.forEach(function (x) {
        if (x.id === skip || (need && !(x[need] > 0))) return;
        if (!best || x[key] > best[key] + 1e-9 || (Math.abs(x[key] - best[key]) <= 1e-9 && x.dps > best.dps)) best = x;
      });
      return best && best.id;
    }
    var a, b;
    switch (mode) {
      case 'dame': a = top('power'); b = top('power', a); break;
      case 'dps': a = top('dps'); b = top('dps', a); break;
      case 'balance': a = top('dps'); b = top('tank', a); break;
      case 'mixdame': a = top('dps'); b = top('buff', a, 'buff') || top('dps', a); break;
      case 'strongest': a = top('power'); b = top('buff', a, 'buff') || top('power', a); break;
      case 'tank': a = top('tank'); b = top('tank', a); break;
      default: return bestMoves(M, stats, mon, lv, opt, 'pow');
    }
    return [a || mon.move1, b || a || mon.move2];
  }
  function makeProfile(M, stats, mon, lv, opt) {`);
rep(E, 'pickMoves: bestMoves,', 'pickMoves: bestMoves, autoMoves: autoMoves,');

/* Giao diện */
rep(I, `'<div class="row"><button class="btn sm" data-pick="pow" data-side="'+s+'">Chiêu POW cao nhất</button><button class="btn sm" data-pick="tank" data-side="'+s+'">Chiêu TANK cao nhất</button></div>'+`,
  `'<div class="row"><label>Auto chiêu</label><select class="grow" data-s="'+s+'" data-k="auto"><option value="">Chọn kiểu…</option><option value="dame">Dame: 2 chiêu Power cao nhất</option><option value="dps">DPS: 2 chiêu DPS cao nhất</option><option value="balance">Balance: DPS + Tank</option><option value="mixdame">Mix Dame: DPS + buff tấn công</option><option value="strongest">Strongest: Power + buff tấn công</option><option value="tank">Tank: 2 chiêu Tank nhất</option></select><span class="hint">'+AUTO_HELP+'</span></div>'+`);
rep(I, 'function mblDuelPanel(root){', `function mblDuelPanel(root){
  var AUTO_HELP='Tank nhất = chiêu cộng nhiều điểm TANK nhất: tăng Def/SpDef, giảm sát thương, miễn sát thương, hồi máu (tính theo hồi chiêu), shield, giảm chỉ số và gây trạng thái cho địch. Buff tấn công = tăng Atk, Satk, Spe, tính theo thời gian bật: buff tạm (ngắn hơn chu kỳ dùng chiêu) và buff vĩnh viễn (&0) chấm riêng, mỗi loại có hệ số ở khối «Điểm POW · TANK». Chu kỳ dùng chiêu = hồi chiêu + thời gian niệm.';`);
rep(I, 'var s=e.target.dataset.s,k=e.target.dataset.k;if(!k)return;', `var s=e.target.dataset.s,k=e.target.dataset.k;if(!k)return;
    if(k==='auto'){var ac=C[s],ab=build(ac),mg=box.querySelector('[data-a="msg"]');
      if(!e.target.value)return;if(!ab){mg.textContent='Level chưa đủ cho dạng này.';return;}
      var two=E.autoMoves(M,ab.st,M.mons[ac.id],ab.lv,{},e.target.value);ac.m1=two[0];ac.m2=two[1];
      try{localStorage.setItem('mbl_duel2',JSON.stringify(C));}catch(x){}draw();return;}`);
rep(I, "['buff','POW: tăng chỉ số'],", "['buff','POW: tăng chỉ số tạm'],['buffPerm','POW: tăng chỉ số vĩnh viễn'],['speW','Trọng số Spe (so với Atk/Satk)'],['cap','Mức cộng dồn tối đa (bậc)'],['castDefault','Thời gian niệm mặc định (giây)'],");
rep(I, "['recoil','TANK: trừ do recoil']", "['recoil','TANK: trừ do recoil'],['defBuff','TANK: tăng thủ tạm'],['defBuffPerm','TANK: tăng thủ vĩnh viễn']");
for (const f of Object.keys(F)) { fs.writeFileSync(f + '.bak-score2', raw[f]); fs.writeFileSync(f, crlf[f] ? F[f].replace(/\n/g, '\r\n') : F[f]); }
console.log('Đã vá Engine.html và Index.html (sao lưu *.bak-score2).');
