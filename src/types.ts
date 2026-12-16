export type PartKey = 'cq' | 'mcq' | 'pr';

export interface SubjectParts {
  cq: number;
  mcq: number;
  pr: number;
}

export interface Subject {
  id: string;
  name: string;
  full: number;
  grp?: string;
  parts?: SubjectParts;
}

export interface Student {
  roll: string;
  name: string;
  subjects?: string[];
  grp?: string;
}

export interface TeacherAccount {
  id: string;
  subject: string;
  password?: string;
}

export interface PortalConfig {
  title: string;
  session: string;
  subjects: Subject[];
  students: Student[];
  teachers: TeacherAccount[];
}

export interface PortalUser {
  id: string;
  role: 'admin' | 'teacher';
  subject?: string;
}

export interface PortalInfo {
  title: string;
  session: string;
  needsAdminSetup?: boolean;
  storageMode?: 'postgres' | 'file';
  college?: string;
  tagline?: string;
  location?: string;
}

export interface PortalDataPayload {
  user: PortalUser;
  config: PortalConfig;
  marks: Record<string, Record<string, number>>;
  meta: Record<string, string>;
  storageMode?: 'postgres' | 'file';
}

export type ThemeMode = 'light' | 'dark';
export type ThemePalette = 'gold' | 'navy' | 'emerald' | 'sapphire' | 'ruby' | 'graphite';

export interface StudentStats {
  tot: number;
  fm: number;
  all: boolean;
  fail: boolean;
  gpa: number | null;
}
