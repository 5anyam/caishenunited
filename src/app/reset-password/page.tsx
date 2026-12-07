'use client';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Lock, ArrowRight, CheckCircle, Eye, EyeOff } from 'lucide-react';

function ResetPasswordForm() {
  const params = useSearchParams();
  const key = params.get('key') ?? '';
  const login = params.get('login') ?? '';

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) return setError('Password must be at least 8 characters');
    if (password !== confirm) return setError('Passwords do not match');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, login, password }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not reset password');
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset password');
    } finally {
      setLoading(false);
    }
  };

  if (!key || !login) {
    return (
      <div className="text-center space-y-4">
        <p className="text-[#2d2416]">This reset link is invalid or incomplete.</p>
        <Link href="/forgot-password" className="text-[#9e734d] font-semibold hover:underline">
          Request a new link
        </Link>
      </div>
    );
  }

  if (done) {
    return (
      <div className="text-center space-y-4">
        <CheckCircle className="w-12 h-12 text-[#9e734d] mx-auto" />
        <p className="text-[#2d2416]">Your password has been changed.</p>
        <Link
          href="/login"
          className="inline-flex items-center gap-2 bg-gradient-to-r from-[#9e734d] to-[#b8834f] text-white px-6 py-3 rounded-lg font-semibold"
        >
          Login now <ArrowRight className="w-5 h-5" />
        </Link>
      </div>
    );
  }

  const inputClass =
    'w-full pl-10 pr-10 py-3 border border-[#9e734d]/30 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#9e734d]/50';

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm">
          {error}{' '}
          {/expired|invalid|already used/i.test(error) && (
            <Link href="/forgot-password" className="font-semibold underline">
              Request a new link
            </Link>
          )}
        </div>
      )}
      <div>
        <label className="block text-sm font-medium text-[#2d2416] mb-2">New Password</label>
        <div className="relative">
          <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type={show ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
            placeholder="At least 8 characters"
            autoComplete="new-password"
            required
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
            aria-label={show ? 'Hide password' : 'Show password'}
          >
            {show ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
          </button>
        </div>
      </div>
      <div>
        <label className="block text-sm font-medium text-[#2d2416] mb-2">Confirm New Password</label>
        <div className="relative">
          <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type={show ? 'text' : 'password'}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            className={inputClass}
            placeholder="Type it again"
            autoComplete="new-password"
            required
          />
        </div>
      </div>
      <button
        type="submit"
        disabled={loading}
        className="w-full bg-gradient-to-r from-[#9e734d] to-[#b8834f] text-white py-3 rounded-lg font-semibold hover:shadow-lg transition-all disabled:opacity-50 flex items-center justify-center gap-2"
      >
        {loading ? 'Saving...' : 'Set New Password'}
        <ArrowRight className="w-5 h-5" />
      </button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="min-h-screen bg-white flex items-center justify-center px-4 py-12">
      <div className="max-w-md w-full">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-light text-[#2d2416] mb-2">Set New Password</h1>
          <p className="text-gray-600">Choose a new password for your account</p>
        </div>
        <div className="bg-[#fdf6e9] border border-[#9e734d]/20 rounded-2xl p-8 shadow-lg">
          <Suspense fallback={<p className="text-center text-gray-600">Loading...</p>}>
            <ResetPasswordForm />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
