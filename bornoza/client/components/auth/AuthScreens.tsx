import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  User,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { LearningLevel } from "../../types/api";
import { StatusBanner } from "../common/UiPrimitives";

type AuthView = "login" | "register" | "forgot";

function GoogleIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

function getPasswordStrength(pw: string): {
  score: number;
  label: string;
  color: string;
} {
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw)) score++;
  if (/[a-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;

  if (score <= 1) return { score, label: "Weak", color: "bg-rose-500" };
  if (score === 2) return { score, label: "Fair", color: "bg-amber-500" };
  if (score === 3) return { score, label: "Good", color: "bg-yellow-500" };
  if (score === 4) return { score, label: "Strong", color: "bg-emerald-500" };
  return { score: 5, label: "Very Strong", color: "bg-[#0E6B3B]" };
}

export function AuthFormCard({ initialView = "login" }: { initialView?: AuthView }) {
  const { signInEmail, registerEmail, signInWithGoogle, sendResetEmail } = useAuth();
  const [view, setView] = useState<AuthView>(initialView);

  // Login states
  const [email, setEmail] = useState(() => localStorage.getItem("english_ai_last_email") || "");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);

  // Register extra states
  const [name, setName] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [learningLevel, setLearningLevel] = useState<LearningLevel>("Beginner");
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState<number>(20);

  // Feedback
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const pwStrength = useMemo(() => getPasswordStrength(password), [password]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!email.trim() || !password) {
      setError("Please enter both email and password.");
      return;
    }
    setLoading(true);
    try {
      await signInEmail(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!name.trim()) {
      setError("Please enter your full name.");
      return;
    }
    if (!email.trim() || !email.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      await registerEmail({
        name,
        email,
        password,
        learningLevel,
        dailyGoalMinutes,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google Sign-In failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!email.trim()) {
      setError("Enter your email address first.");
      return;
    }
    setLoading(true);
    try {
      await sendResetEmail(email);
      setInfo("Password reset link sent! Check your email inbox.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send reset email.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
          {view === "login" && (
            <div>
              <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                Welcome back to Bornoza
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Sign in to continue your English learning streak.
              </p>

              <div className="mt-6 space-y-3">
                {error && <StatusBanner tone="error" message={error} onDismiss={() => setError(null)} />}
                {info && <StatusBanner tone="success" message={info} onDismiss={() => setInfo(null)} />}
              </div>

              <button
                type="button"
                onClick={handleGoogle}
                disabled={loading}
                className="mt-5 flex w-full items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white py-3.5 text-sm font-semibold text-slate-800 shadow-xs transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800"
              >
                <GoogleIcon />
                Continue with Google
              </button>

              <div className="my-6 flex items-center gap-3">
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  or with email
                </span>
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              </div>

              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-4 text-sm outline-none transition focus:border-[#0E6B3B] focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setView("forgot");
                      }}
                      className="text-xs font-semibold text-[#0E6B3B] hover:underline dark:text-emerald-400"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type={showPw ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-11 text-sm outline-none transition focus:border-[#0E6B3B] focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      aria-label="Toggle password visibility"
                    >
                      {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="mt-2 w-full rounded-2xl bg-[#0E6B3B] py-3.5 text-sm font-bold text-white shadow-lg shadow-emerald-900/15 transition hover:bg-[#0B552F] disabled:opacity-60"
                >
                  {loading ? "Signing in..." : "Sign In"}
                </button>
              </form>

              <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">
                New to Bornoza?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setInfo(null);
                    setView("register");
                  }}
                  className="font-bold text-[#0E6B3B] hover:underline dark:text-emerald-400"
                >
                  Create an account
                </button>
              </p>
            </div>
          )}

          {view === "register" && (
            <div>
              <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                Create Learner Account
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Set your learning level and daily goal to personalize your plan.
              </p>

              <div className="mt-4 space-y-2">
                {error && <StatusBanner tone="error" message={error} onDismiss={() => setError(null)} />}
              </div>

              <form onSubmit={handleRegister} className="mt-5 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                      Full Name
                    </label>
                    <div className="relative">
                      <User className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Your full name"
                        className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-[#0E6B3B] focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-[#0E6B3B] focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                      Password
                    </label>
                    <input
                      type={showPw ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min 8 characters"
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-[#0E6B3B] focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    {password.length > 0 && (
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="flex flex-1 gap-1">
                          {[1, 2, 3, 4, 5].map((i) => (
                            <div
                              key={i}
                              className={`h-1.5 flex-1 rounded-full ${
                                i <= pwStrength.score
                                  ? pwStrength.color
                                  : "bg-slate-200 dark:bg-slate-700"
                              }`}
                            />
                          ))}
                        </div>
                        <span className="text-[11px] font-semibold text-slate-500">
                          {pwStrength.label}
                        </span>
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                      Confirm Password
                    </label>
                    <input
                      type={showPw ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-[#0E6B3B] focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                    Current English Level
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(["Beginner", "Intermediate", "Advanced"] as LearningLevel[]).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setLearningLevel(lvl)}
                        className={`rounded-xl border py-2 text-xs font-bold transition ${
                          learningLevel === lvl
                            ? "border-[#0E6B3B] bg-[#E6F4EC] text-[#0E6B3B] dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                    Daily Study Goal
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {[10, 20, 30, 45].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setDailyGoalMinutes(mins)}
                        className={`rounded-xl border py-2 text-xs font-bold transition ${
                          dailyGoalMinutes === mins
                            ? "border-[#0E6B3B] bg-[#E6F4EC] text-[#0E6B3B] dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                        }`}
                      >
                        {mins}m / day
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-2xl bg-[#0E6B3B] py-3.5 text-sm font-bold text-white shadow-lg transition hover:bg-[#0B552F] disabled:opacity-60"
                >
                  {loading ? "Creating account..." : "Create Account & Verify Email"}
                </button>
              </form>

              <p className="mt-5 text-center text-sm text-slate-600 dark:text-slate-400">
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setView("login");
                  }}
                  className="font-bold text-[#0E6B3B] hover:underline dark:text-emerald-400"
                >
                  Sign In
                </button>
              </p>
            </div>
          )}

          {view === "forgot" && (
            <div>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setInfo(null);
                  setView("login");
                }}
                className="mb-4 inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
              </button>
              <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                Reset Password
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Enter your registered email and we will send a password reset link.
              </p>

              <div className="mt-4 space-y-2">
                {error && <StatusBanner tone="error" message={error} onDismiss={() => setError(null)} />}
                {info && <StatusBanner tone="success" message={info} onDismiss={() => setInfo(null)} />}
              </div>

              <form onSubmit={handleForgot} className="mt-5 space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-[#0E6B3B] focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-2xl bg-[#0E6B3B] py-3.5 text-sm font-bold text-white transition hover:bg-[#0B552F] disabled:opacity-60"
                >
                  {loading ? "Sending..." : "Send Reset Link"}
                </button>
              </form>
            </div>
          )}
    </div>
  );
}

export function AuthPortal({ initialView = "login" }: { initialView?: AuthView }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAF9] px-4 py-10 dark:bg-[#0B1120]">
      <div className="w-full max-w-5xl overflow-hidden rounded-[32px] border border-slate-200 bg-white shadow-2xl shadow-emerald-950/5 dark:border-slate-800 dark:bg-[#131C31] lg:grid lg:grid-cols-12">
        {/* Left Scholarly Emerald Showcase Panel */}
        <div className="relative flex flex-col justify-between bg-gradient-to-br from-[#064E3B] via-[#0E6B3B] to-[#15803D] p-8 text-white lg:col-span-5 lg:p-10">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-bold tracking-wide backdrop-blur-xs">
              <Sparkles className="h-3.5 w-3.5 text-emerald-200" />
              60-DAY GUIDED MASTERY
            </div>
            <h1 className="mt-6 font-display text-3xl font-extrabold leading-tight tracking-tight">
              Bornoza English Learning Platform
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-emerald-100/90">
              Speak, read, and master English with structured sentence patterns, Bangla-guided AI coaching, spaced-repetition vocabulary, and live student practice rooms.
            </p>
          </div>

          <div className="mt-8 space-y-3">
            {[
              "Spoken English Sentence Patterns with Bangla notes",
              "AI Speaking Partner with instant grammar correction",
              "SM-2 Spaced Repetition Vocabulary & Quizzes",
              "Interactive Reading Practice & Structured Courses",
              "Live Student Chat Rooms & HD Video Practice Calls",
            ].map((item) => (
              <div key={item} className="flex items-start gap-2.5 text-xs text-emerald-50">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="p-7 sm:p-10 lg:col-span-7">
          <AuthFormCard initialView={initialView} />
        </div>
      </div>
    </div>
  );
}

export function EmailVerificationScreen() {
  const { firebaseUser, resendVerification, checkVerification, logout } = useAuth();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const onCheck = async () => {
    setBusy(true);
    setMsg(null);
    const verified = await checkVerification();
    if (!verified) {
      setMsg("Your email is not verified yet. Please click the link sent to your inbox.");
    }
    setBusy(false);
  };

  const onResend = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await resendVerification();
      setMsg("Verification email sent again! Check your inbox and spam folder.");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Could not resend verification email.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAF9] px-4 dark:bg-[#0B1120]">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xl dark:border-slate-800 dark:bg-[#131C31]">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-[#0E6B3B] dark:bg-emerald-950 dark:text-emerald-300">
          <Mail className="h-8 w-8" />
        </div>
        <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
          Verify Your Email
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          We sent a verification link to{" "}
          <span className="font-semibold text-slate-900 dark:text-white">
            {firebaseUser?.email}
          </span>
          . Open the link, then tap below.
        </p>

        {msg && (
          <div className="mt-4">
            <StatusBanner tone="info" message={msg} />
          </div>
        )}

        <div className="mt-6 space-y-3">
          <button
            type="button"
            disabled={busy}
            onClick={onCheck}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0E6B3B] py-3.5 text-sm font-bold text-white transition hover:bg-[#0B552F] disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} />
            I Have Verified My Email
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onResend}
            className="w-full rounded-2xl border border-slate-200 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Resend Verification Email
          </button>
          <button
            type="button"
            onClick={logout}
            className="w-full py-2 text-xs font-semibold text-slate-500 hover:underline"
          >
            Sign Out & Use Another Account
          </button>
        </div>
      </div>
    </div>
  );
}

export function DeactivatedAccountScreen() {
  const { logout } = useAuth();
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAF9] px-4 dark:bg-[#0B1120]">
      <div className="w-full max-w-md rounded-3xl border border-rose-200 bg-white p-8 text-center shadow-xl dark:border-rose-900/50 dark:bg-[#131C31]">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
          <ShieldAlert className="h-8 w-8" />
        </div>
        <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
          Account Restricted
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Your learner account is currently deactivated or suspended. Please contact support if you believe this is a mistake.
        </p>
        <button
          type="button"
          onClick={logout}
          className="mt-6 w-full rounded-2xl bg-slate-900 py-3 text-sm font-bold text-white dark:bg-slate-700"
        >
          Sign Out
        </button>
      </div>
    </div>
  );
}
