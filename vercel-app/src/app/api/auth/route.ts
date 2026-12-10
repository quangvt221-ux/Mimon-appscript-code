import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';

export const runtime = 'nodejs';
const COOKIE = 'minimon_session';
const SESSION_DAYS = 14;

function tokenHash(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function passwordHash(password: string, salt: string) {
  return scryptSync(password, salt, 64).toString('hex');
}

function validPassword(password: string, stored: string, salt: string) {
  const actual = Buffer.from(passwordHash(password, salt), 'hex');
  const expected = Buffer.from(stored, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

async function getPlayer(token: string) {
  if (!token) return null;
  const db = supabaseAdmin();
  const { data: session } = await db.from('player_sessions').select('player_id,expires_at').eq('token_hash', tokenHash(token)).maybeSingle();
  if (!session || new Date(session.expires_at).getTime() <= Date.now()) return null;
  const { data: player } = await db.from('players').select('id,player_id,display_name,gold,created_at').eq('id', session.player_id).maybeSingle();
  return player || null;
}

export async function GET(request: NextRequest) {
  try {
    const player = await getPlayer(request.cookies.get(COOKIE)?.value || '');
    return NextResponse.json({ success: true, player });
  } catch (error) {
    return NextResponse.json({ success: false, message: error instanceof Error ? error.message : 'Không tải được phiên.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const db = supabaseAdmin();

    if (body.action === 'logout') {
      const token = request.cookies.get(COOKIE)?.value || '';
      if (token) await db.from('player_sessions').delete().eq('token_hash', tokenHash(token));
      const out = NextResponse.json({ success: true });
      out.cookies.set(COOKIE, '', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 0 });
      return out;
    }

    const id = String(body.id || '').trim();
    const password = String(body.password || '');
    if (!/^[A-Za-z0-9_]{3,20}$/.test(id)) return NextResponse.json({ success: false, message: 'ID chỉ gồm chữ, số, gạch dưới (3-20 ký tự).' }, { status: 400 });
    if (password.length < 4) return NextResponse.json({ success: false, message: 'Mật khẩu tối thiểu 4 ký tự.' }, { status: 400 });

    let player: { id: string; player_id: string; display_name: string; gold: number; created_at: string };
    if (body.action === 'register') {
      const salt = randomBytes(16).toString('hex');
      const displayName = String(body.name || id).trim().slice(0, 24) || id;
      const { data, error } = await db.from('players').insert({ player_id: id, display_name: displayName, password_salt: salt, password_hash: passwordHash(password, salt), gold: 300 }).select('id,player_id,display_name,gold,created_at').single();
      if (error) return NextResponse.json({ success: false, message: error.code === '23505' ? 'ID đã tồn tại.' : error.message }, { status: 400 });
      player = data;
      const { error: starterError } = await db.from('player_minimon').insert(['M003', 'M001', 'M006'].map((minimon_id) => ({ player_id: player.id, minimon_id, level: 5 })));
      if (starterError) {
        await db.from('players').delete().eq('id', player.id);
        return NextResponse.json({ success: false, message: 'Không tạo được Minimon khởi đầu: ' + starterError.message }, { status: 500 });
      }
    } else if (body.action === 'login') {
      const { data, error } = await db.from('players').select('id,player_id,display_name,password_salt,password_hash,gold,created_at').eq('player_id', id).maybeSingle();
      if (error || !data || !validPassword(password, data.password_hash, data.password_salt)) return NextResponse.json({ success: false, message: 'Sai ID hoặc mật khẩu.' }, { status: 401 });
      player = { id: data.id, player_id: data.player_id, display_name: data.display_name, gold: data.gold, created_at: data.created_at };
    } else {
      return NextResponse.json({ success: false, message: 'Thao tác không hợp lệ.' }, { status: 400 });
    }

    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString();
    const { error: sessionError } = await db.from('player_sessions').insert({ token_hash: tokenHash(token), player_id: player.id, expires_at: expiresAt });
    if (sessionError) return NextResponse.json({ success: false, message: sessionError.message }, { status: 500 });

    const out = NextResponse.json({ success: true, token, player });
    out.cookies.set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: SESSION_DAYS * 86400 });
    return out;
  } catch (error) {
    return NextResponse.json({ success: false, message: error instanceof Error ? error.message : 'Lỗi máy chủ.' }, { status: 500 });
  }
}
