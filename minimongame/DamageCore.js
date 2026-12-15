/**
 * MINIMON BATTLE — Damage Core (foundation)
 * Version: 0.1.0
 *
 * Phạm vi slice đầu tiên:
 * - Shield gate: chặn toàn bộ Damage Request trước mọi bước tính/defense.
 * - Reflect basis: chụp damage sau Shield, trước Armor.
 * - Recursion guard: Fixed Damage không được kích hoạt Reflect.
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
  var base = {
    requestId: 'test-1',
    source: 'MOVE',
    mode: 'NORMAL',
    damageType: 'PHY',
    attacker: { id: 'A' },
    target: { id: 'B' },
    attribution: {}
  };

  var blocked = damageCoreShieldGate(base, { shieldActive: true });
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
  check('Inactive Shield lets request continue', damageCoreShieldGate(base, { shieldActive: false }).continueProcessing === true);
  check('Shielded hit has zero Reflect Basis', damageCoreGetReflectBasis({ status: 'BLOCKED', damageBeforeArmor: 120 }) === 0);
  check('Reflect Basis is before Armor', damageCoreGetReflectBasis({ status: 'APPLIED', damageBeforeArmor: 120, postArmorDamage: 70 }) === 120);
  check('Fixed Damage cannot Reflect', damageCoreCanReflect({ mode: 'FIXED', source: 'MOVE', attacker: { id: 'A' }, target: { id: 'B' } }) === false);
  check('Reflect Damage cannot Reflect again', damageCoreCanReflect({ mode: 'FIXED', source: 'REFLECT', attacker: { id: 'B' }, target: { id: 'A' } }) === false);
  var intent = damageCoreBuildReflectIntent(base, { status: 'APPLIED', damageBeforeArmor: 100 }, 30);
  check('Reflect creates separate Fixed Damage intent', intent.status === 'READY' && intent.mode === 'FIXED' && intent.source === 'REFLECT' && intent.amount === 30);
  check('Reflect intent requires target-side defenses', intent.requiresTargetDefense === true);
  var base = damageCoreCalculateBaseDamage({ level: 50, power: 80, attack: 100, defense: 100 });
  check('Gen V Base Damage formula', base.status === 'OK' && Math.abs(base.baseDamage - 37.2) < 1e-10);
  var lowDef = damageCoreCalculateBaseDamage({ level: 50, power: 80, attack: 100, defense: -5 });
  check('Negative DEF/SDEF denominator is floored at 1 without mutating input', lowDef.status === 'OK' && lowDef.normalizedDefense === 1);
  check('Negative attack stat is rejected', damageCoreCalculateBaseDamage({ level: 50, power: 80, attack: -1, defense: 100 }).status === 'INVALID');
  check('Negative Power is rejected by base calculator', damageCoreCalculateBaseDamage({ level: 50, power: -1, attack: 100, defense: 100 }).status === 'INVALID');
  var split = damageCoreBuildBaseComponents({ level: 50, power: 80, attack: 100, defense: 100 }, 50);
  check('True ratio splits Normal and True components with D=1', split.status === 'OK' && split.trueRatio === 50 && split.trueDamage > split.normalDamage);
  check('True ratio above 100 is rejected', damageCoreBuildBaseComponents({ level: 50, power: 80, attack: 100, defense: 100 }, 101).status === 'INVALID');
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
  var baseDamage = (((2 * input.level / 5 + 2) * input.power * input.attack / defense) / 50) + 2;
  if (!isFinite(baseDamage) || baseDamage < 0) {
    return { status: 'INVALID', errors: [{ code: 'INVALID_BASE_RESULT', message: 'Base Damage không hợp lệ.' }] };
  }

  return {
    status: 'OK',
    baseDamage: baseDamage,
    normalizedDefense: defense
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

  var normal = damageCoreCalculateBaseDamage(input);
  if (normal.status !== 'OK') return normal;

  var trueInput = {
    level: input.level,
    power: input.power,
    attack: input.attack,
    defense: 1
  };
  var trueBase = damageCoreCalculateBaseDamage(trueInput);
  if (trueBase.status !== 'OK') return trueBase;

  var ratio = trueRatio / 100;
  return {
    status: 'OK',
    normalDamage: normal.baseDamage * (1 - ratio),
    trueDamage: trueBase.baseDamage * ratio,
    trueRatio: trueRatio
  };
}
