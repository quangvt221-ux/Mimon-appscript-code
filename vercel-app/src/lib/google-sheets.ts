import { createSign } from 'node:crypto';
import RaidEngine from './raid-engine.js';

const SHEET_ID = process.env.GAME_SPREADSHEET_ID || '1Ql9KiPPXTg1Fq5542O3d7vOiSieX_od49AWSRY99mr0';
const SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly';
const SHEETS = ['Config', 'Minimon', 'Move', 'TypeChart', 'Stage', 'Item', 'Evolution', 'Movesheet', 'Asset', 'AssetDuo', 'Ability', 'Weather', 'RaidConfig', 'RaidEvents', 'RaidItems', 'RaidEnemies', 'PhongHuanLuyen'];
const TYPES = ['Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice', 'Fighting', 'Poison', 'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'];

let tokenCache: { value: string; expiresAt: number } | null = null;
let catalogCache: { value: Record<string, any>; expiresAt: number } | null = null;
let catalogRequest: Promise<Record<string, any>> | null = null;

function b64url(value: string | Buffer) {
  return Buffer.from(value).toString('base64url');
}

async function accessToken() {
  if (tokenCache && tokenCache.expiresAt > Date.now() + 60_000) return tokenCache.value;
  const email = process.env.GOOGLE_SHEETS_CLIENT_EMAIL;
  const privateKey = process.env.GOOGLE_SHEETS_PRIVATE_KEY?.replace(/\\n/g, '\n');
  if (!email || !privateKey) throw new Error('Thiếu GOOGLE_SHEETS_CLIENT_EMAIL hoặc GOOGLE_SHEETS_PRIVATE_KEY trên Vercel.');

  const now = Math.floor(Date.now() / 1000);
  const claims = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' })) + '.' + b64url(JSON.stringify({
    iss: email, scope: SCOPE, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
  }));
  const signature = createSign('RSA-SHA256').update(claims).sign(privateKey).toString('base64url');
  const assertion = claims + '.' + signature;
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', cache: 'no-store',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  });
  const result = await response.json();
  if (!response.ok || !result.access_token) throw new Error('Google không cấp quyền đọc Sheets: ' + (result.error_description || result.error || response.status));
  tokenCache = { value: result.access_token, expiresAt: Date.now() + Number(result.expires_in || 3600) * 1000 };
  return tokenCache.value;
}

async function readSheets() {
  const token = await accessToken();
  const url = new URL(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(SHEET_ID)}/values:batchGet`);
  SHEETS.forEach((name) => url.searchParams.append('ranges', `'${name}'!A:ZZ`));
  url.searchParams.set('valueRenderOption', 'UNFORMATTED_VALUE');
  url.searchParams.set('majorDimension', 'ROWS');
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, next: { revalidate: 300 } });
  const result = await response.json();
  if (!response.ok) throw new Error('Google Sheets API lỗi: ' + (result.error?.message || response.status));
  return Object.fromEntries(SHEETS.map((name, i) => [name, result.valueRanges?.[i]?.values || []]));
}

function text(value: unknown, fallback = '') {
  const result = value == null ? '' : String(value).trim();
  return result || fallback;
}

function number(value: unknown, fallback = 0) {
  if (value === '' || value == null) return fallback;
  const parsed = Number(String(value).replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : fallback;
}

function key(value: unknown) {
  return text(value).toLowerCase().replace(/[\s_]/g, '');
}

function records(rows: unknown[][]) {
  if (!rows.length) return [] as Record<string, unknown>[];
  const headers = rows[0].map(key);
  return rows.slice(1).map((row) => Object.fromEntries(headers.map((header, i) => [header, row[i] ?? ''])));
}

function field(row: Record<string, unknown>, name: string) {
  return row[key(name)];
}

function assetRef(value: unknown, names: Set<string>) {
  const raw = text(value);
  if (!raw) return '';
  if (/^https:\/\//i.test(raw) && !/(drive\.google\.com|docs\.google\.com|googleusercontent\.com)/i.test(raw)) return raw;
  const id = raw.match(/\/d\/([A-Za-z0-9_-]+)/)?.[1] || raw.match(/[?&]id=([A-Za-z0-9_-]+)/)?.[1];
  if (id) return id;
  if (/^[A-Za-z0-9_-]{10,}$/.test(raw) || names.has(raw)) return raw;
  return '';
}

function types(value: unknown) {
  const found = text(value).split(/[\/,;|\s]+/).map((part) => part ? part[0].toUpperCase() + part.slice(1).toLowerCase() : '')
    .filter((part, i, all) => TYPES.includes(part) && all.indexOf(part) === i).slice(0, 2);
  return found.length ? found : ['Normal'];
}

function fxRef(value: unknown, names: Set<string>) {
  let raw = text(value), frames = 6;
  const match = raw.match(/:(\d{1,3})$/);
  if (match) { frames = Math.max(1, Number(match[1])); raw = raw.slice(0, match.index).trim(); }
  return { id: assetRef(raw, names), frames };
}

function cleanCode(value: unknown, max = 600) {
  return text(value).replace(/[^A-Za-z0-9_./\-:@~#*+{}\[\]&>(),=_|;]/g, '').slice(0, max);
}

function mapItems(rows: unknown[][], names: Set<string>) {
  return records(rows).filter((row) => text(field(row, 'ID'))).map((row) => {
    const id = text(field(row, 'ID'));
    const loai = text(field(row, 'Loai'), 'XP').toUpperCase();
    const chiSo = text(field(row, 'ChiSo')).toLowerCase();
    let kind = '', modes: string[] = [], pct = 0, hold: Record<string, unknown> | null = null;
    if (id.toLowerCase() === 'staticticket') kind = 'ticket';
    else if (loai === 'LVUP') kind = 'lvup';
    else if (loai === 'XP') kind = 'xp';
    else if (loai === 'BUFF') { kind = 'buff'; modes = id.toLowerCase().startsWith('rpg_') ? ['rpg'] : id.toLowerCase().startsWith('bf_') ? ['arena'] : ['arena', 'rpg']; }
    else if (loai === 'RECOVER') {
      if (chiSo === 'hp') { kind = 'hp'; pct = number(field(row, 'GiaTri'), 100); }
      else if (chiSo === 'restall' || (!chiSo && /clock|all/i.test(id))) { kind = 'restall'; pct = number(field(row, 'GiaTri'), 50); }
      else if (chiSo === 'rest' || (!chiSo && /rest/i.test(id))) { kind = 'rest'; pct = number(field(row, 'GiaTri'), 100); }
    } else if (loai === 'STAT') {
      if (!chiSo || chiSo === 'iv') kind = 'iv';
      else if (['dan', 'triet', 'ability', 'abreroll'].includes(chiSo)) kind = chiSo === 'ability' || chiSo === 'abreroll' ? 'abreroll' : chiSo;
    } else if (loai === 'HOLD') {
      const amount = number(field(row, 'GiaTri'), 20);
      if (/^(hp|atk|def|satk|sdef|spe|crit)$/.test(chiSo)) { kind = 'hold'; hold = { k: 'stat', stat: chiSo, pct: amount }; }
      else { const type = chiSo.match(/^(?:dame|dmg|type)[:_ ]*([a-z]+)$/)?.[1]; if (type) { kind = 'hold'; hold = { k: 'dame', type: type[0].toUpperCase() + type.slice(1), pct: amount }; } }
    }
    const icon = assetRef(field(row, 'IconId'), names);
    return { id, ten: text(field(row, 'Ten')), loai, gia: number(field(row, 'Gia')), giaTri: number(field(row, 'GiaTri')), chiSo,
      moTa: text(field(row, 'MoTa')), tyLe: number(field(row, 'TyLeRoi')), iconId: icon, iconPos: text(field(row, 'IconPos')),
      kind, modes, pct: Math.min(100, pct), hold };
  });
}

function buildCatalog(sheets: Record<string, unknown[][]>) {
  const config: Record<string, unknown> = {};
  records(sheets.Config).forEach((row) => { const name = text(field(row, 'Key')); if (name && config[name] === undefined) config[name] = field(row, 'Value'); });
  const assetDuo = records(sheets.AssetDuo).filter((row) => text(field(row, 'AssetName'))).map((row) => [
    text(field(row, 'AssetName')), text(field(row, 'DriveId')), text(field(row, 'GithubUrl')), text(field(row, 'Lh3')),
  ]);
  const assetNames = new Set(assetDuo.map((row) => String(row[0])));

  const minimon = records(sheets.Minimon).filter((row) => text(field(row, 'ID'))).map((row) => {
    const speciesTypes = types(field(row, 'He'));
    const sprite = text(field(row, 'SpriteSheetId'));
    const size = number(field(row, 'SizeScale'), 1);
    return { id: text(field(row, 'ID')), ten: text(field(row, 'Ten')), he: speciesTypes[0], he2: speciesTypes[1] || '',
      hp_base: number(field(row, 'HP_base'), 450), atk_base: number(field(row, 'ATK_base'), 40), def_base: number(field(row, 'DEF_base'), 40),
      satk_base: number(field(row, 'SATK_base'), number(field(row, 'ATK_base'), 40)), sdef_base: number(field(row, 'SDEF_base'), number(field(row, 'DEF_base'), 40)),
      spe_base: number(field(row, 'SPE_base'), 40), crit_base: number(field(row, 'CRIT_base'), 5), grow: number(field(row, 'Grow'), 7), evoLev: number(field(row, 'EvoLev')),
      move1: text(field(row, 'Move1')), move2: text(field(row, 'Move2')), range_basic: number(field(row, 'Range_basic'), 50), gia: number(field(row, 'GiaMua'), 100),
      doHiem: text(field(row, 'DoHiem'), 'Common'), moTa: text(field(row, 'MoTa')), spriteSheetId: sprite === 'PASTE_DRIVE_FILE_ID_OF_PNG_HERE' ? '' : assetRef(sprite, assetNames),
      iconId: text(field(row, 'IconId')), sizeScale: Math.max(.3, Math.min(4, size >= 10 ? size / 100 : size)),
      animFps: number(field(row, 'AnimFps'), 8), frameW: number(field(row, 'FrameW'), 256), frameH: number(field(row, 'FrameH'), 256),
      sheetCols: number(field(row, 'SheetCols'), 4), sheetRows: number(field(row, 'SheetRows'), 6), stateRows: { front: 0, side: 1, back: 2, attack: 3, hurt: 4, die: 5 } };
  });

  const assets: Record<string, unknown> = {};
  records(sheets.Asset).forEach((row) => {
    const id = text(field(row, 'AssetID')); if (!id || assets[id]) return;
    const optionalNumber = (name: string) => field(row, name) === '' || field(row, name) == null ? -1 : Math.max(0, Math.floor(number(field(row, name), -1)));
    assets[id] = { src: assetRef(field(row, 'Src'), assetNames), cols: Math.max(0, Math.floor(number(field(row, 'Cols')))),
      rows: Math.max(0, Math.floor(number(field(row, 'Rows')))), frames: Math.max(0, Math.floor(number(field(row, 'Frames')))),
      fw: Math.max(0, Math.floor(number(field(row, 'FrameW')))), fh: Math.max(0, Math.floor(number(field(row, 'FrameH')))), fps: Math.max(0, number(field(row, 'FPS'))),
      stin: optionalNumber('StIntro'), stlp: optionalNumber('StLoop'), stout: optionalNumber('StOutro'),
      stfps: text(field(row, 'StFps')).replace(/[^A-Za-z0-9_=,.\/\s-]/g, '').slice(0, 120),
      stb: text(field(row, 'StBack')).replace(/[^A-Za-z0-9_=,.\/\s-]/g, '').slice(0, 120),
      stf: text(field(row, 'StFront')).replace(/[^A-Za-z0-9_=,.\/\s-]/g, '').slice(0, 120) };
  });

  const moves = records(sheets.Move).filter((row) => text(field(row, 'ID'))).map((row) => {
    const moveTypes = types(field(row, 'He')), cast = fxRef(field(row, 'CastFxId'), assetNames), proj = fxRef(field(row, 'ProjFxId'), assetNames);
    return { id: text(field(row, 'ID')), ten: text(field(row, 'Ten')), he: moveTypes[0], power: number(field(row, 'Power')), accuracy: number(field(row, 'Accuracy'), 100),
      category: text(field(row, 'Category'), 'Physical'), range: number(field(row, 'Range'), 50), cooldown: number(field(row, 'Cooldown'), 3), pp: number(field(row, 'PP'), 20),
      priority: number(field(row, 'Priority')), effect: text(field(row, 'Effect')), target: text(field(row, 'Target'), 'Single'), moTa: text(field(row, 'MoTa')),
      fxSheetId: assetRef(field(row, 'FxSheetId'), assetNames), fxFrames: Math.max(1, number(field(row, 'FxFrames'), 6)),
      fxFrameW: Math.max(16, number(field(row, 'FxFrameW'), 128)), fxFrameH: Math.max(16, number(field(row, 'FxFrameH'), 128)),
      castFxId: cast.id, castFxFrames: cast.frames, projFxId: proj.id, projFxFrames: proj.frames,
      castTime: field(row, 'CastTime') === '' || field(row, 'CastTime') == null ? null : number(field(row, 'CastTime')),
      lvr: Math.max(0, number(field(row, 'LvR'))), vfxCast: cleanCode(field(row, 'VfxCast'), 160), vfxProj: cleanCode(field(row, 'VfxProj'), 160),
      vfxHit: cleanCode(field(row, 'VfxHit'), 160), vfxFlow: cleanCode(field(row, 'VfxFlow'), 400),
      vfxMode: ['tl', 'timeline'].includes(text(field(row, 'VfxMode')).toLowerCase().replace(/\s+/g, '')) ? 'tl' : '',
      actionType: text(field(row, 'ActionType')).toLowerCase(), actionSpeed: Math.max(0, number(field(row, 'ActionSpeed'))), actionRadius: Math.max(0, number(field(row, 'ActionRadius'))),
      vfxTl: cleanCode(field(row, 'VfxTl'), 600), srange: text(field(row, 'StaticRange')) };
  });

  const stages = records(sheets.Stage).filter((row) => text(field(row, 'StageID'))).map((row) => ({
    id: text(field(row, 'StageID')), ten: text(field(row, 'Ten')), doKho: number(field(row, 'DoKho'), 1), vangThuong: number(field(row, 'VangThuong'), 50),
    w1_count: number(field(row, 'W1_count'), 4), w1_lv: number(field(row, 'W1_lv'), 2), w2_count: number(field(row, 'W2_count'), 5), w2_lv: number(field(row, 'W2_lv'), 3),
    w3_count: number(field(row, 'W3_count'), 3), w3_lv: number(field(row, 'W3_lv'), 4), enemyPool: text(field(row, 'EnemyPool')).split(',').map((id) => id.trim()).filter(Boolean),
    moTa: text(field(row, 'MoTa')), imageId: assetRef(field(row, 'ImageId'), assetNames), imageIdMobile: assetRef(field(row, 'ImageIdMobile'), assetNames),
    tsMap: text(field(row, 'TsMap')), tsSpeed: number(field(row, 'TsSpeed')), weather: text(field(row, 'Weather')),
    weatherOn: number(field(row, 'WeatherOn'), 10), weatherOff: number(field(row, 'WeatherOff'), 10),
  }));

  const validSpecies = new Set(minimon.filter((mon) => mon.evoLev > 0).map((mon) => mon.id));
  const speciesIds = new Set(minimon.map((mon) => mon.id));
  const evolutions = records(sheets.Evolution).map((row) => ({ from: text(field(row, 'FromID')), to: text(field(row, 'ToID')),
    item: text(field(row, 'ItemRequired')), moTa: text(field(row, 'MoTa')) }))
    .filter((entry) => validSpecies.has(entry.from) && speciesIds.has(entry.to));

  const movePool: Record<string, string[]> = {};
  const matrix = sheets.Movesheet || [];
  if (matrix.length >= 3 && matrix[1].length >= 3) {
    for (let col = 2; col < matrix[1].length; col++) {
      const monId = text(matrix[1][col]); if (!monId) continue;
      for (let row = 2; row < matrix.length; row++) {
        if (text(matrix[row][col]).toLowerCase() !== 'x') continue;
        const moveId = text(matrix[row][1]); if (moveId) (movePool[monId] ||= []).push(moveId);
      }
    }
  }

  const abilities = records(sheets.Ability).filter((row) => text(field(row, 'ID'))).map((row) => ({ id: text(field(row, 'ID')),
    ten: text(field(row, 'Ten')), mota: text(field(row, 'MoTa')), effect: text(field(row, 'Effect')), rule: text(field(row, 'Rule')),
    weight: Math.max(0, number(field(row, 'Weight'), 1)), modes: { arena: text(field(row, 'Arena')), ts: text(field(row, 'TS')), rpg: text(field(row, 'RPG')), td: text(field(row, 'TD')) } }));
  const weather = records(sheets.Weather).filter((row) => text(field(row, 'Code'))).map((row) => ({ code: text(field(row, 'Code')).toLowerCase(),
    name: text(field(row, 'Name')), effect: text(field(row, 'Effect')), vfx: text(field(row, 'Vfx'), text(field(row, 'Code'))).toLowerCase() }));
  const typeRows = sheets.TypeChart || [], chart: Record<string, Record<string, number>> = {};
  (typeRows[0] || []).slice(1).forEach((name, i) => {
    for (let row = 1; row < typeRows.length; row++) {
      const attack = text(typeRows[row][0]); if (!attack) continue;
      chart[attack] ||= {};
      chart[attack][text(name)] = number(typeRows[row][i + 1], 1);
    }
  });

  const duoServer = text(config.AssetServer).toLowerCase();
  const iconRef = assetRef(config.TypeIconsId, assetNames);
  const items = mapItems(sheets.Item, assetNames);
  const cfgNum = (name: string, fallback: number, min = 0) => Math.max(min, number(config[name], fallback) >= min ? number(config[name], fallback) : fallback);
  const growValue = (name: string) => {
    const raw = text(config[name]);
    const value = number(raw, 0);
    return value > 0 ? (/%\s*$/.test(raw) ? value / 100 : value) : 0;
  };
  const dungeonCfg = { on: cfgNum('DungeonEnable', 1) > 0, coinFloor: cfgNum('DungeonCoinFloor', 20), coinKill: cfgNum('DungeonCoinKill', 2),
    deathKeep: Math.min(1, cfgNum('DungeonDeathKeep', 0.5)), minFloorSec: cfgNum('DungeonMinFloorSec', 12, 1), dayCap: cfgNum('DungeonDayCap', 6000),
    dailyRunLimit: Math.floor(cfgNum('DungeonDailyRunLimit', 10, 1)), dailyMinimonLimit: Math.floor(cfgNum('DungeonDailyMinimonLimit', 1, 1)),
    maxFloor: Math.floor(cfgNum('DungeonMaxFloor', 60, 1)), enemyLvBase: cfgNum('DungeonEnemyLvBase', 5, 1), enemyLvStep: cfgNum('DungeonEnemyLvStep', 2),
    grow: { hp: growValue('GrowHp'), off: growValue('GrowOff'), spe: growValue('GrowSpe') } };
  const arenaCfg = { stageLvBase: cfgNum('StageLvBase', 5), stageLvRate: cfgNum('StageLvRate', .6),
    creepOff: number(config.ArenaCreepOff, -3), bossTop: Math.max(1, Math.round(cfgNum('ArenaBossTop', 2, 1))),
    bossOff: number(config.ArenaBossOff, 0), stageStep: number(config.ArenaStageStep, 1), ramp: cfgNum('ArenaLvRamp', 0),
    minStageSeconds: cfgNum('MinStageSeconds', 15, 1), rest1Ms: cfgNum('ArenaRest1Ms', 3600000, 0), rest2Ms: cfgNum('ArenaRest2Ms', 7200000, 0) };
  const goldKillShareValue = cfgNum('GoldKillShare', 80);
  const battleRewardCfg = { xpBase: cfgNum('XpBase', 100, 1), xpGrowth: cfgNum('XpGrowth', 30), killXpBase: cfgNum('KillXpBase', 20),
    killXpGrowth: cfgNum('KillXpGrowth', 25), killGoldBase: cfgNum('KillGoldBase', 8), killGoldPerLv: cfgNum('KillGoldPerLv', 2.5),
    killBossMul: cfgNum('KillBossMul', 5), goldKillShare: Math.max(0, Math.min(1, goldKillShareValue > 1 ? goldKillShareValue / 100 : goldKillShareValue)),
    xpCharge: cfgNum('XPcharge', 200, 1), maxLevel: 50, startLevel: 5 };
  const levelBonusCfg = { start: cfgNum('LvBonusStartLv', 20), step: cfgNum('LvBonusStep', 10, 1), hpMul: cfgNum('LvBonusHpMul', 10), mul: cfgNum('LvBonusMul', 1) };
  const rarityMul: Record<string, number> = { creep: 1, common: 1, uncommon: 1.25, rare: 1.5, epic: 2, legendary: 3 };
  text(config.KillRarityMul).split(/[,;]/).forEach((part) => {
    const match = /^\s*([A-Za-z]+)\s*[:=]\s*([0-9.,]+)\s*$/.exec(part);
    if (match) { const value = number(match[2], -1); if (value >= 0) rarityMul[match[1].toLowerCase()] = value; }
  });
  const trainingCfg = { ivCost: cfgNum('IvChangeCost', 500), danPct: cfgNum('DanPct', 10, 1), danPerStat: Math.floor(cfgNum('DanPerStat', 10, 1)),
    danTotal: Math.floor(cfgNum('DanTotal', 20, 1)), hpMinMinutes: cfgNum('RpgHpMin', 1, 0.01), ppMinMinutes: cfgNum('RpgPpMin', 15, 0.01),
    learnCost: { MV: cfgNum('LearnCostMV', 200), SM: cfgNum('LearnCostSM', 600), UL: cfgNum('LearnCostUL', 1500) } };
  const evoPct = (name: string, fallback: number, max: number) => {
    const raw = text(config[name]);
    if (!raw) return fallback;
    let value = number(raw, fallback);
    if (/%\s*$/.test(raw) || value > 1) value /= 100;
    return Math.max(0, Math.min(max, value));
  };
  const evolutionCfg = { bonus: evoPct('EvoBonus', 0.1, 2), recover: evoPct('EvoRecover', 0.5, 1),
    recoverSpe: evoPct('EvoRecoverSpe', 0.75, 1), recoverCrit: evoPct('EvoRecoverCrit', 1, 1), zeroRefund: cfgNum('GachaZeroRefund', 250) };
  const gachaTicketId = text(config.GachaTicketId, 'GachaTicket');
  const gachaCfg = { level: Math.max(1, Math.min(50, Math.round(cfgNum('GachaLevel', 3, 1)))),
    zeroWeight: cfgNum('GachaZeroWeight', 500, 1), power: cfgNum('GachaPow', 1, 0.1), ticketId: gachaTicketId };
  const endlessCfg = { on: cfgNum('EndlessEnable', 1) > 0, cdMin: cfgNum('EndlessCooldownMin', 60), bossEvery: Math.max(1, Math.round(cfgNum('EndlessBossEvery', 4, 1))),
    base: Math.max(1, Math.round(cfgNum('EndlessBaseCreep', 4, 1))), grow: cfgNum('EndlessCreepGrow', .5), maxCreep: Math.max(1, Math.round(cfgNum('EndlessMaxCreep', 14, 1))),
    lvPer: cfgNum('EndlessLvPerWave', .5), waveGold: cfgNum('EndlessWaveGold', 20), waveGoldGrow: cfgNum('EndlessWaveGoldGrow', .1),
    waveXp: cfgNum('EndlessWaveXp', 30), minWaveSec: cfgNum('EndlessMinWaveSec', 6), dropEvery: Math.max(1, Math.round(cfgNum('EndlessDropEvery', 4, 1))),
    dropMax: Math.max(0, Math.round(cfgNum('EndlessDropMax', 6))) };
  const globalChampionCfg = { on: cfgNum('GcEnable', 1) > 0, maxPool: Math.max(1, Math.round(cfgNum('GcMaxPool', 3, 1))),
    cdMin: cfgNum('GcCooldownMin', 60), gap: Math.max(0, Math.round(cfgNum('GcLvGap', 3))), hourCap: Math.max(1, Math.round(cfgNum('GcHourCap', 6, 1))),
    minSec: cfgNum('GcMinSec', 6), limitSec: cfgNum('GcLimitSec', 150, 20),
    ownGW: cfgNum('GcOwnGoldWin', 30), ownGL: cfgNum('GcOwnGoldLose', 10), ownXW: cfgNum('GcOwnXpWin', 40), ownXL: cfgNum('GcOwnXpLose', 15),
    atkGW: cfgNum('GcAtkGoldWin', 20), atkGL: cfgNum('GcAtkGoldLose', 5), atkXW: cfgNum('GcAtkXpWin', 40), atkXL: cfgNum('GcAtkXpLose', 12) };
  const actionCfg = { tackleSec: Math.max(1, Math.min(2, cfgNum('ActionTackleSec', 1.5))), moveCdMul: Math.max(0.1, Math.min(1, cfgNum('ActionMoveCdMul', 0.35))) };
  const raidData: any = RaidEngine.parseSheets({ config: sheets.RaidConfig, events: sheets.RaidEvents, items: sheets.RaidItems, enemies: sheets.RaidEnemies });
  const raidCfg = { on: cfgNum('RaidEnable', 1) > 0, minSec: cfgNum('RaidMinSec', 600, 60), maxSec: raidData.cfg.maxDurationSec,
    squad: Math.max(1, Math.round(cfgNum('RaidSquad', 3, 1))), hpMul: cfgNum('RaidHpMul', 1, 0.01),
    atkMul: cfgNum('RaidAtkMul', 1, 0.01), defMul: cfgNum('RaidDefMul', 1, 0.01),
    intervalSec: raidData.cfg.eventIntervalSec, keepOnWipe: raidData.cfg.lootKeepOnWipe };
  const trainingRoomCfg = { base: cfgNum('TrainRoomBase', 500), step: cfgNum('TrainRoomStep', 200), speed: cfgNum('TrainRoomSpeed', 2, 1),
    itemPct: Math.min(100, cfgNum('TrainRoomItemPct', 40)), maxHours: cfgNum('TrainRoomMaxHours', 24, 1),
    goldMin: Math.round(cfgNum('TrainRoomGoldMin', 3)), goldMax: Math.round(cfgNum('TrainRoomGoldMax', 8)),
    maxLv: Math.max(1, Math.round(cfgNum('RoomMaxLevel', 5, 1))), upBase: cfgNum('RoomUpBase', 400), upStep: cfgNum('RoomUpStep', 400),
    upSpeed: cfgNum('RoomUpSpeed', .5), upItem: cfgNum('RoomUpItemPct', 5), upGold: cfgNum('RoomUpGold', 25), upHours: cfgNum('RoomUpHours', 6),
    slot3Lv: Math.max(1, Math.round(cfgNum('RoomSlot3Level', 5, 1))), robotHp: cfgNum('RobotHp', 195000, 1),
    dmgPer: cfgNum('RobotDmgPerPower', .1, .0001), robotPrice: cfgNum('RobotPrice', 100), rGMin: Math.round(cfgNum('RobotGoldMin', 150)),
    rGMax: Math.round(cfgNum('RobotGoldMax', 200)), robotXp: cfgNum('RobotXp', 400), spdMin: cfgNum('RobotSpdMin', .8, .1),
    spdMax: cfgNum('RobotSpdMax', 1.25, .1), xpHour: cfgNum('RoomXpHour', 40), xpMul: cfgNum('RoomXpMul', .4), goldMul: cfgNum('RoomGoldMul', .4),
    upRPrice: cfgNum('RoomUpRobotPrice', 20), upRHp: cfgNum('RoomUpRobotHp', 20), upRGold: cfgNum('RoomUpRobotGold', 20), upRXp: cfgNum('RoomUpXp', 20),
    tackleSec: cfgNum('ArenaTackleSec', .9, .1), cdMul: cfgNum('ArenaMoveCdMul', .6, .05), syncMin: cfgNum('RoomSyncMin', 10, 1),
    furnPrice: Math.round(cfgNum('FurnPrice', 1500)), furnPct: cfgNum('FurnPct', 10),
    templates: records(sheets.PhongHuanLuyen).filter((row) => text(field(row, 'ID'))).map((row) => ({ id: text(field(row, 'ID')), ten: text(field(row, 'Ten')),
      imageId: text(field(row, 'ImageId')), biaId: text(field(row, 'BiaId')), moTa: text(field(row, 'MoTa')) })) };
  const hubFlag = text(config.HubEnable, '1').trim().toLowerCase();
  const hubEnabled = !['0', 'false', 'off', 'no', 'tat', 'tắt'].includes(hubFlag);
  return { minimon, moves, typeChart: chart, stages, items, evolutions, movePool, assets, assetDuo,
    hubEnabled, dungeonCfg, arenaCfg, summonStatRate: (() => { const v = number(config.SummonStatRate, 0.5); return v > 0 ? v : 0.5; })(), battleRewardCfg: { ...battleRewardCfg, rarityMul, levelBonus: levelBonusCfg }, trainingCfg, trainingRoomCfg, evolutionCfg, gachaCfg, endlessCfg, globalChampionCfg, actionCfg, raidData, raidCfg,
    assetCfg: { server: ['github', 'lh3', 'drive'].includes(duoServer) ? duoServer : 'github', mode: text(config.AssetMode).toLowerCase(),
      base: text(config.AssetGithubBase), timeoutMs: Math.max(1000, number(config.AssetTimeoutMs, 6000)) },
    typeIcons: { id: iconRef, url: iconRef ? `https://drive.google.com/uc?export=view&id=${encodeURIComponent(iconRef)}` : '',
      cols: Math.max(1, number(config.TypeIconsCols, 6)), rows: Math.max(1, number(config.TypeIconsRows, 3)),
      order: text(config.TypeIconsOrder).split(/[,;\n]/).map((part) => part.trim()).filter(Boolean).length
        ? text(config.TypeIconsOrder).split(/[,;\n]/).map((part) => part.trim()).filter(Boolean) : TYPES },
    abilities, weather };
}

async function fetchCatalog() {
  const sheets = await readSheets();
  return buildCatalog(sheets);
}

export function loadGameCatalog() {
  if (catalogCache && catalogCache.expiresAt > Date.now()) return Promise.resolve(catalogCache.value);
  if (!catalogRequest) {
    catalogRequest = fetchCatalog().then((value) => {
      catalogCache = { value, expiresAt: Date.now() + 5 * 60_000 };
      return value;
    }).finally(() => { catalogRequest = null; });
  }
  return catalogRequest;
}
