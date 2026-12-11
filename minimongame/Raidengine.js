/* =====================================================================
 *  RAID ENGINE (Raidengine.gs) - JS thuần, chạy được ở Apps Script / Node / trình duyệt, không phụ thuộc code game.
 *  Tất định: cùng (seed, squad, dữ liệu sheet) cho cùng log. Gọi về sớm / tự về / hết giờ chỉ là CẮT log đầy đủ ở các điểm khác nhau.
 *  RaidEngine.parseSheets({config, events, items, enemies})  mảng 2D, dòng 1 là header
 *  RaidEngine.run(data, {seed, squad:[{id,name,level,maxHp,atk,def}], durationSec, elapsedSec, autoRecallHpPct, recallSec})
 *  RaidEngine.probabilities(data)  bảng xác suất từng sự kiện
 * ===================================================================== */
var RaidEngine = (function () {
  var DEF = { eventIntervalSec: 60, maxDurationSec: 28800, lootKeepOnWipe: 0.5, enemyWeightNumerator: 10, enemyMinLv: 5, enemyMaxLv: 30,
    hpBase: 150, hpPerLv: 45, atkBase: 30, atkPerLv: 5, defBase: 20, defPerLv: 2, damageVariance: 0.15, defFactor: 0.5, regenPctPerStep: 0.01, maxRounds: 12,
    goldPerLv: 6, expPerLv: 8, dropChance: 0.35, defaultDropPool: 'drop' };

  function num(v, d) { if (v === '' || v === null || v === undefined) return d; var x = parseFloat(String(v).replace(',', '.')); return isFinite(x) ? x : d; }
  function str(v) { return v === null || v === undefined ? '' : String(v).trim(); }
  function rngNew(seed) {
    var s = String(seed), h = 1779033703 ^ s.length, i;
    for (i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    var st = { a: h >>> 0 };
    st.next = function () { st.a = (st.a + 0x6D2B79F5) | 0; var t = Math.imul(st.a ^ (st.a >>> 15), 1 | st.a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    return st;
  }
  function parseParams(s) {
    var o = {}; String(s || '').split(/[;,]/).forEach(function (kv) { var i = kv.indexOf('='); if (i > 0) o[kv.slice(0, i).trim().toLowerCase()] = kv.slice(i + 1).trim(); });
    return o;
  }
  function rows(a) {
    if (!a || a.length < 2) return [];
    var head = a[0].map(function (h) { return str(h).toLowerCase(); }), out = [];
    for (var i = 1; i < a.length; i++) { var r = {}, any = false; head.forEach(function (h, j) { if (h) { r[h] = a[i][j]; if (str(a[i][j]) !== '') any = true; } }); if (any) out.push(r); }
    return out;
  }
  /** Chuyển mảng 2D của 4 sheet thành dữ liệu cho run(). */
  function parseSheets(sh) {
    var cfg = {}, k;
    for (k in DEF) cfg[k] = DEF[k];
    rows(sh.config).forEach(function (r) { var key = str(r.key); if (!key) return; cfg[key] = (typeof DEF[key] === 'string') ? str(r.value) : num(r.value, DEF[key] !== undefined ? DEF[key] : r.value); });
    var events = rows(sh.events).map(function (r) {
      return { id: str(r.id), type: str(r.type).toLowerCase(), weight: num(r.weight, 0), enabled: num(r.enabled, 1) !== 0, params: parseParams(r.params), text: str(r.text), name: str(r.name) };
    }).filter(function (e) { return e.id && e.type; });
    var items = {};
    rows(sh.items).forEach(function (r) {
      var pool = str(r.pool) || 'drop', id = str(r.itemid); if (!id) return;
      (items[pool] = items[pool] || []).push({ id: id, name: str(r.name) || id, weight: num(r.weight, 1), min: Math.max(1, Math.round(num(r.qtymin, 1))), max: Math.max(1, Math.round(num(r.qtymax, num(r.qtymin, 1)))), cap: num(r.dailycap, 0) });
    });
    var enemies = {};
    rows(sh.enemies).forEach(function (r) {
      var pool = str(r.pool) || 'default', name = str(r.name); if (!name) return;
      (enemies[pool] = enemies[pool] || []).push({ name: name, lvMin: num(r.lvmin, 1), lvMax: num(r.lvmax, 999) });
    });
    return { cfg: cfg, events: events, items: items, enemies: enemies };
  }
  /** Mở rộng dòng enemy lv=auto thành từng level; trả danh sách {ev, weight, lv}. */
  function expand(data) {
    var c = data.cfg, out = [];
    data.events.forEach(function (e) {
      if (!e.enabled || e.weight <= 0) return;
      if (e.type === 'enemy' && (!e.params.lv || e.params.lv === 'auto')) {
        for (var x = Math.round(c.enemyMinLv); x <= Math.round(c.enemyMaxLv); x++) out.push({ ev: e, weight: e.weight * c.enemyWeightNumerator / x, lv: x });
      } else out.push({ ev: e, weight: e.type === 'enemy' ? e.weight * c.enemyWeightNumerator / Math.max(1, num(e.params.lv, 1)) : e.weight, lv: e.type === 'enemy' ? num(e.params.lv, 1) : 0 });
    });
    return out;
  }
  function probabilities(data) {
    var l = expand(data), tot = 0; l.forEach(function (x) { tot += x.weight; });
    return l.map(function (x) { return { id: x.ev.id, type: x.ev.type, lv: x.lv || undefined, weight: x.weight, p: tot ? x.weight / tot : 0 }; });
  }
  function pickW(rng, list, wf) {
    var tot = 0, i; for (i = 0; i < list.length; i++) tot += wf(list[i]);
    if (tot <= 0) return list[0];
    var r = rng.next() * tot; for (i = 0; i < list.length; i++) { r -= wf(list[i]); if (r < 0) return list[i]; }
    return list[list.length - 1];
  }
  function fill(t, m) { return String(t || '').replace(/\{(\w+)\}/g, function (a, k) { return m[k] !== undefined ? m[k] : a; }); }

  function buffMul(S, stat) { var m = 1; S.buffs.forEach(function (b) { if (b.stat === stat) m *= b.mult; }); return m; }
  function addLoot(S, id, name, qty) { if (qty <= 0) return; var e = S.loot[id] || (S.loot[id] = { name: name || id, qty: 0 }); e.qty += qty; }
  function alive(S) { return S.squad.filter(function (u) { return u.hp > 0; }); }
  function hpNames(S) { return S.squad.map(function (u) { return Math.max(0, Math.round(u.hp)); }); }
  function rollItem(S, pool, mulLoot) {
    var list = S.data.items[pool]; if (!list || !list.length) return null;
    var it = pickW(S.rng, list, function (x) { return x.weight; }), q = it.min + Math.floor(S.rng.next() * (it.max - it.min + 1));
    q = Math.max(1, Math.round(q * mulLoot)); addLoot(S, it.id, it.name, q); return { it: it, qty: q };
  }
  function perturb(S, v) { var d = S.data.cfg.damageVariance; return v * (1 + (S.rng.next() * 2 - 1) * d); }

  var handlers = {
    enemy: function (S, ev, lv) {
      var c = S.data.cfg, p = ev.params, count = Math.max(1, Math.round(num(p.count, 1))), hpM = num(p.hpmult, 1), atkM = num(p.atkmult, 1), defM = num(p.defmult, 1);
      var perHp = (c.hpBase + c.hpPerLv * lv) * hpM, eAtk = (c.atkBase + c.atkPerLv * lv) * atkM, eDef = (c.defBase + c.defPerLv * lv) * defM, hp = perHp * count;
      var pool = (S.data.enemies[p.pool || 'default'] || S.data.enemies['default'] || []).filter(function (e) { return lv >= e.lvMin && lv <= e.lvMax; });
      var nm = pool.length ? pool[Math.floor(S.rng.next() * pool.length)].name : 'Quái hoang';
      var enemyName = count > 1 ? nm + ' ×' + count : nm, det = [enemyName + ' Lv' + lv + ' · HP ' + Math.round(hp) + ' · ATK ' + Math.round(eAtk) + ' · DEF ' + Math.round(eDef)], dealt = 0, taken = 0, died = [], round, i;
      for (round = 1; round <= c.maxRounds; round++) {
        var team = alive(S);
        for (i = 0; i < team.length; i++) { var d = Math.max(1, Math.round(perturb(S, team[i].atk) * buffMul(S, 'dmgDealt') - eDef * c.defFactor)); hp -= d; dealt += d; }
        if (hp <= 0) break;
        var n = Math.min(count, Math.ceil(hp / perHp));
        for (i = 0; i < n; i++) {
          var t = alive(S); if (!t.length) break;
          var tg = t[Math.floor(S.rng.next() * t.length)], dm = Math.max(1, Math.round(perturb(S, eAtk) * buffMul(S, 'dmgTaken') - tg.def * c.defFactor));
          tg.hp -= dm; taken += dm; if (tg.hp <= 0) { tg.hp = 0; died.push(tg.name); }
        }
        if (!alive(S).length) break;
      }
      det.push('Gây ' + Math.round(dealt) + ' sát thương · nhận ' + Math.round(taken) + (round > 1 ? ' · ' + Math.min(round, c.maxRounds) + ' hiệp' : ''));
      died.forEach(function (n2) { det.push('💀 ' + n2 + ' gục'); });
      if (hp <= 0) {
        var lm = buffMul(S, 'loot'), gold = Math.round(c.goldPerLv * lv * count * lm), exp = Math.round(c.expPerLv * lv * count);
        addLoot(S, 'GOLD', 'Xu', gold); S.exp += exp; S.stats.kills++; det.push('+' + gold + ' xu · +' + exp + ' EXP');
        var dc = num(p.dropchance, c.dropChance), got = '';
        if (S.rng.next() < dc) { var r = rollItem(S, p.droppool || c.defaultDropPool, lm); if (r) { got = r.it.name + (r.qty > 1 ? ' ×' + r.qty : ''); det.push('🎁 ' + got); } }
        return { text: ev.text ? fill(ev.text, { enemy: enemyName, lv: lv, item: got }) : 'Hạ ' + enemyName + ' (Lv' + lv + ').', details: det };
      }
      if (!alive(S).length) return { text: 'Bị ' + enemyName + ' đánh gục cả đội!', details: det };
      S.stats.fled++; det.push(enemyName + ' bỏ chạy, không có chiến lợi phẩm.');
      return { text: enemyName + ' quá trâu, bỏ chạy sau ' + c.maxRounds + ' hiệp.', details: det };
    },
    item: function (S, ev) {
      var rolls = Math.max(1, Math.round(num(ev.params.rolls, 1))), lm = buffMul(S, 'loot'), got = [], i, names = [];
      for (i = 0; i < rolls; i++) { var r = rollItem(S, ev.params.pool || 'drop', lm); if (r) { got.push(r.it.name + (r.qty > 1 ? ' ×' + r.qty : '')); } }
      names = got.join(', ');
      return { text: fill(ev.text || 'Nhặt được {item}.', { item: names || 'không gì cả' }), details: got.map(function (g) { return '🎁 ' + g; }) };
    },
    heal: function (S, ev) {
      var pct = num(ev.params.pct, 10), tg = String(ev.params.target || 'random'), hurt = alive(S).filter(function (u) { return u.hp < u.maxHp; });
      if (!hurt.length) return { text: (ev.name || 'Hồi máu') + ': không ai bị thương nên bỏ qua.', details: [] };
      var list = tg === 'all' ? hurt : tg === 'lowest' ? [hurt.slice().sort(function (a, b) { return a.hp / a.maxHp - b.hp / b.maxHp; })[0]] : [hurt[Math.floor(S.rng.next() * hurt.length)]], det = [];
      list.forEach(function (u) { var h = Math.min(u.maxHp - u.hp, Math.round(u.maxHp * pct / 100)); u.hp += h; det.push('💚 ' + u.name + ' +' + h + ' HP'); });
      return { text: fill(ev.text || 'Hồi máu {pct}%.', { pct: pct, who: list.map(function (u) { return u.name; }).join(', ') }), details: det };
    },
    damage: function (S, ev) {
      var pct = num(ev.params.pct, 10), tg = String(ev.params.target || 'random'), canKill = num(ev.params.cankill, 1) !== 0, al = alive(S);
      if (!al.length) return { text: '', details: [] };
      var list = tg === 'all' ? al : [al[Math.floor(S.rng.next() * al.length)]], det = [];
      list.forEach(function (u) {
        var d = Math.round(u.maxHp * pct / 100 * buffMul(S, 'dmgTaken'));
        if (!canKill) d = Math.min(d, Math.max(0, u.hp - 1));
        u.hp = Math.max(0, u.hp - d); det.push('💥 ' + u.name + ' -' + d + ' HP' + (u.hp <= 0 ? ' (gục)' : ''));
      });
      return { text: fill(ev.text || 'Gặp bẫy, mất {pct}% máu.', { pct: pct, who: list.map(function (u) { return u.name; }).join(', ') }), details: det };
    },
    buff: function (S, ev) {
      var stat = String(ev.params.stat || 'loot'), mult = num(ev.params.mult, 1.5), steps = Math.max(1, Math.round(num(ev.params.steps, 3)));
      S.buffs.push({ stat: stat, mult: mult, steps: steps, fresh: true });
      return { text: fill(ev.text || 'Hiệu ứng ' + stat + ' ×' + mult + ' trong ' + steps + ' sự kiện.', {}), details: ['✨ ' + stat + ' ×' + mult + ' · ' + steps + ' sự kiện'] };
    },
    lose_loot: function (S, ev) {
      var pct = num(ev.params.pct, 10), det = [];
      Object.keys(S.loot).forEach(function (k) { var e = S.loot[k], l = Math.min(e.qty, Math.max(1, Math.round(e.qty * pct / 100))); if (e.qty > 0 && l > 0) { e.qty -= l; det.push('📉 ' + e.name + ' -' + l); } });
      return { text: fill(ev.text || 'Bị cướp mất {pct}% chiến lợi phẩm.', { pct: pct }), details: det };
    },
    revive: function (S, ev) {
      var dead = S.squad.filter(function (u) { return u.hp <= 0; });
      if (!dead.length) return { text: (ev.name || 'Hồi sinh') + ': không ai gục nên bỏ qua.', details: [] };
      var u = dead[Math.floor(S.rng.next() * dead.length)], pct = num(ev.params.pct, 30);
      u.hp = Math.max(1, Math.round(u.maxHp * pct / 100));
      return { text: fill(ev.text || '{who} được hồi sinh.', { who: u.name, pct: pct }), details: ['🌟 ' + u.name + ' hồi sinh với ' + u.hp + ' HP'] };
    },
    nothing: function (S, ev) { return { text: fill(ev.text || 'Một đoạn đường yên ắng.', {}), details: [] }; }
  };

  function copyLoot(l) { var o = {}; Object.keys(l).forEach(function (k) { o[k] = { name: l[k].name, qty: l[k].qty }; }); return o; }
  /** Mô phỏng toàn bộ raid (đến khi kết thúc tự nhiên) và ghi lại ảnh chụp từng bước. */
  function simulate(data, o) {
    var c = data.cfg, interval = Math.max(1, c.eventIntervalSec), duration = Math.min(Math.max(1, num(o.durationSec, c.maxDurationSec)), c.maxDurationSec), steps = Math.floor(duration / interval);
    var S = { data: data, rng: rngNew(o.seed), squad: o.squad.map(function (u) { var mh = Math.max(1, num(u.maxHp, 100)); return { id: u.id, name: u.name || u.id, level: u.level, maxHp: mh, hp: mh, atk: num(u.atk, 10), def: num(u.def, 0) }; }),
      buffs: [], loot: {}, exp: 0, stats: { kills: 0, fled: 0, events: 0 } }, pool = expand(data), snaps = [], reason = 'time', endStep = steps, i;
    var thr = Math.max(0, num(o.autoRecallHpPct, 0));
    for (i = 1; i <= steps; i++) {
      var pk = pickW(S.rng, pool, function (x) { return x.weight; }), ev = pk.ev, h = handlers[ev.type] || handlers.nothing, r = h(S, ev, pk.lv);
      S.stats.events++;
      S.buffs.forEach(function (b) { if (b.fresh) b.fresh = false; else b.steps--; }); S.buffs = S.buffs.filter(function (b) { return b.steps > 0; });
      S.squad.forEach(function (u) { if (u.hp > 0) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * c.regenPctPerStep); });
      snaps.push({ step: i, t: i * interval, type: ev.type, eventId: ev.id, text: r.text, details: r.details, hp: hpNames(S), loot: copyLoot(S.loot), exp: S.exp, kills: S.stats.kills, fled: S.stats.fled, alive: alive(S).length,
        squad: S.squad.map(function (u) { return Math.round(u.hp); }) });
      var tot = 0, mx = 0; S.squad.forEach(function (u) { tot += u.hp; mx += u.maxHp; });
      if (!alive(S).length) { reason = 'wipe'; endStep = i; break; }
      if (thr > 0 && tot / mx * 100 <= thr) { reason = 'auto_recall'; endStep = i; break; }
    }
    return { S: S, snaps: snaps, reason: reason, endStep: endStep, interval: interval, duration: duration, steps: steps };
  }

  function run(data, o) {
    var sim = simulate(data, o), c = data.cfg, interval = sim.interval, elapsed = Math.max(0, num(o.elapsedSec, 0)), recallSec = (o.recallSec !== undefined && o.recallSec !== null && o.recallSec !== false) ? num(o.recallSec, null) : null;
    if (recallSec === null && typeof o.recall === 'number') recallSec = o.recall;
    var naturalAt = sim.reason === 'time' ? sim.duration : sim.snaps[sim.snaps.length - 1].t, reason = sim.reason, endAt = naturalAt;
    if (recallSec !== null && recallSec < naturalAt) { reason = 'recall'; endAt = Math.max(0, recallSec); }
    var ended = elapsed >= endAt, cutT = ended ? endAt : elapsed, cut = 0, i;
    for (i = 0; i < sim.snaps.length; i++) if (sim.snaps[i].t <= cutT) cut = i + 1;
    var snap = cut ? sim.snaps[cut - 1] : null, squadInit = o.squad, S = sim.S;
    var loot = snap ? snap.loot : {}, exp = snap ? snap.exp : 0, hpNow = snap ? snap.squad : squadInit.map(function (u) { return Math.round(num(u.maxHp, 100)); }), lost = false;
    if (ended && reason === 'wipe') {
      var keep = c.lootKeepOnWipe, kept = {}; Object.keys(loot).forEach(function (k) { var q = Math.floor(loot[k].qty * keep); if (q > 0) kept[k] = { name: loot[k].name, qty: q }; });
      loot = kept; exp = Math.floor(exp * keep); lost = true;
    }
    var lootMap = {}, lootList = []; Object.keys(loot).forEach(function (k) { if (loot[k].qty > 0) { lootMap[k] = loot[k].qty; lootList.push({ id: k, name: loot[k].name, qty: loot[k].qty }); } });
    return { status: ended ? 'ended' : 'running', endReason: ended ? reason : null, returnAtSec: ended ? endAt : null, plannedEndSec: naturalAt, log: sim.snaps.slice(0, cut).map(function (s) { return { step: s.step, t: s.t, type: s.type, eventId: s.eventId, text: s.text, details: s.details, hp: s.hp }; }),
      loot: lootMap, lootList: lootList, exp: exp, squad: o.squad.map(function (u, k) { var mh = Math.max(1, num(u.maxHp, 100)); return { id: u.id, name: u.name || u.id, maxHp: mh, hp: Math.min(mh, hpNow[k]), alive: hpNow[k] > 0 }; }),
      stats: { steps: cut, kills: snap ? snap.kills : 0, fled: snap ? snap.fled : 0, durationSec: sim.duration, intervalSec: interval }, lostOnWipe: lost };
  }
  return { parseSheets: parseSheets, run: run, probabilities: probabilities, defaults: DEF };
})();
if (typeof module !== 'undefined') module.exports = RaidEngine;