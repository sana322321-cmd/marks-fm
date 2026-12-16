import type { PartKey, Student, StudentStats, Subject } from '../types';

export const COLLEGE_NAME = 'ডাঃ মোসলেম উদ্দিন খান ডিগ্রি কলেজ';
export const COLLEGE_TAGLINE = 'জ্ঞানই শক্তি';
export const COLLEGE_LOCATION = 'জয়নগর, জাজিরা, শরীয়তপুর · স্থাপিত ১৯৮৯ খ্রিঃ';

export const PART_KEYS: PartKey[] = ['cq', 'mcq', 'pr'];
export const PART_LABELS: Record<PartKey, string> = {
  cq: 'CQ',
  mcq: 'MCQ',
  pr: 'Practical',
};

export const HSC_PRESET_SUBJECTS: Array<{
  id: string;
  name: string;
  cq: number;
  mcq: number;
  pr: number;
}> = [
  { id: 'bangla', name: 'Bangla', cq: 70, mcq: 30, pr: 0 },
  { id: 'english', name: 'English', cq: 70, mcq: 30, pr: 0 },
  { id: 'ict', name: 'ICT', cq: 50, mcq: 25, pr: 25 },
  { id: 'civics', name: 'Civics', cq: 70, mcq: 30, pr: 0 },
  { id: 'economics', name: 'Economics', cq: 70, mcq: 30, pr: 0 },
  { id: 'logic', name: 'Logic', cq: 70, mcq: 30, pr: 0 },
  { id: 'islamic_history', name: 'Islamic History', cq: 70, mcq: 30, pr: 0 },
  { id: 'islamic_studies', name: 'Islamic Studies', cq: 70, mcq: 30, pr: 0 },
  { id: 'social_science', name: 'Social Science', cq: 70, mcq: 30, pr: 0 },
  { id: 'accounting', name: 'Accounting', cq: 70, mcq: 30, pr: 0 },
  { id: 'management', name: 'Management', cq: 70, mcq: 30, pr: 0 },
  { id: 'pmm', name: 'Production Mgmt & Marketing', cq: 70, mcq: 30, pr: 0 },
  { id: 'agriculture', name: 'Agriculture', cq: 50, mcq: 25, pr: 25 },
];

export function gradePoint(mark: number, full: number): number {
  const pct = (mark / full) * 100;
  if (pct >= 80) return 5;
  if (pct >= 70) return 4;
  if (pct >= 60) return 3.5;
  if (pct >= 50) return 3;
  if (pct >= 40) return 2;
  if (pct >= 33) return 1;
  return 0;
}

export function gradeLetter(gpa: number): string {
  if (gpa >= 5) return 'A+';
  if (gpa >= 4) return 'A';
  if (gpa >= 3.5) return 'A-';
  if (gpa >= 3) return 'B';
  if (gpa >= 2) return 'C';
  if (gpa >= 1) return 'D';
  return 'F';
}

export function gradeToneClass(gpa: number): string {
  if (gpa >= 5) return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300';
  if (gpa >= 3.5) return 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300';
  if (gpa >= 2) return 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300';
  if (gpa >= 1) return 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300';
  return 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300';
}

export function activeParts(subject?: Subject): PartKey[] {
  if (!subject || !subject.parts) return [];
  return PART_KEYS.filter((k) => Number(subject.parts?.[k] || 0) > 0);
}

export function appliesToStudent(subject: Subject, student?: Student): boolean {
  if (!student) return false;
  if (Array.isArray(student.subjects)) {
    return student.subjects.includes(subject.id);
  }
  return !subject.grp || subject.grp === (student.grp || '');
}

export function getSubjectMark(
  subject: Subject,
  roll: string,
  marks: Record<string, Record<string, number>>
): number | undefined {
  const parts = activeParts(subject);
  if (parts.length === 0) {
    return marks[subject.id]?.[String(roll)];
  }
  let total = 0;
  for (const part of parts) {
    const val = marks[`${subject.id}.${part}`]?.[String(roll)];
    if (val === undefined || val === null) return undefined;
    total += val;
  }
  return Math.round(total * 100) / 100;
}

export function getPartMark(
  subjectId: string,
  part: PartKey,
  roll: string,
  marks: Record<string, Record<string, number>>
): number | undefined {
  return marks[`${subjectId}.${part}`]?.[String(roll)];
}

export function hasPartFail(
  subject: Subject,
  roll: string,
  marks: Record<string, Record<string, number>>
): boolean {
  const parts = activeParts(subject);
  return parts.some((part) => {
    const val = marks[`${subject.id}.${part}`]?.[String(roll)];
    if (val === undefined || val === null) return false;
    const passMark = Math.round((subject.parts?.[part] || 0) * 0.33);
    return val < passMark;
  });
}

export function hasSubjectFail(
  subject: Subject,
  roll: string,
  marks: Record<string, Record<string, number>>
): boolean {
  const total = getSubjectMark(subject, roll, marks);
  if (total === undefined) return false;
  return gradePoint(total, subject.full) === 0 || hasPartFail(subject, roll, marks);
}

export function computeStudentStats(
  subjects: Subject[],
  student: Student,
  marks: Record<string, Record<string, number>>
): StudentStats {
  const relevant = subjects.filter((s) => appliesToStudent(s, student));
  let tot = 0;
  let fm = 0;
  let pts = 0;
  let all = relevant.length > 0;
  let fail = false;

  for (const subject of relevant) {
    fm += subject.full;
    const val = getSubjectMark(subject, student.roll, marks);
    if (val === undefined) {
      all = false;
    } else {
      tot += val;
      const gp = hasPartFail(subject, student.roll, marks) ? 0 : gradePoint(val, subject.full);
      pts += gp;
      if (gp === 0) fail = true;
    }
  }

  return {
    tot: Math.round(tot * 100) / 100,
    fm,
    all,
    fail,
    gpa: all ? (fail ? 0 : pts / relevant.length) : null,
  };
}

export function computeGroupRanks(
  subjects: Subject[],
  students: Student[],
  marks: Record<string, Record<string, number>>
): Record<string, number> {
  const completed = students
    .map((st) => {
      const stats = computeStudentStats(subjects, st, marks);
      const pct = stats.fm > 0 ? stats.tot / stats.fm : 0;
      return {
        roll: String(st.roll),
        gpa: stats.gpa ?? 0,
        pct,
        tot: stats.tot,
        all: stats.all,
      };
    })
    .filter((entry) => entry.all)
    .sort((a, b) => {
      if (b.gpa !== a.gpa) return b.gpa - a.gpa;
      if (b.pct !== a.pct) return b.pct - a.pct;
      return b.tot - a.tot;
    });

  const out: Record<string, number> = {};
  completed.forEach((entry, idx) => {
    if (idx === 0) {
      out[entry.roll] = 1;
      return;
    }
    const prev = completed[idx - 1];
    const tied =
      prev.gpa === entry.gpa &&
      Math.abs(prev.pct - entry.pct) < 1e-6 &&
      prev.tot === entry.tot;
    out[entry.roll] = tied ? out[prev.roll] : idx + 1;
  });
  return out;
}

export function getInitials(name: string): string {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .slice(0, 2);
  return parts.map((w) => w[0] || '').join('').toUpperCase() || '?';
}

export function isValidRemotePortalUrl(raw: string): string | null {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:') return parsed.origin + parsed.pathname.replace(/\/+$/, '');
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return parsed.origin + parsed.pathname.replace(/\/+$/, '');
    }
    return null;
  } catch {
    return null;
  }
}

export function exportResultsCsv(
  subjects: Subject[],
  students: Student[],
  marks: Record<string, Record<string, number>>
): void {
  const headers = ['Roll', 'Name', 'Subjects', ...subjects.map((s) => s.name), 'Total', 'Percent', 'GPA', 'Result'];
  const rows = [headers];

  for (const st of students) {
    const stStats = computeStudentStats(subjects, st, marks);
    const assignedCount = subjects.filter((s) => appliesToStudent(s, st)).length;
    const subjectCells = subjects.map((s) => {
      if (!appliesToStudent(s, st)) return 'N/A';
      const val = getSubjectMark(s, st.roll, marks);
      return val === undefined ? '' : String(val);
    });
    const pct = stStats.all && stStats.fm ? ((stStats.tot / stStats.fm) * 100).toFixed(1) : '';
    const gpa = stStats.gpa === null ? '' : stStats.gpa.toFixed(2);
    const verdict = !stStats.all ? 'Pending' : stStats.fail ? 'Fail' : 'Pass';
    rows.push([
      st.roll,
      st.name,
      String(assignedCount),
      ...subjectCells,
      String(stStats.tot),
      pct,
      gpa,
      verdict,
    ]);
  }

  const csvText = rows
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\n');

  const blob = new Blob(['\ufeff' + csvText], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'college-results.csv';
  link.click();
  URL.revokeObjectURL(url);
}
