import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Database,
  Download,
  KeyRound,
  Plus,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import type { PartKey, PortalConfig, Student, Subject } from '../types';
import { getInitials, HSC_PRESET_SUBJECTS } from '../utils/grading';

interface AdminSetupProps {
  draft: PortalConfig;
  storageMode?: 'postgres' | 'file';
  onChange: (next: PortalConfig) => void;
  onDownloadBackup: () => Promise<void>;
  onRestoreBackup: (
    payload: unknown
  ) => Promise<{ subjects: number; students: number; teachers: number }>;
  onToast: (message: string, tone?: 'ok' | 'er') => void;
}

interface SubjectRowProps {
  sub: Subject;
  idx: number;
  confirmDelete: boolean;
  onUpdateSubject: (index: number, patch: Partial<Subject>) => void;
  onUpdatePart: (index: number, key: PartKey, value: string) => void;
  onAskDelete: (index: number | null) => void;
  onDelete: (index: number) => void;
}

const SubjectRow = React.memo<SubjectRowProps>(
  ({
    sub,
    idx,
    confirmDelete,
    onUpdateSubject,
    onUpdatePart,
    onAskDelete,
    onDelete,
  }) => {
    const parts = sub.parts || { cq: sub.full, mcq: 0, pr: 0 };
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-center p-3 lg:p-1.5 rounded-xl border lg:border-0 border-slate-200 dark:border-slate-800 bg-slate-50/50 lg:bg-transparent dark:bg-slate-800/30 lg:dark:bg-transparent">
        <input
          value={sub.name}
          placeholder="Subject name"
          onChange={(e) => onUpdateSubject(idx, { name: e.target.value })}
          className="lg:col-span-5 min-h-[42px] rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
        />
        <div className="grid grid-cols-3 lg:contents gap-2">
          <label className="lg:contents block">
            <span className="lg:hidden block text-[10px] font-bold uppercase text-slate-400 mb-1">
              CQ
            </span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              aria-label="CQ max marks"
              value={parts.cq}
              onChange={(e) => onUpdatePart(idx, 'cq', e.target.value)}
              className="w-full lg:col-span-2 min-h-[42px] rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-2 text-center text-sm font-num"
            />
          </label>
          <label className="lg:contents block">
            <span className="lg:hidden block text-[10px] font-bold uppercase text-slate-400 mb-1">
              MCQ
            </span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              aria-label="MCQ max marks"
              value={parts.mcq}
              onChange={(e) => onUpdatePart(idx, 'mcq', e.target.value)}
              className="w-full lg:col-span-2 min-h-[42px] rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-2 text-center text-sm font-num"
            />
          </label>
          <label className="lg:contents block">
            <span className="lg:hidden block text-[10px] font-bold uppercase text-slate-400 mb-1">
              Practical
            </span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              aria-label="Practical max marks"
              value={parts.pr}
              onChange={(e) => onUpdatePart(idx, 'pr', e.target.value)}
              className="w-full lg:col-span-1 min-h-[42px] rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-2 text-center text-sm font-num"
            />
          </label>
        </div>
        <div className="lg:col-span-1 flex items-center justify-between lg:justify-center font-num text-sm font-bold text-slate-700 dark:text-slate-200">
          <span className="lg:hidden text-xs text-slate-500">Total:</span>
          <span>{sub.full}</span>
        </div>
        <div className="lg:col-span-1 flex justify-end">
          {confirmDelete ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onDelete(idx)}
                className="min-h-[36px] px-2.5 rounded-lg bg-rose-600 text-white text-xs font-semibold"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => onAskDelete(null)}
                className="min-h-[36px] px-2 rounded-lg text-xs text-slate-500"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              aria-label={`Remove ${sub.name}`}
              onClick={() => onAskDelete(idx)}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    );
  }
);
SubjectRow.displayName = 'SubjectRow';

interface StudentItemProps {
  student: Student;
  idx: number;
  subjects: Subject[];
  subjectNameMap: Map<string, string>;
  expanded: boolean;
  canCopyPrev: boolean;
  onToggleExpand: (idx: number) => void;
  onUpdateStudent: (index: number, patch: Partial<Student>) => void;
  onToggleSubject: (studentIdx: number, subjectId: string) => void;
  onSetSubjects: (studentIdx: number, subjectIds: string[]) => void;
  onCopyPrevious: (studentIdx: number) => void;
  onRemoveStudent: (index: number) => void;
}

const StudentItem = React.memo<StudentItemProps>(
  ({
    student,
    idx,
    subjects,
    subjectNameMap,
    expanded,
    canCopyPrev,
    onToggleExpand,
    onUpdateStudent,
    onToggleSubject,
    onSetSubjects,
    onCopyPrevious,
    onRemoveStudent,
  }) => {
    const selectedIds = student.subjects ?? [];
    const selectedSet = new Set(selectedIds);
    const validSelected = selectedIds.filter((id) => subjectNameMap.has(id));

    return (
      <div className="cv-card rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <span className="w-7 text-center text-xs font-bold text-slate-400 font-num shrink-0">
              {idx + 1}
            </span>
            <input
              value={student.name}
              placeholder="Student name"
              onChange={(e) => onUpdateStudent(idx, { name: e.target.value })}
              className="flex-1 min-w-0 min-h-[42px] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-sm font-medium"
            />
            <input
              value={student.roll}
              inputMode="numeric"
              placeholder="Roll"
              onChange={(e) => onUpdateStudent(idx, { roll: e.target.value })}
              className="w-24 shrink-0 min-h-[42px] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-center text-sm font-num"
            />
          </div>

          <div className="flex items-center gap-2 justify-between sm:justify-end">
            <button
              type="button"
              onClick={() => onToggleExpand(idx)}
              className={`min-h-[40px] flex items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                expanded
                  ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-slate-900 dark:text-white'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
              }`}
            >
              <span>Subjects ({validSelected.length})</span>
              {expanded ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              type="button"
              aria-label={`Remove ${student.name || 'student'}`}
              onClick={() => onRemoveStudent(idx)}
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Selected Subject Summary Line when Collapsed */}
        {!expanded && (
          <div className="pl-9 text-xs text-slate-600 dark:text-slate-300">
            {validSelected.length === 0 ? (
              <button
                type="button"
                onClick={() => onToggleExpand(idx)}
                className="text-amber-600 dark:text-amber-400 font-semibold hover:underline"
              >
                No subjects selected — tap to choose subjects
              </button>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {validSelected.map((id) => (
                  <span
                    key={id}
                    className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-[11px] font-medium"
                  >
                    {subjectNameMap.get(id)}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Expanded Per-Student Subject Checklist */}
        {expanded && (
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Tap subjects for {student.name || `Roll ${student.roll || idx + 1}`}:
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {canCopyPrev && (
                  <button
                    type="button"
                    onClick={() => onCopyPrevious(idx)}
                    className="min-h-[34px] flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-[11px] font-semibold"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Copy prev</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onSetSubjects(idx, subjects.map((s) => s.id))}
                  className="min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-[11px] font-semibold"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => onSetSubjects(idx, [])}
                  className="min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-[11px] font-semibold text-slate-500"
                >
                  Clear
                </button>
              </div>
            </div>

            {subjects.length === 0 ? (
              <p className="text-xs text-slate-500">Add subjects in Section 02 first.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                {subjects.map((sub) => {
                  const checked = selectedSet.has(sub.id);
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => onToggleSubject(idx, sub.id)}
                      className={`min-h-[42px] flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                        checked
                          ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                          checked
                            ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                      <span className="truncate">{sub.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }
);
StudentItem.displayName = 'StudentItem';

export const AdminSetup: React.FC<AdminSetupProps> = ({
  draft,
  storageMode = 'file',
  onChange,
  onDownloadBackup,
  onRestoreBackup,
  onToast,
}) => {
  const [newTeacherId, setNewTeacherId] = useState('');
  const [newTeacherPw, setNewTeacherPw] = useState('');
  const [newTeacherSub, setNewTeacherSub] = useState(draft.subjects[0]?.id || '');
  const [resettingIndex, setResettingIndex] = useState<number | null>(null);
  const [resetPwValue, setResetPwValue] = useState('');
  const [confirmDeleteSub, setConfirmDeleteSub] = useState<number | null>(null);
  const [expandedStudentIdx, setExpandedStudentIdx] = useState<number | null>(0);
  const [bulkCommonSubId, setBulkCommonSubId] = useState('');
  const [bulkText, setBulkText] = useState('');
  const [showBulk, setShowBulk] = useState(false);
  const [downloadingBackup, setDownloadingBackup] = useState(false);
  const [restoringBackup, setRestoringBackup] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<{
    fileName: string;
    exportedAt?: string;
    subjects: number;
    students: number;
    teachers: number;
    payload: unknown;
  } | null>(null);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  const draftRef = useRef(draft);
  draftRef.current = draft;

  const subjectNameMap = useMemo(
    () => new Map(draft.subjects.map((s) => [s.id, s.name])),
    [draft.subjects]
  );

  const updateSubject = useCallback(
    (index: number, patch: Partial<Subject>) => {
      const cur = draftRef.current;
      const subjects = cur.subjects.map((s, i) => (i === index ? { ...s, ...patch } : s));
      onChange({ ...cur, subjects });
    },
    [onChange]
  );

  const updateSubjectPart = useCallback(
    (index: number, key: PartKey, value: string) => {
      const cur = draftRef.current;
      const target = cur.subjects[index];
      const parts = {
        cq: target.parts?.cq ?? target.full ?? 0,
        mcq: target.parts?.mcq ?? 0,
        pr: target.parts?.pr ?? 0,
      };
      parts[key] = Math.max(0, parseFloat(value) || 0);
      const full = Math.max(1, parts.cq + parts.mcq + parts.pr);
      const subjects = cur.subjects.map((s, i) => (i === index ? { ...s, parts, full } : s));
      onChange({ ...cur, subjects });
    },
    [onChange]
  );

  const addSubject = () => {
    const nextSub: Subject = {
      id: `s${Date.now().toString(36)}`,
      name: 'New Subject',
      full: 100,
      parts: { cq: 70, mcq: 30, pr: 0 },
    };
    onChange({ ...draft, subjects: [...draft.subjects, nextSub] });
  };

  const deleteSubject = useCallback(
    (index: number) => {
      const cur = draftRef.current;
      const removed = cur.subjects[index];
      const subjects = cur.subjects.filter((_, i) => i !== index);
      const teachers = cur.teachers.filter((t) => t.subject !== removed.id);
      const students = cur.students.map((st) => ({
        ...st,
        subjects: (st.subjects || []).filter((sid) => sid !== removed.id),
      }));
      setConfirmDeleteSub(null);
      onChange({ ...cur, subjects, teachers, students });
    },
    [onChange]
  );

  const loadHscPreset = () => {
    const existingNames = new Set(draft.subjects.map((s) => s.name.trim().toLowerCase()));
    const existingIds = new Set(draft.subjects.map((s) => s.id));
    const added: Subject[] = [];
    let counter = 0;

    for (const item of HSC_PRESET_SUBJECTS) {
      if (existingNames.has(item.name.toLowerCase())) continue;
      let id = item.id;
      while (existingIds.has(id)) {
        counter++;
        id = `${item.id}_${counter}`;
      }
      existingIds.add(id);
      added.push({
        id,
        name: item.name,
        full: item.cq + item.mcq + item.pr,
        parts: { cq: item.cq, mcq: item.mcq, pr: item.pr },
      });
    }

    if (added.length === 0) {
      onToast('All HSC 1st Year preset subjects are already added', 'ok');
      return;
    }

    onChange({ ...draft, subjects: [...draft.subjects, ...added] });
    onToast(`Added ${added.length} HSC 1st Year subjects`, 'ok');
  };

  const addTeacher = () => {
    const id = newTeacherId.trim();
    const subjectId = newTeacherSub || draft.subjects[0]?.id || '';
    if (!id || !newTeacherPw || !subjectId) {
      onToast('Enter teacher ID, password, and subject', 'er');
      return;
    }
    if (newTeacherPw.length < 4) {
      onToast('Teacher password must be at least 4 characters', 'er');
      return;
    }
    if (
      id.toLowerCase() === 'admin' ||
      draft.teachers.some((t) => t.id.toLowerCase() === id.toLowerCase())
    ) {
      onToast('That teacher ID is not available', 'er');
      return;
    }

    onChange({
      ...draft,
      teachers: [...draft.teachers, { id, subject: subjectId, password: newTeacherPw }],
    });
    setNewTeacherId('');
    setNewTeacherPw('');
  };

  const applyResetPassword = (index: number) => {
    if (resetPwValue.length < 4) {
      onToast('Password must be at least 4 characters', 'er');
      return;
    }
    const teachers = draft.teachers.map((t, i) =>
      i === index ? { ...t, password: resetPwValue } : t
    );
    onChange({ ...draft, teachers });
    setResettingIndex(null);
    setResetPwValue('');
    onToast('New password queued — tap Submit as Admin to save', 'ok');
  };

  const updateStudent = useCallback(
    (index: number, patch: Partial<Student>) => {
      const cur = draftRef.current;
      const students = cur.students.map((item, i) => (i === index ? { ...item, ...patch } : item));
      onChange({ ...cur, students });
    },
    [onChange]
  );

  const toggleStudentSubject = useCallback(
    (studentIdx: number, subjectId: string) => {
      const cur = draftRef.current;
      const st = cur.students[studentIdx];
      if (!st) return;
      const currentList = st.subjects || [];
      const exists = currentList.includes(subjectId);
      const nextSubjects = exists
        ? currentList.filter((id) => id !== subjectId)
        : [...currentList, subjectId];
      const students = cur.students.map((item, i) =>
        i === studentIdx ? { ...item, subjects: nextSubjects } : item
      );
      onChange({ ...cur, students });
    },
    [onChange]
  );

  const setStudentSubjects = useCallback(
    (studentIdx: number, subjectIds: string[]) => {
      const cur = draftRef.current;
      const students = cur.students.map((item, i) =>
        i === studentIdx ? { ...item, subjects: subjectIds } : item
      );
      onChange({ ...cur, students });
    },
    [onChange]
  );

  const copyPreviousStudentSubjects = useCallback(
    (studentIdx: number) => {
      if (studentIdx <= 0) return;
      const cur = draftRef.current;
      const prevSubjects = cur.students[studentIdx - 1]?.subjects || [];
      const students = cur.students.map((item, i) =>
        i === studentIdx ? { ...item, subjects: [...prevSubjects] } : item
      );
      onChange({ ...cur, students });
    },
    [onChange]
  );

  const removeStudent = useCallback(
    (index: number) => {
      const cur = draftRef.current;
      setExpandedStudentIdx((prev) => (prev === index ? null : prev !== null && prev > index ? prev - 1 : prev));
      onChange({
        ...cur,
        students: cur.students.filter((_, i) => i !== index),
      });
    },
    [onChange]
  );

  const handleToggleExpand = useCallback((idx: number) => {
    setExpandedStudentIdx((prev) => (prev === idx ? null : idx));
  }, []);

  const addStudent = () => {
    const nextIdx = draft.students.length;
    onChange({
      ...draft,
      students: [...draft.students, { roll: '', name: '', subjects: [] }],
    });
    setExpandedStudentIdx(nextIdx);
  };

  const applySubjectToAllStudents = () => {
    const targetSubId = bulkCommonSubId || draft.subjects[0]?.id;
    if (!targetSubId) return;
    const subName = subjectNameMap.get(targetSubId) || 'Subject';
    const students = draft.students.map((st) => {
      const list = st.subjects || [];
      if (list.includes(targetSubId)) return st;
      return { ...st, subjects: [...list, targetSubId] };
    });
    onChange({ ...draft, students });
    onToast(`Assigned "${subName}" to all ${students.length} students`, 'ok');
  };

  const pasteStudents = () => {
    const subjectByName = new Map(
      draft.subjects.map((s) => [s.name.trim().toLowerCase(), s.id])
    );
    const parsed: Student[] = [];
    for (const line of bulkText.split('\n')) {
      const parts = line
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
      if (parts.length < 2) continue;
      const roll = parts.shift()!;
      const maybeSubsRaw = parts.length > 1 ? parts[parts.length - 1] : '';
      let assigned: string[] = [];
      if (maybeSubsRaw.includes('|')) {
        parts.pop();
        assigned = maybeSubsRaw
          .split('|')
          .map((token) => subjectByName.get(token.trim().toLowerCase()))
          .filter((id): id is string => Boolean(id));
      }
      const name = parts.join(', ');
      if (roll && name) {
        parsed.push({ roll, name, subjects: assigned });
      }
    }
    if (parsed.length === 0) {
      onToast('No valid "roll,name" lines found', 'er');
      return;
    }
    onChange({ ...draft, students: [...draft.students, ...parsed] });
    setBulkText('');
    setShowBulk(false);
    onToast(`Added ${parsed.length} students`, 'ok');
  };

  const handleBackupDownload = async () => {
    setDownloadingBackup(true);
    try {
      await onDownloadBackup();
    } catch {
      // Toast already handled by parent
    } finally {
      setDownloadingBackup(false);
    }
  };

  const handleBackupFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        exportedAt?: unknown;
        portal?: {
          config?: {
            subjects?: unknown;
            students?: unknown;
            teachers?: unknown;
          };
        };
      };
      const cfg = parsed?.portal?.config;
      if (
        !cfg ||
        !Array.isArray(cfg.subjects) ||
        !Array.isArray(cfg.students) ||
        !Array.isArray(cfg.teachers)
      ) {
        onToast('Invalid portal backup file format', 'er');
        return;
      }
      setPendingRestore({
        fileName: file.name,
        exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : undefined,
        subjects: cfg.subjects.length,
        students: cfg.students.length,
        teachers: cfg.teachers.length,
        payload: parsed,
      });
    } catch {
      onToast('Could not read backup JSON file', 'er');
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore) return;
    setRestoringBackup(true);
    try {
      await onRestoreBackup(pendingRestore.payload);
      setPendingRestore(null);
    } catch {
      // Toast already handled by parent
    } finally {
      setRestoringBackup(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 01. Institute */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm">
        <div className="mb-4">
          <h2 className="text-base font-bold">01. Institute Details</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Printed on every academic report card and consolidated result sheet.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Institute Name
            </label>
            <input
              value={draft.title}
              onChange={(e) => onChange({ ...draft, title: e.target.value })}
              className="w-full min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Session / Exam Title
            </label>
            <input
              value={draft.session}
              placeholder="e.g. HSC 1st Year · Half-Yearly Exam 2026"
              onChange={(e) => onChange({ ...draft, session: e.target.value })}
              className="w-full min-h-[44px] rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-sm"
            />
          </div>
        </div>
      </section>

      {/* 02. Unified All Subjects */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-bold">02. All Subjects</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {draft.subjects.length} subjects added here · assign individual subjects per student below
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={loadHscPreset}
              className="min-h-[40px] flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 hover:border-[var(--accent)]"
            >
              <Zap className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Load HSC 1st Year Preset</span>
            </button>
            <button
              type="button"
              onClick={addSubject}
              className="min-h-[40px] flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[var(--accent)] to-[var(--accent-2)] text-[var(--accent-fg)] px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Subject</span>
            </button>
          </div>
        </div>

        {draft.subjects.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-sm text-slate-500">
            No subjects added yet. Load the HSC 1st Year preset or add subjects one by one.
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="hidden lg:grid grid-cols-12 gap-2.5 px-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <span className="col-span-5">Subject Name</span>
              <span className="col-span-2 text-center">CQ</span>
              <span className="col-span-2 text-center">MCQ</span>
              <span className="col-span-1 text-center">Prac</span>
              <span className="col-span-1 text-center">Total</span>
              <span className="col-span-1" />
            </div>

            {draft.subjects.map((sub, idx) => (
              <SubjectRow
                key={sub.id}
                sub={sub}
                idx={idx}
                confirmDelete={confirmDeleteSub === idx}
                onUpdateSubject={updateSubject}
                onUpdatePart={updateSubjectPart}
                onAskDelete={setConfirmDeleteSub}
                onDelete={deleteSubject}
              />
            ))}
          </div>
        )}
      </section>

      {/* 03. Teacher Accounts */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-4">
        <div>
          <h2 className="text-base font-bold">03. Teacher Accounts</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {draft.teachers.length} teacher accounts · teachers see only students who selected their subject
          </p>
        </div>

        <div className="space-y-2.5">
          {draft.teachers.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-5 text-center text-sm text-slate-500">
              No teacher accounts created yet. Add one below so teachers can enter marks.
            </div>
          ) : (
            draft.teachers.map((t, idx) => (
              <div
                key={t.id}
                className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span className="w-8 h-8 rounded-full bg-gradient-to-br from-[var(--accent)] to-[var(--accent-2)] text-[var(--accent-fg)] flex items-center justify-center text-xs font-bold shrink-0">
                    {getInitials(t.id)}
                  </span>
                  <div className="min-w-0">
                    <b className="block text-sm truncate">{t.id}</b>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {t.password ? 'New password queued' : 'Password encrypted'}
                    </span>
                  </div>
                </div>

                <select
                  value={t.subject}
                  onChange={(e) => {
                    const teachers = draft.teachers.map((item, i) =>
                      i === idx ? { ...item, subject: e.target.value } : item
                    );
                    onChange({ ...draft, teachers });
                  }}
                  className="min-h-[42px] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                >
                  {draft.subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>

                {resettingIndex === idx ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      placeholder="New password"
                      value={resetPwValue}
                      onChange={(e) => setResetPwValue(e.target.value)}
                      className="w-32 min-h-[40px] rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => applyResetPassword(idx)}
                      className="min-h-[40px] rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-3 text-xs font-semibold"
                    >
                      Set
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setResettingIndex(null);
                        setResetPwValue('');
                      }}
                      className="min-h-[40px] px-2 text-xs text-slate-500"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setResettingIndex(idx);
                        setResetPwValue('');
                      }}
                      className="min-h-[40px] flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Reset password</span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${t.id}`}
                      onClick={() =>
                        onChange({
                          ...draft,
                          teachers: draft.teachers.filter((_, i) => i !== idx),
                        })
                      }
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Add Teacher Form */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/30">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Teacher ID
            </label>
            <input
              value={newTeacherId}
              onChange={(e) => setNewTeacherId(e.target.value)}
              placeholder="e.g. rahim.sir"
              autoCapitalize="off"
              className="w-full min-h-[42px] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Password
            </label>
            <input
              value={newTeacherPw}
              onChange={(e) => setNewTeacherPw(e.target.value)}
              placeholder="Set password"
              className="w-full min-h-[42px] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Subject
            </label>
            <select
              value={newTeacherSub || draft.subjects[0]?.id || ''}
              onChange={(e) => setNewTeacherSub(e.target.value)}
              className="w-full min-h-[42px] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
            >
              {draft.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={addTeacher}
            className="min-h-[42px] flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[var(--accent)] to-[var(--accent-2)] text-[var(--accent-fg)] px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Teacher</span>
          </button>
        </div>
      </section>

      {/* 04. Students & Individual Subject Selection */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h2 className="text-base font-bold">04. Students &amp; Subject Selection</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {draft.students.length} students · pick exact subjects for each student individually
            </p>
          </div>
          <button
            type="button"
            onClick={addStudent}
            className="min-h-[40px] flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[var(--accent)] to-[var(--accent-2)] text-[var(--accent-fg)] px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Student</span>
          </button>
        </div>

        {/* Quick Common Subject Helper */}
        {draft.subjects.length > 0 && draft.students.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 shrink-0">
              Quick assign to all students:
            </span>
            <div className="flex items-center gap-2 flex-1">
              <select
                value={bulkCommonSubId || draft.subjects[0]?.id || ''}
                onChange={(e) => setBulkCommonSubId(e.target.value)}
                className="flex-1 min-h-[38px] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold"
              >
                {draft.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={applySubjectToAllStudents}
                className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 hover:border-[var(--accent)]"
              >
                Add to All
              </button>
            </div>
          </div>
        )}

        <div className="space-y-3">
          {draft.students.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-sm text-slate-500">
              No students added yet. Tap &ldquo;Add Student&rdquo; above.
            </div>
          ) : (
            draft.students.map((st, idx) => (
              <StudentItem
                key={idx}
                student={st}
                idx={idx}
                subjects={draft.subjects}
                subjectNameMap={subjectNameMap}
                expanded={expandedStudentIdx === idx}
                canCopyPrev={idx > 0}
                onToggleExpand={handleToggleExpand}
                onUpdateStudent={updateStudent}
                onToggleSubject={toggleStudentSubject}
                onSetSubjects={setStudentSubjects}
                onCopyPrevious={copyPreviousStudentSubjects}
                onRemoveStudent={removeStudent}
              />
            ))
          )}
        </div>

        <div>
          <button
            type="button"
            onClick={() => setShowBulk((v) => !v)}
            className="text-xs font-bold text-[var(--accent)] min-h-[36px]"
          >
            {showBulk
              ? 'Hide bulk paste'
              : 'Bulk add students: paste "roll,name" or "roll,name,Bangla|English|ICT"'}
          </button>

          {showBulk && (
            <div className="mt-2.5 space-y-2.5">
              <textarea
                rows={4}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={'104,Rahim Uddin,Bangla|English|ICT|Civics\n203,Karim Hasan,Bangla|English|Accounting'}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3 text-sm font-num"
              />
              <button
                type="button"
                onClick={pasteStudents}
                className="min-h-[40px] rounded-xl bg-gradient-to-r from-[var(--accent)] to-[var(--accent-2)] text-[var(--accent-fg)] px-4 py-2 text-xs font-semibold"
              >
                Add these students
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 05. Database & Backup */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold flex items-center gap-2">
              <Database className="w-4 h-4 text-[var(--accent)]" />
              <span>05. Database &amp; Backup</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Monitor permanent storage and download or restore a complete JSON snapshot of subjects, students, teachers, and marks.
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 border ${
              storageMode === 'postgres'
                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
                : 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-900 text-amber-700 dark:text-amber-300'
            }`}
          >
            {storageMode === 'postgres' ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>PostgreSQL Cloud Connected</span>
              </>
            ) : (
              <>
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Local File Storage</span>
              </>
            )}
          </span>
        </div>

        <div
          className={`rounded-xl border p-3.5 text-xs leading-relaxed ${
            storageMode === 'postgres'
              ? 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/70 text-emerald-800 dark:text-emerald-200'
              : 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/70 text-amber-900 dark:text-amber-200'
          }`}
        >
          {storageMode === 'postgres' ? (
            <span>
              All subjects, student enrollments, teacher logins, and marks are permanently stored in PostgreSQL and survive server restarts or redeploys.
            </span>
          ) : (
            <span>
              Currently using local file storage (<code className="font-num">data/portal-store.json</code>). On Render Free, set <code className="font-num font-bold">DATABASE_URL</code> (e.g. from Neon.tech) in Render Environment so data is permanently preserved across redeploys.
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={downloadingBackup}
            onClick={handleBackupDownload}
            className="min-h-[42px] flex items-center gap-2 rounded-xl bg-gradient-to-r from-[var(--accent)] to-[var(--accent-2)] text-[var(--accent-fg)] px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            <span>{downloadingBackup ? 'Preparing Backup…' : 'Download Full Backup (.json)'}</span>
          </button>

          <button
            type="button"
            disabled={restoringBackup}
            onClick={() => restoreInputRef.current?.click()}
            className="min-h-[42px] flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 hover:border-[var(--accent)] disabled:opacity-60"
          >
            <Upload className="w-4 h-4 text-[var(--accent)]" />
            <span>Restore from Backup (.json)</span>
          </button>

          <input
            ref={restoreInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleBackupFileSelect}
            className="hidden"
          />
        </div>

        {pendingRestore && (
          <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs space-y-1 min-w-0">
                <b className="block text-sm text-slate-900 dark:text-white truncate">
                  Ready to restore: {pendingRestore.fileName}
                </b>
                <p className="text-slate-600 dark:text-slate-300">
                  Snapshot contains <strong className="font-num">{pendingRestore.subjects}</strong> subjects,{' '}
                  <strong className="font-num">{pendingRestore.students}</strong> students, and{' '}
                  <strong className="font-num">{pendingRestore.teachers}</strong> teacher accounts
                  {pendingRestore.exportedAt
                    ? ` (exported ${new Date(pendingRestore.exportedAt).toLocaleString()})`
                    : ''}
                  . Restoring replaces all current portal data and marks.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={restoringBackup}
                onClick={handleConfirmRestore}
                className="min-h-[38px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white px-4 py-1.5 text-xs font-bold disabled:opacity-60"
              >
                {restoringBackup ? 'Restoring…' : 'Confirm Restore'}
              </button>
              <button
                type="button"
                disabled={restoringBackup}
                onClick={() => setPendingRestore(null)}
                className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
