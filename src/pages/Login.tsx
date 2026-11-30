import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { login, isAccessGranted } from "../services/authService";
import { useStudyStore } from "../store/studyStore";
import { Lock, ArrowRight, User } from "lucide-react";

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
    <div className="min-h-screen bg-[#faf8f9] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-6">
        {/* Minimal header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-pink-50 border border-pink-100 shadow-xs mb-1">
            <Lock className="w-5 h-5 text-pink-500" />
          </div>
          <h1 className="text-xl font-bold text-zinc-900 tracking-tight">
            UPPSC RO / ARO
          </h1>
          <p className="text-xs text-zinc-400">
            Study & Progress Tracker
          </p>
        </div>

        {/* Login Form */}
        <div className="bg-white rounded-2xl shadow-xs border border-zinc-200/80 p-6 space-y-5">
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="username" className="block text-xs font-semibold text-zinc-600 mb-1.5 uppercase tracking-wider">
                Username
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-zinc-200 bg-zinc-50/50 text-sm text-zinc-800 focus:outline-none focus:border-pink-400 focus:ring-2 focus:ring-pink-100 transition-all"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-semibold text-zinc-600 mb-1.5 uppercase tracking-wider">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                  className={"w-full pl-10 pr-3.5 py-2.5 rounded-xl border text-sm focus:outline-none transition-all " +
                    (error
                      ? "border-red-400 bg-red-50/30 text-red-700 focus:ring-2 focus:ring-red-200"
                      : "border-zinc-200 bg-zinc-50/50 focus:border-pink-400 focus:ring-2 focus:ring-pink-100")}
                />
              </div>
              {error && (
                <p className="text-xs text-red-500 font-medium mt-2">
                  {error}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-pink-500 hover:bg-pink-600 active:scale-[0.99] text-white rounded-xl text-sm font-semibold transition-all shadow-xs flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <span>{loading ? "Signing in..." : "Sign in"}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="text-[11px] text-zinc-400 text-center leading-relaxed">
            Each account has its own private syllabus progress, notes and mock history.
          </p>
        </div>
      </div>
    </div>
  );
}
