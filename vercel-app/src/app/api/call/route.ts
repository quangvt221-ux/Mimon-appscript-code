import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';

export const runtime = 'nodejs';

async function loadCatalog() {
  const source = process.env.GAS_CATALOG_URL;
  if (!source) throw new Error('Thiếu GAS_CATALOG_URL.');
  const url = new URL(source);
  url.searchParams.set('action', 'catalog');
  // Dùng cache key riêng cho endpoint JSON mới, tránh tái sử dụng HTML đã cache trước khi Apps Script được cập nhật.
  url.searchParams.set('catalogVersion', 'vercel-v3');
  const response = await fetch(url, { next: { revalidate: 300 } });
  if (!(response.headers.get('content-type') || '').includes('application/json')) {
    throw new Error('Apps Script catalog không trả JSON. Kiểm tra GAS_CATALOG_URL và deployment Apps Script.');
  }
  const result = await response.json();
  if (!response.ok || !result?.success) throw new Error(result?.message || 'Không tải được catalog.');
  return result.catalog;
}

export async function POST(request: NextRequest) {
  try {
    const { fn } = await request.json();
    if (fn !== 'bootstrap') {
      return NextResponse.json({ success: false, message: `Chức năng “${String(fn)}” chưa được chuyển sang máy chủ Vercel.` }, { status: 501 });
    }

    const token = request.cookies.get('minimon_session')?.value || '';
    if (!token) return NextResponse.json({ success: false, code: 'SESSION', message: 'Phiên đăng nhập đã hết hạn.' });
    const db = supabaseAdmin();
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const { data: session } = await db.from('player_sessions').select('player_id,expires_at').eq('token_hash', tokenHash).maybeSingle();
    if (!session || new Date(session.expires_at).getTime() <= Date.now()) return NextResponse.json({ success: false, code: 'SESSION', message: 'Phiên đăng nhập đã hết hạn.' });
    const [{ data: player }, catalog, { data: owned, error: ownedError }, { data: items }] = await Promise.all([
      db.from('players').select('id,player_id,display_name,gold,created_at').eq('id', session.player_id).single(),
      loadCatalog(),
      db.from('player_minimon').select('*').eq('player_id', session.player_id).order('acquired_at'),
      db.from('player_items').select('item_id,quantity').eq('player_id', session.player_id),
    ]);
    if (!player) throw new Error('Không tìm thấy người chơi.');
    if (ownedError) throw new Error(ownedError.message);

    const species = new Map<string, Record<string, any>>((catalog.minimon || []).map((mon: Record<string, any>) => [String(mon.id), mon]));
    const inventory = (owned || []).map((entry) => {
      const mon = species.get(entry.minimon_id) || {};
      const state = entry.state || {};
      return { instanceId: entry.instance_id, playerId: player.id, minimonId: entry.minimon_id, level: entry.level, exp: entry.experience, nickname: entry.nickname,
        hp: state.hp ?? mon.hp_base, atk: state.atk ?? mon.atk_base, def: state.def ?? mon.def_base,
        satk: state.satk ?? mon.satk_base, sdef: state.sdef ?? mon.sdef_base, spe: state.spe ?? mon.spe_base,
        crit: state.crit ?? mon.crit_base, move1: state.move1 || '', move2: state.move2 || '', grow: state.grow || '', evoLev: state.evoLev || 0,
        iv: state.iv || '', ability: state.ability || '', dan: state.dan || '', restUntil: 0 };
    });
    const team = inventory.slice(0, 3).map((mon) => mon.instanceId);
    return NextResponse.json({ success: true, player: { id: player.id, ten: player.display_name, vang: player.gold, admin: false },
      minimon: catalog.minimon || [], moves: catalog.moves || [], typeChart: catalog.typeChart || {}, stages: catalog.stages || [],
      inventory, team, items: catalog.items || [], myItems: Object.fromEntries((items || []).map((row) => [row.item_id, row.quantity])),
      evolutions: catalog.evolutions || [], movePool: catalog.movePool || {},
      serverNow: Date.now(), assets: catalog.assets || {}, assetDuo: catalog.assetDuo || [], assetCfg: catalog.assetCfg || {},
      abilities: [], cfg: { maxLevel: 50, startLevel: 5 } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Lỗi máy chủ.';
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
