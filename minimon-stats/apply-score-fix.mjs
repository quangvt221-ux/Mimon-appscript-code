// Chạy trong minimon-stats: node apply-score-fix.mjs
import fs from 'node:fs';
const files = {};
for (const f of ['Engine.html', 'Index.html']) files[f] = fs.readFileSync(f, 'utf8');
if (files['Engine.html'].includes('MBL_SCORE_V1')) { console.log('Đã vá rồi.'); process.exit(0); }
const orig = { ...files };
const rep = (f, find, to) => {
  if (files[f].split(find).length !== 2) { console.error(`KHÔNG GHI GÌ: ${f} không khớp đúng 1 chỗ: ${find}`); process.exit(1); }
  files[f] = files[f].replace(find, () => to);
};
const E = 'Engine.html';
rep(E, 'function buildModel(data, overrides) {', `function buildModel(data, overrides) { var M = buildModel0(data, overrides); M.movePool = data.movePool || {}; M.best = {}; return M; }
  function buildModel0(data, overrides) {`);
rep(E, 'u.statusOff += supUp *', 'u.support = (u.support || 0) + supUp * (f.k === \'heal\' ? (f.n || 30) / 100 : .25); u.statusOff += supUp *');
rep(E, 'u.reflectPS.push({ pct: f.n / 100,', "u.reflectPS.push({ k: 'reflect', pct: f.n / 100,");
rep(E, 'u.reflectPS.push({ pct: (f.n == null', "u.reflectPS.push({ k: 'thorn', pct: (f.n == null");
rep(E, 'function makeProfile(M, stats, mon, lv, opt) {', 'function makeProfile0(M, stats, mon, lv, opt) {');
rep(E, 'function rating(M, P, ref, tw, ps, F) {', 'function ratingBase(M, P, ref, tw, ps, F) {');
rep(E, 'function catOk(e, s) {', `/* MBL_SCORE_V1: hệ số điểm POW / TANK */
  var SCORE_DEF = { best: 1, buff: .8, burnPow: .25, poison: .25, reflect: 1, thorn: 1, shield: 1.2, debuff: .8, status: .5 };
  var SCORE = copy(SCORE_DEF);
  try { var saved = JSON.parse(localStorage.getItem('mbl_score') || '{}'); Object.keys(SCORE).forEach(function (k) { if (isFinite(saved[k])) SCORE[k] = +saved[k]; }); } catch (e) { }
  var ST_W = { freeze: 1.4, sleep: 1.4, fear: 1.1, para: 1, silent: .9, taunt: .8, slow: .7, confuse: .7, blind: .6, burn: .6 };

  function scoreParts(P) {
    var a = { buff: (P.selfCrit || 0) / 100, debuff: 0, reflect: 0, thorn: 0, status: 0 };
    Object.keys(P.selfStg).forEach(function (k) { a.buff += Math.max(0, P.selfStg[k] - 1); });
    Object.keys(P.oppStg).forEach(function (k) { a.debuff += Math.max(0, 1 - P.oppStg[k]); });
    (P.reflectPS || []).forEach(function (r) { a[r.k || 'reflect'] += r.pct * r.up; });
    Object.keys(ST_W).forEach(function (k) { a.status += (P.oppSt[k] || 0) * ST_W[k]; });
    return a;
  }
  function rating(M, P, ref, tw, ps, F) {
    var Q = copy(P);
    Q.selfStg = emptyStg(); Q.oppStg = emptyStg(); Q.selfCrit = 0; Q.shield = 0; Q.reflectPS = []; Q.dotPS = 0; Q.statusOff = 0;
    var r = ratingBase(M, Q, ref, tw, ps, F), a = scoreParts(P), base = r.off;
    var refl = SCORE.reflect * a.reflect + SCORE.thorn * a.thorn;
    r.off = base * (1 + SCORE.buff * a.buff + SCORE.burnPow * (P.oppSt.burn || 0) + SCORE.poison * (P.oppSt.poison || 0) + refl + (P.support || 0));
    r.ehp = r.ehp * (1 + SCORE.shield * (P.shield || 0) + SCORE.debuff * a.debuff + SCORE.status * a.status);
    r.reflectDps = base * refl; r.statusOffDps = base * (P.support || 0);
    var x = F && F.wOff != null ? F.wOff : .5, y = F && F.wEhp != null ? F.wEhp : .5;
    r.power = Math.pow(Math.max(r.off, 1e-9), x) * Math.pow(Math.max(r.ehp, 1e-9), y);
    return r;
  }

  /* Chọn 2 chiêu cho POW cao nhất trong những chiêu học được */
  function bestMoves(M, stats, mon, lv, opt) {
    if (M.best[mon.id]) return M.best[mon.id];
    var ids = [];
    (M.movePool[mon.id] || []).concat([mon.move1, mon.move2]).forEach(function (id) { if (id && id !== 'MV000' && M.moves[id] && ids.indexOf(id) < 0) ids.push(id); });
    var ref = { hp: 1000, atk: stats.atk, def: stats.def, satk: stats.satk, sdef: stats.sdef, spe: stats.spe }, tw = {};
    TYPES.forEach(function (t) { tw[t] = 1 / TYPES.length; });
    function pow(a, b) { var m = copy(mon); m.move1 = a; m.move2 = b; return rating(M, makeProfile0(M, stats, m, lv, opt), ref, tw, .5, {}).off; }
    function top(list, val) { var best = null, v = -1; list.forEach(function (id) { var s = val(id); if (s > v) { v = s; best = id; } }); return best; }
    var first = top(ids, function (id) { return pow(id, id); });
    var second = top(ids.filter(function (id) { return id !== first; }), function (id) { return pow(first, id); });
    return (M.best[mon.id] = [first || mon.move1, second || first || mon.move2]);
  }
  function makeProfile(M, stats, mon, lv, opt) {
    if (SCORE.best && M.movePool) { var two = bestMoves(M, stats, mon, lv, opt || {}); mon = copy(mon); mon.move1 = two[0]; mon.move2 = two[1]; }
    return makeProfile0(M, stats, mon, lv, opt);
  }

  function catOk(e, s) {`);
rep(E, 'makeProfile: makeProfile, duel: duel,', 'makeProfile: makeProfile, SCORE: SCORE, SCORE_DEF: SCORE_DEF, duel: duel,');

// Đổi tên hiển thị
const I = 'Index.html';
files[I] = files[I].replace(/\bOFF\b/g, 'POW').replace(/\bEHP\b/g, 'TANK');
rep(I, 'function rebuildModel() {', 'window.mblRecompute = function () { if (S.M) { S.M.best = {}; S.LC = null; recompute(); } };\nfunction rebuildModel() {');
const CARD = `<script>
(function(){
  var rows=[['buff','POW: tăng chỉ số'],['burnPow','POW: burn'],['poison','POW: poison'],['reflect','POW: reflect'],['thorn','POW: thorn'],['shield','TANK: shield'],['debuff','TANK: giảm chỉ số địch'],['status','TANK: trạng thái (gồm burn)']];
  function store(){try{localStorage.setItem('mbl_score',JSON.stringify(MME.SCORE));}catch(e){}if(window.mblRecompute)window.mblRecompute();}
  function add(){
    var side=document.getElementById('side');if(!side||!side.firstChild||document.getElementById('mbl-score'))return;
    var c=document.createElement('div');c.className='card';c.id='mbl-score';
    c.innerHTML='<h3>Điểm POW · TANK</h3><div class="bd"><div class="row"><label style="flex:1">Dùng 2 chiêu mạnh nhất học được</label><input type="checkbox" data-k="best"></div>'+
      rows.map(function(r){return '<div class="row"><label style="flex:1">'+r[1]+'</label><input type="number" min="0" max="5" step="0.05" style="width:90px" data-k="'+r[0]+'"></div>';}).join('')+
      '<div class="hint">Hệ số 1 nghĩa là +100% điểm khi hiệu ứng đạt 100% (ví dụ burn luôn duy trì). Đặt 0 để bỏ qua.</div><button class="btn sm">Về mặc định</button></div>';
    side.appendChild(c);
    function fill(){Array.prototype.forEach.call(c.querySelectorAll('[data-k]'),function(i){if(i.type==='checkbox')i.checked=!!MME.SCORE[i.dataset.k];else i.value=MME.SCORE[i.dataset.k];});}
    fill();
    c.addEventListener('change',function(e){var k=e.target.dataset.k;if(!k)return;var v=e.target.type==='checkbox'?+e.target.checked:parseFloat(e.target.value);if(isFinite(v)&&v>=0)MME.SCORE[k]=v;fill();store();});
    c.querySelector('button').onclick=function(){Object.assign(MME.SCORE,MME.SCORE_DEF);fill();store();};
  }
  new MutationObserver(add).observe(document.body,{childList:true,subtree:true});add();
})();
</script>
`;
const at = files[I].lastIndexOf('</body>');
files[I] = files[I].slice(0, at) + CARD + files[I].slice(at);
for (const f in files) { fs.writeFileSync(f + '.bak-score', orig[f]); fs.writeFileSync(f, files[f]); }
console.log('Đã vá Engine.html và Index.html (sao lưu *.bak-score).');
