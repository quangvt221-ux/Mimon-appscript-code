/**
 * MINIMON BATTLE — Damage Core (foundation)
 * Version: 0.9.0
 *
 * Phạm vi slice đầu tiên:
 * - Shield gate: chặn toàn bộ Damage Request trước mọi bước tính/defense.
 * - Reflect basis: chụp damage sau Shield, trước Armor.
 * - Recursion guard: Fixed Damage không được kích hoạt Reflect.
 * - Gen V Base Damage và Normal/True component split.
 * - Effect Order 1–9 cho Normal/True/Fixed và final HP/overkill calculation.
 * - Validated Damage Request entrypoint with Shield preflight.
 * - Ordered post-Shield Defense handler runner (Armor through Reflection).
 * - Damage Event payload builder; sequence remains Adapter/ORD-04-owned.
 * - Pure end-to-end Damage Request orchestrator through HP accounting.
 * - ORD-04 ordered post-commit event payload builder.
 * - ORD-05/06 FIFO nested-request queue with Fixed Damage reaction guard.
 * - ORD-07 simultaneous batch resolver using tick-start snapshots.
 * - Immunity/Negation preflight before Shield.
 *
 * Chưa nối vào các Mode Adapter. Không được gọi trực tiếp để thay thế các
 * luồng HP loss legacy cho đến khi Adapter của từng Mode được chuyển đổi.
 */

/**
 * Kiểm tra Shield trước mọi xử lý Damage.
 *
 * defense.shieldActive phải do Adapter cung cấp từ state đã chuẩn hóa.
 * HP cost không phải Damage Request không đi qua hàm này.
 *
 * @return {Object} PASS hoặc BLOCKED; BLOCKED không có HP loss và phải dừng pipeline.
 */
function damageCoreShieldGate(request, defense) {
  if (!request || !request.requestId || !request.target || !request.target.id) {
    return {
      status: 'INVALID',
      blocked: false,
      continueProcessing: false,
      errors: [{ code: 'INVALID_DAMAGE_REQUEST', message: 'Thiếu requestId hoặc target.id.' }]
    };
  }

  if (!(defense && defense.shieldActive === true)) {
    return {
      status: 'PASS',
      blocked: false,
      continueProcessing: true,
      requestId: request.requestId
    };
  }

  return {
    status: 'BLOCKED',
    blocked: true,
    continueProcessing: false,
    skipArmor: true,
    suppressDamageTriggers: true,
    requestId: request.requestId,
    targetId: request.target.id,
    combinedDamage: 0,
    postDefenseDamage: 0,
    finalDamage: 0,
    hpLost: 0,
    overkill: 0,
    events: [{
      type: 'SHIELD_BLOCKED_DAMAGE',
      requestId: request.requestId,
      source: request.source || null,
      damageType: request.damageType || null,
      targetId: request.target.id,
      attribution: request.attribution || {}
    }]
  };
}

/**
 * Reflect Basis = Damage sau Shield, trước Armor.
 * damageBeforeArmor phải là giá trị sau Effect Order và trước Armor.
 * Trả null nếu đầu vào không hợp lệ; trả 0 nếu Shield đã chặn.
 */
function damageCoreGetReflectBasis(damageResult) {
  if (!damageResult || typeof damageResult !== 'object') return null;
  if (damageResult.status === 'BLOCKED' || damageResult.shieldBlocked === true) return 0;

  var basis = damageResult.damageBeforeArmor;
  if (typeof basis !== 'number' || !isFinite(basis) || basis < 0) return null;
  return basis;
}

/**
 * Fixed Damage không được Reflect tiếp.
 * Damage Request tự đánh cũng không tạo phản sát thương lên chính nó.
 */
function damageCoreCanReflect(request) {
  if (!request || !request.attacker || !request.target) return false;
  if (request.mode === 'FIXED' || request.source === 'REFLECT') return false;
  if (!request.attacker.id || !request.target.id) return false;
  if (request.attacker.id === request.target.id) return false;
  return true;
}

/**
 * Tạo Reflect intent, chưa phải Damage Request hoàn chỉnh.
 *
 * Adapter phải:
 * 1. Chuyển intent thành Damage Request mode FIXED/source REFLECT.
 * 2. Gán Damage Type hợp lệ theo mapping đã được Owner duyệt.
 * 3. Gửi request qua Shield/Defense của mục tiêu nhận Reflect.
 * 4. Không gọi lại Reflect handler cho request FIXED.
 *
 * Không trừ HP trực tiếp tại đây.
 */
function damageCoreBuildReflectIntent(request, damageResult, reflectRatio) {
  if (!damageCoreCanReflect(request)) {
    return { status: 'NO_REFLECT', reason: 'FIXED_OR_REFLECT_OR_SELF_DAMAGE' };
  }
  if (typeof reflectRatio !== 'number' || !isFinite(reflectRatio) || reflectRatio < 0) {
    return {
      status: 'INVALID',
      errors: [{ code: 'INVALID_REFLECT_RATIO', message: 'Reflect ratio phải là số hữu hạn không âm.' }]
    };
  }

  var basis = damageCoreGetReflectBasis(damageResult);
  if (basis === null) {
    return {
      status: 'INVALID',
      errors: [{ code: 'INVALID_REFLECT_BASIS', message: 'Thiếu damageBeforeArmor hợp lệ.' }]
    };
  }
  if (basis <= 0 || reflectRatio <= 0) return { status: 'NO_REFLECT', basis: basis };

  var amount = basis * reflectRatio / 100;
  if (!isFinite(amount) || amount <= 0) return { status: 'NO_REFLECT', basis: basis };

  return {
    status: 'READY',
    requestId: request.requestId + ':REFLECT',
    source: 'REFLECT',
    mode: 'FIXED',
    amount: amount,
    attackerId: request.target.id,
    targetId: request.attacker.id,
    basis: basis,
    ratio: reflectRatio,
    noRecursiveReflect: true,
    requiresTargetDefense: true,
    attribution: {
      originalAttackerId: request.attribution && request.attribution.originalAttackerId || request.attacker.id,
      damageOwnerId: request.target.id,
      reflectedDamageOwnerId: request.target.id,
      causeId: request.requestId
    }
  };
}

/**
 * Unit-level smoke checks cho các helper thuần ở slice đầu tiên.
 * Chỉ chạy khi được gọi tường minh; không tự chạy khi load project.
 */
function damageCoreSelfTest() {
  var checks = [];
  function check(name, ok) { checks.push({ name: name, passed: !!ok }); }
  var request = {
    requestId: 'test-1',
    source: 'MOVE',
    mode: 'NORMAL',
    damageType: 'PHY',
    attacker: { id: 'A' },
    target: { id: 'B' },
    attribution: {}
  };

  var blocked = damageCoreShieldGate(request, { shieldActive: true });
  check('Shield blocks a normal incoming request', blocked.status === 'BLOCKED' && blocked.hpLost === 0 && blocked.skipArmor);
  var self = {
    requestId: 'test-self',
    source: 'RECOIL',
    mode: 'FIXED',
    attacker: { id: 'A' },
    target: { id: 'A' }
  };
  var selfBlocked = damageCoreShieldGate(self, { shieldActive: true });
  check('Shield gate also blocks self-inflicted damage', selfBlocked.status === 'BLOCKED' && selfBlocked.hpLost === 0);
  check('Inactive Shield lets request continue', damageCoreShieldGate(request, { shieldActive: false }).continueProcessing === true);
  check('Shielded hit has zero Reflect Basis', damageCoreGetReflectBasis({ status: 'BLOCKED', damageBeforeArmor: 120 }) === 0);
  check('Reflect Basis is before Armor', damageCoreGetReflectBasis({ status: 'APPLIED', damageBeforeArmor: 120, postArmorDamage: 70 }) === 120);
  check('Fixed Damage cannot Reflect', damageCoreCanReflect({ mode: 'FIXED', source: 'MOVE', attacker: { id: 'A' }, target: { id: 'B' } }) === false);
  check('Reflect Damage cannot Reflect again', damageCoreCanReflect({ mode: 'FIXED', source: 'REFLECT', attacker: { id: 'B' }, target: { id: 'A' } }) === false);
  var intent = damageCoreBuildReflectIntent(request, { status: 'APPLIED', damageBeforeArmor: 100 }, 30);
  check('Reflect creates separate Fixed Damage intent', intent.status === 'READY' && intent.mode === 'FIXED' && intent.source === 'REFLECT' && intent.amount === 30);
  check('Reflect intent requires target-side defenses', intent.requiresTargetDefense === true);
  var defaultFormula = damageCoreCalculateBaseDamage({ level: 50, power: 80, attack: 100, defense: 100 });
  check('Default formula reads divisor 3 and level coefficient 2', defaultFormula.status === 'OK' && defaultFormula.formulaConfig.divisor === 3 && defaultFormula.formulaConfig.levelCoefficient === 2 && Math.abs(defaultFormula.baseDamage - (22 * 80 / 3 + 2)) < 1e-10);
  var customFormula = damageCoreCalculateBaseDamage({ level: 50, power: 80, attack: 100, defense: 100, formulaConfig: { divisor: 4, levelCoefficient: 3 } });
  check('Formula config overrides divisor and level coefficient', customFormula.status === 'OK' && customFormula.formulaConfig.divisor === 4 && customFormula.formulaConfig.levelCoefficient === 3 && Math.abs(customFormula.baseDamage - (32 * 80 / 4 + 2)) < 1e-10);
  var invalidFormula = damageCoreCalculateBaseDamage({ level: 50, power: 80, attack: 100, defense: 100, formulaConfig: { divisor: 0, levelCoefficient: -1 } });
  check('Invalid formula config safely falls back to defaults', invalidFormula.status === 'OK' && invalidFormula.formulaConfig.divisor === 3 && invalidFormula.formulaConfig.levelCoefficient === 2);
  var baseResult = damageCoreCalculateBaseDamage({ level: 50, power: 80, attack: 100, defense: 100, formulaConfig: { divisor: 50, levelCoefficient: 2 } });
  check('Gen V Base Damage formula', baseResult.status === 'OK' && Math.abs(baseResult.baseDamage - 37.2) < 1e-10);
  var lowDef = damageCoreCalculateBaseDamage({ level: 50, power: 80, attack: 100, defense: -5 });
  check('Negative DEF/SDEF denominator is floored at 1 without mutating input', lowDef.status === 'OK' && lowDef.normalizedDefense === 1);
  check('Negative attack stat is rejected', damageCoreCalculateBaseDamage({ level: 50, power: 80, attack: -1, defense: 100 }).status === 'INVALID');
  check('Negative Power is rejected by base calculator', damageCoreCalculateBaseDamage({ level: 50, power: -1, attack: 100, defense: 100 }).status === 'INVALID');
  var split = damageCoreBuildBaseComponents({ level: 50, power: 80, attack: 100, defense: 100, formulaConfig: { divisor: 50, levelCoefficient: 2 } }, 50);
  check('True ratio splits Normal and True components with D=1', split.status === 'OK' && split.trueRatio === 50 && split.trueDamage > split.normalDamage);
  check('True ratio above 100 is rejected', damageCoreBuildBaseComponents({ level: 50, power: 80, attack: 100, defense: 100, formulaConfig: { divisor: 50, levelCoefficient: 2 } }, 101).status === 'INVALID');
  var ordered = damageCoreApplyEffectOrder({
    mode: 'NORMAL', normalDamage: 100, trueDamage: 50,
    modifiers: { typeEffectiveness: 2, stab: 1.5, criticalMultiplier: 2, gameMechanicMultiplier: 1.2 }
  });
  check('Normal applies Effect 1–8 before adding True and Effect 9', ordered.status === 'OK' && Math.abs(ordered.combinedDamage - 780) < 1e-10);
  var trueOnly = damageCoreApplyEffectOrder({ mode: 'TRUE_ONLY', trueDamage: 50, modifiers: { typeEffectiveness: 3, gameMechanicMultiplier: 1.2 } });
  check('True-only skips Effect 1–8 and applies Effect 9', trueOnly.status === 'OK' && Math.abs(trueOnly.combinedDamage - 60) < 1e-10);
  var fixed = damageCoreApplyEffectOrder({ mode: 'FIXED', fixedDamage: 10, modifiers: { typeEffectiveness: 2, stab: 1.5, criticalMultiplier: 2, gameMechanicMultiplier: 1.2 } });
  check('Fixed Damage applies Effect 1–9', fixed.status === 'OK' && Math.abs(fixed.combinedDamage - 72) < 1e-10);
  check('Negative multiplier is rejected', damageCoreApplyEffectOrder({ mode: 'FIXED', fixedDamage: 10, modifiers: { stab: -1 } }).status === 'INVALID');
  var final = damageCoreFinalizeDamage(17.6, 12);
  check('Final rounding and HP/overkill accounting', final.status === 'APPLIED' && final.finalDamage === 18 && final.hpLost === 12 && final.hpAfter === 0 && final.overkill === 6);
  var req = { requestId: 'math-1', source: 'MOVE', mode: 'NORMAL', damageType: 'PHY',
    attacker: { id: 'A' }, target: { id: 'B', hp: 100 }, attribution: {},
    base: { level: 50, power: 80, attack: 100, defense: 100, formulaConfig: { divisor: 50, levelCoefficient: 2 } }, trueRatio: 0 };
  var reqResult = damageCoreCalculateRequest(req, { shieldActive: false });
  check('Unified request calculator validates, Shield-preflights, and calculates', reqResult.status === 'CALCULATED' && reqResult.preflightStatus === 'PASS' && Math.abs(reqResult.combinedDamage - 37.2) < 1e-10);
  var blockedReq = damageCoreCalculateRequest(req, { shieldActive: true });
  check('Unified request calculator stops at active Shield', blockedReq.status === 'BLOCKED' && blockedReq.hpLost === 0 && blockedReq.damageBeforeArmor === 0);
  var fixedReq = { requestId: 'fixed-1', source: 'REFLECT', mode: 'FIXED', damageType: 'PHY',
    attacker: { id: 'B' }, target: { id: 'A', hp: 100 }, attribution: {}, fixed: { amount: 25 } };
  check('Reflect request is validated as Fixed Damage', damageCoreCalculateRequest(fixedReq, { shieldActive: false }).combinedDamage === 25);
  var environmentReq = { requestId: 'environment-1', source: 'MODE_RULE', mode: 'FIXED', damageType: 'TRUE', attacker: { id: 'SYSTEM' }, target: { id: 'B', hp: 100 }, attribution: {}, fixed: { amount: 1 } };
  check('Mode-rule source is accepted for Fixed Damage', damageCoreCalculateRequest(environmentReq, { shieldActive: false }).combinedDamage === 1);
  var trueReq = { requestId: 'true-1', source: 'MOVE', mode: 'TRUE_ONLY', damageType: 'TRUE',
    attacker: { id: 'A' }, target: { id: 'B', hp: 100 }, attribution: {},
    base: { level: 50, power: 80, attack: 100, defense: 100, formulaConfig: { divisor: 50, levelCoefficient: 2 } } };
  check('True-only request uses D=1 calculation', damageCoreCalculateRequest(trueReq, { shieldActive: false }).combinedDamage === 3522);
  check('Unified request rejects missing required structure', damageCoreCalculateRequest({ requestId: 'bad' }, {}).status === 'INVALID');
  check('Unified request rejects invalid target HP snapshot', damageCoreCalculateRequest({ requestId: 'bad-hp', source: 'MOVE', mode: 'NORMAL', damageType: 'PHY', attacker: { id: 'A' }, target: { id: 'B' }, attribution: {}, base: { level: 1, power: 1, attack: 1, defense: 1 } }, {}).status === 'INVALID');
  var trace = [];
  var defended = damageCoreApplyDefenseOrder(reqResult, {
    ARMOR: function (c) { trace.push('ARMOR'); return { outputDamage: c.damage - 20 }; },
    DAMAGE_REDUCTION: function (c) { trace.push('DAMAGE_REDUCTION'); return { outputDamage: c.damage * .5 }; },
    DAMAGE_CAP: function (c) { trace.push('DAMAGE_CAP'); return { outputDamage: Math.min(c.damage, 10) }; },
    ENDURE_SURVIVAL: function (c) { trace.push('ENDURE_SURVIVAL'); return { outputDamage: c.damage }; },
    CONVERSION: function (c) { trace.push('CONVERSION'); return { outputDamage: c.damage }; },
    REFLECTION: function (c) { trace.push('REFLECTION'); return { outputDamage: c.damage, nestedRequests: [{ source: 'REFLECT', mode: 'FIXED' }] }; }
  });
  check('Defense handlers execute in approved post-Shield order', trace.join(',') === 'ARMOR,DAMAGE_REDUCTION,DAMAGE_CAP,ENDURE_SURVIVAL,CONVERSION,REFLECTION');
  check('Defense pipeline preserves pre-Armor Reflect Basis and returns post-defense damage', defended.status === 'DEFENDED' && defended.damageBeforeArmor === 37.2 && Math.abs(defended.postDefenseDamage - 8.6) < 1e-10);
  check('Reflection handler returns a nested request without recursively executing it', defended.nestedRequests.length === 1 && defended.nestedRequests[0].source === 'REFLECT');
  var stopped = damageCoreApplyDefenseOrder(reqResult, {
    ARMOR: function (c) { return { outputDamage: c.damage, blocked: true }; },
    DAMAGE_REDUCTION: function () { throw new Error('must not execute after block'); }
  });
  check('Blocked defense step stops later handlers', stopped.status === 'BLOCKED' && stopped.postDefenseDamage === 0);
  check('Invalid negative defense output is rejected', damageCoreApplyDefenseOrder(reqResult, {
    ARMOR: function () { return { outputDamage: -1 }; }
  }).status === 'INVALID');
  var event = damageCoreBuildEvent(req, 'DAMAGE_DEALT', 1, { amount: 12, hpBefore: 100, hpAfter: 88 });
  check('Event builder preserves request attribution and sequence', event.status === 'OK' && event.event.eventId === 'math-1:1' && event.event.targetId === 'B' && event.event.amount === 12);
  check('Event builder rejects unknown event type', damageCoreBuildEvent(req, 'UNKNOWN_EVENT', 2, {}).status === 'INVALID');
  check('Event builder rejects invalid sequence', damageCoreBuildEvent(req, 'HP_LOST', -1, {}).status === 'INVALID');
  var full = damageCoreProcessRequest(req, { shieldActive: false }, {
    ARMOR: function (c) { return { outputDamage: c.damage - 10, absorbedDamage: 10 }; }
  });
  check('End-to-end Damage Request reaches final HP accounting', full.status === 'APPLIED' && full.damageBeforeArmor === 37.2 && Math.abs(full.postDefenseDamage - 27.2) < 1e-10 && full.finalDamage === 27 && full.hpLost === 27 && full.hpAfter === 73);
  var fullBlocked = damageCoreProcessRequest(req, { shieldActive: true }, {});
  check('End-to-end request returns blocked Shield result without HP loss', fullBlocked.status === 'BLOCKED' && fullBlocked.blockedBy === 'SHIELD' && fullBlocked.hpLost === 0 && fullBlocked.hpAfter === 100);
  var immuneBlocked = damageCoreProcessRequest(req, { immunityActive: true, shieldActive: true }, {});
  check('Immunity/Negation preflight takes precedence over Shield', immuneBlocked.status === 'BLOCKED' && immuneBlocked.blockedBy === 'IMMUNITY_NEGATION' && immuneBlocked.shieldBlocked === false && immuneBlocked.hpLost === 0);
  var defenseBlocked = damageCoreProcessRequest(req, { shieldActive: false }, {
    ARMOR: function () { return { blocked: true }; }
  });
  check('End-to-end request stops when a Defense handler blocks', defenseBlocked.status === 'BLOCKED' && defenseBlocked.blockedAt === 'ARMOR' && defenseBlocked.hpLost === 0);
  check('Finalization reports no damage when target HP is already zero', damageCoreFinalizeDamage(10, 0).status === 'NO_DAMAGE');

  var eventRequest = {
    requestId: 'ord-event-1', source: 'MOVE', mode: 'NORMAL', damageType: 'PHY',
    attacker: { id: 'A' }, target: { id: 'B', hp: 100 }, attribution: {},
    base: { level: 50, power: 80, attack: 100, defense: 100, formulaConfig: { divisor: 50, levelCoefficient: 2 } }, context: { critical: true }
  };
  var orderedEvents = damageCoreBuildRequestEvents(eventRequest, {
    status: 'APPLIED', hpBefore: 100, hpAfter: 0, hpLost: 100, finalDamage: 120
  }, 10);
  check('ORD-04 events follow Critical → Dealt → Received → HP Lost → Faint',
    orderedEvents.status === 'OK' &&
    orderedEvents.events.map(function (e) { return e.type; }).join(',') ===
      'CRITICAL_HIT,DAMAGE_DEALT,DAMAGE_RECEIVED,HP_LOST,FAINT');
  var shieldEvents = damageCoreBuildRequestEvents(eventRequest, {
    status: 'BLOCKED', blockedBy: 'SHIELD', shieldBlocked: true, hpBefore: 100, hpAfter: 100, hpLost: 0
  }, 20);
  check('ORD-04 Shield block emits a separate blocked-damage event',
    shieldEvents.status === 'OK' && shieldEvents.events.length === 1 &&
    shieldEvents.events[0].type === 'SHIELD_BLOCKED_DAMAGE');
  var queueTrace = [];
  var queueRun = damageCoreRunQueue([{ requestId: 'parent', mode: 'NORMAL', source: 'MOVE' }], function (r) {
    queueTrace.push('process:' + r.requestId);
    return { status: 'APPLIED', nestedRequests: r.requestId === 'parent'
      ? [{ requestId: 'child-1', mode: 'FIXED', source: 'REFLECT', attribution: { originalAttackerId: 'A' } }, { requestId: 'child-2', mode: 'FIXED', source: 'THORN', attribution: { originalAttackerId: 'A' } }]
      : [] };
  }, function (r) { queueTrace.push('events:' + r.requestId); return []; });
  check('ORD-05 parent events complete before FIFO child requests',
    queueRun.status === 'OK' && queueTrace.join(',') ===
      'process:parent,events:parent,process:child-1,events:child-1,process:child-2,events:child-2');
  var fixedLoop = damageCoreRunQueue([{ requestId: 'fixed-parent', mode: 'FIXED', source: 'REFLECT' }], function () {
    return { status: 'APPLIED', nestedRequests: [{ requestId: 'fixed-child', mode: 'FIXED', source: 'REFLECT', attribution: { originalAttackerId: 'A' } }] };
  });
  check('ORD-06 Fixed Damage cannot enqueue another Reflect/Thorn request',
    fixedLoop.status === 'INVALID' && fixedLoop.errors[0].code === 'FIXED_REACTION_FORBIDDEN');
  var tickSnapshots = {
    A: { id: 'A', hp: 10, maxHp: 10 },
    B: { id: 'B', hp: 10, maxHp: 10 }
  };
  var batch = damageCoreResolveBatch([
    { requestId: 'A-hit-B', attacker: { id: 'A' }, target: { id: 'B', hp: 10 } },
    { requestId: 'B-hit-A', attacker: { id: 'B' }, target: { id: 'A', hp: 10 } }
  ], tickSnapshots, function (r) {
    return { status: 'APPLIED', hpLost: 10, finalDamage: 10 };
  });
  check('ORD-07 simultaneous requests use tick-start snapshots and allow mutual KO',
    batch.status === 'OK' && batch.results.length === 2 &&
    batch.commits.A.hpAfter === 0 && batch.commits.B.hpAfter === 0 &&
    batch.results[0].result.status === 'APPLIED' && batch.results[1].result.status === 'APPLIED');


  var sameTargetBatch = damageCoreResolveBatch([
    { requestId: 'hit-1', attacker: { id: 'A' }, target: { id: 'B', hp: 10 } },
    { requestId: 'hit-2', attacker: { id: 'C' }, target: { id: 'B', hp: 10 } }
  ], { B: { id: 'B', hp: 10 } }, function (r, snap) {
    return { status: 'APPLIED', hpLost: 7, snapshotHp: snap.hp, targetHp: r.target.hp };
  });
  check('ORD-07 aggregates same-tick HP loss and caps commit at tick-start HP',
    sameTargetBatch.status === 'OK' && sameTargetBatch.commits.B.totalRequestedHpLoss === 14 &&
    sameTargetBatch.commits.B.hpLost === 10 && sameTargetBatch.commits.B.hpAfter === 0 &&
    sameTargetBatch.results[0].result.snapshotHp === 10 && sameTargetBatch.results[1].result.targetHp === 10);
  check('ORD-07 proportionally attributes capped committed HP loss',
    sameTargetBatch.status === 'OK' &&
    sameTargetBatch.results[0].committedHpLost === 5 &&
    sameTargetBatch.results[1].committedHpLost === 5 &&
    sameTargetBatch.results[0].batchHpBefore === 10 &&
    sameTargetBatch.results[0].batchHpAfter === 5 &&
    sameTargetBatch.results[1].batchHpBefore === 5 &&
    sameTargetBatch.results[1].batchHpAfter === 0 &&
    sameTargetBatch.results[1].batchFainted === true);
  var unequalBatch = damageCoreResolveBatch([
    { requestId: 'unequal-1', target: { id: 'B', hp: 10 } },
    { requestId: 'unequal-2', target: { id: 'B', hp: 10 } }
  ], { B: { id: 'B', hp: 10 } }, function (r) {
    return { status: 'APPLIED', hpLost: r.requestId === 'unequal-1' ? 3 : 9 };
  });
  check('ORD-07 proportional HP-loss allocation retains per-hit contribution',
    unequalBatch.status === 'OK' &&
    Math.abs(unequalBatch.results[0].committedHpLost - 2.5) < 1e-9 &&
    Math.abs(unequalBatch.results[1].committedHpLost - 7.5) < 1e-9 &&
    unequalBatch.commits.B.hpLost === 10);


  var armorBatchCalls = 0;
  var armorBatch = damageCoreApplyBatchArmor([
    { requestId: 'armor-hit-1', targetId: 'B', damageBeforeArmor: 30 },
    { requestId: 'armor-hit-2', targetId: 'B', damageBeforeArmor: 30 }
  ], { B: { armorHp: 20, armorT: 5 } }, function (targetId, totalDamage, state) {
    armorBatchCalls++;
    var absorbed = Math.min(state.armorHp, totalDamage);
    return { outputDamage: totalDamage - absorbed, absorbedDamage: absorbed,
      nextState: { armorHp: state.armorHp - absorbed, armorT: state.armorT } };
  });
  check('ORD-07A aggregates same-target damage and invokes Armor once',
    armorBatch.status === 'OK' && armorBatchCalls === 1 &&
    armorBatch.targets.B.totalDamageBeforeArmor === 60 &&
    armorBatch.targets.B.totalDamageAfterArmor === 40 &&
    armorBatch.targets.B.nextState.armorHp === 0);
  check('ORD-07A proportionally attributes post-Armor damage to each hit',
    armorBatch.status === 'OK' &&
    armorBatch.results[0].postArmorDamage === 20 &&
    armorBatch.results[1].postArmorDamage === 20 &&
    armorBatch.results[0].armorAbsorbed === 10 &&
    armorBatch.results[1].armorAbsorbed === 10);

  var batchArmorCalls = 0;
  var integratedBatch = damageCoreProcessBatch([
    { requestId: 'integrated-1', source: 'MODE_RULE', mode: 'FIXED', damageType: 'TRUE',
      attacker: { id: 'A' }, target: { id: 'B', hp: 999 }, attribution: { damageOwnerId: 'A' }, fixed: { amount: 30 } },
    { requestId: 'integrated-2', source: 'MODE_RULE', mode: 'FIXED', damageType: 'TRUE',
      attacker: { id: 'C' }, target: { id: 'B', hp: 1 }, attribution: { damageOwnerId: 'C' }, fixed: { amount: 30 } }
  ], { A: { hp: 100 }, B: { hp: 35 }, C: { hp: 100 } }, {}, { B: { armorHp: 20, armorT: 5 } },
  function (targetId, totalDamage, state) {
    batchArmorCalls++;
    var absorbed = Math.min(state.armorHp, totalDamage);
    return { outputDamage: totalDamage - absorbed,
      nextState: { armorHp: state.armorHp - absorbed, armorT: state.armorHp - absorbed > 0 ? state.armorT : 0 } };
  });
  check('ORD-07/07A integrated batch uses tick snapshots, shared Armor and capped HP commit',
    integratedBatch.status === 'OK' && batchArmorCalls === 1 &&
    integratedBatch.armorTargets.B.totalDamageBeforeArmor === 60 &&
    integratedBatch.armorTargets.B.totalDamageAfterArmor === 40 &&
    integratedBatch.commits.B.hpBefore === 35 &&
    integratedBatch.commits.B.hpAfter === 0 &&
    integratedBatch.results[0].result.finalDamage === 20 &&
    integratedBatch.results[1].result.finalDamage === 20 &&
    Math.abs(integratedBatch.results[0].committedHpLost - 17.5) < 1e-9 &&
    Math.abs(integratedBatch.results[1].committedHpLost - 17.5) < 1e-9);
  var integratedEvents1 = damageCoreBuildRequestEvents(
    integratedBatch.results[0].request, integratedBatch.results[0].result, 0);
  var integratedEvents2 = damageCoreBuildRequestEvents(
    integratedBatch.results[1].request, integratedBatch.results[1].result, 10);
  check('ORD-04 batch events use capped HP loss and assign FAINT only to the crossing hit',
    integratedEvents1.status === 'OK' && integratedEvents2.status === 'OK' &&
    integratedEvents1.events.filter(function (e) { return e.type === 'HP_LOST'; })[0].amount === 17.5 &&
    integratedEvents1.events.every(function (e) { return e.type !== 'FAINT'; }) &&
    integratedEvents2.events.some(function (e) { return e.type === 'FAINT'; }) &&
    integratedBatch.results[1].result.hpBefore === 17.5 &&
    integratedBatch.results[1].result.hpAfter === 0);
  var shieldBatchArmorCalls = 0;
  var shieldBatch = damageCoreProcessBatch([
    { requestId: 'shielded-batch', source: 'MODE_RULE', mode: 'FIXED', damageType: 'TRUE',
      attacker: { id: 'A' }, target: { id: 'B', hp: 20 }, attribution: { damageOwnerId: 'A' }, fixed: { amount: 50 } },
    { requestId: 'open-batch', source: 'MODE_RULE', mode: 'FIXED', damageType: 'TRUE',
      attacker: { id: 'C' }, target: { id: 'B', hp: 20 }, attribution: { damageOwnerId: 'C' }, fixed: { amount: 10 } }
  ], { A: { hp: 100 }, B: { hp: 20 }, C: { hp: 100 } },
  { 'shielded-batch': { shieldActive: true }, 'open-batch': { shieldActive: false } },
  { B: { armorHp: 5, armorT: 5 } },
  function (targetId, totalDamage, state) {
    shieldBatchArmorCalls++;
    var absorbed = Math.min(state.armorHp, totalDamage);
    return { outputDamage: totalDamage - absorbed, nextState: { armorHp: state.armorHp - absorbed, armorT: state.armorT } };
  });
  check('ORD-07/07A Shield-blocked requests do not enter shared Armor aggregation',
    shieldBatch.status === 'OK' && shieldBatchArmorCalls === 1 &&
    shieldBatch.armorTargets.B.totalDamageBeforeArmor === 10 &&
    shieldBatch.results[0].result.status === 'BLOCKED' &&
    shieldBatch.results[0].result.hpLost === 0 &&
    shieldBatch.commits.B.hpAfter === 15);

  var fractionalArmorCalls = 0;
  var fractionalBatch = damageCoreProcessBatch([
    { requestId: 'fractional-1', source: 'MODE_RULE', mode: 'FIXED', damageType: 'TRUE',
      attacker: { id: 'A' }, target: { id: 'B', hp: 100 }, attribution: { damageOwnerId: 'A' }, fixed: { amount: 20 } },
    { requestId: 'fractional-2', source: 'MODE_RULE', mode: 'FIXED', damageType: 'TRUE',
      attacker: { id: 'C' }, target: { id: 'B', hp: 100 }, attribution: { damageOwnerId: 'C' }, fixed: { amount: 20 } }
  ], { A: { hp: 100 }, B: { hp: 100 }, C: { hp: 100 } }, {},
  { B: { armorHp: 15, armorT: 5 } },
  function (targetId, totalDamage, state) {
    fractionalArmorCalls++;
    var absorbed = Math.min(state.armorHp, totalDamage);
    return { outputDamage: totalDamage - absorbed,
      nextState: { armorHp: state.armorHp - absorbed, armorT: state.armorHp - absorbed > 0 ? state.armorT : 0 } };
  });
  var fractionalFinalTotal = fractionalBatch.status === 'OK'
    ? fractionalBatch.results.reduce(function (sum, entry) { return sum + entry.result.finalDamage; }, 0)
    : -1;
  check('ORD-07A aggregate rounding conserves fractional shared Armor damage',
    fractionalBatch.status === 'OK' && fractionalArmorCalls === 1 &&
    fractionalBatch.armorTargets.B.totalDamageBeforeArmor === 40 &&
    fractionalBatch.armorTargets.B.totalDamageAfterArmor === 25 &&
    fractionalBatch.results[0].result.finalDamage === 13 &&
    fractionalBatch.results[1].result.finalDamage === 12 &&
    fractionalFinalTotal === 25 &&
    fractionalBatch.commits.B.hpAfter === 75);

  var fail = checks.filter(function (x) { return !x.passed; });
  return { total: checks.length, passed: checks.length - fail.length, failed: fail.length, checks: checks };
}


/**
 * Tính Base Damage theo công thức Pokémon Gen V đã được Owner duyệt.
 * Giữ nguyên số thập phân; chỉ làm tròn ở bước final damage trước HP subtraction.
 *
 * @param {{level:number,power:number,attack:number,defense:number}} input
 * @return {{status:string,baseDamage?:number,normalizedDefense?:number,errors?:Array}}
 */
/** Resolve Sheet-configurable Base Damage formula parameters with safe defaults. */
function damageCoreResolveFormulaConfig(config) {
  config = config && typeof config === 'object' ? config : {};
  var divisor = Number(config.divisor);
  var levelCoefficient = Number(config.levelCoefficient);
  if (!isFinite(divisor) || divisor <= 0) divisor = 3;
  if (!isFinite(levelCoefficient) || levelCoefficient < 0) levelCoefficient = 2;
  return { divisor: divisor, levelCoefficient: levelCoefficient };
}

function damageCoreCalculateBaseDamage(input) {
  var errors = [];
  if (!input || typeof input !== 'object') {
    return { status: 'INVALID', errors: [{ code: 'INVALID_BASE_INPUT', message: 'Thiếu Base Damage input.' }] };
  }

  var fields = ['level', 'power', 'attack', 'defense'];
  fields.forEach(function (key) {
    if (typeof input[key] !== 'number' || !isFinite(input[key])) {
      errors.push({ code: 'INVALID_' + key.toUpperCase(), message: key + ' phải là số hữu hạn.' });
    } else if (key !== 'defense' && input[key] < 0) {
      errors.push({ code: 'NEGATIVE_' + key.toUpperCase(), message: key + ' không được âm.' });
    }
  });
  if (errors.length) return { status: 'INVALID', errors: errors };

  var defense = Math.max(1, input.defense);
  var formula = damageCoreResolveFormulaConfig(input.formulaConfig);
  var baseDamage = (((formula.levelCoefficient * input.level / 5 + 2) * input.power * input.attack / defense) / formula.divisor) + 2;
  if (!isFinite(baseDamage) || baseDamage < 0) {
    return { status: 'INVALID', errors: [{ code: 'INVALID_BASE_RESULT', message: 'Base Damage không hợp lệ.' }] };
  }

  return {
    status: 'OK',
    baseDamage: baseDamage,
    normalizedDefense: defense,
    formulaConfig: formula
  };
}

/**
 * Tách Base Damage thành Normal/True component theo trueRatio.
 * True component dùng cùng công thức Base Damage với D = 1, bỏ qua Effect 1–8.
 * Các component giữ số thập phân; Effect 9 và final rounding do pipeline xử lý sau.
 *
 * @return {{status:string,normalDamage?:number,trueDamage?:number,trueRatio?:number,errors?:Array}}
 */
function damageCoreBuildBaseComponents(input, trueRatio) {
  if (typeof trueRatio !== 'number' || !isFinite(trueRatio) || trueRatio < 0 || trueRatio > 100) {
    return {
      status: 'INVALID',
      errors: [{ code: 'INVALID_TRUE_RATIO', message: 'trueRatio phải nằm trong khoảng 0–100.' }]
    };
  }

  var ratio = trueRatio / 100;
  var normalDamage = 0, trueDamage = 0;

  if (ratio < 1) {
    var normal = damageCoreCalculateBaseDamage(input);
    if (normal.status !== 'OK') return normal;
    normalDamage = normal.baseDamage * (1 - ratio);
  }

  if (ratio > 0) {
    var trueInput = {
      level: input.level,
      power: input.power,
      attack: input.attack,
      defense: 1,
      formulaConfig: input.formulaConfig
    };
    var trueBase = damageCoreCalculateBaseDamage(trueInput);
    if (trueBase.status !== 'OK') return trueBase;
    trueDamage = trueBase.baseDamage * ratio;
  }

  return {
    status: 'OK',
    normalDamage: normalDamage,
    trueDamage: trueDamage,
    trueRatio: trueRatio
  };
}


/**
 * Áp dụng Effect Order cho Normal/True/Fixed Damage đã được tính/resolve.
 * Modifiers phải là multiplier đã resolve ở Mode/Effect layer; mặc định = 1.
 * Không đọc Ability, Item, Weather hoặc Move trực tiếp từ runtime.
 */
function damageCoreApplyEffectOrder(input) {
  if (!input || typeof input !== 'object') {
    return { status: 'INVALID', errors: [{ code: 'INVALID_EFFECT_INPUT', message: 'Thiếu Effect input.' }] };
  }
  var mode = input.mode;
  if (['NORMAL', 'TRUE_ONLY', 'FIXED'].indexOf(mode) < 0) {
    return { status: 'INVALID', errors: [{ code: 'INVALID_DAMAGE_MODE', message: 'Damage mode không hợp lệ.' }] };
  }

  var mods = input.modifiers || {};
  var keys = ['typeEffectiveness', 'stab', 'criticalMultiplier', 'randomMultiplier', 'weatherMultiplier', 'abilityMultiplier', 'itemMultiplier', 'moveMultiplier', 'gameMechanicMultiplier'];
  var values = {};
  var errors = [];
  keys.forEach(function (key) {
    var value = mods[key] == null ? 1 : mods[key];
    if (typeof value !== 'number' || !isFinite(value) || value < 0) {
      errors.push({ code: 'INVALID_' + key.toUpperCase(), message: key + ' phải là multiplier hữu hạn không âm.' });
    } else {
      values[key] = value;
    }
  });

  function validDamage(key, required) {
    var value = input[key];
    if (value == null && !required) return 0;
    if (typeof value !== 'number' || !isFinite(value) || value < 0) {
      errors.push({ code: 'INVALID_' + key.toUpperCase(), message: key + ' phải là số hữu hạn không âm.' });
      return 0;
    }
    return value;
  }

  var normal = mode === 'NORMAL' ? validDamage('normalDamage', true) : 0;
  var truth = mode !== 'FIXED' ? validDamage('trueDamage', mode === 'TRUE_ONLY') : 0;
  var fixed = mode === 'FIXED' ? validDamage('fixedDamage', true) : 0;
  if (errors.length) return { status: 'INVALID', errors: errors };

  var order8 = keys.slice(0, 8);
  var normalAfterEffects = normal;
  var fixedAfterEffects = fixed;
  if (mode === 'NORMAL') {
    order8.forEach(function (key) { normalAfterEffects *= values[key]; });
  } else if (mode === 'FIXED') {
    order8.forEach(function (key) { fixedAfterEffects *= values[key]; });
  }

  var beforeEffect9 = mode === 'FIXED'
    ? fixedAfterEffects
    : normalAfterEffects + truth;
  var combinedDamage = beforeEffect9 * values.gameMechanicMultiplier;
  if (!isFinite(combinedDamage)) {
    return { status: 'INVALID', errors: [{ code: 'INVALID_COMBINED_DAMAGE', message: 'Combined Damage không hữu hạn.' }] };
  }

  return {
    status: combinedDamage > 0 ? 'OK' : 'NO_DAMAGE',
    mode: mode,
    normalAfterEffects: normalAfterEffects,
    trueDamage: truth,
    fixedAfterEffects: fixedAfterEffects,
    beforeEffect9: beforeEffect9,
    combinedDamage: combinedDamage,
    effect9Multiplier: values.gameMechanicMultiplier
  };
}

/**
 * Làm tròn Damage đúng một lần trước HP subtraction và tính HP Lost/Overkill.
 * Hàm thuần; không mutate HP runtime.
 */
function damageCoreFinalizeDamage(combinedDamage, hpBefore) {
  if (typeof combinedDamage !== 'number' || !isFinite(combinedDamage) || combinedDamage < 0 ||
      typeof hpBefore !== 'number' || !isFinite(hpBefore) || hpBefore < 0) {
    return { status: 'INVALID', errors: [{ code: 'INVALID_FINALIZE_INPUT', message: 'Damage và HP phải là số hữu hạn không âm.' }] };
  }
  var finalDamage = Math.round(combinedDamage);
  var hpLost = Math.min(finalDamage, hpBefore);
  var hpAfter = Math.max(0, hpBefore - hpLost);
  return {
    status: hpLost > 0 ? 'APPLIED' : 'NO_DAMAGE',
    finalDamage: finalDamage,
    hpBefore: hpBefore,
    hpAfter: hpAfter,
    hpLost: hpLost,
    overkill: Math.max(0, finalDamage - hpBefore)
  };
}


/**
 * Kiểm tra cấu trúc Damage Request theo contract trước Shield preflight.
 * Adapter phải hoàn tất immunity/sharing và chọn đúng một target trước khi gọi.
 */
function damageCoreValidateRequest(request) {
  var errors = [];
  if (!request || typeof request !== 'object') {
    return { status: 'INVALID', errors: [{ code: 'INVALID_REQUEST', message: 'Damage Request không hợp lệ.' }] };
  }
  if (typeof request.requestId !== 'string' || !request.requestId.trim()) errors.push({ code: 'MISSING_REQUEST_ID', message: 'Thiếu requestId.' });
  if (['MOVE', 'DOT', 'REFLECT', 'THORN', 'RECOIL', 'WEATHER', 'GAME_MECHANIC', 'MODE_RULE', 'ADDITIONAL_DAMAGE'].indexOf(request.source) < 0) {
    errors.push({ code: 'INVALID_SOURCE', message: 'Damage Source không thuộc danh mục contract.' });
  }
  if (['NORMAL', 'FIXED', 'TRUE_ONLY'].indexOf(request.mode) < 0) errors.push({ code: 'INVALID_MODE', message: 'Damage Mode không hợp lệ.' });
  if (['PHY', 'SPE', 'TRUE'].indexOf(request.damageType) < 0) errors.push({ code: 'INVALID_DAMAGE_TYPE', message: 'Damage Type không hợp lệ.' });
  if (!request.attacker || typeof request.attacker.id !== 'string' || !request.attacker.id) errors.push({ code: 'MISSING_ATTACKER', message: 'Thiếu attacker.id.' });
  if (!request.target || typeof request.target.id !== 'string' || !request.target.id) errors.push({ code: 'MISSING_TARGET', message: 'Thiếu target.id.' });
  else if (typeof request.target.hp !== 'number' || !isFinite(request.target.hp) || request.target.hp < 0) errors.push({ code: 'INVALID_TARGET_HP', message: 'target.hp phải là số hữu hạn không âm.' });
  if (!request.attribution || typeof request.attribution !== 'object' || Array.isArray(request.attribution)) errors.push({ code: 'MISSING_ATTRIBUTION', message: 'Thiếu attribution object.' });
  if (request.mode === 'NORMAL' || request.mode === 'TRUE_ONLY') {
    if (!request.base || typeof request.base !== 'object') errors.push({ code: 'MISSING_BASE_INPUT', message: 'Normal/True request cần Base Damage input.' });
  }
  if (request.mode === 'FIXED') {
    if (!request.fixed || typeof request.fixed.amount !== 'number' || !isFinite(request.fixed.amount) || request.fixed.amount < 0) {
      errors.push({ code: 'INVALID_FIXED_INPUT', message: 'Fixed Damage cần amount hữu hạn không âm.' });
    }
  }
  if (request.trueRatio != null && (typeof request.trueRatio !== 'number' || !isFinite(request.trueRatio) || request.trueRatio < 0 || request.trueRatio > 100)) {
    errors.push({ code: 'INVALID_TRUE_RATIO', message: 'trueRatio phải nằm trong khoảng 0–100.' });
  }
  if (request.source === 'REFLECT' && request.mode !== 'FIXED') {
    errors.push({ code: 'REFLECT_MUST_BE_FIXED', message: 'Reflect phải dùng Damage Mode FIXED.' });
  }
  return errors.length ? { status: 'INVALID', errors: errors } : { status: 'VALID', errors: [] };
}

/**
 * Tính một Damage Request qua structural validation, Shield preflight,
 * Base Damage/Fixed calculation và Effect Order. Defense sau Shield (Armor...),
 * final rounding, HP commit và event dispatch do bước/Adapter tiếp theo đảm nhiệm.
 *
 * Adapter phải xử lý Immunity/Negation và Sharing trước lời gọi này, sau đó
 * cung cấp shieldActive đúng cho target đã resolve.
 */
function damageCoreCalculateRequest(request, defense) {
  var validation = damageCoreValidateRequest(request);
  if (validation.status !== 'VALID') return { status: 'INVALID', errors: validation.errors };

  defense = defense || {};
  if (defense.immunityActive === true) {
    return {
      requestId: request.requestId,
      status: 'BLOCKED',
      blockedBy: 'IMMUNITY_NEGATION',
      preflightStatus: 'BLOCKED',
      shieldBlocked: false,
      combinedDamage: 0,
      damageBeforeArmor: 0,
      postDefenseDamage: 0,
      finalDamage: 0,
      hpBefore: request.target.hp,
      hpAfter: request.target.hp,
      hpLost: 0,
      overkill: 0,
      attribution: request.attribution,
      events: []
    };
  }

  var gate = damageCoreShieldGate(request, defense);
  if (gate.status === 'BLOCKED') {
    return {
      requestId: request.requestId,
      status: 'BLOCKED',
      blockedBy: 'SHIELD',
      preflightStatus: 'BLOCKED',
      shieldBlocked: true,
      combinedDamage: 0,
      damageBeforeArmor: 0,
      postDefenseDamage: 0,
      finalDamage: 0,
      hpBefore: request.target.hp,
      hpAfter: request.target.hp,
      hpLost: 0,
      overkill: 0,
      attribution: request.attribution,
      events: gate.events || []
    };
  }
  if (gate.status !== 'PASS') return { requestId: request.requestId, status: 'INVALID', errors: gate.errors || [] };

  var effectInput, components = null;
  if (request.mode === 'FIXED') {
    effectInput = { mode: 'FIXED', fixedDamage: request.fixed.amount, modifiers: request.modifiers || {} };
  } else {
    var ratio = request.mode === 'TRUE_ONLY' ? 100 : (request.trueRatio == null ? 0 : request.trueRatio);
    components = damageCoreBuildBaseComponents(request.base, ratio);
    if (components.status !== 'OK') return { requestId: request.requestId, status: 'INVALID', errors: components.errors || [] };
    effectInput = {
      mode: request.mode,
      normalDamage: components.normalDamage,
      trueDamage: components.trueDamage,
      modifiers: request.modifiers || {}
    };
  }

  var effected = damageCoreApplyEffectOrder(effectInput);
  if (effected.status === 'INVALID') return { requestId: request.requestId, status: 'INVALID', errors: effected.errors || [] };
  var combined = effected.combinedDamage;
  return {
    requestId: request.requestId,
    status: combined > 0 ? 'CALCULATED' : 'NO_DAMAGE',
    preflightStatus: 'PASS',
    shieldBlocked: false,
    mode: request.mode,
    source: request.source,
    damageType: request.damageType,
    baseDamage: components ? components.normalDamage + components.trueDamage : undefined,
    normalDamage: components ? components.normalDamage : undefined,
    trueDamage: components ? components.trueDamage : undefined,
    fixedDamage: request.mode === 'FIXED' ? request.fixed.amount : undefined,
    combinedDamage: combined,
    damageBeforeArmor: combined,
    hpBefore: request.target.hp,
    attribution: request.attribution,
    defenseResults: [],
    events: []
  };
}


/**
 * Chạy các handler phòng thủ sau Shield theo thứ tự mặc định đã duyệt.
 * Immunity/Negation và Sharing phải được Adapter resolve trước request preflight;
 * Shield đã được kiểm tra trong damageCoreCalculateRequest().
 *
 * Handler là pure adapter callback, nhận damage hiện tại và trả outputDamage,
 * blocked, nextState, metadata hoặc nestedRequests. Không dispatch event/commit HP.
 */
function damageCoreApplyDefenseOrder(calculation, handlers, initialState) {
  if (calculation && calculation.status === 'NO_DAMAGE' && calculation.preflightStatus === 'PASS') {
    return { status: 'NO_DAMAGE', requestId: calculation.requestId, damageBeforeArmor: 0, postDefenseDamage: 0, defenseResults: [], nestedRequests: [], state: initialState };
  }
  if (!calculation || calculation.preflightStatus !== 'PASS' ||
      typeof calculation.damageBeforeArmor !== 'number' ||
      !isFinite(calculation.damageBeforeArmor) || calculation.damageBeforeArmor < 0) {
    return { status: 'INVALID', errors: [{ code: 'INVALID_DEFENSE_INPUT', message: 'Cần calculation đã qua Shield preflight PASS.' }] };
  }

  handlers = handlers || {};
  var damage = calculation.damageBeforeArmor;
  var state = initialState;
  var results = [{
    step: 'SHIELD',
    inputDamage: damage,
    outputDamage: damage,
    blocked: false,
    metadata: { preflight: 'PASS' }
  }];
  var nestedRequests = [], blockedAt = null;
  var steps = ['ARMOR', 'DAMAGE_REDUCTION', 'DAMAGE_CAP', 'ENDURE_SURVIVAL', 'CONVERSION', 'REFLECTION'];

  for (var i = 0; i < steps.length; i++) {
    var step = steps[i], handler = handlers[step], before = damage;
    if (typeof handler !== 'function') {
      results.push({ step: step, inputDamage: before, outputDamage: before, blocked: false, metadata: { skipped: true } });
      continue;
    }

    var response;
    try {
      response = handler({
        step: step,
        requestId: calculation.requestId,
        damage: before,
        damageBeforeArmor: calculation.damageBeforeArmor,
        calculation: calculation,
        state: state
      }) || {};
    } catch (error) {
      return { status: 'INVALID', errors: [{ code: 'DEFENSE_HANDLER_ERROR', step: step, message: String(error && error.message || error) }], defenseResults: results };
    }

    var blocked = response.blocked === true;
    var after = blocked ? 0 : (response.outputDamage == null ? before : response.outputDamage);
    if (typeof after !== 'number' || !isFinite(after) || after < 0) {
      return { status: 'INVALID', errors: [{ code: 'INVALID_DEFENSE_OUTPUT', step: step, message: 'outputDamage phải là số hữu hạn không âm.' }], defenseResults: results };
    }
    if (response.absorbedDamage != null && (typeof response.absorbedDamage !== 'number' || !isFinite(response.absorbedDamage) || response.absorbedDamage < 0)) {
      return { status: 'INVALID', errors: [{ code: 'INVALID_ABSORBED_DAMAGE', step: step, message: 'absorbedDamage không hợp lệ.' }], defenseResults: results };
    }
    if (response.convertedDamage != null && (typeof response.convertedDamage !== 'number' || !isFinite(response.convertedDamage) || response.convertedDamage < 0)) {
      return { status: 'INVALID', errors: [{ code: 'INVALID_CONVERTED_DAMAGE', step: step, message: 'convertedDamage không hợp lệ.' }], defenseResults: results };
    }

    var stepResult = {
      step: step,
      inputDamage: before,
      outputDamage: after,
      blocked: blocked
    };
    if (response.absorbedDamage != null) stepResult.absorbedDamage = response.absorbedDamage;
    if (response.convertedDamage != null) stepResult.convertedDamage = response.convertedDamage;
    if (response.metadata != null) stepResult.metadata = response.metadata;
    results.push(stepResult);

    damage = after;
    if (response.nextState !== undefined) state = response.nextState;
    if (Array.isArray(response.nestedRequests)) nestedRequests = nestedRequests.concat(response.nestedRequests);
    if (blocked) blockedAt = step;
    if (blocked || damage <= 0) break;
  }

  return {
    status: blockedAt ? 'BLOCKED' : (damage > 0 ? 'DEFENDED' : 'NO_DAMAGE'),
    blockedAt: blockedAt,
    requestId: calculation.requestId,
    damageBeforeArmor: calculation.damageBeforeArmor,
    postDefenseDamage: damage,
    defenseResults: results,
    nestedRequests: nestedRequests,
    state: state
  };
}


/**
 * Tạo một Damage Event theo payload contract.
 * sequence do Adapter cung cấp theo ORD-04; helper không tự quyết định Event Order.
 */
function damageCoreBuildEvent(request, type, sequence, details) {
  var valid = damageCoreValidateRequest(request);
  if (valid.status !== 'VALID') return { status: 'INVALID', errors: valid.errors };
  var types = ['DAMAGE_DEALT', 'DAMAGE_RECEIVED', 'HP_LOST', 'CRITICAL_HIT',
    'SHIELD_ACTIVATED', 'SHIELD_BLOCKED_DAMAGE', 'SHIELD_EXPIRED', 'ARMOR_BROKEN',
    'FAINT', 'SURVIVE_LETHAL', 'DAMAGE_REFLECTED'];
  if (types.indexOf(type) < 0) return { status: 'INVALID', errors: [{ code: 'INVALID_EVENT_TYPE', message: 'Damage Event type không hợp lệ.' }] };
  if (typeof sequence !== 'number' || !isFinite(sequence) || sequence < 0 || Math.floor(sequence) !== sequence) {
    return { status: 'INVALID', errors: [{ code: 'INVALID_EVENT_SEQUENCE', message: 'sequence phải là số nguyên không âm do Adapter cấp.' }] };
  }
  details = details || {};
  var optional = ['amount', 'hpBefore', 'hpAfter'];
  var errors = [];
  optional.forEach(function (key) {
    if (details[key] != null && (typeof details[key] !== 'number' || !isFinite(details[key]) || details[key] < 0)) {
      errors.push({ code: 'INVALID_EVENT_' + key.toUpperCase(), message: key + ' phải là số hữu hạn không âm.' });
    }
  });
  if (details.metadata != null && (typeof details.metadata !== 'object' || Array.isArray(details.metadata))) {
    errors.push({ code: 'INVALID_EVENT_METADATA', message: 'metadata phải là object.' });
  }
  if (errors.length) return { status: 'INVALID', errors: errors };

  var event = {
    eventId: request.requestId + ':' + sequence,
    requestId: request.requestId,
    type: type,
    source: request.source,
    damageType: request.damageType,
    attackerId: request.attacker.id,
    targetId: request.target.id,
    attribution: request.attribution,
    sequence: sequence
  };
  optional.forEach(function (key) { if (details[key] != null) event[key] = details[key]; });
  if (details.metadata != null) event.metadata = details.metadata;
  return { status: 'OK', event: event };
}


/**
 * Orchestrator thuần cho một Damage Request: validate/preflight/calculate,
 * post-Shield Defense, rồi final rounding + HP accounting.
 * Không mutate combatant runtime, không dispatch event, không commit HP.
 */
function damageCoreProcessRequest(request, defense, handlers, initialState) {
  var calculation = damageCoreCalculateRequest(request, defense);
  if (calculation.status === 'INVALID') return calculation;
  if (calculation.status === 'BLOCKED') return calculation;

  var defenseResult = damageCoreApplyDefenseOrder(calculation, handlers, initialState);
  if (defenseResult.status === 'INVALID') {
    return { requestId: request.requestId, status: 'INVALID', errors: defenseResult.errors || [], defenseResults: defenseResult.defenseResults || [] };
  }

  var finalized = damageCoreFinalizeDamage(defenseResult.postDefenseDamage, request.target.hp);
  if (finalized.status === 'INVALID') return { requestId: request.requestId, status: 'INVALID', errors: finalized.errors || [] };

  return {
    requestId: request.requestId,
    status: defenseResult.status === 'BLOCKED' ? 'BLOCKED' : finalized.status,
    source: request.source,
    damageType: request.damageType,
    mode: request.mode,
    baseDamage: calculation.baseDamage,
    normalDamage: calculation.normalDamage,
    trueDamage: calculation.trueDamage,
    fixedDamage: calculation.fixedDamage,
    combinedDamage: calculation.combinedDamage,
    damageBeforeArmor: calculation.damageBeforeArmor,
    postDefenseDamage: defenseResult.postDefenseDamage,
    finalDamage: finalized.finalDamage,
    hpBefore: finalized.hpBefore,
    hpAfter: finalized.hpAfter,
    hpLost: finalized.hpLost,
    overkill: finalized.overkill,
    shieldBlocked: calculation.shieldBlocked === true,
    blockedAt: defenseResult.blockedAt || null,
    defenseResults: defenseResult.defenseResults || [],
    nestedRequests: defenseResult.nestedRequests || [],
    attribution: request.attribution,
    events: [],
    nextState: defenseResult.state
  };
}


/**
 * ORD-04: Build event payloads only after Adapter has committed HP/defense state.
 * Normal event order: CRITICAL_HIT (when applicable), DAMAGE_DEALT,
 * DAMAGE_RECEIVED, HP_LOST, FAINT. Shield-blocked damage is a separate branch.
 */
function damageCoreBuildRequestEvents(request, result, sequenceStart) {
  var valid = damageCoreValidateRequest(request);
  if (valid.status !== 'VALID') return { status: 'INVALID', errors: valid.errors, events: [] };
  if (!result || typeof result !== 'object') {
    return { status: 'INVALID', errors: [{ code: 'INVALID_EVENT_RESULT', message: 'Thiếu Damage Result.' }], events: [] };
  }
  if (typeof sequenceStart !== 'number' || !isFinite(sequenceStart) ||
      sequenceStart < 0 || Math.floor(sequenceStart) !== sequenceStart) {
    return { status: 'INVALID', errors: [{ code: 'INVALID_EVENT_SEQUENCE', message: 'sequenceStart phải là số nguyên không âm.' }], events: [] };
  }
  var events = [], sequence = sequenceStart;
  function add(type, details) {
    var built = damageCoreBuildEvent(request, type, sequence, details || {});
    if (built.status !== 'OK') return built;
    events.push(built.event);
    sequence++;
    return { status: 'OK' };
  }

  if (result.status === 'BLOCKED' && (result.blockedBy === 'SHIELD' || result.shieldBlocked === true)) {
    var blocked = add('SHIELD_BLOCKED_DAMAGE', {
      amount: 0,
      hpBefore: result.hpBefore == null ? request.target.hp : result.hpBefore,
      hpAfter: result.hpAfter == null ? request.target.hp : result.hpAfter
    });
    return blocked.status === 'OK' ? { status: 'OK', events: events, nextSequence: sequence } : blocked;
  }
  if (result.status !== 'APPLIED' || !(result.finalDamage > 0)) {
    return { status: 'OK', events: events, nextSequence: sequence };
  }

  if (result.criticalHit === true || (request.context && request.context.critical === true)) {
    var critical = add('CRITICAL_HIT', { amount: result.finalDamage });
    if (critical.status !== 'OK') return critical;
  }
  var dealt = add('DAMAGE_DEALT', { amount: result.finalDamage });
  if (dealt.status !== 'OK') return dealt;
  var received = add('DAMAGE_RECEIVED', { amount: result.finalDamage });
  if (received.status !== 'OK') return received;
  if (result.hpLost > 0) {
    var lost = add('HP_LOST', {
      amount: result.hpLost,
      hpBefore: result.hpBefore,
      hpAfter: result.hpAfter
    });
    if (lost.status !== 'OK') return lost;
  }
  if (result.hpBefore > 0 && result.hpAfter === 0) {
    var faint = add('FAINT', { amount: result.hpLost, hpBefore: result.hpBefore, hpAfter: result.hpAfter });
    if (faint.status !== 'OK') return faint;
  }
  return { status: 'OK', events: events, nextSequence: sequence };
}


/**
 * ORD-05/06: Process a FIFO queue without recursive calls.
 * processFn must finish/commit the parent request; eventFn then dispatches
 * its events before child requests are appended and processed.
 * No arbitrary depth cap is imposed. Nested sources must define anti-loop rules.
 */
function damageCoreRunQueue(initialRequests, processFn, eventFn) {
  if (!Array.isArray(initialRequests) || typeof processFn !== 'function') {
    return { status: 'INVALID', errors: [{ code: 'INVALID_QUEUE_INPUT', message: 'Queue cần mảng request và processFn.' }], processed: [], events: [] };
  }
  var queue = initialRequests.slice(), seen = Object.create(null), processed = [], events = [];
  for (var i = 0; i < queue.length; i++) {
    var request = queue[i];
    if (!request || typeof request.requestId !== 'string' || !request.requestId.trim()) {
      return { status: 'INVALID', errors: [{ code: 'MISSING_QUEUE_REQUEST_ID', message: 'Mỗi request trong queue cần requestId.' }], processed: processed, events: events };
    }
    if (seen[request.requestId]) {
      return { status: 'INVALID', errors: [{ code: 'DUPLICATE_QUEUE_REQUEST_ID', requestId: request.requestId, message: 'requestId bị trùng trong queue.' }], processed: processed, events: events };
    }
    seen[request.requestId] = true;
    var result;
    try { result = processFn(request); }
    catch (error) {
      return { status: 'INVALID', errors: [{ code: 'QUEUE_PROCESS_ERROR', requestId: request.requestId, message: String(error && error.message || error) }], processed: processed, events: events };
    }
    if (!result || result.status === 'INVALID') {
      return { status: 'INVALID', errors: result && result.errors ? result.errors : [{ code: 'QUEUE_PROCESS_INVALID', requestId: request.requestId, message: 'Processor trả kết quả không hợp lệ.' }], processed: processed, events: events };
    }
    processed.push({ request: request, result: result });

    if (typeof eventFn === 'function') {
      var emitted;
      try { emitted = eventFn(request, result) || []; }
      catch (error) {
        return { status: 'INVALID', errors: [{ code: 'QUEUE_EVENT_ERROR', requestId: request.requestId, message: String(error && error.message || error) }], processed: processed, events: events };
      }
      if (!Array.isArray(emitted)) {
        return { status: 'INVALID', errors: [{ code: 'INVALID_QUEUE_EVENTS', requestId: request.requestId, message: 'eventFn phải trả về mảng event.' }], processed: processed, events: events };
      }
      events = events.concat(emitted);
    }

    var children = Array.isArray(result.nestedRequests) ? result.nestedRequests : [];
    for (var c = 0; c < children.length; c++) {
      var child = children[c];
      if (!child || typeof child.requestId !== 'string' || !child.requestId.trim()) {
        return { status: 'INVALID', errors: [{ code: 'MISSING_NESTED_REQUEST_ID', parentRequestId: request.requestId, message: 'Nested request cần requestId riêng.' }], processed: processed, events: events };
      }
      if (!child.attribution || typeof child.attribution !== 'object' || Array.isArray(child.attribution)) {
        return { status: 'INVALID', errors: [{ code: 'MISSING_NESTED_ATTRIBUTION', parentRequestId: request.requestId, childRequestId: child.requestId, message: 'Nested request phải giữ attribution riêng.' }], processed: processed, events: events };
      }
      if (request.mode === 'FIXED' && (child.source === 'REFLECT' || child.source === 'THORN')) {
        return { status: 'INVALID', errors: [{ code: 'FIXED_REACTION_FORBIDDEN', parentRequestId: request.requestId, childRequestId: child.requestId, message: 'Fixed Damage không được tạo Reflect/Thorn tiếp.' }], processed: processed, events: events };
      }
      if (seen[child.requestId] || queue.some(function (queued) { return queued && queued.requestId === child.requestId; })) {
        return { status: 'INVALID', errors: [{ code: 'DUPLICATE_QUEUE_REQUEST_ID', requestId: child.requestId, message: 'requestId nested bị trùng.' }], processed: processed, events: events };
      }
      var queuedChild = {};
      Object.keys(child).forEach(function (key) { queuedChild[key] = child[key]; });
      queuedChild.parentRequestId = request.requestId;
      queue.push(queuedChild);
    }
  }
  return { status: 'OK', processed: processed, events: events, queue: [] };
}


/**
 * ORD-07: Resolve all requests in a tick from tick-start snapshots.
 * The processor is called for every launched request, even if its attacker
 * would be KO by another request in this same batch. HP is committed once
 * per target after all requests have been calculated.
 */


/**
 * ORD-07A: Apply a shared Armor pool once per target for all same-tick hits.
 * Each hit's post-Armor amount is allocated proportionally to preserve
 * per-request attribution and immediate individual hit feedback.
 * This helper operates before per-request final rounding/HP accounting.
 */
function damageCoreApplyBatchArmor(entries, armorStatesByTarget, armorFn) {
  if (!Array.isArray(entries) || !armorStatesByTarget ||
      typeof armorStatesByTarget !== 'object' || typeof armorFn !== 'function') {
    return { status: 'INVALID', errors: [{ code: 'INVALID_BATCH_ARMOR_INPUT', message: 'Cần entries, armorStatesByTarget và armorFn.' }] };
  }
  var groups = Object.create(null), seen = Object.create(null), results = [];
  for (var i = 0; i < entries.length; i++) {
    var entry = entries[i];
    if (!entry || typeof entry.requestId !== 'string' || !entry.requestId.trim() ||
        typeof entry.targetId !== 'string' || !entry.targetId.trim() ||
        typeof entry.damageBeforeArmor !== 'number' || !isFinite(entry.damageBeforeArmor) ||
        entry.damageBeforeArmor < 0) {
      return { status: 'INVALID', errors: [{ code: 'INVALID_BATCH_ARMOR_ENTRY', index: i, message: 'Mỗi entry cần requestId, targetId và damageBeforeArmor hợp lệ.' }] };
    }
    if (seen[entry.requestId]) {
      return { status: 'INVALID', errors: [{ code: 'DUPLICATE_BATCH_ARMOR_REQUEST', requestId: entry.requestId, message: 'requestId bị trùng.' }] };
    }
    seen[entry.requestId] = true;
    if (!groups[entry.targetId]) groups[entry.targetId] = { total: 0, entries: [] };
    groups[entry.targetId].total += entry.damageBeforeArmor;
    groups[entry.targetId].entries.push(entry);
  }

  var targets = {};
  var targetIds = Object.keys(groups);
  for (var g = 0; g < targetIds.length; g++) {
    var targetId = targetIds[g], group = groups[targetId], snapshot = armorStatesByTarget[targetId];
    if (snapshot == null) {
      return { status: 'INVALID', errors: [{ code: 'MISSING_BATCH_ARMOR_SNAPSHOT', targetId: targetId, message: 'Thiếu Armor snapshot đầu tick.' }] };
    }
    var stateCopy = {};
    if (typeof snapshot === 'object') Object.keys(snapshot).forEach(function (key) { stateCopy[key] = snapshot[key]; });
    var outcome;
    try { outcome = armorFn(targetId, group.total, stateCopy); }
    catch (error) {
      return { status: 'INVALID', errors: [{ code: 'BATCH_ARMOR_HANDLER_ERROR', targetId: targetId, message: String(error && error.message || error) }] };
    }
    if (!outcome || typeof outcome.outputDamage !== 'number' ||
        !isFinite(outcome.outputDamage) || outcome.outputDamage < 0 ||
        outcome.outputDamage > group.total + 1e-9) {
      return { status: 'INVALID', errors: [{ code: 'INVALID_BATCH_ARMOR_RESULT', targetId: targetId, message: 'Armor handler trả outputDamage không hợp lệ.' }] };
    }
    var remaining = outcome.outputDamage, total = group.total;
    var targetResults = [];
    group.entries.forEach(function (entry, index) {
      var share;
      if (index === group.entries.length - 1) share = remaining;
      else share = total > 0 ? outcome.outputDamage * entry.damageBeforeArmor / total : 0;
      share = Math.max(0, Math.min(remaining, share));
      remaining -= share;
      targetResults.push({
        requestId: entry.requestId,
        targetId: targetId,
        damageBeforeArmor: entry.damageBeforeArmor,
        postArmorDamage: share,
        armorAbsorbed: entry.damageBeforeArmor - share
      });
    });
    targets[targetId] = {
      targetId: targetId,
      totalDamageBeforeArmor: group.total,
      totalDamageAfterArmor: outcome.outputDamage,
      totalArmorAbsorbed: group.total - outcome.outputDamage,
      nextState: outcome.nextState == null ? stateCopy : outcome.nextState,
      results: targetResults
    };
    Array.prototype.push.apply(results, targetResults);
  }
  return { status: 'OK', targets: targets, results: results };
}

/**
 * ORD-07/07A orchestration: calculate same-tick requests from tick-start
 * snapshots, apply one shared Armor pass per target, then cap aggregate HP
 * loss once per target. armorFn must be pure and must not mutate game units.
 *
 * defensesByRequestId contains the already-resolved immunity/shield flags.
 * armorStatesByTarget contains tick-start Armor snapshots.
 */
function damageCoreProcessBatch(requests, snapshotsById, defensesByRequestId, armorStatesByTarget, armorFn) {
  if (!Array.isArray(requests) || !snapshotsById || typeof snapshotsById !== 'object' ||
      !defensesByRequestId || typeof defensesByRequestId !== 'object' ||
      !armorStatesByTarget || typeof armorStatesByTarget !== 'object') {
    return { status: 'INVALID', errors: [{ code: 'INVALID_PROCESS_BATCH_INPUT', message: 'Batch cần requests, HP snapshots, defense map và Armor snapshots.' }] };
  }

  var normalizedRequests = [], prepared = Object.create(null), armorEntries = [];
  for (var i = 0; i < requests.length; i++) {
    var request = requests[i];
    if (!request || !request.target || typeof request.target.id !== 'string') {
      return { status: 'INVALID', errors: [{ code: 'INVALID_PROCESS_BATCH_REQUEST', index: i, message: 'Request thiếu target.id.' }] };
    }
    var snapshot = snapshotsById[request.target.id];
    if (!snapshot || typeof snapshot.hp !== 'number' || !isFinite(snapshot.hp) || snapshot.hp < 0) {
      return { status: 'INVALID', errors: [{ code: 'MISSING_TICK_SNAPSHOT', targetId: request.target.id, message: 'Thiếu HP snapshot đầu tick.' }] };
    }
    var normalized = {};
    Object.keys(request).forEach(function (key) { normalized[key] = request[key]; });
    normalized.target = {};
    Object.keys(request.target).forEach(function (key) { normalized.target[key] = request.target[key]; });
    normalized.target.hp = snapshot.hp;
    if (request.attacker && snapshotsById[request.attacker.id]) {
      normalized.attacker = {};
      Object.keys(request.attacker).forEach(function (key) { normalized.attacker[key] = request.attacker[key]; });
      normalized.attacker.hp = snapshotsById[request.attacker.id].hp;
    }

    var calculation = damageCoreCalculateRequest(normalized, defensesByRequestId[request.requestId] || {});
    if (!calculation || calculation.status === 'INVALID') {
      return { status: 'INVALID', errors: calculation && calculation.errors ? calculation.errors : [{ code: 'BATCH_CALCULATION_FAILED', requestId: request.requestId }] };
    }
    normalizedRequests.push(normalized);
    prepared[request.requestId] = { request: normalized, calculation: calculation, hpSnapshot: snapshot };
    if (calculation.preflightStatus === 'PASS' && calculation.damageBeforeArmor > 0) {
      armorEntries.push({
        requestId: request.requestId,
        targetId: request.target.id,
        damageBeforeArmor: calculation.damageBeforeArmor
      });
    }
  }

  var armorBatch = { status: 'OK', targets: {}, results: [] };
  if (armorEntries.length) {
    if (typeof armorFn !== 'function') {
      return { status: 'INVALID', errors: [{ code: 'MISSING_BATCH_ARMOR_HANDLER', message: 'Có hit cần Armor nhưng chưa cung cấp armorFn.' }] };
    }
    armorBatch = damageCoreApplyBatchArmor(armorEntries, armorStatesByTarget, armorFn);
    if (armorBatch.status !== 'OK') return armorBatch;
  }

  var armorByRequest = Object.create(null);
  armorBatch.results.forEach(function (entry) { armorByRequest[entry.requestId] = entry; });

  // ORD-07A: round the aggregate post-Armor total once, then allocate integer
  // per-hit Damage with the largest-remainder method so displayed/stat Damage
  // cannot exceed or fall short of the shared post-Armor total due to per-hit rounding.
  var roundedDamageByRequest = Object.create(null);
  Object.keys(armorBatch.targets).forEach(function (targetId) {
    var targetArmor = armorBatch.targets[targetId];
    var totalPostArmor = targetArmor.totalDamageAfterArmor;
    var roundedTotal = Math.round(totalPostArmor);
    var allocations = [], allocated = 0;
    targetArmor.results.forEach(function (entry, index) {
      var exact = totalPostArmor > 0 ? roundedTotal * entry.postArmorDamage / totalPostArmor : 0;
      var amount = Math.floor(exact);
      allocations.push({ requestId: entry.requestId, amount: amount, remainder: exact - amount, index: index });
      allocated += amount;
    });
    allocations.sort(function (a, b) {
      var delta = b.remainder - a.remainder;
      return Math.abs(delta) > 1e-12 ? delta : a.index - b.index;
    });
    var remaining = roundedTotal - allocated;
    for (var ri = 0; ri < remaining && allocations.length; ri++) allocations[ri % allocations.length].amount++;
    allocations.forEach(function (entry) { roundedDamageByRequest[entry.requestId] = entry.amount; });
  });

  var provisional = Object.create(null);
  normalizedRequests.forEach(function (request) {
    var item = prepared[request.requestId], calculation = item.calculation;
    if (calculation.status === 'BLOCKED') {
      provisional[request.requestId] = calculation;
      return;
    }
    var armorResult = armorByRequest[request.requestId];
    var postArmorDamage = armorResult ? armorResult.postArmorDamage : 0;
    var finalized = damageCoreFinalizeDamage(roundedDamageByRequest[request.requestId] || 0, item.hpSnapshot.hp);
    if (finalized.status === 'INVALID') {
      provisional[request.requestId] = finalized;
      return;
    }
    provisional[request.requestId] = {
      requestId: request.requestId,
      status: finalized.status,
      source: request.source,
      damageType: request.damageType,
      mode: request.mode,
      baseDamage: calculation.baseDamage,
      normalDamage: calculation.normalDamage,
      trueDamage: calculation.trueDamage,
      fixedDamage: calculation.fixedDamage,
      combinedDamage: calculation.combinedDamage,
      damageBeforeArmor: calculation.damageBeforeArmor || 0,
      postDefenseDamage: postArmorDamage,
      finalDamage: finalized.finalDamage,
      hpBefore: finalized.hpBefore,
      hpAfter: finalized.hpAfter,
      hpLost: finalized.hpLost,
      overkill: finalized.overkill,
      shieldBlocked: false,
      blockedAt: null,
      blockedBy: null,
      defenseResults: armorResult ? [{
        step: 'ARMOR',
        inputDamage: armorResult.damageBeforeArmor,
        outputDamage: armorResult.postArmorDamage,
        absorbedDamage: armorResult.armorAbsorbed
      }] : [],
      nestedRequests: [],
      attribution: request.attribution,
      events: [],
      nextState: null
    };
  });

  var resolved = damageCoreResolveBatch(normalizedRequests, snapshotsById, function (request) {
    return provisional[request.requestId];
  });
  if (resolved.status !== 'OK') return resolved;
  resolved.results.forEach(function (entry) {
    var calculation = prepared[entry.requestId].calculation;
    entry.request = prepared[entry.requestId].request;
    if (calculation.status === 'BLOCKED') {
      entry.result = calculation;
      entry.result.hpLost = 0;
      entry.result.finalDamage = 0;
      entry.result.hpBefore = prepared[entry.requestId].hpSnapshot.hp;
      entry.result.hpAfter = entry.result.hpBefore;
    } else {
      // Event adapters consume committed batch HP boundaries, not uncapped per-hit requests.
      entry.result.hpLost = entry.committedHpLost;
      entry.result.hpBefore = entry.batchHpBefore;
      entry.result.hpAfter = entry.batchHpAfter;
    }
    entry.calculation = calculation;
    entry.armor = armorByRequest[entry.requestId] || null;
  });
  return {
    status: 'OK',
    results: resolved.results,
    commits: resolved.commits,
    armorTargets: armorBatch.targets
  };
}

function damageCoreResolveBatch(requests, snapshotsById, processFn) {
  if (!Array.isArray(requests) || !snapshotsById || typeof snapshotsById !== 'object' ||
      typeof processFn !== 'function') {
    return { status: 'INVALID', errors: [{ code: 'INVALID_BATCH_INPUT', message: 'Batch cần requests, snapshotsById và processFn.' }] };
  }
  var seen = Object.create(null), totals = Object.create(null), results = [];
  for (var i = 0; i < requests.length; i++) {
    var request = requests[i];
    if (!request || typeof request.requestId !== 'string' || !request.requestId.trim() ||
        !request.target || typeof request.target.id !== 'string') {
      return { status: 'INVALID', errors: [{ code: 'INVALID_BATCH_REQUEST', index: i, message: 'Request thiếu requestId hoặc target.id.' }], results: results };
    }
    if (seen[request.requestId]) {
      return { status: 'INVALID', errors: [{ code: 'DUPLICATE_BATCH_REQUEST_ID', requestId: request.requestId, message: 'requestId trong batch bị trùng.' }], results: results };
    }
    seen[request.requestId] = true;
    var snapshot = snapshotsById[request.target.id];
    if (!snapshot || typeof snapshot.hp !== 'number' || !isFinite(snapshot.hp) || snapshot.hp < 0) {
      return { status: 'INVALID', errors: [{ code: 'MISSING_TICK_SNAPSHOT', targetId: request.target.id, message: 'Thiếu HP snapshot đầu tick cho target.' }], results: results };
    }
    var normalized = {};
    Object.keys(request).forEach(function (key) { normalized[key] = request[key]; });
    normalized.target = {};
    Object.keys(request.target).forEach(function (key) { normalized.target[key] = request.target[key]; });
    normalized.target.hp = snapshot.hp;
    if (request.attacker && snapshotsById[request.attacker.id]) {
      normalized.attacker = {};
      Object.keys(request.attacker).forEach(function (key) { normalized.attacker[key] = request.attacker[key]; });
      normalized.attacker.hp = snapshotsById[request.attacker.id].hp;
    }
    var snapshotForProcessor = {};
    Object.keys(snapshot).forEach(function (key) { snapshotForProcessor[key] = snapshot[key]; });
    var result;
    try { result = processFn(normalized, snapshotForProcessor); }
    catch (error) {
      return { status: 'INVALID', errors: [{ code: 'BATCH_PROCESS_ERROR', requestId: request.requestId, message: String(error && error.message || error) }], results: results };
    }
    if (!result || result.status === 'INVALID' || typeof result.hpLost !== 'number' ||
        !isFinite(result.hpLost) || result.hpLost < 0) {
      return { status: 'INVALID', errors: result && result.errors ? result.errors : [{ code: 'INVALID_BATCH_RESULT', requestId: request.requestId, message: 'Processor phải trả hpLost hợp lệ.' }], results: results };
    }
    var targetId = request.target.id;
    if (!totals[targetId]) totals[targetId] = { hpBefore: snapshot.hp, totalRequestedHpLoss: 0, requestIds: [] };
    totals[targetId].totalRequestedHpLoss += result.hpLost;
    totals[targetId].requestIds.push(request.requestId);
    results.push({ requestId: request.requestId, targetId: targetId, result: result });
  }

  var commits = {};
  Object.keys(totals).forEach(function (targetId) {
    var item = totals[targetId];
    var hpLost = Math.min(item.hpBefore, item.totalRequestedHpLoss);
    commits[targetId] = {
      targetId: targetId,
      hpBefore: item.hpBefore,
      totalRequestedHpLoss: item.totalRequestedHpLoss,
      hpLost: hpLost,
      hpAfter: Math.max(0, item.hpBefore - hpLost),
      fainted: item.hpBefore > 0 && item.hpBefore - hpLost <= 0,
      requestIds: item.requestIds.slice()
    };

    // ORD-07: preserve per-request attribution while capping aggregate HP loss.
    // Allocation is proportional to each request's requested HP loss; the last
    // request receives the floating-point remainder to keep the sum exact.
    var remaining = hpLost, allocated = 0;
    var targetResults = results.filter(function (entry) { return entry.targetId === targetId; });
    targetResults.forEach(function (entry, index) {
      var requested = entry.result.hpLost;
      var actual = index === targetResults.length - 1
        ? remaining
        : (item.totalRequestedHpLoss > 0 ? hpLost * requested / item.totalRequestedHpLoss : 0);
      actual = Math.max(0, Math.min(remaining, actual));
      remaining -= actual;
      var before = Math.max(0, item.hpBefore - allocated);
      allocated += actual;
      entry.committedHpLost = actual;
      entry.batchHpBefore = before;
      entry.batchHpAfter = Math.max(0, item.hpBefore - allocated);
      entry.batchFainted = before > 0 && entry.batchHpAfter === 0 && actual > 0;
    });
  });
  return { status: 'OK', results: results, commits: commits };
}
