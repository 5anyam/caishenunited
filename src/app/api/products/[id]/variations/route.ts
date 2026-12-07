import { NextRequest, NextResponse } from 'next/server';
import { getVariations } from '../../../../../../lib/server/woocommerce';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: 'Invalid product id' }, { status: 400 });
  }
  try {
    return NextResponse.json(await getVariations(id), {
      headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' },
    });
  } catch {
    return NextResponse.json([], { status: 200 });
  }
}
