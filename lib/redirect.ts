// Where to go after login/register. Only same-site paths are allowed, so a link
// like /login?redirect=https://evil.com can't send people off the site.
export function nextPath(fallback = '/dashboard'): string {
  if (typeof window === 'undefined') return fallback;
  const r = new URLSearchParams(window.location.search).get('redirect') || '';
  return r.startsWith('/') && !r.startsWith('//') && !r.startsWith('/\\') ? r : fallback;
}

export function withRedirect(path: string): string {
  if (typeof window === 'undefined') return path;
  const r = new URLSearchParams(window.location.search).get('redirect');
  return r ? `${path}?redirect=${encodeURIComponent(r)}` : path;
}
