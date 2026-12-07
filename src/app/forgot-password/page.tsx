'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Mail, ArrowRight, CheckCircle } from 'lucide-react';

export default function ForgotPasswordPage() {
  const [login, setLogin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      if (!res.ok) throw new Error(data.error || 'Something went wrong, please try again');
      setSent(data.message || 'Check your email for a reset link.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong, please try again');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-white flex items-center justify-center px-4 py-12">
      <div className="max-w-md w-full">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-light text-[#2d2416] mb-2">Forgot Password</h1>
          <p className="text-gray-600">We&apos;ll email you a link to set a new password</p>
        </div>

        <div className="bg-[#fdf6e9] border border-[#9e734d]/20 rounded-2xl p-8 shadow-lg">
          {sent ? (
            <div className="text-center space-y-4">
              <CheckCircle className="w-12 h-12 text-[#9e734d] mx-auto" />
              <p className="text-[#2d2416]">{sent}</p>
              <p className="text-sm text-gray-600">
                Don&apos;t see it? Check your spam folder. The link is valid for 24 hours.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              {error && (
                <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm">{error}</div>
              )}
              <div>
                <label className="block text-sm font-medium text-[#2d2416] mb-2">Email or Username</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    type="text"
                    value={login}
                    onChange={(e) => setLogin(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 border border-[#9e734d]/30 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#9e734d]/50"
                    placeholder="Enter your email or username"
                    autoComplete="username"
                    required
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full bg-gradient-to-r from-[#9e734d] to-[#b8834f] text-white py-3 rounded-lg font-semibold hover:shadow-lg transition-all disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {loading ? 'Sending...' : 'Send Reset Link'}
                <ArrowRight className="w-5 h-5" />
              </button>
            </form>
          )}

          <div className="mt-6 text-center text-sm text-gray-600">
            Remembered it?{' '}
            <Link href="/login" className="text-[#9e734d] font-semibold hover:underline">
              Back to login
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
