import { NextResponse } from 'next/server';

export const revalidate = 300;

export async function GET() {
  const source = process.env.GAS_CATALOG_URL;
  if (!source) return NextResponse.json({ success: false, message: 'Thiếu GAS_CATALOG_URL.' }, { status: 503 });

  try {
    const url = new URL(source);
    url.searchParams.set('action', 'catalog');
    url.searchParams.set('catalogVersion', 'vercel-v2');
    const response = await fetch(url, { next: { revalidate: 300 } });
    if (!response.ok) throw new Error(`Catalog trả HTTP ${response.status}.`);
    if (!(response.headers.get('content-type') || '').includes('application/json')) {
      throw new Error('Apps Script catalog không trả JSON. Kiểm tra GAS_CATALOG_URL và deployment Apps Script.');
    }
    const data = await response.json();
    if (!data?.success) throw new Error(data?.message || 'Apps Script không trả catalog hợp lệ.');
    return NextResponse.json(data, { headers: { 'Cache-Control': 's-maxage=300, stale-while-revalidate=3600' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Không kết nối được catalog.';
    return NextResponse.json({ success: false, message }, { status: 502 });
  }
}
