import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { login, isAccessGranted } from "../services/authService";
import { useStudyStore } from "../store/studyStore";
import { ThemeToggle } from "../components/ui/ThemeToggle";
import { BookOpen, Lock, ArrowRight, User, Timer, RefreshCw, BarChart3 } from "lucide-react";
import { dailyQuote } from "../utils/motivation";

const QUOTE = dailyQuote();

const HIGHLIGHTS = [
  { icon: BookOpen, label: "Structured syllabus" },
  { icon: Timer, label: "Timed mock tests" },
  { icon: RefreshCw, label: "Revision tracking" },
];

export default function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const { setUser, loadSyllabus, loadStudentData, subscribeToStudentData } = useStudyStore();
  const navigate = useNavigate();

  useEffect(() => {
    if (isAccessGranted()) {
      navigate("/dashboard", { replace: true });
    }
  }, [navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!username.trim() || !password) {
      setError("Please enter both username and password.");
      return;
    }

    setLoading(true);
    const result = await login(username, password);

    if (!result.ok) {
      setLoading(false);
      setError(result.error);
      return;
    }

    setUser(result.profile);
    await loadSyllabus();
    await loadStudentData(result.profile.uid);
    subscribeToStudentData(result.profile.uid);

    setLoading(false);
    navigate("/dashboard", { replace: true });
  };

  return (
    <div className="aurora relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-surface-bg p-4">
      <div className="animate-float pointer-events-none absolute -left-24 top-10 h-64 w-64 rounded-full bg-pink-200/30 blur-3xl" />
      <div className="animate-float pointer-events-none absolute -right-20 bottom-0 h-72 w-72 rounded-full bg-violet-300/20 blur-3xl" />

      <div className="absolute right-4 top-4 z-10">
        <ThemeToggle className="w-auto border border-zinc-200 bg-white/80 backdrop-blur" />
      </div>

      <div className="stagger relative z-10 w-full max-w-sm space-y-6">
        {/* Minimal header */}
        <div className="space-y-2 text-center">
          <div className="mb-1 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-pink-500 to-emerald-500 text-white shadow-lg shadow-indigo-500/25">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-zinc-900">
            UPPSC RO / ARO
          </h1>
          <p className="text-xs text-zinc-400">
            Study &amp; Progress Tracker
          </p>
          <p className="font-quote px-2 pt-1 text-sm italic leading-relaxed text-stone-500">
            “{QUOTE.text}”
          </p>
        </div>

        {/* Login Form */}
        <div className="space-y-5 rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-xl shadow-indigo-900/5">
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="username" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-600">
                Username
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  id="username"
                  type="text"
                  value={username}
                  onChange={e => {
                    setUsername(e.target.value);
                    if (error) setError("");
                  }}
                  autoFocus
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="Enter your username"
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50/50 py-2.5 pl-10 pr-3.5 text-sm text-zinc-800 transition-all focus:border-pink-400 focus:outline-none focus:ring-2 focus:ring-pink-100"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-600">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  id="password"
                  type="password"
                  value={password}
                  onChange={e => {
                    setPassword(e.target.value);
                    if (error) setError("");
                  }}
                  autoComplete="current-password"
                  placeholder="••••••••••"
                  className={"w-full rounded-xl border py-2.5 pl-10 pr-3.5 text-sm transition-all focus:outline-none " +
                    (error
                      ? "border-red-400 bg-red-50/30 text-red-700 focus:ring-2 focus:ring-red-200"
                      : "border-zinc-200 bg-zinc-50/50 focus:border-pink-400 focus:ring-2 focus:ring-pink-100")}
                />
              </div>
              {error && (
                <p className="mt-2 text-xs font-medium text-red-500">
                  {error}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-pink-500 to-emerald-500 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:from-pink-600 hover:to-violet-600 hover:shadow-md active:scale-[0.99] disabled:opacity-50"
            >
              <span>{loading ? "Signing in..." : "Sign in"}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <p className="text-center text-[11px] leading-relaxed text-zinc-400">
            Each account has its own private syllabus progress, notes and mock history.
          </p>
        </div>

        {/* Feature highlights */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {HIGHLIGHTS.map(item => {
            const Icon = item.icon;
            return (
              <span
                key={item.label}
                className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200/80 bg-white/70 px-2.5 py-1 text-[10px] font-medium text-zinc-500 backdrop-blur"
              >
                <Icon className="h-3 w-3 text-pink-500" />
                {item.label}
              </span>
            );
          })}
        </div>

        <p className="flex items-center justify-center gap-1.5 text-center text-[10px] text-zinc-400">
          <BarChart3 className="h-3 w-3" />
          Your progress syncs automatically across devices.
        </p>
      </div>
    </div>
  );
}
