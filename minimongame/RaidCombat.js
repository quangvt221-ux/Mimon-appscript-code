/* =====================================================================
 *  RAID COMBAT (RaidCombat.js) - RAID-04: trận đánh bằng Minimon + Move thật, tất định, thuần (không sheet, không Math.random).
 *  TRẠNG THÁI: KHUNG ĐANG TẮT. Chưa được Raid.js / Raidengine.js gọi; không đổi gameplay hiện tại.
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

  var POLICY_NUMBERS = ['stabMultiplier', 'critChancePct', 'critMultiplier', 'varianceMin', 'varianceMax', 'maxRounds'];
  var POLICY_HOOKS = ['pickMove', 'pickTarget', 'order'];
  /** Ném lỗi nêu tên trường nếu thiếu/không hợp lệ. Không có mặc định. */
  function checkPolicy(p) {
    if (!p || typeof p !== 'object') throw new Error('RaidCombat: thiếu policy');
    POLICY_NUMBERS.forEach(function (k) { if (!isNum(p[k])) throw new Error('RaidCombat: policy.' + k + ' bắt buộc (số hữu hạn), Owner chưa chốt giá trị'); });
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
      critRoll: null, crit: false, variance: null, typeMult: null, stab: null, baseDamage: 0, damage: 0, hpBefore: d.hp, hpAfter: d.hp, down: false, warnings: [] };
    var mv = p.pickMove(a, { round: round, rng: ctx.rng, target: d });
    var prob = moveProblem(mv);
    if (prob) { rec.warnings.push('Move bị bỏ qua: ' + prob); return rec; }
    rec.moveId = mv.id; rec.category = mv.category; rec.type = mv.type; rec.accuracy = mv.accuracy;
    rec.accuracyRoll = ctx.rng.next() * 100;
    if (!(rec.accuracyRoll < mv.accuracy)) return rec;                              /* trượt = 0 sát thương */
    rec.hit = true;
    rec.critRoll = ctx.rng.next() * 100; rec.crit = rec.critRoll < p.critChancePct;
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

  return { battle: battle, typeMult: typeMult, teamLevelReference: teamLevelReference, eligibleSpecies: eligibleSpecies, buildUnit: buildUnit, checkPolicy: checkPolicy };
})();
if (typeof module !== 'undefined') module.exports = RaidCombat;
