/* =====================================================================
 *  RAID COMBAT (RaidCombat.js) - RAID-04: trận đánh bằng Minimon + Move thật, tất định, thuần (không sheet, không Math.random).
 *  Nối vào Raid (GAS) từ RAID-04 đợt 2: Raid.js truyền `combat` cho RaidEngine.run; chưa nối bên Vercel (Owner chỉ test GAS).
 *  Quy tắc combat chưa được Owner chốt (STAB, crit, accuracy, biến thiên, số hiệp, chọn Move/mục tiêu/thứ tự, DOWN/WIPE chi tiết)
 *  KHÔNG có giá trị mặc định ở đây: tất cả là `policy` BẮT BUỘC do người gọi truyền; thiếu trường nào thì ném lỗi nêu tên trường.
 *  Quyết định Owner đã chốt (TASK-0024 §13.2): dùng Damage Core qua adapter này (Core không sửa); Minimon dùng 2 Move đang mang;
 *  Creep dùng Move cơ bản; level Creep tham chiếu trung bình level con còn sống; chọn loài Creep theo hệ + độ hiếm.
 *  HP là HP riêng của Raid: hàm KHÔNG sửa đầu vào, trả HP mới; không đụng HP/chỉ số/level/XP dùng chung.
 *  Đầu vào đưa vào: units (party/foes), catalog.chart (TypeChart), policy, rng ({next():[0,1)}), deps.processRequest (= damageCoreProcessRequest).
 * ===================================================================== */
var RaidCombat = (function () {
  'use strict';
  var CATEGORY_TO_DAMAGE_TYPE = { Physical: 'PHY', Special: 'SPE' };   /* True/Fixed: chưa có ánh xạ được duyệt -> cảnh báo, không tự bịa */

  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* Giá trị Owner đã duyệt 21/12/2026 (TASK-0024 §13.4-13.5). Giá trị khác (STAB, công thức) đọc từ Config do Raid.js truyền vào. */
  var APPROVED = { critBasePct: 5, critMultiplier: 1.5, varianceMin: 0.85, varianceMax: 1, creepLevelOffset: -2, creepRarities: ['Common', 'Rare'], maxStepsEnv: 3, postCombatHealPct: 10 };
  /* Môi trường -> hệ Creep (Owner cung cấp). Tên hệ theo TYPES trong game. Owner ghi "lửa" hai lần ở Rừng; đã gộp. */
  var ENVIRONMENTS = [
    { id: 'forest', name: 'Rừng', types: ['Grass', 'Bug', 'Poison', 'Normal', 'Fire', 'Fighting', 'Psychic', 'Steel'] },
    { id: 'bridge', name: 'Cầu', types: ['Flying', 'Rock', 'Electric', 'Normal', 'Fairy', 'Dragon', 'Dark', 'Ice'] },
    { id: 'cave', name: 'Hang', types: ['Dark', 'Ghost', 'Ground', 'Water', 'Fire', 'Psychic', 'Steel', 'Dragon', 'Rock', 'Poison'] }
  ];
  var POLICY_NUMBERS = ['stabMultiplier', 'critMultiplier', 'varianceMin', 'varianceMax', 'maxRounds'];
  var POLICY_HOOKS = ['pickMove', 'pickTarget', 'order'];
  /** Ném lỗi nêu tên trường nếu thiếu/không hợp lệ. Không có mặc định. */
  function checkPolicy(p) {
    if (!p || typeof p !== 'object') throw new Error('RaidCombat: thiếu policy');
    POLICY_NUMBERS.forEach(function (k) { if (!isNum(p[k])) throw new Error('RaidCombat: policy.' + k + ' bắt buộc (số hữu hạn), Owner chưa chốt giá trị'); });
    if (!isNum(p.critChancePct) && typeof p.critChancePct !== 'function') throw new Error('RaidCombat: policy.critChancePct bắt buộc (số hoặc hàm (unit,move)=>%)');
    POLICY_HOOKS.forEach(function (k) { if (typeof p[k] !== 'function') throw new Error('RaidCombat: policy.' + k + ' bắt buộc (hàm), Owner chưa chốt quy tắc'); });
    if (!p.formula || !isNum(p.formula.divisor) || !isNum(p.formula.levelCoefficient)) throw new Error('RaidCombat: policy.formula.{divisor,levelCoefficient} bắt buộc');
    if (p.varianceMin > p.varianceMax) throw new Error('RaidCombat: policy.varianceMin > varianceMax');
    if (p.maxRounds < 1) throw new Error('RaidCombat: policy.maxRounds phải >= 1');
  }

  /** Nhân hệ: chart[atkType][defType], thiếu = 1, 0 = miễn nhiễm (không ép tối thiểu 1). */
  function typeMult(chart, atkType, types) {
    var m = 1, row = chart && chart[atkType];
    (types || []).forEach(function (t) { if (!t) return; var v = row && row[t]; m *= isNum(v) ? v : 1; });
    return m;
  }

  function moveProblem(m) {
    if (!m || !m.id) return 'thiếu Move';
    if (!isNum(m.power) || m.power < 0) return 'power không hợp lệ';
    if (!isNum(m.accuracy) || m.accuracy < 0) return 'accuracy không hợp lệ';
    if (!m.type) return 'thiếu hệ của Move';
    if (!CATEGORY_TO_DAMAGE_TYPE[m.category]) return 'category "' + m.category + '" chưa hỗ trợ (chờ Owner/Core)';
    return '';
  }

  /** Một hành động: accuracy -> (crit, biến thiên, hệ, STAB) -> Damage Core -> HP Raid-local. Trả bản ghi log; sửa `def.hp` (bản sao trong trận). */
  function act(ctx, round, a, d) {
    var p = ctx.policy, rec = { round: round, actor: a.id, target: d.id, moveId: null, category: null, type: null, accuracy: null, accuracyRoll: null, hit: false,
      critRoll: null, critPct: null, crit: false, variance: null, typeMult: null, stab: null, baseDamage: 0, damage: 0, hpBefore: d.hp, hpAfter: d.hp, down: false, warnings: [] };
    var mv = p.pickMove(a, { round: round, rng: ctx.rng, target: d });
    var prob = moveProblem(mv);
    if (prob && p.fallbackMove && !moveProblem(p.fallbackMove)) { rec.warnings.push('Move lỗi (' + prob + '), dùng Move dự phòng ' + p.fallbackMove.id); mv = p.fallbackMove; prob = ''; }
    if (prob) { rec.warnings.push('Move bị bỏ qua: ' + prob); return rec; }
    rec.moveId = mv.id; rec.category = mv.category; rec.type = mv.type; rec.accuracy = mv.accuracy;
    rec.accuracyRoll = ctx.rng.next() * 100;
    if (!(rec.accuracyRoll < mv.accuracy)) return rec;                              /* trượt = 0 sát thương */
    rec.hit = true;
    rec.critRoll = ctx.rng.next() * 100; rec.critPct = Math.max(0, Math.min(100, typeof p.critChancePct === 'function' ? p.critChancePct(a, mv) : p.critChancePct)); rec.crit = rec.critRoll < rec.critPct;
    rec.variance = p.varianceMin + ctx.rng.next() * (p.varianceMax - p.varianceMin);
    rec.typeMult = typeMult(ctx.chart, mv.type, d.types);
    rec.stab = (a.types || []).indexOf(mv.type) >= 0 ? p.stabMultiplier : 1;
    var spc = mv.category === 'Special';
    var req = { requestId: 'raid-' + round + '-' + a.id + '-' + d.id, source: 'MOVE', mode: 'NORMAL', damageType: CATEGORY_TO_DAMAGE_TYPE[mv.category],
      attacker: { id: String(a.id) }, target: { id: String(d.id), hp: d.hp }, attribution: { originalAttackerId: String(a.id), damageOwnerId: String(a.id) },
      base: { level: a.level, power: mv.power, attack: spc ? a.stats.satk : a.stats.atk, defense: spc ? d.stats.sdef : d.stats.def, formulaConfig: { divisor: p.formula.divisor, levelCoefficient: p.formula.levelCoefficient } },
      trueRatio: 0, modifiers: { typeEffectiveness: rec.typeMult, stab: rec.stab, criticalMultiplier: rec.crit ? p.critMultiplier : 1, randomMultiplier: rec.variance } };
    var res = ctx.deps.processRequest(req, { shieldActive: false, immunityActive: rec.typeMult === 0 }, {});
    if (!res || res.status === 'INVALID') { rec.warnings.push('Damage Core từ chối request: ' + JSON.stringify(res && res.errors || [])); return rec; }
    rec.baseDamage = res.baseDamage; rec.damage = res.finalDamage; rec.hpAfter = res.hpAfter; d.hp = res.hpAfter;
    rec.down = d.hp <= 0;
    return rec;
  }

  /**
   * Chạy một trận. input = { party:[unit], foes:[unit], chart, policy, rng, deps:{processRequest} }.
   * unit = { id, name, level, types:[t1,t2?], hp (HP Raid-local hiện tại), maxHp, stats:{atk,def,satk,sdef,spe,crit}, moves:[{id,power,type,category,accuracy,...}] }.
   * Trả { outcome:'win'|'wipe'|'timeout', rounds, party:[{id,hp,maxHp,alive}], foes:[...], log:[...] }. Không sửa input.
   */
  function battle(input) {
    if (!input || typeof input !== 'object') throw new Error('RaidCombat: thiếu input');
    checkPolicy(input.policy);
    if (!input.rng || typeof input.rng.next !== 'function') throw new Error('RaidCombat: thiếu rng có seed');
    if (!input.deps || typeof input.deps.processRequest !== 'function') throw new Error('RaidCombat: thiếu deps.processRequest (damageCoreProcessRequest)');
    if (!Array.isArray(input.party) || !input.party.length || !Array.isArray(input.foes) || !input.foes.length) throw new Error('RaidCombat: party và foes không được rỗng');
    var ctx = { policy: input.policy, rng: input.rng, chart: input.chart || {}, deps: input.deps };
    var party = clone(input.party), foes = clone(input.foes), log = [], round = 0, outcome = 'timeout';
    party.forEach(function (u, i) { u.side = 'party'; u.pos = i; }); foes.forEach(function (u, i) { u.side = 'foe'; u.pos = i; });
    function alive(l) { return l.filter(function (u) { return u.hp > 0; }); }
    while (round < input.policy.maxRounds) {
      if (!alive(party).length) { outcome = 'wipe'; break; }
      if (!alive(foes).length) { outcome = 'win'; break; }
      round++;
      var order = input.policy.order(alive(party).concat(alive(foes)).map(function (u) { return u; }), { round: round, rng: ctx.rng });
      order.forEach(function (u) {
        if (u.hp <= 0) return;
        var mine = party.indexOf(u) >= 0, foesOf = alive(mine ? foes : party);
        if (!foesOf.length) return;
        var t = input.policy.pickTarget(u, foesOf, { round: round, rng: ctx.rng });
        if (!t || foesOf.indexOf(t) < 0) { log.push({ round: round, actor: u.id, target: null, warnings: ['pickTarget trả mục tiêu không hợp lệ'] }); return; }
        log.push(act(ctx, round, u, t));
      });
      if (!alive(party).length) { outcome = 'wipe'; break; }
      if (!alive(foes).length) { outcome = 'win'; break; }
    }
    function out(l) { return l.map(function (u) { return { id: u.id, hp: Math.max(0, u.hp), maxHp: u.maxHp, alive: u.hp > 0 }; }); }
    return { outcome: outcome, rounds: round, party: out(party), foes: out(foes), log: log };
  }

  /** Level tham chiếu thô = trung bình level các con còn sống (Owner chốt). Làm tròn và độ lệch: Owner chưa chốt -> do người gọi quyết. */
  function teamLevelReference(party) {
    var live = (party || []).filter(function (u) { return u.hp > 0; });
    if (!live.length) return null;
    var s = 0; live.forEach(function (u) { s += Number(u.level) || 0; });
    return s / live.length;
  }

  /** Lọc loài Creep hợp lệ theo hệ và độ hiếm (Owner chốt nguồn). Bảng hệ->môi trường do Owner cung cấp (`types`, `rarities`). */
  function eligibleSpecies(species, filter) {
    filter = filter || {};
    return (species || []).filter(function (s) {
      var ts = [s.he, s.he2].filter(Boolean);
      var okType = !filter.types || ts.some(function (t) { return filter.types.indexOf(t) >= 0; });
      var okRare = !filter.rarities || filter.rarities.indexOf(s.doHiem) >= 0;
      return okType && okRare && s.id;
    });
  }

  /** Dựng unit từ dữ liệu thật. `moveIds` do người gọi chỉ định rõ (Minimon: move1/move2; Creep: "Move cơ bản" - trường nào là chuyện Owner chưa chốt). */
  function buildUnit(o) {
    var w = [], mv = (o.moveIds || []).map(function (id) { var m = o.moveById && o.moveById[id]; if (!m) { w.push('Move ' + id + ' không có trong catalog'); return null; } return m; }).filter(Boolean);
    var u = { id: o.id, name: o.name, level: o.level, types: [o.species && o.species.he, o.species && o.species.he2].filter(Boolean), hp: o.hp, maxHp: o.maxHp, stats: o.stats, moves: mv };
    return { unit: u, warnings: w };
  }

  /** Luật Owner đã duyệt (21/12): Minimon chọn Move kỳ vọng cao nhất (hòa: move đầu); Minimon đánh con HP THẤP nhất, Creep đánh con HP CAO nhất (hòa: vị trí đầu);
   *  thứ tự theo SPE giảm dần, hòa: bên người chơi trước rồi theo vị trí. Bỏ qua PP/cooldown. `ctx.target` do battle() truyền. */
  function ownerHooks(chart, stabMultiplier) {
    function expected(u, m, t) {
      if (moveProblem(m)) return -1;
      return m.power * typeMult(chart, m.type, t && t.types) * ((u.types || []).indexOf(m.type) >= 0 ? stabMultiplier : 1) * (m.accuracy / 100);
    }
    return {
      pickMove: function (u, c) { var best = null, bv = -1; (u.moves || []).forEach(function (m) { var v = expected(u, m, c && c.target); if (v > bv) { bv = v; best = m; } }); return best || (u.moves || [])[0]; },
      pickTarget: function (u, cands) {
        var best = null; cands.forEach(function (t) { if (!best) { best = t; return; } if (u.side === 'party' ? t.hp < best.hp : t.hp > best.hp) best = t; }); return best;
      },
      order: function (units) { return units.slice().sort(function (a, b) { return (b.stats.spe - a.stats.spe) || ((a.side === 'party' ? 0 : 1) - (b.side === 'party' ? 0 : 1)) || (a.pos - b.pos); }); }
    };
  }
  /** Môi trường theo thời gian chuyến đi: chia đều 3 phần (Rừng, Cầu, Hang). step 1..steps theo kế hoạch (không phụ thuộc gọi về sớm). */
  function environmentAt(step, steps, twoLeg) {
    if (twoLeg) {   /* RAID-06: lượt đi Rừng→Cầu→Hang, lượt về Hang→Cầu→Rừng, mỗi lượt chia đều theo thời gian */
      var half = Math.max(1, steps / 2), s = Math.max(0, step - 1),   /* step của engine đếm từ 1 */
 n2 = ENVIRONMENTS.length, back = s >= half, k = Math.floor((back ? s - half : s) * n2 / half);
      k = Math.max(0, Math.min(n2 - 1, k)); return ENVIRONMENTS[back ? n2 - 1 - k : k];
    }
    var n = ENVIRONMENTS.length, i = Math.floor((Math.max(1, step) - 1) * n / Math.max(1, steps));
    return ENVIRONMENTS[Math.max(0, Math.min(n - 1, i))];
  }
  /** Level Creep = round(trung bình level con còn sống) + offset, kẹp 1..maxLevel (Owner duyệt offset -2). null nếu không ai sống. */
  function creepLevel(party, maxLevel) {
    var avg = teamLevelReference(party); if (avg === null) return null;
    return Math.max(1, Math.min(Math.max(1, maxLevel || 1), Math.round(avg) + APPROVED.creepLevelOffset));
  }
  /**
   * Một cuộc chạm trán: chọn loài theo môi trường + độ hiếm bằng rng, dựng Creep thật, đánh bằng battle().
   * o = { party:[unit], species:[...], moveById, tackle, chart, env, count, maxLevel, scale(base,level)->stats, policy, rng, deps }.
   * Trả { skipped:'lý do' } khi không có loài phù hợp / không ai sống (KHÔNG tự bịa Creep), hoặc { foes, level, env, battle }.
   */
  function encounter(o) {
    var lv = creepLevel(o.party, o.maxLevel); if (lv === null) return { skipped: 'Không còn Minimon nào sống.' };
    if (typeof o.levelOffset === 'number') lv = Math.max(1, Math.min(Math.max(1, o.maxLevel || 1), Math.round(teamLevelReference(o.party)) + Math.round(o.levelOffset)));   /* RAID-05: Event Catalog đưa levelOffset riêng (thay cho −2 cố định) */
    var rate = typeof o.statRate === 'number' && o.statRate > 0 ? o.statRate : 1;
    var pool = eligibleSpecies(o.species, { types: o.env.types, rarities: APPROVED.creepRarities });
    if (!pool.length) return { skipped: 'Không có loài Creep hợp lệ cho môi trường ' + o.env.name + '.' };
    var count = Math.max(1, Math.round(o.count || 1)), foes = [], warnings = [], i;
    for (i = 0; i < count; i++) {
      var sp = pool[Math.floor(o.rng.next() * pool.length)], st = o.scale(sp, lv);
      if (rate !== 1) { ['hp', 'atk', 'def', 'satk', 'sdef'].forEach(function (k) { st[k] = Math.max(1, Math.round(st[k] * rate)); }); }   /* RAID-05: enemyStatRate nhân HP/ATK/DEF/SATK/SDEF; SPE/crit giữ nguyên (giả định, chờ Owner) */
      var built = buildUnit({ id: 'foe' + i, name: sp.ten || sp.id, level: lv, species: sp, hp: st.hp, maxHp: st.hp, stats: { atk: st.atk, def: st.def, satk: st.satk, sdef: st.sdef, spe: st.spe, crit: st.crit },
        moveIds: [sp.move1, sp.move2].filter(Boolean), moveById: o.moveById });
      built.unit.speciesId = sp.id; warnings = warnings.concat(built.warnings); foes.push(built.unit);
    }
    var policy = o.policy; if (o.tackle && !policy.fallbackMove) policy = Object.assign({}, policy, { fallbackMove: o.tackle });
    var res = battle({ party: o.party, foes: foes, chart: o.chart, policy: policy, rng: o.rng, deps: o.deps });
    return { level: lv, env: o.env, foes: foes, warnings: warnings, battle: res };
  }

  return { approved: APPROVED, environments: ENVIRONMENTS, ownerHooks: ownerHooks, environmentAt: environmentAt, creepLevel: creepLevel, encounter: encounter, battle: battle, typeMult: typeMult, teamLevelReference: teamLevelReference, eligibleSpecies: eligibleSpecies, buildUnit: buildUnit, checkPolicy: checkPolicy };
})();
if (typeof module !== 'undefined') module.exports = RaidCombat;
