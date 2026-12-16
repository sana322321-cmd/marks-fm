import React, { useState } from 'react';
import { Printer, X } from 'lucide-react';
import type { PortalConfig, Student, Subject } from '../types';
import {
  appliesToStudent,
  COLLEGE_LOCATION,
  COLLEGE_NAME,
  computeGroupRanks,
  computeStudentStats,
  getPartMark,
  getSubjectMark,
  gradeLetter,
  gradePoint,
  hasPartFail,
  hasSubjectFail,
} from '../utils/grading';

interface ReportCardBodyProps {
  student: Student;
  config: PortalConfig;
  marks: Record<string, Record<string, number>>;
  ranks: Record<string, number>;
  groupCount: number;
}

export const ReportCardBody: React.FC<ReportCardBodyProps> = ({
  student,
  config,
  marks,
  ranks,
  groupCount,
}) => {
  const [logoFailed, setLogoFailed] = useState(false);
  const relevantSubjects = config.subjects.filter((s) => appliesToStudent(s, student));
  const stats = computeStudentStats(config.subjects, student, marks);
  const rank = ranks[String(student.roll)];
  const pct = stats.all && stats.fm ? (stats.tot / stats.fm) * 100 : null;
  const verdict = !stats.all
    ? { label: 'INCOMPLETE', color: '#64748b' }
    : stats.fail
    ? { label: 'FAILED', color: '#be123c' }
    : { label: 'PASSED', color: '#047857' };

  const renderPartCell = (s: Subject, part: 'cq' | 'mcq' | 'pr') => {
    const max = s.parts?.[part] || 0;
    if (!max) return <td className="text-slate-300">—</td>;
    const val = getPartMark(s.id, part, student.roll, marks);
    const failed = val !== undefined && val < Math.round(max * 0.33);
    return (
      <td className={`tabular-nums ${failed ? 'text-rose-700 font-bold' : ''}`}>
        {val === undefined ? '—' : val}
        <small className="text-[9.5px] text-slate-400 ml-0.5 hidden sm:inline">/{max}</small>
      </td>
    );
  };

  return (
    <div className="rc-sheet">
      <div className="rc-border">
        <div className="rc-inner">
          {!logoFailed && (
            <div className="rc-watermark">
              <img src="/college-logo.webp" alt="" decoding="async" referrerPolicy="no-referrer" />
            </div>
          )}

          <div className="text-center relative">
            <div className="w-20 h-20 sm:w-24 sm:h-24 mx-auto mb-3 rounded-full bg-white p-0.5 border-2 border-[#b8892d] shadow overflow-hidden flex items-center justify-center">
              {!logoFailed ? (
                <img
                  src="/college-logo.webp"
                  alt={config.title || COLLEGE_NAME}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoFailed(true)}
                  className="w-full h-full object-contain rounded-full"
                />
              ) : (
                <span className="font-display font-bold text-[#0f1b3d]">DMUK</span>
              )}
            </div>
            <h3 className="font-display text-xl sm:text-2xl font-bold text-[#0f1b3d]">
              {config.title || COLLEGE_NAME}
            </h3>
            <div className="text-xs text-[#5b6684] mt-0.5">{COLLEGE_LOCATION}</div>
            {config.session && (
              <div className="text-xs text-[#5b6684] mt-0.5">{config.session}</div>
            )}
            <div className="flex items-center gap-3 my-4">
              <span className="flex-1 h-px bg-gradient-to-r from-transparent to-[#b8892d]" />
              <span className="text-[11px] font-extrabold tracking-[4px] text-[#b8892d]">
                ACADEMIC REPORT CARD
              </span>
              <span className="flex-1 h-px bg-gradient-to-l from-transparent to-[#b8892d]" />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-4 relative">
            <div className="bg-[#f6f1e4] rounded-lg px-3 py-2 border border-[#e6dfcc]">
              <span className="block text-[9.5px] font-bold uppercase tracking-wider text-[#7a8199]">
                Student name
              </span>
              <b className="text-[13px] text-[#0f1b3d]">{student.name}</b>
            </div>
            <div className="bg-[#f6f1e4] rounded-lg px-3 py-2 border border-[#e6dfcc]">
              <span className="block text-[9.5px] font-bold uppercase tracking-wider text-[#7a8199]">
                Roll number
              </span>
              <b className="text-[13px] text-[#0f1b3d] tabular-nums">{student.roll}</b>
            </div>
            <div className="bg-[#f6f1e4] rounded-lg px-3 py-2 border border-[#e6dfcc]">
              <span className="block text-[9.5px] font-bold uppercase tracking-wider text-[#7a8199]">
                Subjects
              </span>
              <b className="text-[13px] text-[#0f1b3d] tabular-nums">
                {relevantSubjects.length} Assigned
              </b>
            </div>
            <div className="bg-[#f6f1e4] rounded-lg px-3 py-2 border border-[#e6dfcc]">
              <span className="block text-[9.5px] font-bold uppercase tracking-wider text-[#7a8199]">
                Merit rank
              </span>
              <b className="text-[13px] text-[#0f1b3d] tabular-nums">
                {rank ? `${rank} of ${groupCount}` : '—'}
              </b>
            </div>
          </div>

          <table className="rc-table">
            <thead>
              <tr>
                <th className="left">Subject</th>
                <th>CQ</th>
                <th>MCQ</th>
                <th>Practical</th>
                <th>Total</th>
                <th>%</th>
                <th>GP</th>
                <th>Grade</th>
              </tr>
            </thead>
            <tbody>
              {relevantSubjects.map((s) => {
                const val = getSubjectMark(s, student.roll, marks);
                const failed =
                  val !== undefined &&
                  (hasPartFail(s, student.roll, marks) || gradePoint(val, s.full) === 0);
                const gp = val === undefined ? null : failed ? 0 : gradePoint(val, s.full);
                const gradeBg =
                  gp === null
                    ? ''
                    : gp >= 5
                    ? 'bg-emerald-100 text-emerald-800'
                    : gp >= 4
                    ? 'bg-sky-100 text-sky-800'
                    : gp >= 3
                    ? 'bg-amber-100 text-amber-800'
                    : gp >= 2
                    ? 'bg-orange-100 text-orange-800'
                    : 'bg-rose-100 text-rose-800';

                return (
                  <tr key={s.id}>
                    <td className="left font-medium">{s.name}</td>
                    {renderPartCell(s, 'cq')}
                    {renderPartCell(s, 'mcq')}
                    {renderPartCell(s, 'pr')}
                    <td className="tabular-nums">
                      <b className={gp === 0 ? 'text-rose-700' : ''}>
                        {val === undefined ? '—' : val}
                      </b>
                      <small className="text-[9.5px] text-slate-400 ml-0.5 hidden sm:inline">
                        /{s.full}
                      </small>
                    </td>
                    <td className="tabular-nums">
                      {val === undefined ? '' : `${((val / s.full) * 100).toFixed(0)}%`}
                    </td>
                    <td className="tabular-nums">{gp === null ? '' : gp.toFixed(2)}</td>
                    <td>
                      {gp !== null && (
                        <span
                          className={`inline-block min-w-[32px] rounded px-1.5 py-0.5 text-[11px] font-bold ${gradeBg}`}
                        >
                          {gradeLetter(gp)}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td className="left">Total</td>
                <td />
                <td />
                <td />
                <td className="tabular-nums">
                  {stats.tot}
                  <small className="text-[10px] text-slate-500 font-semibold ml-0.5">
                    /{stats.fm}
                  </small>
                </td>
                <td className="tabular-nums">{pct === null ? '' : `${pct.toFixed(1)}%`}</td>
                <td />
                <td />
              </tr>
            </tfoot>
          </table>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4 relative">
            <div className="text-center border border-[#e0d6b8] rounded-xl py-2.5 px-2 bg-white">
              <span className="block text-[9.5px] font-bold uppercase tracking-wider text-[#7a8199]">
                Percentage
              </span>
              <b className="text-lg text-[#0f1b3d] tabular-nums">
                {pct === null ? '—' : `${pct.toFixed(1)}%`}
              </b>
            </div>
            <div className="text-center border border-[#e0d6b8] rounded-xl py-2.5 px-2 bg-white">
              <span className="block text-[9.5px] font-bold uppercase tracking-wider text-[#7a8199]">
                GPA
              </span>
              <b className="text-lg text-[#0f1b3d] tabular-nums">
                {stats.gpa === null ? '—' : stats.gpa.toFixed(2)}
              </b>
            </div>
            <div className="text-center border border-[#e0d6b8] rounded-xl py-2.5 px-2 bg-white">
              <span className="block text-[9.5px] font-bold uppercase tracking-wider text-[#7a8199]">
                Letter grade
              </span>
              <b className="text-lg text-[#0f1b3d]">
                {stats.gpa === null ? '—' : gradeLetter(stats.gpa)}
              </b>
            </div>
            <div
              className="text-center rounded-xl py-2.5 px-2 bg-white border-2"
              style={{ borderColor: verdict.color, color: verdict.color }}
            >
              <span className="block text-[9.5px] font-bold uppercase tracking-wider text-[#7a8199]">
                Final result
              </span>
              <b className="text-base tracking-wider">{verdict.label}</b>
            </div>
          </div>

          <div className="flex justify-between mt-10 sm:mt-12 relative">
            <span className="border-t border-slate-600 pt-1 min-w-[90px] sm:min-w-[125px] text-center text-[11px] text-slate-700">
              Class Teacher
            </span>
            <span className="border-t border-slate-600 pt-1 min-w-[90px] sm:min-w-[125px] text-center text-[11px] text-slate-700">
              Exam Controller
            </span>
            <span className="border-t border-slate-600 pt-1 min-w-[90px] sm:min-w-[125px] text-center text-[11px] text-slate-700">
              Principal
            </span>
          </div>

          <div className="mt-4 text-center text-[9px] text-[#8a8f9e] relative">
            Grading: 80+ A+ (5.00) · 70+ A (4.00) · 60+ A- (3.50) · 50+ B (3.00) · 40+ C (2.00) ·
            33+ D (1.00) · below 33 F. A part (CQ/MCQ/Practical) below 33% fails the subject. ·
            Issued{' '}
            {new Date().toLocaleDateString(undefined, {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}{' '}
            · Ref: RC-{String(student.roll).replace(/\W/g, '')}
          </div>
        </div>
      </div>
    </div>
  );
};

interface ReportCardModalProps {
  studentIndex: number | null;
  config: PortalConfig;
  marks: Record<string, Record<string, number>>;
  ranks: Record<string, number>;
  onClose: () => void;
  onPrintSingle: (idx: number) => void;
}

export const ReportCardModal: React.FC<ReportCardModalProps> = ({
  studentIndex,
  config,
  marks,
  ranks,
  onClose,
  onPrintSingle,
}) => {
  if (studentIndex === null || !config.students[studentIndex]) return null;
  const student = config.students[studentIndex];
  const groupCount = Object.keys(ranks).length;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 overflow-y-auto flex items-start sm:items-center justify-center p-3 sm:p-6 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 shadow-2xl">
        <ReportCardBody
          student={student}
          config={config}
          marks={marks}
          ranks={ranks}
          groupCount={groupCount}
        />
        <div className="flex items-center justify-end gap-2 pt-3 px-1">
          <button
            type="button"
            onClick={() => onPrintSingle(studentIndex)}
            className="min-h-[44px] flex items-center gap-2 rounded-xl bg-gradient-to-r from-[var(--accent)] to-[var(--accent-2)] text-[var(--accent-fg)] px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0"
          >
            <Printer className="w-4 h-4" />
            <span>Print Report Card</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0"
          >
            <X className="w-4 h-4" />
            <span>Close</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface PrintDocumentProps {
  mode: 'none' | 'sheet' | 'cards';
  cardIndices: number[];
  config: PortalConfig;
  marks: Record<string, Record<string, number>>;
}

export const PrintDocument: React.FC<PrintDocumentProps> = ({
  mode,
  cardIndices,
  config,
  marks,
}) => {
  if (mode === 'none') return null;

  const ranks = computeGroupRanks(config.subjects, config.students, marks);

  if (mode === 'cards') {
    const totalRanked = Object.keys(ranks).length;
    return (
      <div className="print-root">
        {cardIndices.map((idx) => {
          const st = config.students[idx];
          if (!st) return null;
          return (
            <div key={st.roll} className="print-card-page">
              <ReportCardBody
                student={st}
                config={config}
                marks={marks}
                ranks={ranks}
                groupCount={totalRanked}
              />
            </div>
          );
        })}
      </div>
    );
  }

  const rows = config.students.map((st) => ({
    st,
    stats: computeStudentStats(config.subjects, st, marks),
  }));
  const completed = rows.filter((r) => r.stats.all);
  const passRate = completed.length
    ? `${Math.round((completed.filter((r) => !r.stats.fail).length / completed.length) * 100)}%`
    : '–';
  const highest = completed.length ? Math.max(...completed.map((r) => r.stats.tot)) : '–';
  const avg = completed.length
    ? `${(
        completed.reduce((acc, r) => acc + (r.stats.tot / r.stats.fm) * 100, 0) / completed.length
      ).toFixed(1)}%`
    : '–';

  return (
    <div className="print-root">
      <div className="rs-doc">
        <div className="flex items-center gap-3.5 border-b-[3px] border-double border-[#b8892d] pb-2.5 mb-2.5">
          <img src="/college-logo.webp" alt="" decoding="async" className="w-16 h-16 object-contain" />
          <div>
            <h1 className="font-display text-xl font-bold text-[#0f1b3d]">
              {config.title || COLLEGE_NAME}
            </h1>
            <div className="text-xs text-slate-600">{config.session}</div>
          </div>
          <div className="ml-auto text-right text-[10px] text-slate-600">
            <b className="block text-xs tracking-widest text-[#0f1b3d]">
              CONSOLIDATED RESULT SHEET
            </b>
            Printed on{' '}
            {new Date().toLocaleDateString(undefined, {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2.5 mb-2.5">
          <div className="border border-slate-300 rounded px-2.5 py-1.5 bg-[#faf6ea]">
            <span className="text-[9px] uppercase tracking-wider text-slate-600">Students</span>
            <b className="block text-sm text-[#0f1b3d] tabular-nums">{config.students.length}</b>
          </div>
          <div className="border border-slate-300 rounded px-2.5 py-1.5 bg-[#faf6ea]">
            <span className="text-[9px] uppercase tracking-wider text-slate-600">Pass rate</span>
            <b className="block text-sm text-[#0f1b3d] tabular-nums">{passRate}</b>
          </div>
          <div className="border border-slate-300 rounded px-2.5 py-1.5 bg-[#faf6ea]">
            <span className="text-[9px] uppercase tracking-wider text-slate-600">
              Highest total
            </span>
            <b className="block text-sm text-[#0f1b3d] tabular-nums">{highest}</b>
          </div>
          <div className="border border-slate-300 rounded px-2.5 py-1.5 bg-[#faf6ea]">
            <span className="text-[9px] uppercase tracking-wider text-slate-600">
              Class average
            </span>
            <b className="block text-sm text-[#0f1b3d] tabular-nums">{avg}</b>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th>Rank</th>
              <th>Roll</th>
              <th className="left">Student Name</th>
              {config.subjects.map((s) => (
                <th key={s.id}>
                  {s.name}
                  <small className="block font-normal opacity-80">/{s.full}</small>
                </th>
              ))}
              <th>Total</th>
              <th>%</th>
              <th>GPA</th>
              <th>Grade</th>
              <th>Result</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ st, stats }) => (
              <tr key={st.roll}>
                <td className="tabular-nums">{ranks[String(st.roll)] || '–'}</td>
                <td className="tabular-nums">{st.roll}</td>
                <td className="left font-semibold">{st.name}</td>
                {config.subjects.map((s) => {
                  if (!appliesToStudent(s, st)) return <td key={s.id}>N/A</td>;
                  const val = getSubjectMark(s, st.roll, marks);
                  const fail = val !== undefined && hasSubjectFail(s, st.roll, marks);
                  return (
                    <td
                      key={s.id}
                      className={`tabular-nums ${fail ? 'text-rose-700 font-bold' : ''}`}
                    >
                      {val === undefined ? '–' : val}
                    </td>
                  );
                })}
                <td className="font-bold tabular-nums">{stats.tot}</td>
                <td className="tabular-nums">
                  {stats.all && stats.fm ? `${((stats.tot / stats.fm) * 100).toFixed(1)}%` : '–'}
                </td>
                <td className="font-bold tabular-nums">
                  {stats.gpa === null ? '–' : stats.gpa.toFixed(2)}
                </td>
                <td>{stats.gpa === null ? '–' : gradeLetter(stats.gpa)}</td>
                <td
                  className={`font-bold ${
                    !stats.all ? '' : stats.fail ? 'text-rose-700' : 'text-emerald-700'
                  }`}
                >
                  {!stats.all ? 'PENDING' : stats.fail ? 'FAIL' : 'PASS'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-2.5 text-[9px] text-slate-600">
          Grading: 80+ A+ (5.00) · 70+ A (4.00) · 60+ A- (3.50) · 50+ B (3.00) · 40+ C (2.00) ·
          33+ D (1.00) · below 33 F (0.00). A failing subject mark is shown in red; any F makes GPA
          0.
        </div>

        <div className="flex justify-around mt-11">
          <span className="border-t border-slate-700 pt-1 min-w-[150px] text-center text-[10px]">
            Class Teacher
          </span>
          <span className="border-t border-slate-700 pt-1 min-w-[150px] text-center text-[10px]">
            Exam Controller
          </span>
          <span className="border-t border-slate-700 pt-1 min-w-[150px] text-center text-[10px]">
            Principal
          </span>
        </div>
      </div>
    </div>
  );
};
