import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { resetPassword, signIn } from '../services/authService';
import { useStudyStore } from '../store/studyStore';
import { Lock, ArrowRight, Mail } from 'lucide-react';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [resetting, setResetting] = useState(false);

  const { user } = useStudyStore();
  const navigate = useNavigate();

  useEffect(() => {
    if (user) {
      navigate('/dashboard', { replace: true });
    }
  }, [user, navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');

    if (!email.trim() || !password) {
      setError('Please enter both email and password.');
      return;
    }

    setLoading(true);
    const result = await signIn(email, password);
    setLoading(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }

    navigate('/dashboard', { replace: true });
  };

  const handleForgotPassword = async () => {
    setError('');
    setNotice('');

    if (!email.trim()) {
      setError('Enter your email address first, then choose “Forgot password”.');
      return;
    }

    setResetting(true);
    const result = await resetPassword(email);
    setResetting(false);

    if (!result.ok) {
      setError(result.error);
      return;
    }

    setNotice('If an account exists for that email, a password-reset link has been sent.');
  };

  return (
    <div className="min-h-screen bg-[#faf8f9] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-pink-50 border border-pink-100 shadow-xs mb-1">
            <Lock className="w-5 h-5 text-pink-500" />
          </div>
          <h1 className="text-xl font-bold text-zinc-900 tracking-tight">
            UPPSC RO / ARO
          </h1>
          <p className="text-xs text-zinc-500">
            Study & Progress Tracker
          </p>
        </div>

        <div className="bg-white rounded-2xl shadow-xs border border-zinc-200/80 p-6 space-y-5">
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="email" className="block text-xs font-semibold text-zinc-600 mb-1.5 uppercase tracking-wider">
                Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={e => {
                    setEmail(e.target.value);
                    if (error) setError('');
                    if (notice) setNotice('');
                  }}
                  autoFocus
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="you@example.com"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-zinc-200 bg-zinc-50/50 text-sm text-zinc-800 focus:outline-none focus:border-pink-400 focus:ring-2 focus:ring-pink-100 transition-all"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="password" className="block text-xs font-semibold text-zinc-600 uppercase tracking-wider">
                  Password
                </label>
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  disabled={resetting}
                  className="text-[11px] font-medium text-pink-600 hover:text-pink-700 disabled:opacity-50"
                >
                  {resetting ? 'Sending…' : 'Forgot password?'}
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="password"
                  type="password"
                  value={password}
                  onChange={e => {
                    setPassword(e.target.value);
                    if (error) setError('');
                    if (notice) setNotice('');
                  }}
                  autoComplete="current-password"
                  placeholder="••••••••••"
                  className={"w-full pl-10 pr-3.5 py-2.5 rounded-xl border text-sm focus:outline-none transition-all " +
                    (error
                      ? "border-red-400 bg-red-50/30 text-red-700 focus:ring-2 focus:ring-red-200"
                      : "border-zinc-200 bg-zinc-50/50 focus:border-pink-400 focus:ring-2 focus:ring-pink-100")}
                />
              </div>
            </div>

            {error && (
              <p className="text-xs text-red-600 font-medium" role="alert">
                {error}
              </p>
            )}

            {notice && (
              <p className="text-xs text-emerald-700 font-medium" role="status">
                {notice}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-pink-500 hover:bg-pink-600 active:scale-[0.99] text-white rounded-xl text-sm font-semibold transition-all shadow-xs flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <span>{loading ? 'Signing in...' : 'Sign in'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="text-[11px] text-zinc-500 text-center leading-relaxed">
            Each account has its own private syllabus progress, notes and mock history.
          </p>
        </div>
      </div>
    </div>
  );
}
