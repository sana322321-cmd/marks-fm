import React, { useState } from 'react';
import { Eye, EyeOff, Globe, Lock, Moon, ShieldCheck, Sun } from 'lucide-react';
import type { PortalInfo, ThemeMode, ThemePalette } from '../types';
import { COLLEGE_LOCATION, COLLEGE_NAME, COLLEGE_TAGLINE } from '../utils/grading';

interface LoginGateProps {
  info: PortalInfo;
  theme: ThemeMode;
  palette: ThemePalette;
  remoteUrl: string;
  error: string;
  loading: boolean;
  onToggleTheme: () => void;
  onSetPalette: (pal: ThemePalette) => void;
  onLogin: (id: string, password: string) => Promise<void>;
  onBootstrapAdmin: (password: string) => Promise<void>;
  onConnectRemote: (url: string) => Promise<void>;
  onClearRemote: () => void;
}

const PALETTES: Array<{ key: ThemePalette; color: string; label: string }> = [
  { key: 'gold', color: '#d9b568', label: 'Gold' },
  { key: 'navy', color: '#1e3a8a', label: 'Navy' },
  { key: 'emerald', color: '#059669', label: 'Emerald' },
  { key: 'sapphire', color: '#2563eb', label: 'Sapphire' },
  { key: 'ruby', color: '#e11d48', label: 'Ruby' },
  { key: 'graphite', color: '#52525b', label: 'Graphite' },
];

export const LoginGate: React.FC<LoginGateProps> = ({
  info,
  theme,
  palette,
  remoteUrl,
  error,
  loading,
  onToggleTheme,
  onSetPalette,
  onLogin,
  onBootstrapAdmin,
  onConnectRemote,
  onClearRemote,
}) => {
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [showRemoteForm, setShowRemoteForm] = useState(false);
  const [serverInput, setServerInput] = useState(remoteUrl);
  const [logoFailed, setLogoFailed] = useState(false);

  const needsSetup = Boolean(info.needsAdminSetup);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (needsSetup) {
      if (password !== confirmPw) return;
      await onBootstrapAdmin(password);
      return;
    }
    await onLogin(userId.trim(), password);
  };

  const handleRemoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onConnectRemote(serverInput);
  };

  const setupMismatch = needsSetup && confirmPw.length > 0 && password !== confirmPw;

  return (
    <div className="min-h-dvh grid grid-cols-1 lg:grid-cols-12 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Left Institutional Showcase Panel */}
      <div
        className="lg:col-span-7 relative overflow-hidden flex flex-col items-center justify-center text-center px-6 py-10 lg:p-14 text-white"
        style={{
          background:
            'radial-gradient(560px 420px at 15% 0%, color-mix(in srgb, var(--accent) 32%, transparent), transparent), linear-gradient(160deg, #070a12 0%, #111827 100%)',
        }}
      >
        <span className="lg:hidden absolute top-2 right-3 pt-safe text-[9.5px] leading-none tracking-tight text-slate-400/80 select-none">
          built by Farhan Morshed
        </span>
        <div className="relative z-10 flex flex-col items-center max-w-md">
          <div className="w-24 h-24 lg:w-36 lg:h-36 rounded-full p-1 bg-gradient-to-tr from-[var(--accent)] to-[var(--accent-2)] shadow-2xl mb-6">
            <div className="w-full h-full rounded-full bg-white overflow-hidden flex items-center justify-center">
              {!logoFailed ? (
                <img
                  src="/college-logo.webp"
                  alt={info.title || COLLEGE_NAME}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoFailed(true)}
                  className="w-full h-full object-contain"
                />
              ) : (
                <span className="font-display text-2xl font-bold text-slate-900">DMUK</span>
              )}
            </div>
          </div>

          <h1 className="font-display text-2xl lg:text-4xl font-bold leading-snug text-balance">
            {info.title || COLLEGE_NAME}
          </h1>
          <div className="mt-3 text-sm font-semibold tracking-wide text-amber-200">
            {info.tagline || COLLEGE_TAGLINE}
          </div>
          <p className="mt-1.5 text-xs lg:text-sm text-slate-300">
            {info.location || COLLEGE_LOCATION}
          </p>
          {info.session && (
            <p className="mt-2 text-xs lg:text-sm text-slate-400">{info.session}</p>
          )}

          <ul className="hidden lg:block mt-8 space-y-3 text-left text-sm text-slate-200">
            <li className="flex items-center gap-3">
              <span className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center text-xs font-bold">
                1
              </span>
              <span>Teachers enter CQ, MCQ, and Practical marks from any phone</span>
            </li>
            <li className="flex items-center gap-3">
              <span className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center text-xs font-bold">
                2
              </span>
              <span>Submit once and admin sees live GPA and merit ranks instantly</span>
            </li>
            <li className="flex items-center gap-3">
              <span className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center text-xs font-bold">
                3
              </span>
              <span>Download CSV sheets and print official academic report cards</span>
            </li>
          </ul>
        </div>
      </div>

      {/* Right Authentication Card */}
      <div className="lg:col-span-5 relative flex flex-col items-center justify-center p-6 sm:p-10">
        <div className="absolute top-2.5 right-4 flex flex-col items-end gap-1.5 pt-safe">
          <span className="hidden lg:block text-[9.5px] leading-none tracking-tight text-slate-400 dark:text-slate-500 select-none">
            built by Farhan Morshed
          </span>
          <div className="flex items-center gap-2">
            <div className="hidden sm:flex items-center gap-2 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3 py-1.5">
              {PALETTES.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  title={item.label}
                  aria-label={`Use ${item.label} accent`}
                  onClick={() => onSetPalette(item.key)}
                  className={`w-4 h-4 rounded-full transition-transform ${
                    palette === item.key ? 'ring-2 ring-slate-900 dark:ring-white ring-offset-2 scale-110' : 'opacity-75 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: item.color }}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle theme"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-slate-400 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm">
          {showRemoteForm ? (
            <form onSubmit={handleRemoteSubmit} className="space-y-4">
              <div>
                <h2 className="text-xl font-bold tracking-tight">Connect to portal server</h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Link this app to an existing Cloudflare Workers or hosted portal URL, or stay on
                  the built-in portal server.
                </p>
              </div>

              {error && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Portal URL
                </label>
                <input
                  type="url"
                  inputMode="url"
                  autoCapitalize="off"
                  autoComplete="off"
                  placeholder="https://your-portal.workers.dev"
                  value={serverInput}
                  onChange={(e) => setServerInput(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[var(--accent)] to-[var(--accent-2)] text-[var(--accent-fg)] font-semibold text-sm hover:brightness-105 disabled:opacity-60 transition-all"
              >
                {loading ? 'Checking connection…' : 'Connect server'}
              </button>

              <div className="flex items-center justify-between gap-2 pt-1">
                {remoteUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      onClearRemote();
                      setServerInput('');
                      setShowRemoteForm(false);
                    }}
                    className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline min-h-[40px]"
                  >
                    Use built-in server
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowRemoteForm(false)}
                  className="ml-auto text-xs font-semibold text-slate-600 dark:text-slate-300 hover:underline min-h-[40px]"
                >
                  Back to sign in
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <h2 className="text-2xl font-bold tracking-tight">
                  {needsSetup ? 'Set Admin Password' : 'Welcome back'}
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {needsSetup
                    ? 'First-time setup: create the administrator password to initialize your Result Portal.'
                    : 'Sign in with the User ID and password provided by your administrator.'}
                </p>
              </div>

              {remoteUrl && (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-2 text-xs">
                  <span className="truncate text-slate-600 dark:text-slate-300">
                    Server: {remoteUrl}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowRemoteForm(true)}
                    className="font-semibold text-[var(--accent)] whitespace-nowrap shrink-0"
                  >
                    Change
                  </button>
                </div>
              )}

              {error && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
                  {error}
                </div>
              )}

              {!needsSetup && (
                <div>
                  <label
                    htmlFor="login-id"
                    className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
                  >
                    User ID
                  </label>
                  <input
                    id="login-id"
                    autoComplete="username"
                    autoCapitalize="off"
                    placeholder="admin or teacher ID"
                    value={userId}
                    onChange={(e) => setUserId(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="login-pw"
                  className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  {needsSetup ? 'Choose Admin Password (min 6 chars)' : 'Password'}
                </label>
                <div className="relative">
                  <input
                    id="login-pw"
                    type={showPw ? 'text' : 'password'}
                    autoComplete={needsSetup ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 pl-3.5 pr-11 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {needsSetup && (
                <div>
                  <label
                    htmlFor="login-pw2"
                    className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
                  >
                    Confirm Admin Password
                  </label>
                  <input
                    id="login-pw2"
                    type={showPw ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPw}
                    onChange={(e) => setConfirmPw(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  />
                  {setupMismatch && (
                    <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                      Passwords do not match
                    </p>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || setupMismatch}
                className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[var(--accent)] to-[var(--accent-2)] text-[var(--accent-fg)] font-semibold text-sm hover:brightness-105 disabled:opacity-60 transition-all"
              >
                {needsSetup ? <ShieldCheck className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                <span>
                  {loading
                    ? 'Please wait…'
                    : needsSetup
                    ? 'Initialize Admin & Enter'
                    : 'Sign in'}
                </span>
              </button>

              <div className="pt-2 space-y-2">
                <button
                  type="button"
                  onClick={() => setShowRemoteForm(true)}
                  className="w-full min-h-[40px] flex items-center justify-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Connect external portal link</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
