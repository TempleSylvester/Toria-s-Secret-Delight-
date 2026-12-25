import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = process.cwd();
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const UPLOADS_DIR = path.resolve(ROOT_DIR, 'uploads');
const SECURITY_FILE = path.join(DATA_DIR, 'security-state.json');
const MEDIA_FILE = path.join(DATA_DIR, 'media-manifest.json');

const INITIAL_MASTER_EMAIL = (
  process.env.INITIAL_MASTER_ADMIN_EMAIL || 'templesylvester4all@gmail.com'
)
  .trim()
  .toLowerCase();

const COOKIE_NAME = 'toria_admin_session';
const SESSION_TTL_DAYS = 30;
const SESSION_TTL_MS = SESSION_TTL_DAYS * 24 * 60 * 60 * 1000; // 30 days (remembered)
const SESSION_TTL_SEC = SESSION_TTL_DAYS * 24 * 60 * 60;
const SHORT_SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours (temporary session)
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB optimized image cap
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 5 * 60 * 1000; // 5 minutes

// Read signing secret from environment with in-memory random fallback.
const SERVER_SECRET_SOURCE =
  process.env.ADMIN_SECURITY_SECRET && process.env.ADMIN_SECURITY_SECRET.length >= 16
    ? process.env.ADMIN_SECURITY_SECRET
    : crypto.randomBytes(32).toString('hex');

const USING_EPHEMERAL_SECRET = !(
  process.env.ADMIN_SECURITY_SECRET && process.env.ADMIN_SECURITY_SECRET.length >= 16
);

const ENV_MASTER_CODE = (process.env.ADMIN_MASTER_CODE || '').trim();
const HMAC_KEY = crypto.createHash('sha256').update(`sig:${SERVER_SECRET_SOURCE}`).digest();

// Ensure local directories exist
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// Load Firebase projectId (no IAM required for verifyIdToken)
let firebaseProjectId = process.env.FIREBASE_PROJECT_ID || '';
const firebaseConfigPath = path.join(ROOT_DIR, 'firebase-applet-config.json');
if (fs.existsSync(firebaseConfigPath)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8'));
    if (typeof parsed.projectId === 'string') {
      firebaseProjectId = parsed.projectId;
    }
  } catch (err) {
    console.error('Failed to read firebase-applet-config.json:', err);
  }
}

const adminApp = getApps().length
  ? getApps()[0]
  : initializeApp(firebaseProjectId ? { projectId: firebaseProjectId } : undefined);
const adminAuth = getAuth(adminApp);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Types
type AdminRole = 'master' | 'backup' | 'moderator';

interface AdminPermissions {
  canEditContent: boolean;
  canEditCourses: boolean;
  canEditPosts: boolean;
  canEditHighlights: boolean;
  canEditGallery: boolean;
  canEditContact: boolean;
  canPublish: boolean;
}

interface SecurityAdminRecord {
  email: string;
  displayName: string;
  role: AdminRole;
  permissions: AdminPermissions;
  active: boolean;
  failedAttempts: number;
  lockedUntil: number;
  takeoverPasscodeHash?: string;
  sessionEpoch: number;
  addedBy: string;
  updatedAt: string;
}

interface ServerAuditEvent {
  id: string;
  action: string;
  actorEmail: string;
  actorRole: string;
  target?: string;
  details: string;
  severity: 'info' | 'warning' | 'critical';
  createdAt: string;
}

interface SecurityState {
  globalEpoch: number;
  masterCodeHash?: string; // scrypt hash of owner-claimed master passcode
  previousMasterEmail?: string;
  lastTakeoverAt?: string;
  admins: Record<string, SecurityAdminRecord>;
  auditEvents: ServerAuditEvent[];
}

interface MediaAsset {
  id: string;
  url: string;
  filename: string;
  storedName: string;
  sizeBytes: number;
  mimeType: string;
  uploadedBy: string;
  uploadedAt: string;
  label?: string;
}

const FULL_PERMISSIONS: AdminPermissions = {
  canEditContent: true,
  canEditCourses: true,
  canEditPosts: true,
  canEditHighlights: true,
  canEditGallery: true,
  canEditContact: true,
  canPublish: true,
};

function defaultSecurityState(): SecurityState {
  return {
    globalEpoch: 1,
    admins: {
      [INITIAL_MASTER_EMAIL]: {
        email: INITIAL_MASTER_EMAIL,
        displayName: 'Owner',
        role: 'master',
        permissions: { ...FULL_PERMISSIONS },
        active: true,
        failedAttempts: 0,
        lockedUntil: 0,
        sessionEpoch: 1,
        addedBy: 'system-bootstrap',
        updatedAt: new Date().toISOString(),
      },
    },
    auditEvents: [
      {
        id: crypto.randomUUID(),
        action: 'Account ready',
        actorEmail: 'system',
        actorRole: 'system',
        target: INITIAL_MASTER_EMAIL,
        details: 'Owner account prepared.',
        severity: 'info',
        createdAt: new Date().toISOString(),
      },
    ],
  };
}

function readSecurityState(): SecurityState {
  try {
    if (!fs.existsSync(SECURITY_FILE)) {
      const initial = defaultSecurityState();
      writeSecurityState(initial);
      return initial;
    }
    const raw = fs.readFileSync(SECURITY_FILE, 'utf8');
    const parsed = JSON.parse(raw) as SecurityState;
    if (!parsed.admins || typeof parsed.admins !== 'object') {
      return defaultSecurityState();
    }
    const hasMaster = Object.values(parsed.admins).some((a) => a.active && a.role === 'master');
    if (!hasMaster) {
      parsed.admins[INITIAL_MASTER_EMAIL] = {
        email: INITIAL_MASTER_EMAIL,
        displayName: 'Owner',
        role: 'master',
        permissions: { ...FULL_PERMISSIONS },
        active: true,
        failedAttempts: 0,
        lockedUntil: 0,
        sessionEpoch: 1,
        addedBy: 'system-recovery',
        updatedAt: new Date().toISOString(),
      };
      writeSecurityState(parsed);
    }
    return parsed;
  } catch (err) {
    console.error('Failed to read admin settings:', err);
    return defaultSecurityState();
  }
}

function writeSecurityState(state: SecurityState): void {
  state.auditEvents = state.auditEvents.slice(0, 200);
  const tmpPath = `${SECURITY_FILE}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), { mode: 0o600 });
  fs.renameSync(tmpPath, SECURITY_FILE);
}

function addAuditEvent(
  state: SecurityState,
  event: Omit<ServerAuditEvent, 'id' | 'createdAt'>
): void {
  state.auditEvents.unshift({
    ...event,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  });
}

function readMediaManifest(): MediaAsset[] {
  try {
    if (!fs.existsSync(MEDIA_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(MEDIA_FILE, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeMediaManifest(items: MediaAsset[]): void {
  const tmp = `${MEDIA_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(items, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, MEDIA_FILE);
}

// Scrypt hashing for passcodes (case-sensitive for master passcode, normalized option for backup codes)
function hashPasscode(value: string, caseSensitive = true): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const clean = caseSensitive ? value.trim() : value.trim().toUpperCase();
  const derived = crypto.scryptSync(clean, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasscodeHash(value: string, stored: string, caseSensitive = true): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const clean = caseSensitive ? value.trim() : value.trim().toUpperCase();
  const derived = crypto.scryptSync(clean, salt, 32);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function safeEqualText(a: string, b: string): boolean {
  const bufA = Buffer.from(a.trim(), 'utf8');
  const bufB = Buffer.from(b.trim(), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isMasterCodeConfigured(state: SecurityState): boolean {
  return Boolean(ENV_MASTER_CODE || state.masterCodeHash);
}

function checkMasterCode(input: string, state: SecurityState): boolean {
  if (ENV_MASTER_CODE) {
    return safeEqualText(input, ENV_MASTER_CODE);
  }
  if (state.masterCodeHash) {
    return verifyPasscodeHash(input, state.masterCodeHash, true);
  }
  return false;
}

// Signed HttpOnly session cookie (30-day when remembered, browser-session + 12h cap otherwise)
interface AdminSessionPayload {
  email: string;
  uid: string;
  role: AdminRole;
  globalEpoch: number;
  sessionEpoch: number;
  remember?: boolean;
  exp: number;
}

function signSessionToken(payload: AdminSessionPayload): string {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', HMAC_KEY).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifySessionToken(token: string | undefined): AdminSessionPayload | null {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', HMAC_KEY).update(data).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as AdminSessionPayload;
    if (typeof parsed.exp !== 'number' || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(header: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key) result[key] = decodeURIComponent(val);
  }
  return result;
}

function setSessionCookie(
  res: Response,
  token: string,
  opts: { remember: boolean; embedded: boolean }
): void {
  const sameSitePart = opts.embedded ? 'SameSite=None; Partitioned' : 'SameSite=Lax';
  const persistencePart = opts.remember ? `; Max-Age=${SESSION_TTL_SEC}` : '';
  res.append(
    'Set-Cookie',
    `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Secure; ${sameSitePart}; Path=/${persistencePart}`
  );
}

function clearSessionCookie(res: Response): void {
  // Clear both standalone (SameSite=Lax) and preview-frame (SameSite=None; Partitioned) cookies
  res.append(
    'Set-Cookie',
    `${COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT`
  );
  res.append(
    'Set-Cookie',
    `${COOKIE_NAME}=; HttpOnly; Secure; SameSite=None; Partitioned; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT`
  );
}

function isSameOriginOrCustomHeader(req: Request): boolean {
  // Accept explicit custom header from our SPA fetch calls (blocks cross-site form posts)
  if (req.headers['x-requested-with'] === 'fetch') return true;
  const origin = req.headers.origin;
  if (!origin) return true; // Non-browser / same-origin requests without Origin header
  try {
    const originHost = new URL(origin).host;
    const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
    const host = forwardedHost || req.headers.host || '';
    return Boolean(host && originHost === host);
  } catch {
    return false;
  }
}

// Request auth augmentation
interface AuthedRequest extends Request {
  fbUser?: { uid: string; email: string; emailVerified: boolean; name?: string };
  adminRecord?: SecurityAdminRecord;
  securityState?: SecurityState;
  sessionVerified?: boolean;
}

async function requireFirebaseUser(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Please sign in first.' });
    return;
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken) {
    res.status(401).json({ error: 'Please sign in first.' });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    const email = (decoded.email || '').trim().toLowerCase();
    if (!email || decoded.email_verified !== true) {
      res.status(403).json({
        error: 'This account does not have access.',
      });
      return;
    }
    req.fbUser = {
      uid: decoded.uid,
      email,
      emailVerified: true,
      name: typeof decoded.name === 'string' ? decoded.name : undefined,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Your sign-in expired. Please sign in again.' });
  }
}

function requireAuthorizedAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.fbUser) {
    res.status(401).json({ error: 'Please sign in first.' });
    return;
  }
  const state = readSecurityState();
  const record = state.admins[req.fbUser.email];
  if (!record || !record.active) {
    res.status(403).json({
      error: 'This account does not have access.',
    });
    return;
  }
  req.securityState = state;
  req.adminRecord = record;
  next();
}

function hasValidSessionCookie(req: AuthedRequest): boolean {
  if (!req.fbUser || !req.adminRecord || !req.securityState) return false;
  const cookies = parseCookies(req.headers.cookie);
  const payload = verifySessionToken(cookies[COOKIE_NAME]);
  return Boolean(
    payload &&
      payload.email === req.fbUser.email &&
      payload.uid === req.fbUser.uid &&
      payload.globalEpoch === req.securityState.globalEpoch &&
      payload.sessionEpoch === req.adminRecord.sessionEpoch
  );
}

function requireVerifiedSession(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.fbUser || !req.adminRecord || !req.securityState) {
    res.status(401).json({ error: 'Please sign in first.' });
    return;
  }
  if (!hasValidSessionCookie(req)) {
    res.status(403).json({
      error: 'Please enter your passcode to continue.',
      code: 'PASSCODE_REQUIRED',
    });
    return;
  }
  req.sessionVerified = true;
  next();
}

function requireCsrfGuard(req: Request, res: Response, next: NextFunction): void {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !isSameOriginOrCustomHeader(req)) {
    res.status(403).json({ error: 'Request could not be confirmed. Please refresh and try again.' });
    return;
  }
  next();
}

// Validate image magic bytes (JPEG, PNG, WebP, GIF)
function detectImageMime(buffer: Buffer): { mime: string; ext: string } | null {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return { mime: 'image/png', ext: 'png' };
  }
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }
  if (buffer.subarray(0, 4).toString('ascii') === 'GIF8') {
    return { mime: 'image/gif', ext: 'gif' };
  }
  return null;
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);
app.use(express.json({ limit: '6mb' }));

// Response headers (keep Google pop-ups connected & never block preview frame)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
});

app.use('/api', requireCsrfGuard);

// Serve uploaded images safely
app.get('/uploads/:filename', (req, res) => {
  const safeName = path.basename(req.params.filename || '');
  if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp|gif)$/i.test(safeName)) {
    res.status(400).end();
    return;
  }
  const resolved = path.resolve(UPLOADS_DIR, safeName);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).end();
    return;
  }
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(resolved);
});

// --- Sign-In & 30-Day Cookie Session Routes ---

app.get('/api/admin/session/status', requireFirebaseUser, (req: AuthedRequest, res: Response) => {
  const state = readSecurityState();
  const email = req.fbUser!.email;
  const record = state.admins[email];

  if (!record || !record.active) {
    addAuditEvent(state, {
      action: 'Blocked sign-in',
      actorEmail: email,
      actorRole: 'visitor',
      details: 'An unlisted Google account tried to open the dashboard.',
      severity: 'warning',
    });
    writeSecurityState(state);
    res.json({
      authorized: false,
      email,
    });
    return;
  }

  req.securityState = state;
  req.adminRecord = record;
  const unlocked = hasValidSessionCookie(req);
  const codeConfigured = isMasterCodeConfigured(state);

  res.json({
    authorized: true,
    email: record.email,
    displayName: record.displayName || req.fbUser?.name || record.email,
    role: record.role,
    permissions: record.permissions,
    passcodeSet: codeConfigured,
    usingEnvPasscode: Boolean(ENV_MASTER_CODE),
    sessionActive: unlocked,
    ephemeralSecretWarning: USING_EPHEMERAL_SECRET,
  });
});

// One-time first-run passcode setup (locks once configured or when ADMIN_MASTER_CODE is set)
app.post(
  '/api/admin/code/setup',
  requireFirebaseUser,
  requireAuthorizedAdmin,
  (req: AuthedRequest, res: Response) => {
    const state = req.securityState!;
    const record = req.adminRecord!;

    if (isMasterCodeConfigured(state)) {
      res.status(403).json({ error: 'A passcode is already set up. Please enter it to sign in.' });
      return;
    }
    if (record.role !== 'master') {
      res.status(403).json({ error: 'Ask the site owner to set the first passcode.' });
      return;
    }

    const { passcode, confirmPasscode, rememberDevice, embedded } = req.body as {
      passcode?: string;
      confirmPasscode?: string;
      rememberDevice?: boolean;
      embedded?: boolean;
    };
    const remember = rememberDevice === true;
    const isEmbedded = embedded === true;
    const clean = typeof passcode === 'string' ? passcode.trim() : '';
    const confirm = typeof confirmPasscode === 'string' ? confirmPasscode.trim() : '';

    if (clean.length < 6 || clean.length > 64) {
      res.status(400).json({ error: 'Choose a passcode between 6 and 64 characters.' });
      return;
    }
    if (clean !== confirm) {
      res.status(400).json({ error: 'Both passcodes must match.' });
      return;
    }

    state.masterCodeHash = hashPasscode(clean, true);
    record.failedAttempts = 0;
    record.lockedUntil = 0;
    record.updatedAt = new Date().toISOString();

    addAuditEvent(state, {
      action: 'Passcode created',
      actorEmail: record.email,
      actorRole: record.role,
      details: remember
        ? 'Set the main dashboard passcode (stays signed in for 30 days).'
        : 'Set the main dashboard passcode (temporary session).',
      severity: 'info',
    });
    writeSecurityState(state);

    const token = signSessionToken({
      email: record.email,
      uid: req.fbUser!.uid,
      role: record.role,
      globalEpoch: state.globalEpoch,
      sessionEpoch: record.sessionEpoch,
      remember,
      exp: Date.now() + (remember ? SESSION_TTL_MS : SHORT_SESSION_TTL_MS),
    });
    setSessionCookie(res, token, { remember, embedded: isEmbedded });

    res.json({
      verified: true,
      rememberDevice: remember,
      role: record.role,
      permissions: record.permissions,
    });
  }
);

// Verify the Master Passcode and issue an HttpOnly session cookie
app.post(
  '/api/admin/code/verify',
  requireFirebaseUser,
  requireAuthorizedAdmin,
  (req: AuthedRequest, res: Response) => {
    const state = req.securityState!;
    const record = req.adminRecord!;
    const { passcode, rememberDevice, embedded } = req.body as {
      passcode?: string;
      rememberDevice?: boolean;
      embedded?: boolean;
    };
    const remember = rememberDevice === true;
    const isEmbedded = embedded === true;

    if (!isMasterCodeConfigured(state)) {
      res.status(400).json({ error: 'No passcode has been set yet.' });
      return;
    }

    if (typeof passcode !== 'string' || !passcode.trim()) {
      res.status(400).json({ error: 'Please enter your passcode.' });
      return;
    }

    if (record.lockedUntil && record.lockedUntil > Date.now()) {
      const waitMin = Math.ceil((record.lockedUntil - Date.now()) / 60000);
      res.status(429).json({
        error: `Too many tries. Please wait about ${waitMin} minute${waitMin === 1 ? '' : 's'} and try again.`,
      });
      return;
    }

    if (!checkMasterCode(passcode, state)) {
      record.failedAttempts = (record.failedAttempts || 0) + 1;
      if (record.failedAttempts >= MAX_FAILED_ATTEMPTS) {
        record.lockedUntil = Date.now() + LOCKOUT_MS;
        record.failedAttempts = 0;
        addAuditEvent(state, {
          action: 'Sign-in paused',
          actorEmail: record.email,
          actorRole: record.role,
          details: 'Paused for 5 minutes after 5 wrong passcodes.',
          severity: 'warning',
        });
      }
      record.updatedAt = new Date().toISOString();
      writeSecurityState(state);
      res.status(401).json({ error: 'That passcode is not right. Please try again.' });
      return;
    }

    record.failedAttempts = 0;
    record.lockedUntil = 0;
    record.updatedAt = new Date().toISOString();
    addAuditEvent(state, {
      action: 'Signed in',
      actorEmail: record.email,
      actorRole: record.role,
      details: remember
        ? 'Signed in on this device (stays signed in for 30 days).'
        : 'Signed in (clears when browser closes).',
      severity: 'info',
    });
    writeSecurityState(state);

    const token = signSessionToken({
      email: record.email,
      uid: req.fbUser!.uid,
      role: record.role,
      globalEpoch: state.globalEpoch,
      sessionEpoch: record.sessionEpoch,
      remember,
      exp: Date.now() + (remember ? SESSION_TTL_MS : SHORT_SESSION_TTL_MS),
    });
    setSessionCookie(res, token, { remember, embedded: isEmbedded });

    res.json({
      verified: true,
      rememberDevice: remember,
      role: record.role,
      permissions: record.permissions,
    });
  }
);

// Owner can update the master passcode from inside the dashboard
app.post(
  '/api/admin/code/change',
  requireFirebaseUser,
  requireAuthorizedAdmin,
  requireVerifiedSession,
  (req: AuthedRequest, res: Response) => {
    const state = req.securityState!;
    const record = req.adminRecord!;

    if (record.role !== 'master') {
      res.status(403).json({ error: 'Only the main owner can change the passcode.' });
      return;
    }
    if (ENV_MASTER_CODE) {
      res.status(400).json({
        error: 'Your passcode cannot be changed here. Contact whoever set up this website.',
      });
      return;
    }

    const { currentPasscode, newPasscode, embedded } = req.body as {
      currentPasscode?: string;
      newPasscode?: string;
      embedded?: boolean;
    };
    const existingPayload = verifySessionToken(parseCookies(req.headers.cookie)[COOKIE_NAME]);
    const remember = existingPayload?.remember === true;
    const isEmbedded = embedded === true;

    if (typeof currentPasscode !== 'string' || !checkMasterCode(currentPasscode, state)) {
      res.status(401).json({ error: 'Your current passcode is incorrect.' });
      return;
    }
    const cleanNew = typeof newPasscode === 'string' ? newPasscode.trim() : '';
    if (cleanNew.length < 6 || cleanNew.length > 64) {
      res.status(400).json({ error: 'New passcode must be between 6 and 64 characters.' });
      return;
    }

    state.masterCodeHash = hashPasscode(cleanNew, true);
    state.globalEpoch += 1;
    record.sessionEpoch += 1;
    record.updatedAt = new Date().toISOString();
    addAuditEvent(state, {
      action: 'Passcode changed',
      actorEmail: record.email,
      actorRole: record.role,
      details: 'Updated dashboard passcode and signed out other devices.',
      severity: 'warning',
    });
    writeSecurityState(state);

    // Keep the owner signed in with the same persistence setting on this device
    const token = signSessionToken({
      email: record.email,
      uid: req.fbUser!.uid,
      role: record.role,
      globalEpoch: state.globalEpoch,
      sessionEpoch: record.sessionEpoch,
      remember,
      exp: Date.now() + (remember ? SESSION_TTL_MS : SHORT_SESSION_TTL_MS),
    });
    setSessionCookie(res, token, { remember, embedded: isEmbedded });

    res.json({ changed: true });
  }
);

app.post(
  '/api/admin/logout',
  requireFirebaseUser,
  requireAuthorizedAdmin,
  (req: AuthedRequest, res: Response) => {
    const state = req.securityState!;
    const record = req.adminRecord!;
    record.sessionEpoch += 1;
    record.updatedAt = new Date().toISOString();
    writeSecurityState(state);
    clearSessionCookie(res);
    res.json({ loggedOut: true });
  }
);

// --- Team & Account Management ---

app.get(
  '/api/admin/security-summary',
  requireFirebaseUser,
  requireAuthorizedAdmin,
  requireVerifiedSession,
  (req: AuthedRequest, res: Response) => {
    const state = req.securityState!;
    const admins = Object.values(state.admins).map((a) => ({
      email: a.email,
      displayName: a.displayName,
      role: a.role,
      permissions: a.permissions,
      active: a.active,
      hasTakeoverPasscode: Boolean(a.takeoverPasscodeHash),
      addedBy: a.addedBy,
      updatedAt: a.updatedAt,
    }));

    const canSeeAudit =
      req.adminRecord!.role === 'master' || req.adminRecord!.role === 'backup';

    res.json({
      admins,
      previousMasterEmail: state.previousMasterEmail || null,
      lastTakeoverAt: state.lastTakeoverAt || null,
      usingEnvPasscode: Boolean(ENV_MASTER_CODE),
      ephemeralSecretWarning: USING_EPHEMERAL_SECRET,
      auditEvents: canSeeAudit ? state.auditEvents.slice(0, 60) : [],
    });
  }
);

app.post(
  '/api/admin/team/upsert',
  requireFirebaseUser,
  requireAuthorizedAdmin,
  requireVerifiedSession,
  (req: AuthedRequest, res: Response) => {
    if (req.adminRecord!.role !== 'master') {
      res.status(403).json({ error: 'Only the main owner can add or edit team accounts.' });
      return;
    }

    const state = req.securityState!;
    const { email, displayName, role, permissions, active, generateTakeoverCode } = req.body as {
      email?: string;
      displayName?: string;
      role?: AdminRole;
      permissions?: Partial<AdminPermissions>;
      active?: boolean;
      generateTakeoverCode?: boolean;
    };

    const normalizedEmail = (email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      res.status(400).json({ error: 'Please enter a valid Google email address.' });
      return;
    }
    if (role !== 'master' && role !== 'backup' && role !== 'moderator') {
      res.status(400).json({ error: 'Choose Owner, Backup Owner, or Helper.' });
      return;
    }

    if (normalizedEmail === req.fbUser!.email && (active === false || role !== 'master')) {
      res.status(400).json({
        error: 'To hand over ownership, use Change Owner to pick another account first.',
      });
      return;
    }

    const existing = state.admins[normalizedEmail];
    const cleanPermissions: AdminPermissions =
      role === 'master'
        ? { ...FULL_PERMISSIONS }
        : role === 'backup'
          ? {
              canEditContent: permissions?.canEditContent ?? true,
              canEditCourses: permissions?.canEditCourses ?? true,
              canEditPosts: permissions?.canEditPosts ?? true,
              canEditHighlights: permissions?.canEditHighlights ?? true,
              canEditGallery: permissions?.canEditGallery ?? true,
              canEditContact: permissions?.canEditContact ?? true,
              canPublish: permissions?.canPublish ?? true,
            }
          : {
              canEditContent: Boolean(permissions?.canEditContent),
              canEditCourses: Boolean(permissions?.canEditCourses),
              canEditPosts: permissions?.canEditPosts ?? true,
              canEditHighlights: Boolean(permissions?.canEditHighlights),
              canEditGallery: permissions?.canEditGallery ?? true,
              canEditContact: Boolean(permissions?.canEditContact),
              canPublish: Boolean(permissions?.canPublish),
            };

    let takeoverPasscode: string | undefined;
    const updated: SecurityAdminRecord = existing
      ? {
          ...existing,
          displayName: (displayName || existing.displayName || normalizedEmail).slice(0, 80),
          role,
          permissions: cleanPermissions,
          active: active !== false,
          sessionEpoch:
            active === false || existing.role !== role
              ? existing.sessionEpoch + 1
              : existing.sessionEpoch,
          updatedAt: new Date().toISOString(),
        }
      : {
          email: normalizedEmail,
          displayName: (displayName || normalizedEmail.split('@')[0]).slice(0, 80),
          role,
          permissions: cleanPermissions,
          active: active !== false,
          failedAttempts: 0,
          lockedUntil: 0,
          sessionEpoch: 1,
          addedBy: req.fbUser!.email,
          updatedAt: new Date().toISOString(),
        };

    if (role === 'backup' && (generateTakeoverCode || !updated.takeoverPasscodeHash)) {
      const part1 = crypto.randomBytes(3).toString('hex').toUpperCase();
      const part2 = crypto.randomBytes(3).toString('hex').toUpperCase();
      takeoverPasscode = `TORIA-${part1}-${part2}`;
      updated.takeoverPasscodeHash = hashPasscode(takeoverPasscode, false);
    }

    state.admins[normalizedEmail] = updated;

    addAuditEvent(state, {
      action: existing ? 'Updated team member' : 'Added team member',
      actorEmail: req.fbUser!.email,
      actorRole: req.adminRecord!.role,
      target: normalizedEmail,
      details: `${existing ? 'Updated' : 'Added'} ${normalizedEmail} (${updated.active ? 'active' : 'removed'}).`,
      severity: updated.active ? 'info' : 'warning',
    });

    writeSecurityState(state);

    res.json({
      success: true,
      takeoverPasscode,
      admin: {
        email: updated.email,
        displayName: updated.displayName,
        role: updated.role,
        permissions: updated.permissions,
        active: updated.active,
        hasTakeoverPasscode: Boolean(updated.takeoverPasscodeHash),
      },
    });
  }
);

app.post(
  '/api/admin/team/transfer-ownership',
  requireFirebaseUser,
  requireAuthorizedAdmin,
  requireVerifiedSession,
  (req: AuthedRequest, res: Response) => {
    if (req.adminRecord!.role !== 'master') {
      res.status(403).json({ error: 'Only the current owner can hand over ownership.' });
      return;
    }
    const { targetEmail, confirmation, demoteSelfToBackup } = req.body as {
      targetEmail?: string;
      confirmation?: string;
      demoteSelfToBackup?: boolean;
    };
    if (confirmation !== 'TRANSFER OWNERSHIP') {
      res.status(400).json({ error: 'Type TRANSFER OWNERSHIP to confirm.' });
      return;
    }
    const normalizedTarget = (targetEmail || '').trim().toLowerCase();
    const state = req.securityState!;
    const target = state.admins[normalizedTarget];
    if (!target || !target.active || normalizedTarget === req.fbUser!.email) {
      res.status(400).json({ error: 'Please pick a different active team account.' });
      return;
    }

    const oldMasterEmail = req.fbUser!.email;
    target.role = 'master';
    target.permissions = { ...FULL_PERMISSIONS };
    target.sessionEpoch += 1;
    target.updatedAt = new Date().toISOString();

    const oldMaster = state.admins[oldMasterEmail];
    if (oldMaster) {
      if (demoteSelfToBackup) {
        oldMaster.role = 'backup';
        oldMaster.sessionEpoch += 1;
      } else {
        oldMaster.role = 'moderator';
        oldMaster.permissions = {
          canEditContent: false,
          canEditCourses: false,
          canEditPosts: true,
          canEditHighlights: false,
          canEditGallery: true,
          canEditContact: false,
          canPublish: false,
        };
        oldMaster.sessionEpoch += 1;
      }
      oldMaster.updatedAt = new Date().toISOString();
    }

    state.previousMasterEmail = oldMasterEmail;
    state.lastTakeoverAt = new Date().toISOString();
    state.globalEpoch += 1;

    addAuditEvent(state, {
      action: 'Changed owner',
      actorEmail: oldMasterEmail,
      actorRole: 'master',
      target: normalizedTarget,
      details: `Handed ownership to ${normalizedTarget}. Everyone else was signed out.`,
      severity: 'critical',
    });

    writeSecurityState(state);
    clearSessionCookie(res);

    res.json({
      success: true,
      newMasterEmail: normalizedTarget,
      previousMasterEmail: oldMasterEmail,
    });
  }
);

app.post(
  '/api/admin/emergency-takeover',
  requireFirebaseUser,
  requireAuthorizedAdmin,
  requireVerifiedSession,
  (req: AuthedRequest, res: Response) => {
    const state = req.securityState!;
    const record = req.adminRecord!;

    if (record.role !== 'backup') {
      res.status(403).json({
        error: 'Only a backup owner can use backup recovery.',
      });
      return;
    }

    const { takeoverPasscode, confirmation, reason, revokePreviousMaster } = req.body as {
      takeoverPasscode?: string;
      confirmation?: string;
      reason?: string;
      revokePreviousMaster?: boolean;
    };

    if (confirmation !== 'EMERGENCY TAKEOVER') {
      res.status(400).json({ error: 'Type EMERGENCY TAKEOVER to confirm.' });
      return;
    }
    if (!reason || reason.trim().length < 10) {
      res.status(400).json({ error: 'Please write a short reason (at least 10 characters).' });
      return;
    }
    if (!record.takeoverPasscodeHash || !takeoverPasscode) {
      res.status(403).json({
        error: 'A valid backup recovery code is required.',
      });
      return;
    }
    if (!verifyPasscodeHash(takeoverPasscode, record.takeoverPasscodeHash, false)) {
      record.failedAttempts = (record.failedAttempts || 0) + 1;
      addAuditEvent(state, {
        action: 'Wrong recovery code',
        actorEmail: record.email,
        actorRole: record.role,
        details: 'Backup recovery code did not match.',
        severity: 'critical',
      });
      writeSecurityState(state);
      res.status(403).json({ error: 'That backup recovery code is not right.' });
      return;
    }

    const previousMasters = Object.values(state.admins).filter(
      (a) => a.active && a.role === 'master' && a.email !== record.email
    );
    const previousEmail = previousMasters[0]?.email || 'none';

    for (const prev of previousMasters) {
      prev.role = 'moderator';
      prev.active = !revokePreviousMaster;
      prev.sessionEpoch += 1;
      prev.updatedAt = new Date().toISOString();
    }

    record.role = 'master';
    record.permissions = { ...FULL_PERMISSIONS };
    record.takeoverPasscodeHash = undefined;
    record.sessionEpoch += 1;
    record.updatedAt = new Date().toISOString();

    state.previousMasterEmail = previousEmail;
    state.lastTakeoverAt = new Date().toISOString();
    state.globalEpoch += 1;

    addAuditEvent(state, {
      action: 'Backup owner took over',
      actorEmail: record.email,
      actorRole: 'backup->master',
      target: previousEmail,
      details: `Reason: ${reason.trim().slice(0, 300)}.`,
      severity: 'critical',
    });

    writeSecurityState(state);

    const existingPayload = verifySessionToken(parseCookies(req.headers.cookie)[COOKIE_NAME]);
    const remember = existingPayload?.remember === true;
    const isEmbedded = (req.body as { embedded?: boolean })?.embedded === true;
    const newSessionToken = signSessionToken({
      email: record.email,
      uid: req.fbUser!.uid,
      role: 'master',
      globalEpoch: state.globalEpoch,
      sessionEpoch: record.sessionEpoch,
      remember,
      exp: Date.now() + (remember ? SESSION_TTL_MS : SHORT_SESSION_TTL_MS),
    });
    setSessionCookie(res, newSessionToken, { remember, embedded: isEmbedded });

    res.json({
      success: true,
      previousMasterEmail: previousEmail,
      newMasterEmail: record.email,
      alertTitle: 'Owner Account Recovered',
      alertMessage: `${record.email} took over ownership from ${previousEmail}. Reason: ${reason.trim().slice(0, 200)}`,
    });
  }
);

// --- Image Upload & Media Manager ---

app.get(
  '/api/admin/media',
  requireFirebaseUser,
  requireAuthorizedAdmin,
  requireVerifiedSession,
  (_req: AuthedRequest, res: Response) => {
    res.json({ items: readMediaManifest() });
  }
);

app.post(
  '/api/admin/upload',
  requireFirebaseUser,
  requireAuthorizedAdmin,
  requireVerifiedSession,
  (req: AuthedRequest, res: Response) => {
    const perms = req.adminRecord!.permissions;
    const isSenior = req.adminRecord!.role === 'master' || req.adminRecord!.role === 'backup';
    if (
      !isSenior &&
      !perms.canEditGallery &&
      !perms.canEditContent &&
      !perms.canEditPosts &&
      !perms.canEditHighlights
    ) {
      res.status(403).json({ error: 'You do not have permission to upload photos.' });
      return;
    }

    const { dataUrl, filename, label } = req.body as {
      dataUrl?: string;
      filename?: string;
      label?: string;
    };

    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
      res.status(400).json({ error: 'Please choose a valid photo.' });
      return;
    }

    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) {
      res.status(400).json({ error: 'That photo could not be read. Please try another.' });
      return;
    }

    const buffer = Buffer.from(dataUrl.slice(commaIdx + 1), 'base64');
    if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
      res.status(400).json({ error: 'Please pick a photo smaller than 4 MB.' });
      return;
    }

    const detected = detectImageMime(buffer);
    if (!detected) {
      res.status(400).json({ error: 'Use a JPG, PNG, WebP, or GIF photo.' });
      return;
    }

    const id = crypto.randomUUID();
    const storedName = `${id}.${detected.ext}`;
    const resolved = path.resolve(UPLOADS_DIR, storedName);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Could not save photo.' });
      return;
    }

    fs.writeFileSync(resolved, buffer);
    const cleanName = (filename || storedName).replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 60);
    const asset: MediaAsset = {
      id,
      url: `/uploads/${storedName}`,
      filename: cleanName,
      storedName,
      sizeBytes: buffer.length,
      mimeType: detected.mime,
      uploadedBy: req.fbUser!.email,
      uploadedAt: new Date().toISOString(),
      label: typeof label === 'string' ? label.trim().slice(0, 80) : undefined,
    };

    const items = readMediaManifest();
    items.unshift(asset);
    writeMediaManifest(items);

    const state = req.securityState!;
    addAuditEvent(state, {
      action: 'Uploaded photo',
      actorEmail: req.fbUser!.email,
      actorRole: req.adminRecord!.role,
      target: asset.url,
      details: `Added "${asset.filename}" (${Math.round(asset.sizeBytes / 1024)} KB).`,
      severity: 'info',
    });
    writeSecurityState(state);

    res.json({ asset });
  }
);

app.delete(
  '/api/admin/media/:id',
  requireFirebaseUser,
  requireAuthorizedAdmin,
  requireVerifiedSession,
  (req: AuthedRequest, res: Response) => {
    const isSenior = req.adminRecord!.role === 'master' || req.adminRecord!.role === 'backup';
    if (!isSenior && !req.adminRecord!.permissions.canEditGallery) {
      res.status(403).json({ error: 'You do not have permission to delete photos.' });
      return;
    }
    const items = readMediaManifest();
    const idx = items.findIndex((i) => i.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Photo not found.' });
      return;
    }
    const [removed] = items.splice(idx, 1);
    const resolved = path.resolve(UPLOADS_DIR, path.basename(removed.storedName));
    if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
    writeMediaManifest(items);

    const state = req.securityState!;
    addAuditEvent(state, {
      action: 'Deleted photo',
      actorEmail: req.fbUser!.email,
      actorRole: req.adminRecord!.role,
      target: removed.url,
      details: `Removed "${removed.filename}".`,
      severity: 'info',
    });
    writeSecurityState(state);

    res.json({ deleted: true, id: removed.id });
  }
);

// --- Site Helper (Signed-in Team Only) ---

app.post(
  '/api/admin/assistant',
  requireFirebaseUser,
  requireAuthorizedAdmin,
  requireVerifiedSession,
  async (req: AuthedRequest, res: Response) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'The helper is not ready right now. Please try again later.',
      });
      return;
    }

    const { message, contextSummary, history } = req.body as {
      message?: string;
      contextSummary?: string;
      history?: Array<{ role: 'user' | 'assistant'; text: string }>;
    };

    if (typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'Please type a question first.' });
      return;
    }

    const systemInstruction = `You are a friendly website helper for Toria's Secret Delight Events and Academy.
You only help the business owner and her team update the website.
Use warm, simple, everyday language — never use technical or developer words.

Current verified business facts:
- Name: Toria's Secret Delight Events and Academy (Best Baking School in Owerri)
- Program: 3 Months Intensive Training
- Training Fee: ₦180,000
- Payment Policy: No refund. Installmental payment is allowed.
- Optional Accommodation: ₦50,000
- Full Beginners' Start-Up Kit (11 items students go home with when they register): Digital Weight Scale, Whisk, Smoother, Comb, Measuring Cup, Rolling Pin, Palette Knife, Pizza Cutter, Piping Nozzle, Piping Bag, Board
- Cake classes (9): Vanilla Cake, Chocolate Cake, Red Velvet Cake, Carrot Cake, Strawberry Cake, Banana Bread Cake & varieties, Cream & Cookies Cake, Coconut Cake, Fruit Cakes (Wedding Cakes)
- Pastry classes (13): Doughnuts, Chinchin, Buns, Meatpie, Shawarma, Pizza, Burger, Sausage roll, Fishpie, Cinnamon rolls, Cookies & biscuits, Corndog, Small chops and puff
- Bonuses: Free handout, Yoghurt making, Room decoration, General group for continuous learning
- Certificate: Certificate awarded after class
- Practical notes: Academy provides training materials; students provide ingredients for each practical generally and go home with their cakes after each class; project practicals are individually provided by students.
- WhatsApp/Phone: +234 814 676 6952
- TikTok: @toriasecretdelight1 (https://www.tiktok.com/@toriasecretdelight1)
- Location: Human Race Junction, Poly Nekede, Owerri

Dashboard sections:
1. "Website Text" — edit headlines, story, Meet Your Tutor, bonus list, and notes.
2. "Courses & Fees" — edit fees, accommodation, payment policy, start-up kit, and classes.
3. "Posts" — add, edit, or delete announcements.
4. "Highlights" — update homepage highlights.
5. "Photos & Gallery" — upload photos from a phone or computer and manage the gallery.
6. "Contact & Social" — update WhatsApp, TikTok, Instagram, Facebook, and address.
7. "Preview" & "Publish Live" — check changes before making them live.
8. "Team & Access" — manage who can edit the site, change passcode, and view recent activity.

You never publish, delete, or change anything on your own — always remind the owner to save and publish changes herself.

Current draft summary:
${(contextSummary || '').slice(0, 1200)}`;

    try {
      const priorHistory = Array.isArray(history) ? history.slice(-6) : [];
      const promptInput = [
        ...priorHistory.map((turn) => ({
          type: 'user_input' as const,
          content: [
            {
              type: 'text' as const,
              text: `${turn.role === 'assistant' ? 'Helper' : 'Owner'}: ${String(turn.text).slice(0, 800)}`,
            },
          ],
        })),
        {
          type: 'user_input' as const,
          content: [{ type: 'text' as const, text: message.trim().slice(0, 1500) }],
        },
      ];

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: promptInput,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      res.json({
        reply:
          interaction.output_text?.trim() ||
          'I can help you edit your classes, fees, photos, posts, or contact details. What would you like to update?',
      });
    } catch (err) {
      const status = (err as { status?: number })?.status;
      console.error('Site helper error:', err);
      if (status === 429) {
        res.status(429).json({
          error: 'Too many questions right now. Please try again in a moment.',
        });
        return;
      }
      res.status(502).json({
        error: 'The helper could not reply just now. Please try again.',
      });
    }
  }
);

// --- Vite dev middleware vs Production static serving ---

async function startServer(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found.' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Toria's Secret Delight server running on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
