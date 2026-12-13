// Server-only login against the WordPress login plugin.
import 'server-only';
import { wcGet } from './woocommerce';

// Customers can type their email instead of their username: find the account's
// username first, then log in with it.
export async function usernameFor(identifier: string): Promise<string> {
  if (!identifier.includes('@')) return identifier;
  try {
    const found = await wcGet<{ username: string; email: string }[]>('/customers', {
      email: identifier.toLowerCase(),
      role: 'all',
      per_page: 1,
    });
    return found[0]?.username || identifier;
  } catch {
    return identifier;
  }
}

// A username made from the email, e.g. rahul.k@gmail.com -> rahul.k4821.
export function usernameFromEmail(email: string): string {
  const base = email.split('@')[0].replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 40) || 'customer';
  return `${base}${Math.floor(1000 + Math.random() * 9000)}`;
}

interface PluginLogin {
  success?: boolean;
  message?: string;
  data?: { id: number; email: string; username: string; first_name?: string; last_name?: string };
}

export async function loginWithWordPress(username: string, password: string) {
  const res = await fetch('https://cms.caishenunited.com/wp-json/custom-api/v1/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
    cache: 'no-store',
  });
  const result = (await res.json().catch(() => ({}))) as PluginLogin;
  if (!res.ok || !result.success || !result.data?.id) {
    return { ok: false as const, message: result.message || 'Invalid username or password' };
  }
  const d = result.data;
  return {
    ok: true as const,
    user: {
      id: Number(d.id),
      email: d.email,
      username: d.username,
      first_name: d.first_name ?? '',
      last_name: d.last_name ?? '',
    },
  };
}

// Password reset endpoints from the "Caishen Account" WordPress plugin. Only this
// server knows CAISHEN_API_SECRET, so the endpoints can't be called directly.
export async function callAccountPlugin(
  path: '/password/forgot' | '/password/reset',
  body: Record<string, string>
): Promise<{ ok: boolean; status: number; message?: string }> {
  const secret = process.env.CAISHEN_API_SECRET;
  if (!secret) throw new Error('CAISHEN_API_SECRET is not configured');
  const res = await fetch(`https://cms.caishenunited.com/wp-json/caishen/v1${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Caishen-Secret': secret },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string };
  return { ok: res.ok && data.ok === true, status: res.status, message: data.message };
}
