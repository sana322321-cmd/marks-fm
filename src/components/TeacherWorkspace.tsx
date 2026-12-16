import React, { memo, useDeferredValue, useMemo, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, ClipboardPaste, KeyRound, Lock } from 'lucide-react';
import { useIsMobile } from '../hooks/useIsMobile';
import type { PartKey, PortalConfig, PortalUser, Student } from '../types';
import {
  activeParts,
  appliesToStudent,
  getInitials,
  PART_LABELS,
} from '../utils/grading';

interface TeacherWorkspaceProps {
  user: PortalUser;
  config: PortalConfig;
  draft: Record<string, string>;
  onUpdateDraft: (key: string, value: string) => void;
  onBulkFillDraft: (updates: Record<string, string>, count: number) => void;
  onUpdateAccount: (current: string, id: string, password: string) => Promise<void>;
  onToast: (message: string, tone?: 'ok' | 'er') => void;
}

interface RollChipsProps {
  students: Student[];
  parts: PartKey[];
  draft: Record<string, string>;
  activeIndex: number;
  onSelect: (index: number) => void;
}

const RollChips = memo<RollChipsProps>(({ students, parts, draft, activeIndex, onSelect }) => (
  <div className="flex flex-wrap gap-1.5">
    {students.map((st, idx) => {
      const done =
        parts.length > 0
          ? parts.every((k) => String(draft[`${st.roll}|${k}`] ?? '').trim() !== '')
          : String(draft[st.roll] ?? '').trim() !== '';
      const active = idx === activeIndex;
      return (
        <button
          key={st.roll}
          type="button"
          onClick={() => onSelect(idx)}
          className={`min-h-[36px] min-w-[44px] px-2.5 py-1 rounded-lg text-xs font-bold font-num border transition-colors ${
            active
              ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/30 bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
              : done
              ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400'
          }`}
        >
          {st.roll}
        </button>
      );
    })}
  </div>
));
RollChips.displayName = 'RollChips';

export const TeacherWorkspace: React.FC<TeacherWorkspaceProps> = ({
  user,
  config,
  draft,
  onUpdateDraft,
  onBulkFillDraft,
  onUpdateAccount,
  onToast,
}) => {
  const isMobile = useIsMobile();
  const deferredDraft = useDeferredValue(draft);

  const [activeIndex, setActiveIndex] = useState(0);
  const [pasteText, setPasteText] = useState('');
  const [showPaste, setShowPaste] = useState(false);
  const [showAccount, setShowAccount] = useState(false);
  const [acctId, setAcctId] = useState(user.id);
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [acctBusy, setAcctBusy] = useState(false);

  const mobileCardRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);

  const subject = useMemo(
    () => config.subjects.find((s) => s.id === user.subject),
    [config.subjects, user.subject]
  );

  const parts = useMemo(() => activeParts(subject), [subject]);

  const students = useMemo(
    () => (subject ? config.students.filter((st) => appliesToStudent(subject, st)) : []),
    [config.students, subject]
  );

  const safeIndex = Math.max(0, Math.min(activeIndex, Math.max(0, students.length - 1)));
  const currentStudent: Student | undefined = students[safeIndex];

  const filledCount = useMemo(
    () =>
      students.filter((st) =>
        parts.length > 0
          ? parts.every((k) => String(deferredDraft[`${st.roll}|${k}`] ?? '').trim() !== '')
          : String(deferredDraft[st.roll] ?? '').trim() !== ''
      ).length,
    [students, deferredDraft, parts]
  );

  const summary = useMemo(() => {
    if (!subject) return { hi: '–', lo: '–', avg: '–', belowPass: 0 };
    const pass = Math.ceil(subject.full * 0.33);
    const totals: number[] = [];

    for (const st of students) {
      if (parts.length > 0) {
        let sum = 0;
        let ok = true;
        for (const k of parts) {
          const raw = String(deferredDraft[`${st.roll}|${k}`] ?? '').trim();
          const num = Number(raw);
          if (raw === '' || Number.isNaN(num)) {
            ok = false;
            break;
          }
          sum += num;
        }
        if (ok) totals.push(sum);
      } else {
        const raw = String(deferredDraft[st.roll] ?? '').trim();
        const num = Number(raw);
        if (raw !== '' && !Number.isNaN(num)) {
          totals.push(num);
        }
      }
    }

    return {
      hi: totals.length ? String(Math.max(...totals)) : '–',
      lo: totals.length ? String(Math.min(...totals)) : '–',
      avg: totals.length
        ? (totals.reduce((a, b) => a + b, 0) / totals.length).toFixed(1)
        : '–',
      belowPass: totals.filter((v) => v < pass).length,
    };
  }, [subject, students, parts, deferredDraft]);

  const handleDesktopKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    if (!tableRef.current) return;
    const inputs = Array.from(tableRef.current.querySelectorAll<HTMLInputElement>('input[data-mark]'));
    const idx = inputs.indexOf(e.currentTarget);
    const next = inputs[idx + (e.key === 'ArrowUp' ? -1 : 1)];
    if (next) next.focus();
    else if (e.key === 'Enter') e.currentTarget.blur();
  };

  const handleMobileInput = (el: HTMLInputElement, key: string, maxVal: number) => {
    const val = el.value;
    onUpdateDraft(key, val);

    if (val === '' || val.includes('.')) return;
    const num = Number(val);
    if (Number.isNaN(num) || num < 0 || num > maxVal) return;

    if (val.length >= String(maxVal).length || num * 10 > maxVal) {
      if (!mobileCardRef.current) return;
      const inputs = Array.from(
        mobileCardRef.current.querySelectorAll<HTMLInputElement>('input[data-mq-input]')
      );
      const idx = inputs.indexOf(el);
      if (inputs[idx + 1]) {
        inputs[idx + 1].focus();
      } else if (safeIndex < students.length - 1) {
        setActiveIndex(safeIndex + 1);
        requestAnimationFrame(() => {
          const first =
            mobileCardRef.current?.querySelector<HTMLInputElement>('input[data-mq-input]');
          first?.focus();
        });
      } else {
        el.blur();
        onToast('Last student filled. Tap Submit marks to save.', 'ok');
      }
    }
  };

  const handlePasteMarks = () => {
    if (!subject) return;
    const rollSet = new Set(students.map((s) => String(s.roll)));
    const lines = pasteText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const updates: Record<string, string> = {};
    let count = 0;
    let cursor = 0;

    for (const line of lines) {
      const tokens = line.split(/[,\t;\s]+/).filter((x) => x !== '');
      let roll: string | undefined;
      if (tokens.length > (parts.length || 1) && rollSet.has(tokens[0])) {
        roll = tokens.shift();
      } else {
        roll = students[cursor] ? String(students[cursor].roll) : undefined;
        cursor++;
      }
      if (!roll) continue;
      if (parts.length > 0) {
        parts.forEach((k, idx) => {
          if (tokens[idx] !== undefined) {
            const num = parseFloat(tokens[idx]);
            if (!Number.isNaN(num)) {
              updates[`${roll}|${k}`] = String(num);
              count++;
            }
          }
        });
      } else if (tokens.length > 0) {
        const num = parseFloat(tokens[tokens.length - 1]);
        if (!Number.isNaN(num)) {
          updates[roll] = String(num);
          count++;
        }
      }
    }

    onBulkFillDraft(updates, count);
    setPasteText('');
    setShowPaste(false);
  };

  const handleAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!curPw) {
      onToast('Enter your current password', 'er');
      return;
    }
    if (newPw && newPw !== confirmPw) {
      onToast('New passwords do not match', 'er');
      return;
    }
    setAcctBusy(true);
    try {
      await onUpdateAccount(curPw, acctId.trim(), newPw);
      setCurPw('');
      setNewPw('');
      setConfirmPw('');
    } finally {
      setAcctBusy(false);
    }
  };

  const pctFilled = students.length ? Math.round((filledCount / students.length) * 100) : 0;

  const currentStudentBreakdown = (() => {
    if (!subject || !currentStudent) return { total: 0, count: 0, partFail: false };
    let total = 0;
    let count = 0;
    let partFail = false;
    if (parts.length > 0) {
      for (const k of parts) {
        const raw = String(draft[`${currentStudent.roll}|${k}`] ?? '').trim();
        const num = Number(raw);
        if (raw !== '' && !Number.isNaN(num)) {
          total += num;
          count++;
          if (num < Math.round((subject.parts?.[k] || 0) * 0.33)) partFail = true;
        }
      }
    } else {
      const raw = String(draft[currentStudent.roll] ?? '').trim();
      const num = Number(raw);
      if (raw !== '' && !Number.isNaN(num)) {
        total = num;
        count = 1;
        if (num < Math.ceil(subject.full * 0.33)) partFail = true;
      }
    }
    return { total: Math.round(total * 100) / 100, count, partFail };
  })();

  return (
    <div className="space-y-5">
      {/* Subject Hero Banner */}
      <div
        className="rounded-2xl p-5 sm:p-6 text-white shadow-sm"
        style={{
          background:
            'radial-gradient(420px 220px at 90% 0%, color-mix(in srgb, var(--accent-2) 40%, transparent), transparent), linear-gradient(135deg, #0b1120 0%, #1e293b 100%)',
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold tracking-wider uppercase text-amber-200/90">
              Marks Entry
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold mt-1">
              {subject ? subject.name : 'Unassigned Subject'}
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-300">
              {subject ? `Full marks ${subject.full}` : 'Ask admin to assign a subject'}
              {parts.length > 0 &&
                ` · ${parts.map((k) => `${PART_LABELS[k]} ${subject?.parts?.[k]}`).join(' + ')}`}
              {subject ? ` · ${students.length} enrolled` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setShowAccount(true);
              requestAnimationFrame(() =>
                accountRef.current?.scrollIntoView({ behavior: 'smooth' })
              );
            }}
            className="self-start sm:self-auto min-h-[42px] flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>My account</span>
          </button>
        </div>

        <div className="mt-4 max-w-md">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-200 mb-1.5">
            <span>
              {filledCount} of {students.length} students filled
            </span>
            <span className="tabular-nums">{pctFilled}%</span>
          </div>
          <div className="h-2 rounded-full bg-white/20 overflow-hidden">
            <div
              className="h-full rounded-full bg-white transition-transform duration-300 origin-left"
              style={{ transform: `scaleX(${pctFilled / 100})` }}
            />
          </div>
        </div>
      </div>

      {/* Mobile: Mount ONLY Mobile Rapid Keypad */}
      {isMobile ? (
        subject &&
        students.length > 0 &&
        currentStudent && (
          <div ref={mobileCardRef} className="space-y-3">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
              <div className="flex items-center gap-3 mb-4">
                <div className="text-xl font-extrabold text-[var(--accent)] tabular-nums min-w-[52px]">
                  {safeIndex + 1}
                  <span className="text-xs font-semibold text-slate-400">/{students.length}</span>
                </div>
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[var(--accent)] to-[var(--accent-2)] text-[var(--accent-fg)] flex items-center justify-center text-xs font-bold shrink-0">
                  {getInitials(currentStudent.name)}
                </div>
                <div className="min-w-0 flex-1">
                  <b className="block text-base leading-tight truncate">{currentStudent.name}</b>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    Roll {currentStudent.roll}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {(parts.length > 0 ? parts : [null]).map((partKey) => {
                  const maxVal = partKey ? subject.parts?.[partKey] || 0 : subject.full;
                  const key = partKey ? `${currentStudent.roll}|${partKey}` : currentStudent.roll;
                  const val = draft[key] ?? '';
                  const num = Number(val);
                  const invalid = val !== '' && (Number.isNaN(num) || num < 0 || num > maxVal);
                  const low =
                    val !== '' &&
                    !invalid &&
                    num < (partKey ? Math.round(maxVal * 0.33) : Math.ceil(maxVal * 0.33));

                  return (
                    <label
                      key={partKey || 'total'}
                      className={parts.length === 0 ? 'col-span-3 block' : 'block'}
                    >
                      <span className="block text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1.5">
                        {partKey ? PART_LABELS[partKey] : subject.name}{' '}
                        <span className="font-normal">/ {maxVal}</span>
                      </span>
                      <input
                        data-mq-input="1"
                        type="number"
                        inputMode="decimal"
                        step="any"
                        value={val}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) => handleMobileInput(e.currentTarget, key, maxVal)}
                        className={`w-full h-16 scroll-mb-28 rounded-2xl border text-center text-2xl font-extrabold font-num bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[var(--accent)] ${
                          invalid
                            ? 'border-rose-500 text-rose-600 dark:text-rose-400'
                            : low
                            ? 'border-amber-500 text-amber-600 dark:text-amber-400'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      />
                    </label>
                  );
                })}
              </div>

              <div className="mt-3 text-center text-xs font-semibold text-slate-500 dark:text-slate-400 min-h-[18px]">
                {currentStudentBreakdown.count > 0 ? (
                  <span>
                    Total{' '}
                    <b className="text-slate-900 dark:text-white tabular-nums">
                      {currentStudentBreakdown.total}
                    </b>{' '}
                    / {subject.full}
                    {currentStudentBreakdown.partFail && (
                      <span className="text-rose-600 dark:text-rose-400"> · Below pass mark</span>
                    )}
                  </span>
                ) : (
                  'Enter marks to continue'
                )}
              </div>

              <div className="grid grid-cols-5 gap-2.5 mt-3">
                <button
                  type="button"
                  disabled={safeIndex === 0}
                  onClick={() => setActiveIndex(Math.max(0, safeIndex - 1))}
                  className="col-span-2 min-h-[48px] flex items-center justify-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold disabled:opacity-40 active:scale-[0.98] transition-transform"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Prev</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (safeIndex < students.length - 1) {
                      setActiveIndex(safeIndex + 1);
                    } else {
                      onToast('All students reviewed. Tap Submit marks below.', 'ok');
                    }
                  }}
                  className="col-span-3 min-h-[48px] flex items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-[var(--accent)] to-[var(--accent-2)] text-[var(--accent-fg)] text-sm font-semibold active:scale-[0.98] transition-transform"
                >
                  <span>{safeIndex === students.length - 1 ? 'Done' : 'Next student'}</span>
                  {safeIndex === students.length - 1 ? (
                    <Check className="w-4 h-4" />
                  ) : (
                    <ChevronRight className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <RollChips
              students={students}
              parts={parts}
              draft={deferredDraft}
              activeIndex={safeIndex}
              onSelect={setActiveIndex}
            />
          </div>
        )
      ) : (
        /* Desktop: Mount ONLY Desktop Table */
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
          <div className="overflow-x-auto max-h-[65vh]">
            <table ref={tableRef} className="w-full border-collapse text-sm">
              <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs uppercase tracking-wider">
                <tr>
                  <th className="text-left px-4 py-3 font-bold">Student Name</th>
                  <th className="text-center px-4 py-3 font-bold">Roll</th>
                  {parts.length > 0 ? (
                    parts.map((partKey) => (
                      <th key={partKey} className="text-center px-4 py-3 font-bold">
                        {PART_LABELS[partKey]}{' '}
                        <span className="font-normal opacity-75">/ {subject?.parts?.[partKey]}</span>
                      </th>
                    ))
                  ) : (
                    <th className="text-center px-4 py-3 font-bold">
                      {subject?.name || 'Marks'}{' '}
                      {subject && <span className="font-normal opacity-75">/ {subject.full}</span>}
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {students.length === 0 ? (
                  <tr>
                    <td colSpan={parts.length + 2} className="px-4 py-8 text-center text-slate-500">
                      No students assigned to this subject yet.
                    </td>
                  </tr>
                ) : (
                  students.map((st) => (
                    <tr
                      key={st.roll}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="px-4 py-2.5 text-left">
                        <div className="flex items-center gap-2.5">
                          <span className="w-7 h-7 rounded-full bg-gradient-to-br from-[var(--accent)] to-[var(--accent-2)] text-[var(--accent-fg)] flex items-center justify-center text-[11px] font-bold shrink-0">
                            {getInitials(st.name)}
                          </span>
                          <div>
                            <span className="font-semibold">{st.name}</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-center font-num text-slate-600 dark:text-slate-300">
                        {st.roll}
                      </td>
                      {(parts.length > 0 ? parts : [null]).map((partKey: PartKey | null) => {
                        const maxVal =
                          partKey && subject
                            ? subject.parts?.[partKey] || 0
                            : subject?.full || 100;
                        const key = partKey ? `${st.roll}|${partKey}` : st.roll;
                        const val = draft[key] ?? '';
                        const num = Number(val);
                        const invalid = val !== '' && (Number.isNaN(num) || num < 0 || num > maxVal);
                        const low =
                          val !== '' &&
                          !invalid &&
                          num < (partKey ? Math.round(maxVal * 0.33) : Math.ceil(maxVal * 0.33));

                        return (
                          <td key={partKey || 'total'} className="px-3 py-2 text-center">
                            <input
                              data-mark="1"
                              type="number"
                              inputMode="decimal"
                              step="any"
                              placeholder={partKey ? PART_LABELS[partKey] : '0'}
                              value={val}
                              onFocus={(e) => e.currentTarget.select()}
                              onKeyDown={handleDesktopKeyDown}
                              onChange={(e) => onUpdateDraft(key, e.target.value)}
                              className={`w-24 h-10 rounded-xl border text-center font-bold font-num text-sm bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-[var(--accent)] ${
                                invalid
                                  ? 'border-rose-500 text-rose-600 dark:text-rose-400'
                                  : low
                                  ? 'border-amber-500 text-amber-600 dark:text-amber-400'
                                  : 'border-slate-200 dark:border-slate-700'
                              }`}
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Live Quick Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <b className="block text-2xl font-bold font-num">{summary.hi}</b>
          <span className="text-xs text-slate-500 dark:text-slate-400">Highest total</span>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <b className="block text-2xl font-bold font-num">{summary.lo}</b>
          <span className="text-xs text-slate-500 dark:text-slate-400">Lowest total</span>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <b className="block text-2xl font-bold font-num">{summary.avg}</b>
          <span className="text-xs text-slate-500 dark:text-slate-400">Class average</span>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4">
          <b className="block text-2xl font-bold font-num">{summary.belowPass}</b>
          <span className="text-xs text-slate-500 dark:text-slate-400">Below pass mark</span>
        </div>
      </div>

      {/* Paste from Excel / Sheets */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
        <button
          type="button"
          onClick={() => setShowPaste((v) => !v)}
          className="flex items-center gap-2 text-sm font-bold text-[var(--accent)] min-h-[40px]"
        >
          <ClipboardPaste className="w-4 h-4" />
          <span>Paste marks from Excel or Google Sheets</span>
        </button>

        {showPaste && (
          <div className="mt-3 space-y-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {parts.length > 0
                ? `One student per line in order: ${parts
                    .map((k) => PART_LABELS[k])
                    .join(', ')} (or start each line with the roll number).`
                : 'One mark per line in student order, or "roll,mark" lines.'}
            </p>
            <textarea
              rows={5}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={
                parts.length > 0
                  ? parts.map((_, idx) => [56, 24, 20][idx] || 15).join(', ')
                  : '78\n65\n91'
              }
              className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3 text-sm font-num focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            />
            <button
              type="button"
              onClick={handlePasteMarks}
              className="min-h-[42px] rounded-xl bg-gradient-to-r from-[var(--accent)] to-[var(--accent-2)] text-[var(--accent-fg)] px-4 py-2 text-sm font-semibold"
            >
              Fill marks
            </button>
          </div>
        )}
      </div>

      {/* My Account Card */}
      <div
        ref={accountRef}
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5"
      >
        <button
          type="button"
          onClick={() => setShowAccount((v) => !v)}
          className="flex items-center gap-2 text-sm font-bold text-[var(--accent)] min-h-[40px]"
        >
          <Lock className="w-4 h-4" />
          <span>My account · change your User ID or password</span>
        </button>

        {showAccount && (
          <form onSubmit={handleAccountSubmit} className="mt-4 space-y-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Your updated User ID syncs automatically with the administrator portal.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Your ID
                </label>
                <input
                  value={acctId}
                  onChange={(e) => setAcctId(e.target.value)}
                  autoCapitalize="off"
                  className="w-full min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Current password *
                </label>
                <input
                  type="password"
                  value={curPw}
                  onChange={(e) => setCurPw(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  New password (optional)
                </label>
                <input
                  type="password"
                  placeholder="At least 6 characters"
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Confirm new password
                </label>
                <input
                  type="password"
                  value={confirmPw}
                  onChange={(e) => setConfirmPw(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={acctBusy}
              className="min-h-[44px] rounded-xl bg-gradient-to-r from-[var(--accent)] to-[var(--accent-2)] text-[var(--accent-fg)] px-5 py-2 text-sm font-semibold disabled:opacity-60"
            >
              {acctBusy ? 'Updating…' : 'Update account'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
