import { NextResponse } from 'next/server';
import { loadGameCatalog } from '@/lib/google-sheets';

export const revalidate = 300;

export async function GET() {
  try {
    const catalog = await loadGameCatalog();
    return NextResponse.json({ success: true, catalog }, { headers: { 'Cache-Control': 's-maxage=300, stale-while-revalidate=3600' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Không kết nối được Google Sheets.';
    return NextResponse.json({ success: false, message }, { status: 503 });
  }
}
