// Logs in through the WordPress login plugin on the server and sets an
// httpOnly session cookie that the account API trusts.
import { NextRequest, NextResponse } from 'next/server';
import { setSession } from '../../../../../lib/server/session';
import { loginWithWordPress, usernameFor } from '../../../../../lib/server/auth';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as { username?: unknown; password?: unknown };
  const username = String(body.username ?? '').trim().slice(0, 120);
  const password = String(body.password ?? '').slice(0, 200);
  if (!username || !password) {
    return NextResponse.json({ error: 'Please enter username and password' }, { status: 400 });
  }
  const r = await loginWithWordPress(await usernameFor(username), password);
  if (!r.ok) return NextResponse.json({ error: r.message }, { status: 401 });
  const res = NextResponse.json({ user: r.user });
  setSession(res, r.user);
  return res;
}
