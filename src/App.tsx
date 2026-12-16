import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  LogOut,
  Moon,
  PenLine,
  Save,
  Settings,
  Sun,
} from 'lucide-react';
import { AdminResultSheet } from './components/AdminResultSheet';
import { AdminSetup } from './components/AdminSetup';
import { LoginGate } from './components/LoginGate';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PrintDocument, ReportCardModal } from './components/ReportCardModal';
import { TeacherWorkspace } from './components/TeacherWorkspace';
import type {
  PortalConfig,
  PortalDataPayload,
  PortalInfo,
  PortalUser,
  ThemeMode,
  ThemePalette,
} from './types';
import {
  activeParts,
  appliesToStudent,
  COLLEGE_NAME,
  computeGroupRanks,
  getInitials,
  isValidRemotePortalUrl,
  PART_LABELS,
} from './utils/grading';

type ActiveTab = 'sheet' | 'setup';

const EMPTY_CONFIG: PortalConfig = {
  title: COLLEGE_NAME,
  session: '',
  subjects: [],
  students: [],
  teachers: [],
};

const PALETTES: Array<{ key: ThemePalette; color: string; label: string }> = [
  { key: 'gold', color: '#d9b568', label: 'Gold' },
  { key: 'navy', color: '#1e3a8a', label: 'Navy' },
  { key: 'emerald', color: '#059669', label: 'Emerald' },
  { key: 'sapphire', color: '#2563eb', label: 'Sapphire' },
  { key: 'ruby', color: '#e11d48', label: 'Ruby' },
  { key: 'graphite', color: '#52525b', label: 'Graphite' },
];

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return localStorage.getItem('rp_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [palette, setPalette] = useState<ThemePalette>(() => {
    try {
      return (localStorage.getItem('rp_pal') as ThemePalette) || 'gold';
    } catch {
      return 'gold';
    }
  });

  const [remoteUrl, setRemoteUrl] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('rp_remote_url') || '';
      return isValidRemotePortalUrl(saved) || '';
    } catch {
      return '';
    }
  });

  // Session Bearer token strictly held in React memory (never persisted in localStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const authTokenRef = useRef<string | null>(null);
  authTokenRef.current = authToken;

  const [info, setInfo] = useState<PortalInfo>({
    title: COLLEGE_NAME,
    session: 'HSC Result Portal',
    needsAdminSetup: false,
  });
  const [storageMode, setStorageMode] = useState<'postgres' | 'file'>('file');
  const [user, setUser] = useState<PortalUser | null>(null);
  const [config, setConfig] = useState<PortalConfig>(EMPTY_CONFIG);
  const [adminDraft, setAdminDraft] = useState<PortalConfig>(EMPTY_CONFIG);
  const [adminDirty, setAdminDirty] = useState(false);

  const [marks, setMarks] = useState<Record<string, Record<string, number>>>({});
  const [meta, setMeta] = useState<Record<string, string>>({});

  const [teacherDraft, setTeacherDraft] = useState<Record<string, string>>({});
  const [teacherDirty, setTeacherDirty] = useState(false);

  const [tab, setTab] = useState<ActiveTab>('sheet');
  const [error, setError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'ok' | 'er' } | null>(null);
  const [cardIndex, setCardIndex] = useState<number | null>(null);
  const [isTypingInput, setIsTypingInput] = useState(false);
  const [printState, setPrintState] = useState<{
    mode: 'none' | 'sheet' | 'cards';
    indices: number[];
  }>({ mode: 'none', indices: [] });

  const adminDirtyRef = useRef(adminDirty);
  adminDirtyRef.current = adminDirty;
  const teacherDirtyRef = useRef(teacherDirty);
  teacherDirtyRef.current = teacherDirty;

  // Hide mobile bottom navigation cleanly when virtual keyboard is open
  useEffect(() => {
    let blurTimer: ReturnType<typeof setTimeout> | null = null;
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        if (blurTimer) clearTimeout(blurTimer);
        setIsTypingInput(true);
      }
    };
    const onFocusOut = () => {
      if (blurTimer) clearTimeout(blurTimer);
      blurTimer = setTimeout(() => {
        const active = document.activeElement;
        if (!active || (active.tagName !== 'INPUT' && active.tagName !== 'TEXTAREA')) {
          setIsTypingInput(false);
        }
      }, 140);
    };
    window.addEventListener('focusin', onFocusIn);
    window.addEventListener('focusout', onFocusOut);
    return () => {
      window.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('focusout', onFocusOut);
      if (blurTimer) clearTimeout(blurTimer);
    };
  }, []);

  // Apply theme & palette to <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.dataset.pal = palette;
    try {
      localStorage.setItem('rp_theme', theme);
      localStorage.setItem('rp_pal', palette);
    } catch {
      // Ignore storage errors
    }
  }, [theme, palette]);

  const showToast = useCallback((msg: string, tone: 'ok' | 'er' = 'ok') => {
    setToast({ msg, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(id);
  }, [toast]);

  const apiFetch = useCallback(
    async <T,>(
      endpoint: string,
      method = 'GET',
      body?: unknown,
      overrideBase?: string,
      overrideToken?: string
    ): Promise<T> => {
      const base = (overrideBase !== undefined ? overrideBase : remoteUrl).replace(/\/+$/, '');
      const tok = overrideToken !== undefined ? overrideToken : authTokenRef.current;
      const headers: Record<string, string> = { 'content-type': 'application/json' };
      if (tok) headers.authorization = `Bearer ${tok}`;

      const res = await fetch(`${base}/api/${endpoint}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = (await res.json().catch(() => ({}))) as T & { error?: string };
      if (!res.ok) {
        const err = new Error(json.error || `Request failed (${res.status})`) as Error & {
          status?: number;
        };
        err.status = res.status;
        throw err;
      }
      return json;
    },
    [remoteUrl]
  );

  const applyPortalPayload = useCallback((payload: PortalDataPayload) => {
    setUser(payload.user);
    setConfig(payload.config);
    setMarks(payload.marks || {});
    setMeta(payload.meta || {});
    if (payload.storageMode) {
      setStorageMode(payload.storageMode);
    }

    if (payload.user.role === 'admin') {
      if (!adminDirtyRef.current) {
        setAdminDraft(structuredClone(payload.config));
      }
    } else if (!teacherDirtyRef.current) {
      const nextDraft: Record<string, string> = {};
      const subjectId = payload.user.subject;
      if (subjectId) {
        const rawMap = payload.marks?.[subjectId] || {};
        Object.entries(rawMap).forEach(([roll, val]) => {
          nextDraft[roll] = String(val);
        });
        const subjectObj = payload.config.subjects.find((s) => s.id === subjectId);
        if (subjectObj) {
          for (const part of activeParts(subjectObj)) {
            const pMap = payload.marks?.[`${subjectObj.id}.${part}`] || {};
            Object.entries(pMap).forEach(([roll, val]) => {
              nextDraft[`${roll}|${part}`] = String(val);
            });
          }
        }
      }
      setTeacherDraft(nextDraft);
    }

    const persistCache = () => {
      try {
        localStorage.setItem('rp_cached_config', JSON.stringify(payload));
      } catch {
        // Ignore cache quota errors
      }
    };
    const idleWin = window as unknown as {
      requestIdleCallback?: (cb: () => void) => number;
    };
    if (idleWin.requestIdleCallback) {
      idleWin.requestIdleCallback(persistCache);
    } else {
      setTimeout(persistCache, 0);
    }
  }, []);

  const loadInfo = useCallback(
    async (baseOverride?: string) => {
      try {
        const res = await apiFetch<PortalInfo>('info', 'GET', undefined, baseOverride, '');
        setInfo(res);
        if (res.storageMode) {
          setStorageMode(res.storageMode);
        }
      } catch {
        // Offline fallback: use cached info if present
      }
    },
    [apiFetch]
  );

  const refreshData = useCallback(
    async (overrideToken?: string) => {
      const tok = overrideToken !== undefined ? overrideToken : authTokenRef.current;
      if (!tok) return;
      try {
        const data = await apiFetch<PortalDataPayload>('data', 'GET', undefined, undefined, tok);
        applyPortalPayload(data);
        setError('');
      } catch (err) {
        const status = (err as { status?: number }).status;
        if (status === 401) {
          setAuthToken(null);
          setUser(null);
        } else {
          // If offline, try restoring cached snapshot for viewing
          try {
            const cached = localStorage.getItem('rp_cached_config');
            if (cached) {
              applyPortalPayload(JSON.parse(cached) as PortalDataPayload);
            }
          } catch {
            // Ignore
          }
        }
      }
    },
    [apiFetch, applyPortalPayload]
  );

  useEffect(() => {
    loadInfo();
  }, [loadInfo]);

  // Background polling while signed in and not typing
  useEffect(() => {
    if (!authToken || !user) return;
    const interval = setInterval(() => {
      const activeTag = document.activeElement?.tagName;
      if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
        refreshData();
      }
    }, 20000);
    return () => clearInterval(interval);
  }, [authToken, user, refreshData]);

  // Print handler
  const triggerPrint = useCallback((mode: 'sheet' | 'cards', indices: number[]) => {
    if (mode === 'cards' && indices.length === 0) {
      showToast('No students to print', 'er');
      return;
    }
    if (mode === 'sheet' && (config.students.length === 0 || config.subjects.length === 0)) {
      showToast('Add students and subjects first', 'er');
      return;
    }
    setPrintState({ mode, indices });
    const cls = mode === 'sheet' ? 'print-sheet' : 'print-card';
    document.body.classList.add(cls);
    const cleanup = () => {
      document.body.classList.remove(cls);
      setPrintState({ mode: 'none', indices: [] });
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => {
      const win = window as unknown as { AndroidPrint?: { print: () => void } };
      if (win.AndroidPrint) {
        win.AndroidPrint.print();
        cleanup();
      } else {
        window.print();
      }
    }, 120);
  }, [config.students.length, config.subjects.length, showToast]);

  const handleLogin = async (id: string, password: string) => {
    if (!id || !password) {
      setError('Enter your User ID and password');
      return;
    }
    setAuthBusy(true);
    setError('');
    try {
      const res = await apiFetch<{ token: string; user: PortalUser }>('login', 'POST', {
        id,
        password,
      });
      setAuthToken(res.token);
      setAdminDirty(false);
      setTeacherDirty(false);
      setTab('sheet');
      await refreshData(res.token);
    } catch (err) {
      setError((err as Error).message || 'Sign in failed');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleBootstrapAdmin = async (password: string) => {
    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }
    setAuthBusy(true);
    setError('');
    try {
      const res = await apiFetch<{ token: string; user: PortalUser }>('bootstrap-admin', 'POST', {
        password,
      });
      setAuthToken(res.token);
      setInfo((prev) => ({ ...prev, needsAdminSetup: false }));
      setTab('sheet');
      await refreshData(res.token);
      showToast('Admin password initialized', 'ok');
    } catch (err) {
      setError((err as Error).message || 'Setup failed');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    try {
      await apiFetch('logout', 'POST');
    } catch {
      // Ignore logout network error
    }
    setAuthToken(null);
    setUser(null);
    setAdminDirty(false);
    setTeacherDirty(false);
    setError('');
  };

  const handleConnectRemote = async (rawUrl: string) => {
    const valid = isValidRemotePortalUrl(rawUrl);
    if (!valid) {
      setError('Enter a valid https:// portal URL');
      showToast('Enter a valid https:// portal URL', 'er');
      return;
    }
    setAuthBusy(true);
    setError('');
    try {
      const res = await apiFetch<PortalInfo>('info', 'GET', undefined, valid, '');
      localStorage.setItem('rp_remote_url', valid);
      setRemoteUrl(valid);
      setInfo(res);
      setAuthToken(null);
      setUser(null);
      showToast(`Connected to ${valid}`, 'ok');
    } catch {
      setError('Could not reach that portal link. Check the URL and try again.');
      showToast('Could not reach that portal link', 'er');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleClearRemote = () => {
    try {
      localStorage.removeItem('rp_remote_url');
    } catch {
      // Ignore
    }
    setRemoteUrl('');
    setAuthToken(null);
    setUser(null);
    setError('');
    loadInfo('');
    showToast('Switched back to built-in portal server', 'ok');
  };

  const handleSubmitAdmin = useCallback(async () => {
    const cleanStudents = adminDraft.students
      .filter((s) => s.name.trim() && s.roll.trim())
      .map((s) => ({
        ...s,
        roll: s.roll.trim(),
        name: s.name.trim(),
      }));

    if (new Set(cleanStudents.map((s) => s.roll)).size !== cleanStudents.length) {
      const msg = 'Two students have the same roll number';
      setError(msg);
      showToast(msg, 'er');
      return;
    }

    setSaving(true);
    try {
      await apiFetch('config', 'PUT', { ...adminDraft, students: cleanStudents });
      setAdminDirty(false);
      setError('');
      await refreshData();
      showToast('Published to all teachers', 'ok');
    } catch (err) {
      const msg = (err as Error).message;
      setError(msg);
      showToast(msg, 'er');
    } finally {
      setSaving(false);
    }
  }, [adminDraft, apiFetch, refreshData, showToast]);

  const handleDownloadBackup = useCallback(async () => {
    try {
      const backup = await apiFetch<{
        version: number;
        exportedAt: string;
        portal: unknown;
      }>('backup', 'GET');
      const blob = new Blob([JSON.stringify(backup, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `dmuk-portal-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('Full portal backup downloaded', 'ok');
    } catch (err) {
      const msg = (err as Error).message || 'Backup download failed';
      showToast(msg, 'er');
      throw err;
    }
  }, [apiFetch, showToast]);

  const handleRestoreBackup = useCallback(
    async (payload: unknown) => {
      try {
        const res = await apiFetch<{
          ok: boolean;
          summary: { subjects: number; students: number; teachers: number };
        }>('restore', 'POST', payload);
        setAdminDirty(false);
        setError('');
        await refreshData();
        showToast(
          `Restored ${res.summary.students} students and ${res.summary.subjects} subjects`,
          'ok'
        );
        return res.summary;
      } catch (err) {
        const msg = (err as Error).message || 'Restore failed';
        setError(msg);
        showToast(msg, 'er');
        throw err;
      }
    },
    [apiFetch, refreshData, showToast]
  );

  const handleSubmitTeacher = useCallback(async () => {
    if (!user?.subject) return;
    const subject = config.subjects.find((s) => s.id === user.subject);
    if (!subject) return;
    const parts = activeParts(subject);
    const payload: Record<string, number | Record<string, number>> = {};

    for (const st of config.students) {
      if (!appliesToStudent(subject, st)) continue;
      const roll = String(st.roll);
      if (parts.length > 0) {
        const obj: Record<string, number> = {};
        let any = false;
        for (const k of parts) {
          const raw = String(teacherDraft[`${roll}|${k}`] ?? '').trim();
          if (raw === '') continue;
          const num = parseFloat(raw);
          const maxPart = subject.parts?.[k] || 0;
          if (Number.isNaN(num) || num < 0 || num > maxPart) {
            const msg = `${PART_LABELS[k]} must be between 0 and ${maxPart} (roll ${roll})`;
            setError(msg);
            showToast(msg, 'er');
            return;
          }
          obj[k] = num;
          any = true;
        }
        if (any) payload[roll] = obj;
      } else {
        const raw = String(teacherDraft[roll] ?? '').trim();
        if (raw === '') continue;
        const num = parseFloat(raw);
        if (Number.isNaN(num) || num < 0 || num > subject.full) {
          const msg = `Marks must be between 0 and ${subject.full} (roll ${roll})`;
          setError(msg);
          showToast(msg, 'er');
          return;
        }
        payload[roll] = num;
      }
    }

    setSaving(true);
    try {
      await apiFetch('marks', 'PUT', { marks: payload });
      setTeacherDirty(false);
      setError('');
      await refreshData();
      showToast('Marks submitted. Admin can see them now.', 'ok');
    } catch (err) {
      const msg = (err as Error).message;
      setError(msg);
      showToast(msg, 'er');
    } finally {
      setSaving(false);
    }
  }, [user, config, teacherDraft, apiFetch, refreshData, showToast]);

  // Ctrl+S / Cmd+S shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        if (!user) return;
        e.preventDefault();
        if (user.role === 'admin') handleSubmitAdmin();
        else handleSubmitTeacher();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [user, handleSubmitAdmin, handleSubmitTeacher]);

  const ranks = useMemo(
    () => computeGroupRanks(adminDraft.subjects, adminDraft.students, marks),
    [adminDraft.subjects, adminDraft.students, marks]
  );

  const greeting = (() => {
    const hr = new Date().getHours();
    if (hr < 12) return 'Good morning';
    if (hr < 17) return 'Good afternoon';
    return 'Good evening';
  })();

  const isDirty = user?.role === 'admin' ? adminDirty : teacherDirty;

  if (!user) {
    return (
      <>
        <LoginGate
          info={info}
          theme={theme}
          palette={palette}
          remoteUrl={remoteUrl}
          error={error}
          loading={authBusy}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          onSetPalette={setPalette}
          onLogin={handleLogin}
          onBootstrapAdmin={handleBootstrapAdmin}
          onConnectRemote={handleConnectRemote}
          onClearRemote={handleClearRemote}
        />
        <OfflineIndicator />
      </>
    );
  }

  const isAdmin = user.role === 'admin';

  return (
    <>
      <div className="app-shell min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        {/* Desktop Sidebar */}
        <aside
          className="hidden md:flex fixed inset-y-0 left-0 w-64 flex-col p-4 text-slate-200 z-20 no-print"
          style={{ backgroundColor: 'var(--side-bg)' }}
        >
          <div className="flex flex-col items-center text-center gap-3 pt-4 pb-5 border-b border-white/10">
            <div className="w-16 h-16 rounded-full p-0.5 bg-gradient-to-tr from-[var(--accent)] to-[var(--accent-2)]">
              <div className="w-full h-full rounded-full bg-white overflow-hidden flex items-center justify-center">
                <img
                  src="/college-logo.webp"
                  alt={config.title || COLLEGE_NAME}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>
            </div>
            <div>
              <b className="block text-sm text-white leading-snug">
                {config.title || COLLEGE_NAME}
              </b>
              <span className="text-xs text-slate-400">
                {config.session || 'Digital Result Portal'}
              </span>
            </div>
          </div>

          <nav className="mt-5 flex-1 space-y-1.5">
            {isAdmin ? (
              <>
                <button
                  type="button"
                  onClick={() => setTab('sheet')}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                    tab === 'sheet'
                      ? 'bg-white/10 text-white'
                      : 'text-slate-400 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <BarChart3 className="w-4 h-4" />
                  <span>Result Sheet</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('setup')}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                    tab === 'setup'
                      ? 'bg-white/10 text-white'
                      : 'text-slate-400 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <Settings className="w-4 h-4" />
                  <span>Setup</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setTab('sheet')}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold bg-white/10 text-white"
              >
                <PenLine className="w-4 h-4" />
                <span>Marks Entry</span>
              </button>
            )}
          </nav>

          <div className="space-y-3 pt-4 border-t border-white/10">

            <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white/5 border border-white/10">
              <span className="w-8 h-8 rounded-full bg-gradient-to-br from-[var(--accent)] to-[var(--accent-2)] text-[var(--accent-fg)] flex items-center justify-center text-xs font-bold shrink-0">
                {getInitials(user.id)}
              </span>
              <div className="min-w-0">
                <b className="block text-xs text-white truncate">{user.id}</b>
                <span className="block text-[11px] text-slate-400">
                  {isAdmin ? 'Administrator' : 'Teacher'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                className="min-h-[38px] flex items-center justify-center gap-1.5 rounded-xl border border-white/15 text-xs font-semibold text-slate-200 hover:bg-white/10"
              >
                {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                <span>Theme</span>
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="min-h-[38px] flex items-center justify-center gap-1.5 rounded-xl border border-white/15 text-xs font-semibold text-slate-200 hover:bg-white/10"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign out</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Mobile Sticky Top Header (Compact, solid background for zero scroll blur lag) */}
        <header className="md:hidden sticky top-0 z-20 px-4 pt-1.5 pb-2 pt-safe bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 no-print">
          <div className="text-right text-[9.5px] leading-none tracking-tight text-slate-400 dark:text-slate-500 mb-1 select-none">
            built by Farhan Morshed
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/college-logo.webp"
              alt={COLLEGE_NAME}
              decoding="async"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-contain bg-white border border-slate-200 shrink-0"
            />
            <div className="min-w-0">
              <b className="block text-sm font-bold truncate">
                {config.title || COLLEGE_NAME}
              </b>
              <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {user.id} · {isAdmin ? 'Admin' : 'Teacher'}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              aria-label="Toggle theme"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sign out"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
          </div>
        </header>

        {/* Main Workspace */}
        <main
          className={`md:ml-64 px-4 sm:px-8 pt-4 md:pt-3 max-w-7xl ${
            isTypingInput ? 'pb-8' : 'pb-32 md:pb-28'
          }`}
        >
          <div className="hidden md:block text-right text-[9.5px] leading-none tracking-tight text-slate-400 dark:text-slate-500 mb-2 select-none no-print">
            built by Farhan Morshed
          </div>
          {/* Top Page Greeting & Palette Picker */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6 no-print">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {new Date().toLocaleDateString(undefined, {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight mt-0.5">
                {greeting}, {isAdmin ? 'Admin' : user.id}
              </h1>
            </div>

            <div className="hidden sm:flex items-center gap-2 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3 py-1.5">
              {PALETTES.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  title={item.label}
                  aria-label={`Use ${item.label} palette`}
                  onClick={() => setPalette(item.key)}
                  className={`w-4 h-4 rounded-full transition-transform ${
                    palette === item.key
                      ? 'ring-2 ring-slate-900 dark:ring-white ring-offset-2 scale-110'
                      : 'opacity-75 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: item.color }}
                />
              ))}
            </div>
          </div>

          {error && (
            <div className="mb-5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 px-4 py-3 text-sm font-semibold text-rose-700 dark:text-rose-300 no-print">
              {error}
            </div>
          )}

          {isAdmin ? (
            tab === 'sheet' ? (
              <AdminResultSheet
                config={adminDraft}
                marks={marks}
                meta={meta}
                onOpenCard={(idx) => setCardIndex(idx)}
                onPrintSheet={() => triggerPrint('sheet', [])}
                onPrintAllCards={() =>
                  triggerPrint(
                    'cards',
                    adminDraft.students.map((_, idx) => idx)
                  )
                }
                onGoSetup={() => setTab('setup')}
              />
            ) : (
              <AdminSetup
                draft={adminDraft}
                storageMode={storageMode}
                onChange={(next) => {
                  setAdminDraft(next);
                  setAdminDirty(true);
                }}
                onDownloadBackup={handleDownloadBackup}
                onRestoreBackup={handleRestoreBackup}
                onToast={showToast}
              />
            )
          ) : (
            <TeacherWorkspace
              user={user}
              config={config}
              draft={teacherDraft}
              onUpdateDraft={(key, value) => {
                setTeacherDraft((prev) => ({ ...prev, [key]: value }));
                setTeacherDirty(true);
              }}
              onBulkFillDraft={(updates, count) => {
                setTeacherDraft((prev) => ({ ...prev, ...updates }));
                setTeacherDirty(true);
                showToast(`Filled ${count} marks. Review, then tap Submit.`, 'ok');
              }}
              onUpdateAccount={async (current, id, password) => {
                const res = await apiFetch<{ ok: boolean; id?: string }>('account', 'PUT', {
                  current,
                  id,
                  password,
                });
                await refreshData();
                showToast(
                  `Account updated${res.id ? ` (${res.id})` : ''}`,
                  'ok'
                );
              }}
              onToast={showToast}
            />
          )}
        </main>

        {/* Desktop Sticky Save Bar */}
        <div className="hidden md:flex fixed bottom-0 left-64 right-0 z-10 items-center justify-between px-8 py-3 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 no-print">
          <div className="text-sm font-semibold">
            {isDirty ? (
              <span className="text-rose-600 dark:text-rose-400">Unsaved changes</span>
            ) : (
              <span className="text-emerald-600 dark:text-emerald-400">All changes saved</span>
            )}
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={isAdmin ? handleSubmitAdmin : handleSubmitTeacher}
            className="min-h-[44px] flex items-center gap-2 rounded-xl bg-gradient-to-r from-[var(--accent)] to-[var(--accent-2)] text-[var(--accent-fg)] px-6 py-2.5 text-sm font-semibold shadow-sm hover:brightness-105 disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>
              {saving
                ? 'Saving…'
                : isAdmin
                ? 'Submit as Admin'
                : 'Submit marks'}
            </span>
          </button>
        </div>

        {/* Mobile Bottom Navigation + Contextual Save Strip (hidden while virtual keyboard is open) */}
        {!isTypingInput && (
          <div className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 pb-safe no-print">
            {isDirty && (
              <div className="flex items-center justify-between gap-3 px-4 py-2 bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-900">
                <span className="text-xs font-semibold text-amber-800 dark:text-amber-200">
                  Unsaved changes
                </span>
                <button
                  type="button"
                  disabled={saving}
                  onClick={isAdmin ? handleSubmitAdmin : handleSubmitTeacher}
                  className="min-h-[36px] rounded-lg bg-gradient-to-r from-[var(--accent)] to-[var(--accent-2)] text-[var(--accent-fg)] px-4 py-1 text-xs font-bold whitespace-nowrap shrink-0"
                >
                  {saving ? 'Saving…' : isAdmin ? 'Save Changes' : 'Submit Marks'}
                </button>
              </div>
            )}

            <nav className="grid grid-cols-2 h-14 items-center px-2">
              {isAdmin ? (
                <>
                  <button
                    type="button"
                    onClick={() => setTab('sheet')}
                    className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[11px] font-semibold ${
                      tab === 'sheet'
                        ? 'text-[var(--accent)]'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <BarChart3 className="w-5 h-5" />
                    <span>Results</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('setup')}
                    className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[11px] font-semibold ${
                      tab === 'setup'
                        ? 'text-[var(--accent)]'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <Settings className="w-5 h-5" />
                    <span>Setup</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setTab('sheet')}
                    className="flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[11px] font-semibold text-[var(--accent)]"
                  >
                    <PenLine className="w-5 h-5" />
                    <span>Marks</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSubmitTeacher}
                    className="flex flex-col items-center justify-center gap-0.5 min-h-[44px] text-[11px] font-bold text-[var(--accent)]"
                  >
                    <Save className="w-5 h-5" />
                    <span>{saving ? 'Saving' : 'Submit'}</span>
                  </button>
                </>
              )}
            </nav>
          </div>
        )}

        {/* Report Card Preview Modal */}
        {isAdmin && (
          <ReportCardModal
            studentIndex={cardIndex}
            config={adminDraft}
            marks={marks}
            ranks={ranks}
            onClose={() => setCardIndex(null)}
            onPrintSingle={(idx) => triggerPrint('cards', [idx])}
          />
        )}

        {/* Toast Notification */}
        {toast && (
          <div
            role="status"
            className={`fixed left-1/2 -translate-x-1/2 bottom-24 md:bottom-20 z-50 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-lg no-print ${
              toast.tone === 'er'
                ? 'bg-rose-600 text-white'
                : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
            }`}
          >
            {toast.msg}
          </div>
        )}

        <OfflineIndicator />
      </div>

      <PrintDocument
        mode={printState.mode}
        cardIndices={printState.indices}
        config={adminDraft}
        marks={marks}
      />
    </>
  );
}
