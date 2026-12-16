import React, { memo, useDeferredValue, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  CheckCircle2,
  Download,
  FileText,
  Printer,
  Search,
  Users,
} from 'lucide-react';
import { useIsMobile } from '../hooks/useIsMobile';
import type { PortalConfig, Student, StudentStats, Subject } from '../types';
import {
  activeParts,
  appliesToStudent,
  computeGroupRanks,
  computeStudentStats,
  exportResultsCsv,
  getInitials,
  getPartMark,
  getSubjectMark,
  gradeLetter,
  gradePoint,
  gradeToneClass,
  hasSubjectFail,
} from '../utils/grading';

interface AdminResultSheetProps {
  config: PortalConfig;
  marks: Record<string, Record<string, number>>;
  meta: Record<string, string>;
  onOpenCard: (studentIndex: number) => void;
  onPrintSheet: () => void;
  onPrintAllCards: () => void;
  onGoSetup: () => void;
}

const GRADE_BUCKETS = ['A+', 'A', 'A-', 'B', 'C', 'D', 'F'];

interface MobileStudentCardProps {
  idx: number;
  student: Student;
  stats: StudentStats;
  rank?: number;
  subjects: Subject[];
  marks: Record<string, Record<string, number>>;
  onOpenCard: (idx: number) => void;
}

const MobileStudentCard = memo<MobileStudentCardProps>(
  ({ idx, student, stats, rank, subjects, marks, onOpenCard }) => {
    const relevant = subjects.filter((s) => appliesToStudent(s, student));
    return (
      <button
        type="button"
        onClick={() => onOpenCard(idx)}
        className="cv-card w-full text-left rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-800 p-4 active:scale-[0.985] transition-transform"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-base font-extrabold text-[var(--accent)] font-num w-7 shrink-0">
              {rank ? `#${rank}` : '–'}
            </span>
            <div className="min-w-0">
              <b className="block text-sm truncate">{student.name}</b>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Roll {student.roll} · {relevant.length} subjects
              </span>
            </div>
          </div>
          <span
            className={`text-xs font-bold whitespace-nowrap shrink-0 ${
              !stats.all
                ? 'text-slate-500 dark:text-slate-400'
                : stats.fail
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {!stats.all ? 'Pending' : stats.fail ? 'Fail' : 'Pass'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 my-3">
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 py-2 px-2 text-center">
            <span className="block text-[10px] font-semibold uppercase text-slate-400">Total</span>
            <b className="text-sm font-num">{stats.tot}</b>
          </div>
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 py-2 px-2 text-center">
            <span className="block text-[10px] font-semibold uppercase text-slate-400">
              Percent
            </span>
            <b className="text-sm font-num">
              {stats.all && stats.fm ? `${((stats.tot / stats.fm) * 100).toFixed(1)}%` : '–'}
            </b>
          </div>
          <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 py-2 px-2 text-center">
            <span className="block text-[10px] font-semibold uppercase text-slate-400">GPA</span>
            <b className="text-sm font-num">
              {stats.gpa === null ? '–' : stats.gpa.toFixed(2)}
            </b>
          </div>
        </div>

        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
          {relevant.map((s) => {
            const val = getSubjectMark(s, student.roll, marks);
            const failed = val !== undefined && hasSubjectFail(s, student.roll, marks);
            return (
              <span key={s.id} className="tabular-nums">
                {s.name}:{' '}
                <b className={failed ? 'text-rose-600 dark:text-rose-400' : ''}>
                  {val === undefined ? '–' : val}
                </b>
              </span>
            );
          })}
        </div>
      </button>
    );
  }
);
MobileStudentCard.displayName = 'MobileStudentCard';

export const AdminResultSheet: React.FC<AdminResultSheetProps> = ({
  config,
  marks,
  meta,
  onOpenCard,
  onPrintSheet,
  onPrintAllCards,
  onGoSetup,
}) => {
  const isMobile = useIsMobile();
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [statusFilter, setStatusFilter] = useState<'All' | 'Pass' | 'Fail' | 'Pending'>('All');

  const subjects = config.subjects;
  const students = config.students;

  const ranks = useMemo(
    () => computeGroupRanks(subjects, students, marks),
    [subjects, students, marks]
  );

  const studentRows = useMemo(
    () =>
      students.map((st, idx) => ({
        idx,
        student: st,
        stats: computeStudentStats(subjects, st, marks),
        rank: ranks[String(st.roll)],
        subjectCount: subjects.filter((s) => appliesToStudent(s, st)).length,
      })),
    [students, subjects, marks, ranks]
  );

  const filteredRows = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return studentRows.filter(({ student, stats }) => {
      if (statusFilter === 'Pass' && (!stats.all || stats.fail)) return false;
      if (statusFilter === 'Fail' && (!stats.all || !stats.fail)) return false;
      if (statusFilter === 'Pending' && stats.all) return false;
      if (!q) return true;
      return (
        student.name.toLowerCase().includes(q) ||
        String(student.roll).toLowerCase().includes(q)
      );
    });
  }, [studentRows, deferredSearch, statusFilter]);

  const completedRows = useMemo(
    () => studentRows.filter((r) => r.stats.all),
    [studentRows]
  );

  const submittedCount = subjects.filter((s) => Boolean(meta[s.id])).length;
  const passRate = completedRows.length
    ? `${Math.round(
        (completedRows.filter((r) => !r.stats.fail).length / completedRows.length) * 100
      )}%`
    : '–';

  const topScorer = useMemo(() => {
    if (!completedRows.length) return null;
    return completedRows
      .slice()
      .sort((a, b) => b.stats.tot / (b.stats.fm || 1) - a.stats.tot / (a.stats.fm || 1))[0];
  }, [completedRows]);

  const failingItems = useMemo(() => {
    const list: Array<{ roll: string; name: string; failedSubjects: string[] }> = [];
    for (const st of students) {
      const failed = subjects
        .filter((s) => appliesToStudent(s, st) && hasSubjectFail(s, st.roll, marks))
        .map((s) => s.name);
      if (failed.length > 0) {
        list.push({ roll: st.roll, name: st.name, failedSubjects: failed });
      }
    }
    return list;
  }, [students, subjects, marks]);

  const gradeDistribution = useMemo(() => {
    const counts: Record<string, number> = {};
    GRADE_BUCKETS.forEach((g) => (counts[g] = 0));
    completedRows.forEach((r) => {
      if (r.stats.gpa !== null) {
        const letter = gradeLetter(r.stats.gpa);
        if (counts[letter] !== undefined) counts[letter]++;
      }
    });
    const maxCount = Math.max(1, ...Object.values(counts));
    return { counts, maxCount };
  }, [completedRows]);

  const subjectAverages = useMemo(
    () =>
      subjects.map((s) => {
        const vals = students
          .filter((st) => appliesToStudent(s, st))
          .map((st) => getSubjectMark(s, st.roll, marks))
          .filter((v): v is number => v !== undefined);
        const avgPct = vals.length
          ? (vals.reduce((a, b) => a + b, 0) / vals.length / s.full) * 100
          : null;
        return { id: s.id, name: s.name, avgPct };
      }),
    [subjects, students, marks]
  );

  const topPerformers = useMemo(
    () =>
      completedRows
        .slice()
        .sort((a, b) => b.stats.tot / (b.stats.fm || 1) - a.stats.tot / (a.stats.fm || 1))
        .slice(0, 5),
    [completedRows]
  );

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
          <Users className="w-5 h-5 text-[var(--accent)] mb-2" />
          <b className="block text-2xl font-bold font-num">{students.length}</b>
          <span className="text-xs text-slate-500 dark:text-slate-400">Students</span>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
          <FileText className="w-5 h-5 text-[var(--accent)] mb-2" />
          <b className="block text-2xl font-bold font-num">{subjects.length}</b>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Subjects · {config.teachers.length} teachers
          </span>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
          <CheckCircle2 className="w-5 h-5 text-[var(--accent)] mb-2" />
          <b className="block text-2xl font-bold font-num">
            {submittedCount}/{subjects.length}
          </b>
          <span className="text-xs text-slate-500 dark:text-slate-400">Subjects submitted</span>
          <div className="mt-2 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-2)] transition-transform duration-300 origin-left"
              style={{
                transform: `scaleX(${subjects.length ? submittedCount / subjects.length : 0})`,
              }}
            />
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
          <BarChart3 className="w-5 h-5 text-[var(--accent)] mb-2" />
          <b className="block text-2xl font-bold font-num">{passRate}</b>
          <span className="text-xs text-slate-500 dark:text-slate-400">Pass rate</span>
        </div>

        <div className="col-span-2 md:col-span-1 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm">
          <Award className="w-5 h-5 text-[var(--accent)] mb-2" />
          <b className="block text-base font-bold truncate py-0.5">
            {topScorer ? topScorer.student.name : '–'}
          </b>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {topScorer ? `Top scorer · ${topScorer.stats.tot} marks` : 'Top scorer'}
          </span>
        </div>
      </div>

      {/* Main Consolidated Result Table Card */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <h2 className="text-lg font-bold">Result Sheet</h2>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 overflow-x-auto max-w-full">
              {(['All', 'Pass', 'Fail', 'Pending'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors min-h-[34px] ${
                    statusFilter === status
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-initial sm:w-56">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student or roll…"
                className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
            </div>

            <button
              type="button"
              onClick={() => exportResultsCsv(subjects, students, marks)}
              className="min-h-[42px] flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold hover:border-slate-400 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>

            <button
              type="button"
              onClick={onPrintSheet}
              className="min-h-[42px] flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold hover:border-slate-400 whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Sheet</span>
            </button>

            <button
              type="button"
              onClick={onPrintAllCards}
              className="min-h-[42px] flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold hover:border-slate-400 whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>All Cards</span>
            </button>
          </div>
        </div>

        {/* Mount ONLY mobile cards on phone, or ONLY desktop table on desktop */}
        {isMobile ? (
          <div className="space-y-3">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Tap any student card to view or print their report card
            </div>
            {filteredRows.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-500">
                {students.length === 0 ? (
                  <div className="space-y-3">
                    <p>No students added yet.</p>
                    <button
                      type="button"
                      onClick={onGoSetup}
                      className="min-h-[42px] rounded-xl bg-gradient-to-r from-[var(--accent)] to-[var(--accent-2)] text-[var(--accent-fg)] px-4 py-2 text-xs font-semibold"
                    >
                      Open Setup
                    </button>
                  </div>
                ) : (
                  'No students match your search.'
                )}
              </div>
            ) : (
              filteredRows.map(({ idx, student, stats, rank }) => (
                <MobileStudentCard
                  key={student.roll}
                  idx={idx}
                  student={student}
                  stats={stats}
                  rank={rank}
                  subjects={subjects}
                  marks={marks}
                  onOpenCard={onOpenCard}
                />
              ))
            )}
          </div>
        ) : (
          <div className="overflow-auto border border-slate-200 dark:border-slate-800 rounded-xl max-h-[64vh]">
            <table className="w-full border-collapse text-xs sm:text-sm">
              <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-3 py-3 text-center font-bold">Rank</th>
                  <th className="px-3 py-3 text-left font-bold min-w-[180px] sticky left-0 bg-slate-100 dark:bg-slate-800 z-20">
                    Student
                  </th>
                  <th className="px-3 py-3 text-center font-bold">Roll</th>
                  {subjects.map((s) => (
                    <th key={s.id} className="px-3 py-2.5 text-center font-bold whitespace-nowrap">
                      <div>{s.name}</div>
                      <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                        /{s.full} ·{' '}
                        {meta[s.id] ? (
                          <span className="text-emerald-600 dark:text-emerald-400">Submitted</span>
                        ) : (
                          'Pending'
                        )}
                      </div>
                    </th>
                  ))}
                  <th className="px-3 py-3 text-center font-bold">Total</th>
                  <th className="px-3 py-3 text-center font-bold">%</th>
                  <th className="px-3 py-3 text-center font-bold">GPA</th>
                  <th className="px-3 py-3 text-center font-bold">Result</th>
                  <th className="px-3 py-3 text-center font-bold" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={subjects.length + 8}
                      className="px-4 py-10 text-center text-slate-500"
                    >
                      {students.length === 0 ? (
                        <div className="space-y-3">
                          <p>No students added yet.</p>
                          <button
                            type="button"
                            onClick={onGoSetup}
                            className="min-h-[42px] rounded-xl bg-gradient-to-r from-[var(--accent)] to-[var(--accent-2)] text-[var(--accent-fg)] px-4 py-2 text-xs font-semibold"
                          >
                            Open Setup
                          </button>
                        </div>
                      ) : (
                        'No students match your search.'
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredRows.map(({ idx, student, stats, rank, subjectCount }) => (
                    <tr
                      key={student.roll}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="px-3 py-2.5 text-center font-num font-bold">
                        {rank ? `#${rank}` : '–'}
                      </td>
                      <td className="px-3 py-2.5 text-left sticky left-0 bg-white dark:bg-slate-900">
                        <div className="flex items-center gap-2.5">
                          <span className="w-7 h-7 rounded-full bg-gradient-to-br from-[var(--accent)] to-[var(--accent-2)] text-[var(--accent-fg)] flex items-center justify-center text-[11px] font-bold shrink-0">
                            {getInitials(student.name)}
                          </span>
                          <div className="min-w-0">
                            <span className="font-semibold block truncate max-w-[160px]">
                              {student.name}
                            </span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              {subjectCount} subjects
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-center font-num text-slate-600 dark:text-slate-300">
                        {student.roll}
                      </td>

                      {subjects.map((s) => {
                        if (!appliesToStudent(s, student)) {
                          return (
                            <td
                              key={s.id}
                              className="px-3 py-2.5 text-center text-slate-400 text-xs"
                            >
                              N/A
                            </td>
                          );
                        }
                        const val = getSubjectMark(s, student.roll, marks);
                        if (val === undefined) {
                          return (
                            <td key={s.id} className="px-3 py-2.5 text-center text-slate-400">
                              –
                            </td>
                          );
                        }
                        const parts = activeParts(s);
                        const failed = hasSubjectFail(s, student.roll, marks);
                        const gp = failed ? 0 : gradePoint(val, s.full);
                        return (
                          <td key={s.id} className="px-3 py-2.5 text-center tabular-nums">
                            <span
                              className={`inline-block rounded-lg px-2 py-0.5 text-xs font-bold ${gradeToneClass(
                                gp
                              )}`}
                            >
                              {val}
                            </span>
                            {parts.length > 0 && (
                              <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 whitespace-nowrap">
                                {parts
                                  .map((k) => {
                                    const pv = getPartMark(s.id, k, student.roll, marks);
                                    return pv === undefined ? '–' : pv;
                                  })
                                  .join(' · ')}
                              </div>
                            )}
                          </td>
                        );
                      })}

                      <td className="px-3 py-2.5 text-center font-bold font-num">{stats.tot}</td>
                      <td className="px-3 py-2.5 text-center font-num">
                        {stats.all && stats.fm
                          ? `${((stats.tot / stats.fm) * 100).toFixed(1)}%`
                          : '–'}
                      </td>
                      <td className="px-3 py-2.5 text-center tabular-nums">
                        {stats.gpa === null ? (
                          <span className="text-slate-400">–</span>
                        ) : (
                          <span
                            className={`inline-block rounded-lg px-2 py-0.5 text-xs font-bold ${gradeToneClass(
                              stats.gpa
                            )}`}
                          >
                            {stats.gpa.toFixed(2)} · {gradeLetter(stats.gpa)}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <span
                          className={`text-xs font-bold ${
                            !stats.all
                              ? 'text-slate-500 dark:text-slate-400'
                              : stats.fail
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {!stats.all ? 'Pending' : stats.fail ? 'Fail' : 'Pass'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenCard(idx)}
                          className="min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs font-semibold hover:border-[var(--accent)] whitespace-nowrap shrink-0"
                        >
                          Report card
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        <p className="text-xs text-slate-500 dark:text-slate-400">
          GPA scale: 80+ A+ (5.00) · 70+ A (4.00) · 60+ A- (3.50) · 50+ B (3.00) · 40+ C (2.00) ·
          33+ D (1.00) · below 33 F (0.00). Any failing subject or part sets GPA to 0.
        </p>
      </div>

      {/* Insights & Tracking */}
      {subjects.length > 0 && students.length > 0 && (
        <div className="space-y-4 no-print">
          <h3 className="text-xs font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
            Insights &amp; Tracking
          </h3>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Submission Tracker */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
              <h4 className="text-sm font-bold mb-3">Submission tracker</h4>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {subjects.map((s) => {
                  const relevant = students.filter((st) => appliesToStudent(s, st));
                  const filled = relevant.filter(
                    (st) => getSubjectMark(s, st.roll, marks) !== undefined
                  ).length;
                  const teacherIds = config.teachers
                    .filter((t) => t.subject === s.id)
                    .map((t) => t.id)
                    .join(', ');
                  const submitted = Boolean(meta[s.id]);

                  return (
                    <div
                      key={s.id}
                      className="py-2.5 grid grid-cols-1 sm:grid-cols-12 items-center gap-2"
                    >
                      <div className="sm:col-span-5 min-w-0">
                        <b className="block text-xs truncate">{s.name}</b>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {teacherIds || 'No teacher'} · {filled}/{relevant.length} students
                        </span>
                      </div>
                      <div className="sm:col-span-5 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-2)] origin-left"
                          style={{
                            transform: `scaleX(${relevant.length ? filled / relevant.length : 0})`,
                          }}
                        />
                      </div>
                      <div className="sm:col-span-2 text-right text-[11px] font-bold">
                        <span
                          className={
                            submitted
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }
                        >
                          {submitted ? 'Submitted' : 'Pending'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Needs Attention */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-sm font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-500" />
                  <span>Needs attention</span>
                </h4>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {failingItems.length} students
                </span>
              </div>

              {failingItems.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
                  No failing marks recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-64 overflow-y-auto">
                  {failingItems.slice(0, 20).map((item) => (
                    <div key={item.roll} className="py-2 text-xs flex justify-between gap-3">
                      <span className="font-semibold">
                        {item.name}{' '}
                        <span className="text-slate-400 font-num">({item.roll})</span>
                      </span>
                      <span className="text-rose-600 dark:text-rose-400 text-right">
                        {item.failedSubjects.join(', ')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Grade Distribution */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
              <h4 className="text-sm font-bold mb-4">Grade distribution</h4>
              <div className="flex items-end gap-2.5 h-36">
                {GRADE_BUCKETS.map((g) => {
                  const count = gradeDistribution.counts[g] || 0;
                  const heightPct = (count / gradeDistribution.maxCount) * 100;
                  return (
                    <div
                      key={g}
                      className="flex-1 h-full flex flex-col justify-end items-center gap-1"
                    >
                      <span className="text-xs font-bold font-num">{count}</span>
                      <div
                        className="w-full rounded-t-lg bg-gradient-to-t from-[var(--accent)] to-[var(--accent-2)] min-h-[4px]"
                        style={{ height: `${Math.max(4, heightPct)}%` }}
                      />
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {g}
                      </span>
                    </div>
                  );
                })}
              </div>
              {completedRows.length === 0 && (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Appears once all subject marks for at least one student are completed.
                </p>
              )}
            </div>

            {/* Subject Averages */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
              <h4 className="text-sm font-bold mb-3">Subject averages</h4>
              <div className="space-y-2.5">
                {subjectAverages.map((item) => (
                  <div key={item.id} className="grid grid-cols-12 items-center gap-2 text-xs">
                    <span className="col-span-5 truncate">{item.name}</span>
                    <div className="col-span-5 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-2)] origin-left"
                        style={{ transform: `scaleX(${(item.avgPct || 0) / 100})` }}
                      />
                    </div>
                    <b className="col-span-2 text-right font-num">
                      {item.avgPct === null ? '–' : `${item.avgPct.toFixed(0)}%`}
                    </b>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Top Performers */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5">
            <h4 className="text-sm font-bold mb-3">Top performers</h4>
            {topPerformers.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-4 text-center">
                Appears once complete results are available.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {topPerformers.map((entry, idx) => (
                  <div key={entry.student.roll} className="py-2.5 flex items-center gap-3">
                    <span className="w-6 text-center font-bold font-num text-sm">#{idx + 1}</span>
                    <span className="w-8 h-8 rounded-full bg-gradient-to-br from-[var(--accent)] to-[var(--accent-2)] text-[var(--accent-fg)] flex items-center justify-center text-xs font-bold shrink-0">
                      {getInitials(entry.student.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <b className="block text-sm truncate">{entry.student.name}</b>
                      <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        Roll {entry.student.roll} · {entry.subjectCount} subjects
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      <b className="text-sm">
                        {((entry.stats.tot / (entry.stats.fm || 1)) * 100).toFixed(1)}%
                      </b>
                      {entry.stats.gpa !== null && (
                        <span
                          className={`rounded-lg px-2 py-0.5 text-xs font-bold ${gradeToneClass(
                            entry.stats.gpa
                          )}`}
                        >
                          {entry.stats.gpa.toFixed(2)}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
