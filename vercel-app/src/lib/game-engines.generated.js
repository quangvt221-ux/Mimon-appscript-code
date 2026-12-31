let RPG_GROW_CONFIG = { hp: 0, off: 0, spe: 0 };

function rpgGrowCfg_() { return RPG_GROW_CONFIG; }

function setRpgGrowConfig(value) { RPG_GROW_CONFIG = Object.assign({ hp: 0, off: 0, spe: 0 }, value || {}); }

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



export { setRpgGrowConfig, rpgScaled, rpgRegen, rpgKillReward_, rpgNew, rpgStep, rpgSig, TS_ENG, TS_N, tsNew, tsStep, TD_ENG, TD_DT, tdParseMap, tdLineage, tdShownSid, tdWaveSpec, tdSimNew, tdSimResult, tdSimReplay, RaidCombat, damageCoreProcessRequest };