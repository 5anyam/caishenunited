// Tells the browser whether its login is still valid on the server.
import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '../../../../../lib/server/session';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const session = getSession(request);
  if (!session) return NextResponse.json({ loggedIn: false }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
  return NextResponse.json({ loggedIn: true, email: session.email }, { headers: { 'Cache-Control': 'no-store' } });
}
