import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { Pool } from 'pg';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'portal-store.json');
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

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

export interface StoredTeacher {
  id: string;
  subject: string;
  passwordHash: string;
}

export interface PortalConfig {
  title: string;
  session: string;
  subjects: Subject[];
  students: Student[];
  teachers: Array<{ id: string; subject: string }>;
}

interface PortalStore {
  adminPasswordHash: string | null;
  config: {
    title: string;
    session: string;
    subjects: Subject[];
    students: Student[];
    teachers: StoredTeacher[];
  };
  marks: Record<string, Record<string, number>>;
  meta: Record<string, string>;
}

interface SessionUser {
  id: string;
  role: 'admin' | 'teacher';
  subject?: string;
  exp: number;
}

const sessions = new Map<string, SessionUser>();
let pgPool: Pool | null = null;
let storageMode: 'postgres' | 'file' = 'file';
let saveQueue: Promise<void> = Promise.resolve();

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
  } catch {
    return false;
  }
}

function defaultStore(): PortalStore {
  const now = new Date().toISOString();
  return {
    adminPasswordHash: null,
    config: {
      title: 'ডাঃ মোসলেম উদ্দিন খান ডিগ্রি কলেজ',
      session: 'HSC 1st Year · Half-Yearly Exam 2026',
      subjects: [
        { id: 'bangla', name: 'Bangla', full: 100, parts: { cq: 70, mcq: 30, pr: 0 } },
        { id: 'english', name: 'English', full: 100, parts: { cq: 70, mcq: 30, pr: 0 } },
        { id: 'ict', name: 'ICT', full: 100, parts: { cq: 50, mcq: 25, pr: 25 } },
        { id: 'civics', name: 'Civics', full: 100, parts: { cq: 70, mcq: 30, pr: 0 } },
        { id: 'economics', name: 'Economics', full: 100, parts: { cq: 70, mcq: 30, pr: 0 } },
        { id: 'logic', name: 'Logic', full: 100, parts: { cq: 70, mcq: 30, pr: 0 } },
        { id: 'islamic_history', name: 'Islamic History', full: 100, parts: { cq: 70, mcq: 30, pr: 0 } },
        { id: 'accounting', name: 'Accounting', full: 100, parts: { cq: 70, mcq: 30, pr: 0 } },
        { id: 'management', name: 'Management', full: 100, parts: { cq: 70, mcq: 30, pr: 0 } },
        { id: 'pmm', name: 'Production Mgmt & Marketing', full: 100, parts: { cq: 70, mcq: 30, pr: 0 } },
        { id: 'agriculture', name: 'Agriculture', full: 100, parts: { cq: 50, mcq: 25, pr: 25 } },
      ],
      students: [
        {
          roll: '101',
          name: 'Md. Arafat Hossain',
          subjects: ['bangla', 'english', 'ict', 'civics', 'economics', 'logic'],
        },
        {
          roll: '102',
          name: 'Nusrat Jahan Mim',
          subjects: ['bangla', 'english', 'ict', 'civics', 'economics', 'islamic_history'],
        },
        {
          roll: '103',
          name: 'Tanvir Ahmed',
          subjects: ['bangla', 'english', 'ict', 'civics', 'islamic_history', 'logic'],
        },
        {
          roll: '201',
          name: 'Sadia Afrin',
          subjects: ['bangla', 'english', 'ict', 'accounting', 'management', 'pmm'],
        },
        {
          roll: '202',
          name: 'Mehedi Hasan',
          subjects: ['bangla', 'english', 'ict', 'accounting', 'management', 'economics'],
        },
        {
          roll: '301',
          name: 'Rashedul Islam',
          subjects: ['bangla', 'english', 'ict', 'civics', 'economics', 'agriculture'],
        },
      ],
      teachers: [],
    },
    marks: {
      'bangla.cq': { '101': 56, '102': 61, '103': 45, '201': 58, '202': 49, '301': 52 },
      'bangla.mcq': { '101': 24, '102': 26, '103': 20, '201': 25, '202': 21, '301': 22 },
      'english.cq': { '101': 52, '102': 59, '103': 38, '201': 54, '202': 44, '301': 48 },
      'english.mcq': { '101': 22, '102': 25, '103': 18, '201': 24, '202': 19, '301': 20 },
      'ict.cq': { '101': 40, '102': 43, '103': 34, '201': 42, '202': 36, '301': 39 },
      'ict.mcq': { '101': 20, '102': 22, '103': 16, '201': 21, '202': 17, '301': 19 },
      'ict.pr': { '101': 23, '102': 24, '103': 21, '201': 24, '202': 22, '301': 23 },
    },
    meta: {
      bangla: now,
      english: now,
      ict: now,
    },
  };
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function migrateLegacyStudents(parsed: PortalStore): PortalStore {
  const subjects = parsed.config.subjects || [];
  let changed = false;
  const students = (parsed.config.students || []).map((st) => {
    if (Array.isArray(st.subjects)) return st;
    changed = true;
    const assigned = subjects
      .filter((s) => !s.grp || s.grp === (st.grp || ''))
      .map((s) => s.id);
    return {
      roll: st.roll,
      name: st.name,
      subjects: assigned,
    };
  });
  if (changed) {
    parsed.config.students = students;
    parsed.config.subjects = subjects.map(({ grp: _grp, ...rest }) => rest);
  }
  return parsed;
}

function loadFileStore(): PortalStore {
  ensureDataDir();
  if (!fs.existsSync(STORE_PATH)) {
    const initial = defaultStore();
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as PortalStore;
    if (!parsed.config || !Array.isArray(parsed.config.subjects)) {
      throw new Error('Invalid store');
    }
    return migrateLegacyStudents(parsed);
  } catch {
    const initial = defaultStore();
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
}

let store: PortalStore = defaultStore();

async function initStorage(): Promise<void> {
  const dbUrl = (process.env.DATABASE_URL || '').trim();
  if (!dbUrl) {
    storageMode = 'file';
    store = loadFileStore();
    return;
  }

  try {
    const isLocalDb = /localhost|127\.0\.0\.1/i.test(dbUrl);
    const pool = new Pool({
      connectionString: dbUrl,
      ssl: isLocalDb ? undefined : { rejectUnauthorized: false },
      max: 5,
    });

    await pool.query(`
      CREATE TABLE IF NOT EXISTS portal_state (
        id TEXT PRIMARY KEY,
        payload JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS portal_sessions (
        token TEXT PRIMARY KEY,
        data JSONB NOT NULL,
        exp BIGINT NOT NULL
      );
    `);

    const res = await pool.query<{ payload: PortalStore }>(
      `SELECT payload FROM portal_state WHERE id = 'main' LIMIT 1`
    );

    if (res.rows.length > 0 && res.rows[0].payload?.config) {
      store = migrateLegacyStudents(res.rows[0].payload);
    } else {
      const seed = fs.existsSync(STORE_PATH) ? loadFileStore() : defaultStore();
      store = seed;
      await pool.query(
        `INSERT INTO portal_state (id, payload, updated_at)
         VALUES ('main', $1::jsonb, NOW())
         ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
        [JSON.stringify(store)]
      );
    }

    // Restore non-expired sessions
    const now = Date.now();
    await pool.query(`DELETE FROM portal_sessions WHERE exp <= $1`, [now]);
    const sessRes = await pool.query<{ token: string; data: SessionUser }>(
      `SELECT token, data FROM portal_sessions WHERE exp > $1`,
      [now]
    );
    for (const row of sessRes.rows) {
      if (row.data && row.token) {
        sessions.set(row.token, row.data);
      }
    }

    pgPool = pool;
    storageMode = 'postgres';
    console.log('Connected to PostgreSQL permanent storage.');
  } catch (err) {
    console.error('PostgreSQL connection failed, falling back to local file store:', (err as Error).message);
    storageMode = 'file';
    store = loadFileStore();
  }
}

async function saveStore(): Promise<void> {
  const snapshot = JSON.stringify(store, null, 2);
  saveQueue = saveQueue.then(async () => {
    if (pgPool) {
      await pgPool.query(
        `INSERT INTO portal_state (id, payload, updated_at)
         VALUES ('main', $1::jsonb, NOW())
         ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
        [snapshot]
      );
      return;
    }
    ensureDataDir();
    const tmpPath = path.resolve(DATA_DIR, `portal-store.${process.pid}.tmp`);
    fs.writeFileSync(tmpPath, snapshot, 'utf8');
    fs.renameSync(tmpPath, STORE_PATH);
  });
  return saveQueue;
}

function hasAdminConfigured(): boolean {
  const envPw = (process.env.ADMIN_PASSWORD || '').trim();
  return envPw.length > 0 || Boolean(store.adminPasswordHash);
}

function verifyAdminPassword(password: string): boolean {
  const envPw = (process.env.ADMIN_PASSWORD || '').trim();
  if (envPw.length > 0) {
    const a = Buffer.from(password, 'utf8');
    const b = Buffer.from(envPw, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }
  if (!store.adminPasswordHash) return false;
  return verifyPassword(password, store.adminPasswordHash);
}

function persistSession(token: string, user: SessionUser): void {
  if (!pgPool) return;
  void pgPool
    .query(
      `INSERT INTO portal_sessions (token, data, exp)
       VALUES ($1, $2::jsonb, $3)
       ON CONFLICT (token) DO UPDATE SET data = EXCLUDED.data, exp = EXCLUDED.exp`,
      [token, JSON.stringify(user), user.exp]
    )
    .catch(() => {});
}

function deletePersistedSession(token: string): void {
  if (!pgPool) return;
  void pgPool.query(`DELETE FROM portal_sessions WHERE token = $1`, [token]).catch(() => {});
}

function createSession(user: Omit<SessionUser, 'exp'>): string {
  const token = crypto.randomBytes(32).toString('hex');
  const session: SessionUser = { ...user, exp: Date.now() + SESSION_TTL_MS };
  sessions.set(token, session);
  persistSession(token, session);
  return token;
}

function getBearerUser(req: Request): { token: string; user: SessionUser } | null {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  if (!token) return null;
  const session = sessions.get(token);
  if (!session) return null;
  if (Date.now() > session.exp) {
    sessions.delete(token);
    deletePersistedSession(token);
    return null;
  }
  return { token, user: session };
}

interface AuthedRequest extends Request {
  auth?: { token: string; user: SessionUser };
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const resolved = getBearerUser(req);
  if (!resolved) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  req.auth = resolved;
  next();
}

function publicConfig(): PortalConfig {
  return {
    title: store.config.title,
    session: store.config.session,
    subjects: store.config.subjects,
    students: store.config.students,
    teachers: store.config.teachers.map((t) => ({ id: t.id, subject: t.subject })),
  };
}

function activeParts(subject: Subject): Array<'cq' | 'mcq' | 'pr'> {
  if (!subject.parts) return [];
  const keys: Array<'cq' | 'mcq' | 'pr'> = ['cq', 'mcq', 'pr'];
  return keys.filter((k) => Number(subject.parts?.[k] || 0) > 0);
}

function sanitizeRoll(val: unknown): string {
  return String(val ?? '').trim().slice(0, 40);
}

function sanitizeText(val: unknown, max = 120): string {
  return String(val ?? '').trim().slice(0, max);
}

async function startServer() {
  await initStorage();

  const app = express();
  const httpServer = http.createServer(app);
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, storageMode });
  });

  app.get('/api/info', (_req, res) => {
    res.json({
      title: store.config.title,
      session: store.config.session,
      needsAdminSetup: !hasAdminConfigured(),
      storageMode,
      college: 'ডাঃ মোসলেম উদ্দিন খান ডিগ্রি কলেজ',
      tagline: 'জ্ঞানই শক্তি',
      location: 'জয়নগর, জাজিরা, শরীয়তপুর · স্থাপিত ১৯৮৯ খ্রিঃ',
    });
  });

  app.post('/api/bootstrap-admin', async (req, res) => {
    if (hasAdminConfigured()) {
      res.status(409).json({ error: 'Admin password is already configured' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters' });
      return;
    }
    store.adminPasswordHash = hashPassword(password);
    await saveStore();
    const token = createSession({ id: 'admin', role: 'admin' });
    res.json({
      token,
      user: { id: 'admin', role: 'admin' },
    });
  });

  app.post('/api/login', (req, res) => {
    if (!hasAdminConfigured()) {
      res.status(403).json({ error: 'Complete initial admin setup first' });
      return;
    }
    const id = sanitizeText(req.body?.id, 60);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!id || !password) {
      res.status(400).json({ error: 'Enter your ID and password' });
      return;
    }

    if (id.toLowerCase() === 'admin') {
      if (!verifyAdminPassword(password)) {
        res.status(401).json({ error: 'Invalid ID or password' });
        return;
      }
      const token = createSession({ id: 'admin', role: 'admin' });
      res.json({ token, user: { id: 'admin', role: 'admin' } });
      return;
    }

    const teacher = store.config.teachers.find((t) => t.id.toLowerCase() === id.toLowerCase());
    if (!teacher || !verifyPassword(password, teacher.passwordHash)) {
      res.status(401).json({ error: 'Invalid ID or password' });
      return;
    }
    const token = createSession({ id: teacher.id, role: 'teacher', subject: teacher.subject });
    res.json({ token, user: { id: teacher.id, role: 'teacher', subject: teacher.subject } });
  });

  app.post('/api/logout', (req, res) => {
    const resolved = getBearerUser(req);
    if (resolved) {
      sessions.delete(resolved.token);
      deletePersistedSession(resolved.token);
    }
    res.json({ ok: true });
  });

  app.get('/api/data', requireAuth, (req: AuthedRequest, res) => {
    const user = req.auth!.user;
    if (user.role === 'teacher') {
      const teacher = store.config.teachers.find((t) => t.id === user.id);
      if (!teacher) {
        sessions.delete(req.auth!.token);
        deletePersistedSession(req.auth!.token);
        res.status(401).json({ error: 'Teacher account no longer exists' });
        return;
      }
      user.subject = teacher.subject;
    }
    res.json({
      user: { id: user.id, role: user.role, subject: user.subject },
      config: publicConfig(),
      marks: store.marks,
      meta: store.meta,
      storageMode,
    });
  });

  app.put('/api/marks', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.auth!.user;
    if (user.role !== 'teacher' || !user.subject) {
      res.status(403).json({ error: 'Only subject teachers can submit marks here' });
      return;
    }
    const subject = store.config.subjects.find((s) => s.id === user.subject);
    if (!subject) {
      res.status(404).json({ error: 'Assigned subject not found' });
      return;
    }

    const incoming = req.body?.marks;
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
      res.status(400).json({ error: 'Invalid marks payload' });
      return;
    }

    const parts = activeParts(subject);
    const validRolls = new Set(
      store.config.students
        .filter((s) =>
          Array.isArray(s.subjects)
            ? s.subjects.includes(subject.id)
            : !subject.grp || subject.grp === (s.grp || '')
        )
        .map((s) => String(s.roll))
    );

    if (parts.length > 0) {
      const nextPartMaps: Record<string, Record<string, number>> = {};
      for (const part of parts) {
        nextPartMaps[part] = {};
      }
      for (const [rawRoll, rawVal] of Object.entries(incoming as Record<string, unknown>)) {
        const roll = sanitizeRoll(rawRoll);
        if (!validRolls.has(roll)) continue;
        if (!rawVal || typeof rawVal !== 'object' || Array.isArray(rawVal)) {
          res.status(400).json({ error: `Invalid mark breakdown for roll ${roll}` });
          return;
        }
        const obj = rawVal as Record<string, unknown>;
        for (const part of parts) {
          if (obj[part] === undefined || obj[part] === null || obj[part] === '') continue;
          const num = Number(obj[part]);
          const maxPart = Number(subject.parts?.[part] || 0);
          if (!Number.isFinite(num) || num < 0 || num > maxPart) {
            res.status(400).json({ error: `${part.toUpperCase()} mark must be between 0 and ${maxPart} (roll ${roll})` });
            return;
          }
          nextPartMaps[part][roll] = Math.round(num * 100) / 100;
        }
      }
      delete store.marks[subject.id];
      for (const part of parts) {
        store.marks[`${subject.id}.${part}`] = nextPartMaps[part];
      }
    } else {
      const nextMap: Record<string, number> = {};
      for (const [rawRoll, rawVal] of Object.entries(incoming as Record<string, unknown>)) {
        const roll = sanitizeRoll(rawRoll);
        if (!validRolls.has(roll)) continue;
        if (rawVal === undefined || rawVal === null || rawVal === '') continue;
        const num = Number(rawVal);
        if (!Number.isFinite(num) || num < 0 || num > subject.full) {
          res.status(400).json({ error: `Mark must be between 0 and ${subject.full} (roll ${roll})` });
          return;
        }
        nextMap[roll] = Math.round(num * 100) / 100;
      }
      store.marks[subject.id] = nextMap;
    }

    store.meta[subject.id] = new Date().toISOString();
    await saveStore();
    res.json({ ok: true, submittedAt: store.meta[subject.id] });
  });

  app.put('/api/config', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.auth!.user;
    if (user.role !== 'admin') {
      res.status(403).json({ error: 'Administrator access required' });
      return;
    }

    const body = req.body;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Invalid configuration payload' });
      return;
    }

    const title = sanitizeText(body.title, 160) || store.config.title;
    const session = sanitizeText(body.session, 160);

    const rawSubjects = Array.isArray(body.subjects) ? body.subjects : [];
    const subjects: Subject[] = [];
    const subjectIds = new Set<string>();
    for (const item of rawSubjects) {
      if (!item || typeof item !== 'object') continue;
      const id = sanitizeText((item as Subject).id, 60);
      const name = sanitizeText((item as Subject).name, 100);
      if (!id || !name || subjectIds.has(id)) continue;
      subjectIds.add(id);

      const rawParts = (item as Subject).parts;
      let parts: SubjectParts | undefined;
      let full = Math.max(1, Number((item as Subject).full) || 100);
      if (rawParts && typeof rawParts === 'object') {
        const cq = Math.max(0, Number(rawParts.cq) || 0);
        const mcq = Math.max(0, Number(rawParts.mcq) || 0);
        const pr = Math.max(0, Number(rawParts.pr) || 0);
        if (cq + mcq + pr > 0) {
          parts = { cq, mcq, pr };
          full = cq + mcq + pr;
        }
      }
      const subObj: Subject = { id, name, full };
      if (parts) subObj.parts = parts;
      subjects.push(subObj);
    }

    const rawStudents = Array.isArray(body.students) ? body.students : [];
    const students: Student[] = [];
    const rollSet = new Set<string>();
    for (const item of rawStudents) {
      if (!item || typeof item !== 'object') continue;
      const roll = sanitizeRoll((item as Student).roll);
      const name = sanitizeText((item as Student).name, 120);
      if (!roll || !name) continue;
      if (rollSet.has(roll)) {
        res.status(400).json({ error: `Duplicate student roll number: ${roll}` });
        return;
      }
      rollSet.add(roll);
      const rawSubs = Array.isArray((item as Student).subjects)
        ? (item as Student).subjects!
        : [];
      const assignedSet = new Set<string>();
      for (const sid of rawSubs) {
        const cleanSid = sanitizeText(sid, 60);
        if (cleanSid && subjectIds.has(cleanSid)) {
          assignedSet.add(cleanSid);
        }
      }
      students.push({ roll, name, subjects: Array.from(assignedSet) });
    }

    const existingTeachers = new Map(store.config.teachers.map((t) => [t.id.toLowerCase(), t]));
    const rawTeachers = Array.isArray(body.teachers) ? body.teachers : [];
    const teachers: StoredTeacher[] = [];
    const teacherIdSet = new Set<string>();

    for (const item of rawTeachers) {
      if (!item || typeof item !== 'object') continue;
      const t = item as { id?: unknown; subject?: unknown; password?: unknown };
      const id = sanitizeText(t.id, 60);
      const subject = sanitizeText(t.subject, 60);
      if (!id || id.toLowerCase() === 'admin' || !subjectIds.has(subject)) continue;
      if (teacherIdSet.has(id.toLowerCase())) {
        res.status(400).json({ error: `Duplicate teacher ID: ${id}` });
        return;
      }
      teacherIdSet.add(id.toLowerCase());
      const newPw = typeof t.password === 'string' ? t.password : '';
      const existing = existingTeachers.get(id.toLowerCase());
      if (newPw.length > 0) {
        if (newPw.length < 4) {
          res.status(400).json({ error: `Password for ${id} must be at least 4 characters` });
          return;
        }
        teachers.push({ id, subject, passwordHash: hashPassword(newPw) });
      } else if (existing) {
        teachers.push({ id, subject, passwordHash: existing.passwordHash });
      } else {
        res.status(400).json({ error: `Set a password for new teacher ${id}` });
        return;
      }
    }

    // Clean marks/meta for removed subjects
    for (const key of Object.keys(store.marks)) {
      const baseId = key.split('.')[0];
      if (!subjectIds.has(baseId)) {
        delete store.marks[key];
      }
    }
    for (const key of Object.keys(store.meta)) {
      if (!subjectIds.has(key)) {
        delete store.meta[key];
      }
    }

    store.config = { title, session, subjects, students, teachers };
    await saveStore();

    // Update active teacher sessions
    for (const [tok, sess] of sessions.entries()) {
      if (sess.role === 'teacher') {
        const match = teachers.find((t) => t.id.toLowerCase() === sess.id.toLowerCase());
        if (!match) {
          sessions.delete(tok);
          deletePersistedSession(tok);
        } else {
          sess.subject = match.subject;
          persistSession(tok, sess);
        }
      }
    }

    res.json({ ok: true, config: publicConfig() });
  });

  app.get('/api/backup', requireAuth, (req: AuthedRequest, res) => {
    if (req.auth!.user.role !== 'admin') {
      res.status(403).json({ error: 'Administrator access required' });
      return;
    }
    res.json({
      version: 1,
      exportedAt: new Date().toISOString(),
      portal: {
        config: store.config,
        marks: store.marks,
        meta: store.meta,
      },
    });
  });

  app.post('/api/restore', requireAuth, async (req: AuthedRequest, res) => {
    if (req.auth!.user.role !== 'admin') {
      res.status(403).json({ error: 'Administrator access required' });
      return;
    }
    const rawPortal = req.body?.portal;
    if (!rawPortal || typeof rawPortal !== 'object' || !rawPortal.config) {
      res.status(400).json({ error: 'Invalid backup file format' });
      return;
    }

    const rawCfg = rawPortal.config as Record<string, unknown>;
    const title = sanitizeText(rawCfg.title, 160) || store.config.title;
    const session = sanitizeText(rawCfg.session, 160);

    const rawSubjects = Array.isArray(rawCfg.subjects) ? rawCfg.subjects : [];
    const subjects: Subject[] = [];
    const subjectIds = new Set<string>();
    for (const item of rawSubjects) {
      if (!item || typeof item !== 'object') continue;
      const s = item as Subject;
      const id = sanitizeText(s.id, 60);
      const name = sanitizeText(s.name, 100);
      if (!id || !name || subjectIds.has(id)) continue;
      subjectIds.add(id);
      let parts: SubjectParts | undefined;
      let full = Math.max(1, Number(s.full) || 100);
      if (s.parts && typeof s.parts === 'object') {
        const cq = Math.max(0, Number(s.parts.cq) || 0);
        const mcq = Math.max(0, Number(s.parts.mcq) || 0);
        const pr = Math.max(0, Number(s.parts.pr) || 0);
        if (cq + mcq + pr > 0) {
          parts = { cq, mcq, pr };
          full = cq + mcq + pr;
        }
      }
      const obj: Subject = { id, name, full };
      if (s.grp) obj.grp = sanitizeText(s.grp, 60);
      if (parts) obj.parts = parts;
      subjects.push(obj);
    }

    const rawStudents = Array.isArray(rawCfg.students) ? rawCfg.students : [];
    const students: Student[] = [];
    const rollSet = new Set<string>();
    for (const item of rawStudents) {
      if (!item || typeof item !== 'object') continue;
      const st = item as Student;
      const roll = sanitizeRoll(st.roll);
      const name = sanitizeText(st.name, 120);
      if (!roll || !name || rollSet.has(roll)) continue;
      rollSet.add(roll);
      const assigned = Array.isArray(st.subjects)
        ? Array.from(
            new Set(
              st.subjects
                .map((sid) => sanitizeText(sid, 60))
                .filter((sid) => sid && subjectIds.has(sid))
            )
          )
        : subjects.filter((s) => !s.grp || s.grp === (st.grp || '')).map((s) => s.id);
      students.push({ roll, name, subjects: assigned });
    }

    const cleanSubjects = subjects.map(({ grp: _grp, ...rest }) => rest);

    const rawTeachers = Array.isArray(rawCfg.teachers) ? rawCfg.teachers : [];
    const teachers: StoredTeacher[] = [];
    const teacherIdSet = new Set<string>();
    for (const item of rawTeachers) {
      if (!item || typeof item !== 'object') continue;
      const t = item as StoredTeacher;
      const id = sanitizeText(t.id, 60);
      const subject = sanitizeText(t.subject, 60);
      const passwordHash = typeof t.passwordHash === 'string' ? t.passwordHash : '';
      if (!id || id.toLowerCase() === 'admin' || !subjectIds.has(subject) || !passwordHash.includes(':')) {
        continue;
      }
      if (teacherIdSet.has(id.toLowerCase())) continue;
      teacherIdSet.add(id.toLowerCase());
      teachers.push({ id, subject, passwordHash });
    }

    const rawMarks =
      rawPortal.marks && typeof rawPortal.marks === 'object' && !Array.isArray(rawPortal.marks)
        ? (rawPortal.marks as Record<string, unknown>)
        : {};
    const marks: Record<string, Record<string, number>> = {};
    for (const [key, mapVal] of Object.entries(rawMarks)) {
      const baseSubId = key.split('.')[0];
      if (!subjectIds.has(baseSubId) || !mapVal || typeof mapVal !== 'object' || Array.isArray(mapVal)) {
        continue;
      }
      const cleanMap: Record<string, number> = {};
      for (const [roll, score] of Object.entries(mapVal as Record<string, unknown>)) {
        const cleanRoll = sanitizeRoll(roll);
        const num = Number(score);
        if (rollSet.has(cleanRoll) && Number.isFinite(num) && num >= 0) {
          cleanMap[cleanRoll] = Math.round(num * 100) / 100;
        }
      }
      marks[key] = cleanMap;
    }

    const rawMeta =
      rawPortal.meta && typeof rawPortal.meta === 'object' && !Array.isArray(rawPortal.meta)
        ? (rawPortal.meta as Record<string, unknown>)
        : {};
    const meta: Record<string, string> = {};
    for (const [subId, ts] of Object.entries(rawMeta)) {
      if (subjectIds.has(subId) && typeof ts === 'string') {
        meta[subId] = ts.slice(0, 64);
      }
    }

    store.config = { title, session, subjects: cleanSubjects, students, teachers };
    store.marks = marks;
    store.meta = meta;
    await saveStore();

    for (const [tok, sess] of sessions.entries()) {
      if (sess.role === 'teacher') {
        const match = teachers.find((t) => t.id.toLowerCase() === sess.id.toLowerCase());
        if (!match) {
          sessions.delete(tok);
          deletePersistedSession(tok);
        } else {
          sess.subject = match.subject;
          persistSession(tok, sess);
        }
      }
    }

    res.json({
      ok: true,
      summary: {
        subjects: cleanSubjects.length,
        students: students.length,
        teachers: teachers.length,
      },
    });
  });

  app.put('/api/account', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.auth!.user;
    const current = typeof req.body?.current === 'string' ? req.body.current : '';
    const newId = sanitizeText(req.body?.id, 60);
    const newPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!current) {
      res.status(400).json({ error: 'Enter your current password' });
      return;
    }

    if (user.role === 'admin') {
      if (!verifyAdminPassword(current)) {
        res.status(401).json({ error: 'Current password is incorrect' });
        return;
      }
      if (newPassword) {
        if (newPassword.length < 6) {
          res.status(400).json({ error: 'New password must be at least 6 characters' });
          return;
        }
        if ((process.env.ADMIN_PASSWORD || '').trim()) {
          res.status(400).json({ error: 'Admin password is managed by ADMIN_PASSWORD environment variable' });
          return;
        }
        store.adminPasswordHash = hashPassword(newPassword);
        await saveStore();
      }
      res.json({ ok: true, id: 'admin' });
      return;
    }

    const idx = store.config.teachers.findIndex((t) => t.id === user.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Teacher account not found' });
      return;
    }
    const teacher = store.config.teachers[idx];
    if (!verifyPassword(current, teacher.passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect' });
      return;
    }

    if (newId && newId !== teacher.id) {
      if (newId.toLowerCase() === 'admin') {
        res.status(400).json({ error: 'This ID is reserved' });
        return;
      }
      const conflict = store.config.teachers.some(
        (t, i) => i !== idx && t.id.toLowerCase() === newId.toLowerCase()
      );
      if (conflict) {
        res.status(409).json({ error: 'That user ID is already taken' });
        return;
      }
      teacher.id = newId;
      user.id = newId;
      persistSession(req.auth!.token, user);
    }

    if (newPassword) {
      if (newPassword.length < 6) {
        res.status(400).json({ error: 'New password must be at least 6 characters' });
        return;
      }
      teacher.passwordHash = hashPassword(newPassword);
    }

    await saveStore();
    res.json({ ok: true, id: teacher.id });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Result Portal server listening on http://0.0.0.0:${PORT} (${storageMode})`);
  });
}

startServer();
