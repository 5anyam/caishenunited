import { NextRequest, NextResponse } from 'next/server';
import { callAccountPlugin } from '../../../../../lib/server/auth';

export const dynamic = 'force-dynamic';

// Same answer whether or not the account exists, so emails can't be probed.
const GENERIC = {
  ok: true,
  message: 'If an account exists for this email or username, we have sent a password reset link.',
};

export async function POST(request: NextRequest) {
  const b = (await request.json().catch(() => ({}))) as { login?: unknown };
  const login = String(b.login ?? '').trim().slice(0, 120);
  if (!login) {
    return NextResponse.json({ error: 'Please enter your email or username' }, { status: 400 });
  }
  try {
    const r = await callAccountPlugin('/password/forgot', { login });
    if (!r.ok) {
      console.error('[forgot-password] plugin error', r.status, r.message);
      return NextResponse.json({ error: 'Could not send the reset email, please try again later' }, { status: 502 });
    }
    return NextResponse.json(GENERIC);
  } catch (err) {
    console.error('[forgot-password] failed', err);
    return NextResponse.json({ error: 'Could not send the reset email, please try again later' }, { status: 502 });
  }
}
