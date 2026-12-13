import { NextRequest, NextResponse } from 'next/server';
import { wcPost, WooError } from '../../../../../lib/server/woocommerce';
import { setSession } from '../../../../../lib/server/session';
import { loginWithWordPress, usernameFromEmail } from '../../../../../lib/server/auth';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const email = String(b.email ?? '').trim().slice(0, 120);
  const typed = String(b.username ?? '').trim().slice(0, 60);
  const password = String(b.password ?? '');
  const first_name = String(b.first_name ?? '').trim().slice(0, 60);
  const last_name = String(b.last_name ?? '').trim().slice(0, 60);

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'Please enter a valid email' }, { status: 400 });
  }
  const username = typed || usernameFromEmail(email);
  if (!/^[A-Za-z0-9_.@-]{3,60}$/.test(username)) {
    return NextResponse.json({ error: 'Username can use letters, numbers, . _ - @ (3+ characters)' }, { status: 400 });
  }
  if (password.length < 8 || password.length > 200) {
    return NextResponse.json({ error: 'Password must be at least 8 characters' }, { status: 400 });
  }

  try {
    // Only these fields are sent: role and other account settings stay WooCommerce defaults.
    await wcPost('/customers', { email, username, password, first_name, last_name });
  } catch (err) {
    let msg = err instanceof WooError && err.status === 400 ? err.message : 'Registration failed';
    if (/email/i.test(msg) && /registered|exists/i.test(msg)) {
      msg = 'An account with this email already exists. Please log in or reset your password.';
    }
    return NextResponse.json({ error: msg.replace(/<[^>]+>/g, '') }, { status: 400 });
  }

  const r = await loginWithWordPress(username, password);
  if (!r.ok) return NextResponse.json({ error: 'Account created, please log in' }, { status: 200 });
  const res = NextResponse.json({ user: r.user });
  setSession(res, r.user);
  return res;
}
