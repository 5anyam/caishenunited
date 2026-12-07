import { NextRequest, NextResponse } from 'next/server';
import { callAccountPlugin } from '../../../../../lib/server/auth';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const login = String(b.login ?? '').slice(0, 120);
  const key = String(b.key ?? '').slice(0, 100);
  const password = String(b.password ?? '');
  if (!login || !key) {
    return NextResponse.json({ error: 'This reset link is invalid. Please request a new one.' }, { status: 400 });
  }
  if (password.length < 8 || password.length > 200) {
    return NextResponse.json({ error: 'Password must be at least 8 characters' }, { status: 400 });
  }
  try {
    const r = await callAccountPlugin('/password/reset', { login, key, password });
    if (r.ok) return NextResponse.json({ ok: true });
    if (r.status === 400) {
      return NextResponse.json({ error: r.message || 'This reset link is invalid. Please request a new one.' }, { status: 400 });
    }
    console.error('[reset-password] plugin error', r.status, r.message);
    return NextResponse.json({ error: 'Could not reset password, please try again later' }, { status: 502 });
  } catch (err) {
    console.error('[reset-password] failed', err);
    return NextResponse.json({ error: 'Could not reset password, please try again later' }, { status: 502 });
  }
}
