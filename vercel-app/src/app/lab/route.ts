import { createHmac, createSign, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
// @ts-ignore file sinh ra khi build
import { INDEX, RUNTIME, FNS, server } from '@/lib/lab.generated.js';

export const runtime = 'nodejs';
export const maxDuration = 60;
const COOKIE = 'lab_admin';
const SHEET = process.env.GAME_SPREADSHEET_ID || '1Ql9KiPPXTg1Fq5542O3d7vOiSieX_od49AWSRY99mr0';
const key = () => process.env.GOOGLE_SHEETS_PRIVATE_KEY?.replace(/\\n/g, '\n') || '';
const sign = (v: string) => createHmac('sha256', key() + process.env.LAB_ADMIN_PASSWORD).update(v).digest('hex');
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
function authed(req: NextRequest) {
  if (!process.env.LAB_ADMIN_PASSWORD) return false;
  const [exp = '', mac = ''] = (req.cookies.get(COOKIE)?.value || '').split('.');
  return Number(exp) > Date.now() && same(mac, sign(exp));
}
const html = (body: string) => new NextResponse(body, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
const LOGIN = (msg = '') => html(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><form method="post" style="max-width:300px;margin:20vh auto;display:grid;gap:10px;font-family:system-ui"><h2>Minimon Lab</h2><input name="id" placeholder="ID" required><input name="password" type="password" placeholder="Mật khẩu" required><button>Đăng nhập</button><p>${msg}</p></form>`);

export async function GET(req: NextRequest) {
  if (!authed(req)) return LOGIN();
  if (!req.nextUrl.searchParams.has('runtime')) return html(INDEX);
  const params = JSON.stringify(Object.fromEntries(req.nextUrl.searchParams)).replace(/</g, '\\u003c');
  return html(RUNTIME.split('__PARAMS__').join(params));
}

let token = { v: '', exp: 0 };
async function api(path: string, body?: unknown) {
  if (token.exp < Date.now()) {
    const now = Math.floor(Date.now() / 1000), b = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const claim = b({ alg: 'RS256', typ: 'JWT' }) + '.' + b({ iss: process.env.GOOGLE_SHEETS_CLIENT_EMAIL, scope: 'https://www.googleapis.com/auth/spreadsheets', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 });
    const r = await (await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: claim + '.' + createSign('RSA-SHA256').update(claim).sign(key()).toString('base64url') }) })).json();
    if (!r.access_token) throw new Error('Google từ chối: ' + (r.error_description || r.error));
    token = { v: r.access_token, exp: Date.now() + 3300_000 };
  }
  const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${SHEET}${path}`, { method: body ? 'POST' : 'GET', cache: 'no-store', headers: { Authorization: 'Bearer ' + token.v, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json();
  if (!res.ok) throw new Error('Sheets: ' + json.error?.message);
  return json;
}
let book: { at: number; data: Record<string, any[][]> } | null = null;
async function load(fresh: boolean) {
  if (!fresh && book && Date.now() - book.at < 60_000) return book.data;
  const names: string[] = (await api('?fields=sheets.properties.title')).sheets.map((s: any) => s.properties.title);
  const q = names.map((n) => 'ranges=' + encodeURIComponent(`'${n.replace(/'/g, "''")}'`)).join('&');
  const got = (await api('/values:batchGet?valueRenderOption=UNFORMATTED_VALUE&' + q)).valueRanges;
  const data = Object.fromEntries(names.map((n, i) => {
    const rows: any[][] = got[i].values || [], w = Math.max(0, ...rows.map((r) => r.length));
    return [n, rows.map((r) => Array.from({ length: w }, (_, c) => r[c] ?? ''))];
  }));
  book = { at: Date.now(), data };
  return data;
}

const cache = new Map<string, string>();
const images = new Map<string, { type: string; buf: Buffer } | null>();
async function call(fn: string, args: any[], origin: string) {
  const writing = fn === 'saveDuelLog';
  const data = await load(writing || (fn === 'getData' && !!args[0]));
  const clears: string[] = [], writes: { range: string; values: any[][] }[] = [], need: string[] = [], creates: string[] = [];
  const sheet = (name: string) => data[name] && {
    getLastRow: () => data[name].length,
    getMaxRows: () => 1e6,
    insertRowsAfter() {},
    getDataRange: () => ({ getValues: () => data[name].map((r) => [...r]) }),
    clearContents: () => clears.push(`'${name.replace(/'/g, "''")}'!A:Z`),
    getRange: (row: number, col: number) => ({ setValues: (values: any[][]) => writes.push({ range: `'${name}'!${String.fromCharCode(64 + col)}${row}`, values }) }),
  };
  const grab = (url: string) => {
    const hit = images.get(url);
    if (hit === undefined) need.push(url);
    if (!hit) throw new Error('Chưa tải được ảnh');
    return { getContentType: () => hit.type, getBytes: () => hit.buf };
  };
  const run = () => (server as any)(
    { openById: () => ({ getSheetByName: (n: string) => sheet(n) || null, insertSheet: (n: string) => { if (!data[n]) { data[n] = []; creates.push(n); } return sheet(n); } }) },
    { getScriptCache: () => ({ get: (k: string) => (fn === 'getData' ? null : cache.get(k) ?? null), put: (k: string, v: string) => cache.set(k, v), putAll() {} }) },
    { fetch: (u: string) => { const blob = grab(u); return { getResponseCode: () => 200, getBlob: () => blob }; } },
    { getFileById: (id: string) => ({ getBlob: () => grab('https://lh3.googleusercontent.com/d/' + id) }) },
    { base64Encode: (b: Buffer) => b.toString('base64'), base64EncodeWebSafe: (s: string) => Buffer.from(s).toString('base64url') },
    { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    { getService: () => ({ getUrl: () => origin + '/lab' }) },
    console, {},
  )[fn](...args);
  let result = run();
  for (let i = 0; i < 3 && need.length && result?.ok === false; i++) {
    await Promise.all(need.splice(0).map(async (u) => {
      const r = await fetch(u).catch(() => null);
      images.set(u, r?.ok ? { type: r.headers.get('content-type') || 'image/png', buf: Buffer.from(await r.arrayBuffer()) } : null);
    }));
    result = run();
  }
  if (creates.length) await api(':batchUpdate', { requests: creates.map((title) => ({ addSheet: { properties: { title } } })) });
  if (clears.length) await api('/values:batchClear', { ranges: clears });
  if (writes.length) await api('/values:batchUpdate', { valueInputOption: 'RAW', data: writes });
  if (writing) book = null;
  return result;
}

let queue: Promise<unknown> = Promise.resolve();
export async function POST(req: NextRequest) {
  const url = new URL('/lab', req.url);
  if (!req.headers.get('content-type')?.includes('application/json')) {
    const form = await req.formData(), pass = process.env.LAB_ADMIN_PASSWORD;
    if (!pass) return LOGIN('Chưa đặt LAB_ADMIN_PASSWORD trên Vercel.');
    if (form.get('id') !== 'admin' || !same(sign(String(form.get('password'))), sign(pass))) return LOGIN('Sai ID hoặc mật khẩu.');
    const exp = String(Date.now() + 7 * 86400_000), out = NextResponse.redirect(url, 303);
    out.cookies.set(COOKIE, exp + '.' + sign(exp), { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/lab', maxAge: 7 * 86400 });
    return out;
  }
  if (!authed(req)) return NextResponse.json({ error: 'Hết phiên, hãy đăng nhập lại.' }, { status: 401 });
  try {
    const { fn, args = [] } = await req.json();
    if (!FNS.includes(fn)) return NextResponse.json({ error: 'Chưa hỗ trợ: ' + fn }, { status: 400 });
    const task = () => call(fn, args, url.origin);
    const result = fn === 'saveDuelLog' ? await (queue = queue.then(task, task)) : await task();
    return NextResponse.json({ result });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Lỗi máy chủ' }, { status: 500 });
  }
}