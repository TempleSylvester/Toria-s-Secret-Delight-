// server.ts
import crypto from "crypto";
import dotenv from "dotenv";
import express from "express";
import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import fs from "fs";
import path from "path";
import QRCode from "qrcode";
import { GoogleGenAI } from "@google/genai";
dotenv.config();
var PORT = Number(process.env.PORT) || 3e3;
var ROOT_DIR = process.cwd();
var DATA_DIR = path.resolve(ROOT_DIR, "data");
var UPLOADS_DIR = path.resolve(ROOT_DIR, "uploads");
var SECURITY_FILE = path.join(DATA_DIR, "security-state.json");
var MEDIA_FILE = path.join(DATA_DIR, "media-manifest.json");
var INITIAL_MASTER_EMAIL = (process.env.INITIAL_MASTER_ADMIN_EMAIL || "templesylvester4all@gmail.com").trim().toLowerCase();
var SESSION_TTL_MS = 2 * 60 * 60 * 1e3;
var MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
var MAX_FAILED_2FA = 5;
var LOCKOUT_MS = 5 * 60 * 1e3;
var SERVER_SECRET_SOURCE = process.env.ADMIN_SECURITY_SECRET && process.env.ADMIN_SECURITY_SECRET.length >= 16 ? process.env.ADMIN_SECURITY_SECRET : crypto.randomBytes(32).toString("hex");
var USING_EPHEMERAL_SECRET = !(process.env.ADMIN_SECURITY_SECRET && process.env.ADMIN_SECURITY_SECRET.length >= 16);
var ENC_KEY = crypto.createHash("sha256").update(`enc:${SERVER_SECRET_SOURCE}`).digest();
var HMAC_KEY = crypto.createHash("sha256").update(`sig:${SERVER_SECRET_SOURCE}`).digest();
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });
var firebaseProjectId = process.env.FIREBASE_PROJECT_ID || "";
var firebaseConfigPath = path.join(ROOT_DIR, "firebase-applet-config.json");
if (fs.existsSync(firebaseConfigPath)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(firebaseConfigPath, "utf8"));
    if (typeof parsed.projectId === "string") {
      firebaseProjectId = parsed.projectId;
    }
  } catch (err) {
    console.error("Failed to read firebase-applet-config.json:", err);
  }
}
var adminApp = getApps().length ? getApps()[0] : initializeApp(firebaseProjectId ? { projectId: firebaseProjectId } : void 0);
var adminAuth = getAuth(adminApp);
var ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } }
});
var FULL_PERMISSIONS = {
  canEditContent: true,
  canEditCourses: true,
  canEditPosts: true,
  canEditHighlights: true,
  canEditGallery: true,
  canEditContact: true,
  canPublish: true
};
function defaultSecurityState() {
  return {
    globalEpoch: 1,
    admins: {
      [INITIAL_MASTER_EMAIL]: {
        email: INITIAL_MASTER_EMAIL,
        displayName: "Master Admin",
        role: "master",
        permissions: { ...FULL_PERMISSIONS },
        active: true,
        totpEnabled: false,
        failedAttempts: 0,
        lockedUntil: 0,
        sessionEpoch: 1,
        addedBy: "system-bootstrap",
        updatedAt: (/* @__PURE__ */ new Date()).toISOString()
      }
    },
    auditEvents: [
      {
        id: crypto.randomUUID(),
        action: "SYSTEM_BOOTSTRAP",
        actorEmail: "system",
        actorRole: "system",
        target: INITIAL_MASTER_EMAIL,
        details: "Initial Master Admin account configured with mandatory 2FA enrollment.",
        severity: "info",
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      }
    ]
  };
}
function readSecurityState() {
  try {
    if (!fs.existsSync(SECURITY_FILE)) {
      const initial = defaultSecurityState();
      writeSecurityState(initial);
      return initial;
    }
    const raw = fs.readFileSync(SECURITY_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed.admins || typeof parsed.admins !== "object") {
      return defaultSecurityState();
    }
    const hasMaster = Object.values(parsed.admins).some((a) => a.active && a.role === "master");
    if (!hasMaster) {
      parsed.admins[INITIAL_MASTER_EMAIL] = {
        email: INITIAL_MASTER_EMAIL,
        displayName: "Master Admin",
        role: "master",
        permissions: { ...FULL_PERMISSIONS },
        active: true,
        totpEnabled: false,
        failedAttempts: 0,
        lockedUntil: 0,
        sessionEpoch: 1,
        addedBy: "system-recovery",
        updatedAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      writeSecurityState(parsed);
    }
    return parsed;
  } catch (err) {
    console.error("Failed to read security state:", err);
    return defaultSecurityState();
  }
}
function writeSecurityState(state) {
  state.auditEvents = state.auditEvents.slice(0, 200);
  const tmpPath = `${SECURITY_FILE}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), { mode: 384 });
  fs.renameSync(tmpPath, SECURITY_FILE);
}
function addAuditEvent(state, event) {
  state.auditEvents.unshift({
    ...event,
    id: crypto.randomUUID(),
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  });
}
function readMediaManifest() {
  try {
    if (!fs.existsSync(MEDIA_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(MEDIA_FILE, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
function writeMediaManifest(items) {
  const tmp = `${MEDIA_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(items, null, 2), { mode: 384 });
  fs.renameSync(tmp, MEDIA_FILE);
}
function encryptSecret(plaintext) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", ENC_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}
function decryptSecret(payload) {
  try {
    const [ivB64, tagB64, dataB64] = payload.split(":");
    if (!ivB64 || !tagB64 || !dataB64) return null;
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      ENC_KEY,
      Buffer.from(ivB64, "base64")
    );
    decipher.setAuthTag(Buffer.from(tagB64, "base64"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, "base64")),
      decipher.final()
    ]);
    return decrypted.toString("utf8");
  } catch {
    return null;
  }
}
function hashCode(value) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(value.trim().toUpperCase(), salt, 32).toString("hex");
  return `${salt}:${derived}`;
}
function verifyCodeHash(value, stored) {
  const [salt, expectedHex] = stored.split(":");
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(value.trim().toUpperCase(), salt, 32);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}
var BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function generateBase32Secret(byteLen = 20) {
  const bytes = crypto.randomBytes(byteLen);
  let bits = 0;
  let value = 0;
  let output = "";
  for (let i = 0; i < bytes.length; i++) {
    value = value << 8 | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[value >>> bits - 5 & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[value << 5 - bits & 31];
  }
  return output;
}
function decodeBase32(input) {
  const cleaned = input.replace(/=+$/g, "").replace(/\s+/g, "").toUpperCase();
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (let i = 0; i < cleaned.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) continue;
    value = value << 5 | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push(value >>> bits - 8 & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}
function computeTotp(secretBase32, step) {
  const key = decodeBase32(secretBase32);
  const counter = Buffer.alloc(8);
  counter.writeUInt32BE(Math.floor(step / 4294967296), 0);
  counter.writeUInt32BE(step >>> 0, 4);
  const hmac = crypto.createHmac("sha1", key).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 15;
  const binary = (hmac[offset] & 127) << 24 | (hmac[offset + 1] & 255) << 16 | (hmac[offset + 2] & 255) << 8 | hmac[offset + 3] & 255;
  return String(binary % 1e6).padStart(6, "0");
}
function verifyTotp(secretBase32, code, lastAcceptedStep) {
  const normalized = code.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(normalized)) return { valid: false };
  const currentStep = Math.floor(Date.now() / 1e3 / 30);
  for (let offset = -1; offset <= 1; offset++) {
    const candidateStep = currentStep + offset;
    if (typeof lastAcceptedStep === "number" && candidateStep <= lastAcceptedStep) {
      continue;
    }
    const expected = computeTotp(secretBase32, candidateStep);
    const a = Buffer.from(normalized, "utf8");
    const b = Buffer.from(expected, "utf8");
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return { valid: true, step: candidateStep };
    }
  }
  return { valid: false };
}
function generateRecoveryCodes(count = 6) {
  const codes = [];
  for (let i = 0; i < count; i++) {
    const raw = crypto.randomBytes(4).toString("hex").toUpperCase();
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}`);
  }
  return codes;
}
function signSessionToken(payload) {
  const data = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", HMAC_KEY).update(data).digest("base64url");
  return `${data}.${sig}`;
}
function verifySessionToken(token) {
  if (!token || !token.includes(".")) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expectedSig = crypto.createHmac("sha256", HMAC_KEY).update(data).digest("base64url");
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
    if (typeof parsed.exp !== "number" || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}
async function requireFirebaseUser(req, res, next) {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Please sign in with your authorized Google account first." });
    return;
  }
  const idToken = authHeader.slice("Bearer ".length).trim();
  if (!idToken) {
    res.status(401).json({ error: "Missing Google sign-in token." });
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    const email = (decoded.email || "").trim().toLowerCase();
    if (!email || decoded.email_verified !== true) {
      res.status(403).json({
        error: "A verified Gmail / Google account email is required to access the admin dashboard."
      });
      return;
    }
    req.fbUser = {
      uid: decoded.uid,
      email,
      emailVerified: true,
      name: typeof decoded.name === "string" ? decoded.name : void 0
    };
    next();
  } catch {
    res.status(401).json({ error: "Your Google sign-in session has expired. Please sign in again." });
  }
}
function requireAuthorizedAdmin(req, res, next) {
  if (!req.fbUser) {
    res.status(401).json({ error: "Unauthorized." });
    return;
  }
  const state = readSecurityState();
  const record = state.admins[req.fbUser.email];
  if (!record || !record.active) {
    res.status(403).json({
      error: "This Google account is not authorized to access Toria's Secret Delight Admin Dashboard."
    });
    return;
  }
  req.securityState = state;
  req.adminRecord = record;
  next();
}
function requireTwoFactorSession(req, res, next) {
  if (!req.fbUser || !req.adminRecord || !req.securityState) {
    res.status(401).json({ error: "Unauthorized." });
    return;
  }
  const rawToken = req.headers["x-admin-2fa-token"];
  const token = Array.isArray(rawToken) ? rawToken[0] : rawToken;
  const payload = verifySessionToken(token);
  if (!payload || payload.email !== req.fbUser.email || payload.uid !== req.fbUser.uid || payload.globalEpoch !== req.securityState.globalEpoch || payload.sessionEpoch !== req.adminRecord.sessionEpoch) {
    res.status(403).json({
      error: "Two-factor authenticator verification is required for this action.",
      code: "TWO_FACTOR_REQUIRED"
    });
    return;
  }
  req.twoFaVerified = true;
  next();
}
function hasValidTwoFactorHeader(req) {
  if (!req.fbUser || !req.adminRecord || !req.securityState) return false;
  const rawToken = req.headers["x-admin-2fa-token"];
  const token = Array.isArray(rawToken) ? rawToken[0] : rawToken;
  const payload = verifySessionToken(token);
  return Boolean(
    payload && payload.email === req.fbUser.email && payload.uid === req.fbUser.uid && payload.globalEpoch === req.securityState.globalEpoch && payload.sessionEpoch === req.adminRecord.sessionEpoch
  );
}
function detectImageMime(buffer) {
  if (buffer.length < 12) return null;
  if (buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255) {
    return { mime: "image/jpeg", ext: "jpg" };
  }
  if (buffer[0] === 137 && buffer[1] === 80 && buffer[2] === 78 && buffer[3] === 71) {
    return { mime: "image/png", ext: "png" };
  }
  if (buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP") {
    return { mime: "image/webp", ext: "webp" };
  }
  if (buffer.subarray(0, 4).toString("ascii") === "GIF8") {
    return { mime: "image/gif", ext: "gif" };
  }
  return null;
}
var app = express();
app.disable("x-powered-by");
app.set("trust proxy", true);
app.use(express.json({ limit: "6mb" }));
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});
app.get("/uploads/:filename", (req, res) => {
  const safeName = path.basename(req.params.filename || "");
  if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp|gif)$/i.test(safeName)) {
    res.status(400).end();
    return;
  }
  const resolved = path.resolve(UPLOADS_DIR, safeName);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).end();
    return;
  }
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.sendFile(resolved);
});
app.get("/api/admin/session/status", requireFirebaseUser, (req, res) => {
  const state = readSecurityState();
  const email = req.fbUser.email;
  const record = state.admins[email];
  if (!record || !record.active) {
    addAuditEvent(state, {
      action: "UNAUTHORIZED_ACCESS_ATTEMPT",
      actorEmail: email,
      actorRole: "unauthorized",
      details: "Blocked Google account from entering the admin dashboard.",
      severity: "warning"
    });
    writeSecurityState(state);
    res.json({
      authorized: false,
      email,
      message: "This Gmail account is not authorized to access the admin dashboard. Ask the Master Admin to invite you."
    });
    return;
  }
  req.securityState = state;
  req.adminRecord = record;
  const twoFaVerified = hasValidTwoFactorHeader(req);
  const backupAdmins = Object.values(state.admins).filter((a) => a.active && a.role === "backup").map((a) => a.email);
  res.json({
    authorized: true,
    email: record.email,
    displayName: record.displayName || req.fbUser?.name || record.email,
    role: record.role,
    permissions: record.permissions,
    totpEnabled: record.totpEnabled,
    twoFaVerified,
    lockedUntil: record.lockedUntil > Date.now() ? record.lockedUntil : 0,
    hasTakeoverPasscode: Boolean(record.takeoverPasscodeHash),
    backupAdminCount: backupAdmins.length,
    ephemeralSecretWarning: USING_EPHEMERAL_SECRET
  });
});
app.post(
  "/api/admin/2fa/setup",
  requireFirebaseUser,
  requireAuthorizedAdmin,
  async (req, res) => {
    const state = req.securityState;
    const record = req.adminRecord;
    if (record.totpEnabled && !hasValidTwoFactorHeader(req)) {
      res.status(403).json({
        error: "Verify your current authenticator code before resetting 2FA."
      });
      return;
    }
    const secret = generateBase32Secret(20);
    const issuer = "Toria's Secret Delight Admin";
    const label = `${issuer}:${record.email}`;
    const otpauthUrl = `otpauth://totp/${encodeURIComponent(label)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
    record.totpPendingEnc = encryptSecret(secret);
    record.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    writeSecurityState(state);
    const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl, {
      width: 240,
      margin: 2,
      color: { dark: "#3D041E", light: "#FFFFFF" }
    });
    res.json({
      qrCodeDataUrl,
      manualKey: secret,
      otpauthUrl,
      alreadyEnabled: record.totpEnabled
    });
  }
);
app.post(
  "/api/admin/2fa/verify",
  requireFirebaseUser,
  requireAuthorizedAdmin,
  (req, res) => {
    const state = req.securityState;
    const record = req.adminRecord;
    const { code, isRecoveryCode } = req.body;
    if (typeof code !== "string" || !code.trim()) {
      res.status(400).json({ error: "Enter the 6-digit code from your authenticator app." });
      return;
    }
    if (record.lockedUntil && record.lockedUntil > Date.now()) {
      const waitSec = Math.ceil((record.lockedUntil - Date.now()) / 1e3);
      res.status(429).json({
        error: `Too many incorrect attempts. Please wait ${waitSec} seconds before trying again.`
      });
      return;
    }
    let verified = false;
    let newRecoveryCodes;
    if (isRecoveryCode && record.totpEnabled && Array.isArray(record.recoveryCodeHashes)) {
      const idx = record.recoveryCodeHashes.findIndex((h) => verifyCodeHash(code, h));
      if (idx !== -1) {
        record.recoveryCodeHashes.splice(idx, 1);
        verified = true;
        addAuditEvent(state, {
          action: "RECOVERY_CODE_USED",
          actorEmail: record.email,
          actorRole: record.role,
          details: `Signed in using a one-time recovery code (${record.recoveryCodeHashes.length} remaining).`,
          severity: "warning"
        });
      }
    } else if (!record.totpEnabled && record.totpPendingEnc) {
      const secret = decryptSecret(record.totpPendingEnc);
      if (secret) {
        const result = verifyTotp(secret, code);
        if (result.valid) {
          record.totpSecretEnc = record.totpPendingEnc;
          record.totpPendingEnc = void 0;
          record.totpEnabled = true;
          record.lastTotpStep = result.step;
          const recoveryCodes = generateRecoveryCodes(6);
          record.recoveryCodeHashes = recoveryCodes.map((c) => hashCode(c));
          newRecoveryCodes = recoveryCodes;
          verified = true;
          addAuditEvent(state, {
            action: "TWO_FACTOR_ENABLED",
            actorEmail: record.email,
            actorRole: record.role,
            details: "Authenticator app 2FA activated and one-time recovery codes generated.",
            severity: "info"
          });
        }
      }
    } else if (record.totpEnabled && record.totpSecretEnc) {
      const secret = decryptSecret(record.totpSecretEnc);
      if (secret) {
        const pendingSecret = record.totpPendingEnc ? decryptSecret(record.totpPendingEnc) : null;
        const primary = verifyTotp(secret, code, record.lastTotpStep);
        if (primary.valid) {
          record.lastTotpStep = primary.step;
          verified = true;
        } else if (pendingSecret) {
          const rotated = verifyTotp(pendingSecret, code);
          if (rotated.valid) {
            record.totpSecretEnc = record.totpPendingEnc;
            record.totpPendingEnc = void 0;
            record.lastTotpStep = rotated.step;
            verified = true;
            addAuditEvent(state, {
              action: "TWO_FACTOR_ROTATED",
              actorEmail: record.email,
              actorRole: record.role,
              details: "Authenticator app secret rotated.",
              severity: "warning"
            });
          }
        }
      }
    } else {
      res.status(400).json({
        error: "Authenticator setup has not started yet. Scan the QR code first."
      });
      return;
    }
    if (!verified) {
      record.failedAttempts = (record.failedAttempts || 0) + 1;
      if (record.failedAttempts >= MAX_FAILED_2FA) {
        record.lockedUntil = Date.now() + LOCKOUT_MS;
        record.failedAttempts = 0;
        addAuditEvent(state, {
          action: "TWO_FACTOR_LOCKOUT",
          actorEmail: record.email,
          actorRole: record.role,
          details: "Account temporarily locked after 5 invalid 2FA attempts.",
          severity: "warning"
        });
      }
      record.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
      writeSecurityState(state);
      res.status(401).json({
        error: isRecoveryCode ? "That recovery code is invalid or was already used." : "Invalid 6-digit code. Check the time on your phone and try the current code."
      });
      return;
    }
    record.failedAttempts = 0;
    record.lockedUntil = 0;
    record.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    writeSecurityState(state);
    const token = signSessionToken({
      email: record.email,
      uid: req.fbUser.uid,
      role: record.role,
      globalEpoch: state.globalEpoch,
      sessionEpoch: record.sessionEpoch,
      exp: Date.now() + SESSION_TTL_MS
    });
    res.json({
      verified: true,
      sessionToken: token,
      expiresInMs: SESSION_TTL_MS,
      role: record.role,
      permissions: record.permissions,
      recoveryCodes: newRecoveryCodes
    });
  }
);
app.post(
  "/api/admin/2fa/logout",
  requireFirebaseUser,
  requireAuthorizedAdmin,
  (req, res) => {
    const state = req.securityState;
    const record = req.adminRecord;
    record.sessionEpoch += 1;
    record.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    writeSecurityState(state);
    res.json({ loggedOut: true });
  }
);
app.get(
  "/api/admin/security-summary",
  requireFirebaseUser,
  requireAuthorizedAdmin,
  requireTwoFactorSession,
  (req, res) => {
    const state = req.securityState;
    const admins = Object.values(state.admins).map((a) => ({
      email: a.email,
      displayName: a.displayName,
      role: a.role,
      permissions: a.permissions,
      active: a.active,
      totpEnabled: a.totpEnabled,
      hasTakeoverPasscode: Boolean(a.takeoverPasscodeHash),
      recoveryCodesLeft: a.recoveryCodeHashes?.length || 0,
      addedBy: a.addedBy,
      updatedAt: a.updatedAt
    }));
    const canSeeAudit = req.adminRecord.role === "master" || req.adminRecord.role === "backup";
    res.json({
      admins,
      previousMasterEmail: state.previousMasterEmail || null,
      lastTakeoverAt: state.lastTakeoverAt || null,
      ephemeralSecretWarning: USING_EPHEMERAL_SECRET,
      auditEvents: canSeeAudit ? state.auditEvents.slice(0, 60) : []
    });
  }
);
app.post(
  "/api/admin/team/upsert",
  requireFirebaseUser,
  requireAuthorizedAdmin,
  requireTwoFactorSession,
  (req, res) => {
    if (req.adminRecord.role !== "master") {
      res.status(403).json({ error: "Only the Master Admin can add or update admin accounts." });
      return;
    }
    const state = req.securityState;
    const { email, displayName, role, permissions, active, generateTakeoverCode } = req.body;
    const normalizedEmail = (email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      res.status(400).json({ error: "Please enter a valid Gmail or Google account email address." });
      return;
    }
    if (role !== "master" && role !== "backup" && role !== "moderator") {
      res.status(400).json({ error: "Choose a valid role: Master, Backup, or Moderator." });
      return;
    }
    if (normalizedEmail === req.fbUser.email && (active === false || role !== "master")) {
      res.status(400).json({
        error: "To step down as Master Admin, use Ownership Transfer to promote another account first."
      });
      return;
    }
    const existing = state.admins[normalizedEmail];
    const cleanPermissions = role === "master" ? { ...FULL_PERMISSIONS } : role === "backup" ? {
      canEditContent: permissions?.canEditContent ?? true,
      canEditCourses: permissions?.canEditCourses ?? true,
      canEditPosts: permissions?.canEditPosts ?? true,
      canEditHighlights: permissions?.canEditHighlights ?? true,
      canEditGallery: permissions?.canEditGallery ?? true,
      canEditContact: permissions?.canEditContact ?? true,
      canPublish: permissions?.canPublish ?? true
    } : {
      canEditContent: Boolean(permissions?.canEditContent),
      canEditCourses: Boolean(permissions?.canEditCourses),
      canEditPosts: permissions?.canEditPosts ?? true,
      canEditHighlights: Boolean(permissions?.canEditHighlights),
      canEditGallery: permissions?.canEditGallery ?? true,
      canEditContact: Boolean(permissions?.canEditContact),
      canPublish: Boolean(permissions?.canPublish)
    };
    let takeoverPasscode;
    const updated = existing ? {
      ...existing,
      displayName: (displayName || existing.displayName || normalizedEmail).slice(0, 80),
      role,
      permissions: cleanPermissions,
      active: active !== false,
      sessionEpoch: active === false || existing.role !== role ? existing.sessionEpoch + 1 : existing.sessionEpoch,
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    } : {
      email: normalizedEmail,
      displayName: (displayName || normalizedEmail.split("@")[0]).slice(0, 80),
      role,
      permissions: cleanPermissions,
      active: active !== false,
      totpEnabled: false,
      failedAttempts: 0,
      lockedUntil: 0,
      sessionEpoch: 1,
      addedBy: req.fbUser.email,
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    if (role === "backup" && (generateTakeoverCode || !updated.takeoverPasscodeHash)) {
      const part1 = crypto.randomBytes(3).toString("hex").toUpperCase();
      const part2 = crypto.randomBytes(3).toString("hex").toUpperCase();
      takeoverPasscode = `TORIA-${part1}-${part2}`;
      updated.takeoverPasscodeHash = hashCode(takeoverPasscode);
    }
    state.admins[normalizedEmail] = updated;
    addAuditEvent(state, {
      action: existing ? "ADMIN_UPDATED" : "ADMIN_ADDED",
      actorEmail: req.fbUser.email,
      actorRole: req.adminRecord.role,
      target: normalizedEmail,
      details: `${existing ? "Updated" : "Added"} ${normalizedEmail} as ${role} (${updated.active ? "active" : "revoked"}).`,
      severity: updated.active ? "info" : "warning"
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
        totpEnabled: updated.totpEnabled,
        hasTakeoverPasscode: Boolean(updated.takeoverPasscodeHash)
      }
    });
  }
);
app.post(
  "/api/admin/team/transfer-ownership",
  requireFirebaseUser,
  requireAuthorizedAdmin,
  requireTwoFactorSession,
  (req, res) => {
    if (req.adminRecord.role !== "master") {
      res.status(403).json({ error: "Only the current Master Admin can transfer ownership." });
      return;
    }
    const { targetEmail, confirmation, demoteSelfToBackup } = req.body;
    if (confirmation !== "TRANSFER OWNERSHIP") {
      res.status(400).json({ error: "Type TRANSFER OWNERSHIP to confirm." });
      return;
    }
    const normalizedTarget = (targetEmail || "").trim().toLowerCase();
    const state = req.securityState;
    const target = state.admins[normalizedTarget];
    if (!target || !target.active || normalizedTarget === req.fbUser.email) {
      res.status(400).json({ error: "Choose a different active authorized admin account." });
      return;
    }
    const oldMasterEmail = req.fbUser.email;
    target.role = "master";
    target.permissions = { ...FULL_PERMISSIONS };
    target.sessionEpoch += 1;
    target.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    const oldMaster = state.admins[oldMasterEmail];
    if (oldMaster) {
      if (demoteSelfToBackup) {
        oldMaster.role = "backup";
        oldMaster.sessionEpoch += 1;
      } else {
        oldMaster.role = "moderator";
        oldMaster.permissions = {
          canEditContent: false,
          canEditCourses: false,
          canEditPosts: true,
          canEditHighlights: false,
          canEditGallery: true,
          canEditContact: false,
          canPublish: false
        };
        oldMaster.sessionEpoch += 1;
      }
      oldMaster.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    }
    state.previousMasterEmail = oldMasterEmail;
    state.lastTakeoverAt = (/* @__PURE__ */ new Date()).toISOString();
    state.globalEpoch += 1;
    addAuditEvent(state, {
      action: "OWNERSHIP_TRANSFERRED",
      actorEmail: oldMasterEmail,
      actorRole: "master",
      target: normalizedTarget,
      details: `Ownership transferred from ${oldMasterEmail} to ${normalizedTarget}. All prior sessions invalidated.`,
      severity: "critical"
    });
    writeSecurityState(state);
    res.json({
      success: true,
      newMasterEmail: normalizedTarget,
      previousMasterEmail: oldMasterEmail
    });
  }
);
app.post(
  "/api/admin/emergency-takeover",
  requireFirebaseUser,
  requireAuthorizedAdmin,
  requireTwoFactorSession,
  (req, res) => {
    const state = req.securityState;
    const record = req.adminRecord;
    if (record.role !== "backup") {
      res.status(403).json({
        error: "Only a designated Backup Admin can perform an emergency ownership takeover."
      });
      return;
    }
    const { takeoverPasscode, confirmation, reason, revokePreviousMaster } = req.body;
    if (confirmation !== "EMERGENCY TAKEOVER") {
      res.status(400).json({ error: "Type EMERGENCY TAKEOVER to confirm." });
      return;
    }
    if (!reason || reason.trim().length < 10) {
      res.status(400).json({ error: "Provide a clear reason (at least 10 characters) for the audit log." });
      return;
    }
    if (!record.takeoverPasscodeHash || !takeoverPasscode) {
      res.status(403).json({
        error: "A valid emergency takeover passcode issued by the Master Admin is required."
      });
      return;
    }
    if (!verifyCodeHash(takeoverPasscode, record.takeoverPasscodeHash)) {
      record.failedAttempts = (record.failedAttempts || 0) + 1;
      addAuditEvent(state, {
        action: "EMERGENCY_TAKEOVER_FAILED",
        actorEmail: record.email,
        actorRole: record.role,
        details: "Incorrect emergency takeover passcode supplied.",
        severity: "critical"
      });
      writeSecurityState(state);
      res.status(403).json({ error: "The emergency takeover passcode is incorrect." });
      return;
    }
    const previousMasters = Object.values(state.admins).filter(
      (a) => a.active && a.role === "master" && a.email !== record.email
    );
    const previousEmail = previousMasters[0]?.email || "none";
    for (const prev of previousMasters) {
      prev.role = "moderator";
      prev.active = !revokePreviousMaster;
      prev.sessionEpoch += 1;
      prev.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    }
    record.role = "master";
    record.permissions = { ...FULL_PERMISSIONS };
    record.takeoverPasscodeHash = void 0;
    record.sessionEpoch += 1;
    record.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    state.previousMasterEmail = previousEmail;
    state.lastTakeoverAt = (/* @__PURE__ */ new Date()).toISOString();
    state.globalEpoch += 1;
    addAuditEvent(state, {
      action: "EMERGENCY_OWNERSHIP_TAKEOVER",
      actorEmail: record.email,
      actorRole: "backup->master",
      target: previousEmail,
      details: `Verified emergency takeover completed. Reason: ${reason.trim().slice(0, 300)}. Previous master ${revokePreviousMaster ? "revoked" : "demoted"}.`,
      severity: "critical"
    });
    writeSecurityState(state);
    const newSessionToken = signSessionToken({
      email: record.email,
      uid: req.fbUser.uid,
      role: "master",
      globalEpoch: state.globalEpoch,
      sessionEpoch: record.sessionEpoch,
      exp: Date.now() + SESSION_TTL_MS
    });
    res.json({
      success: true,
      previousMasterEmail: previousEmail,
      newMasterEmail: record.email,
      sessionToken: newSessionToken,
      alertTitle: "Emergency Ownership Takeover Completed",
      alertMessage: `${record.email} completed verified emergency takeover from ${previousEmail}. Reason: ${reason.trim().slice(0, 200)}`
    });
  }
);
app.get(
  "/api/admin/media",
  requireFirebaseUser,
  requireAuthorizedAdmin,
  requireTwoFactorSession,
  (_req, res) => {
    res.json({ items: readMediaManifest() });
  }
);
app.post(
  "/api/admin/upload",
  requireFirebaseUser,
  requireAuthorizedAdmin,
  requireTwoFactorSession,
  (req, res) => {
    const perms = req.adminRecord.permissions;
    const isSenior = req.adminRecord.role === "master" || req.adminRecord.role === "backup";
    if (!isSenior && !perms.canEditGallery && !perms.canEditContent && !perms.canEditPosts && !perms.canEditHighlights) {
      res.status(403).json({ error: "You do not have permission to upload images." });
      return;
    }
    const { dataUrl, filename, label } = req.body;
    if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/")) {
      res.status(400).json({ error: "Please upload a valid image file." });
      return;
    }
    const commaIdx = dataUrl.indexOf(",");
    if (commaIdx === -1) {
      res.status(400).json({ error: "Malformed image payload." });
      return;
    }
    const buffer = Buffer.from(dataUrl.slice(commaIdx + 1), "base64");
    if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
      res.status(400).json({ error: "Image must be smaller than 4 MB after optimization." });
      return;
    }
    const detected = detectImageMime(buffer);
    if (!detected) {
      res.status(400).json({ error: "Unsupported image format. Use JPG, PNG, WebP, or GIF." });
      return;
    }
    const id = crypto.randomUUID();
    const storedName = `${id}.${detected.ext}`;
    const resolved = path.resolve(UPLOADS_DIR, storedName);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: "Invalid upload destination." });
      return;
    }
    fs.writeFileSync(resolved, buffer);
    const cleanName = (filename || storedName).replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 60);
    const asset = {
      id,
      url: `/uploads/${storedName}`,
      filename: cleanName,
      storedName,
      sizeBytes: buffer.length,
      mimeType: detected.mime,
      uploadedBy: req.fbUser.email,
      uploadedAt: (/* @__PURE__ */ new Date()).toISOString(),
      label: typeof label === "string" ? label.trim().slice(0, 80) : void 0
    };
    const items = readMediaManifest();
    items.unshift(asset);
    writeMediaManifest(items);
    const state = req.securityState;
    addAuditEvent(state, {
      action: "IMAGE_UPLOADED",
      actorEmail: req.fbUser.email,
      actorRole: req.adminRecord.role,
      target: asset.url,
      details: `Uploaded optimized image "${asset.filename}" (${Math.round(asset.sizeBytes / 1024)} KB).`,
      severity: "info"
    });
    writeSecurityState(state);
    res.json({ asset });
  }
);
app.delete(
  "/api/admin/media/:id",
  requireFirebaseUser,
  requireAuthorizedAdmin,
  requireTwoFactorSession,
  (req, res) => {
    const isSenior = req.adminRecord.role === "master" || req.adminRecord.role === "backup";
    if (!isSenior && !req.adminRecord.permissions.canEditGallery) {
      res.status(403).json({ error: "You do not have permission to delete images." });
      return;
    }
    const items = readMediaManifest();
    const idx = items.findIndex((i) => i.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: "Image not found." });
      return;
    }
    const [removed] = items.splice(idx, 1);
    const resolved = path.resolve(UPLOADS_DIR, path.basename(removed.storedName));
    if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
    writeMediaManifest(items);
    const state = req.securityState;
    addAuditEvent(state, {
      action: "IMAGE_DELETED",
      actorEmail: req.fbUser.email,
      actorRole: req.adminRecord.role,
      target: removed.url,
      details: `Deleted image "${removed.filename}".`,
      severity: "info"
    });
    writeSecurityState(state);
    res.json({ deleted: true, id: removed.id });
  }
);
app.post(
  "/api/admin/assistant",
  requireFirebaseUser,
  requireAuthorizedAdmin,
  requireTwoFactorSession,
  async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: "The AI assistant is not configured yet. Please check Settings > Secrets."
      });
      return;
    }
    const { message, contextSummary, history } = req.body;
    if (typeof message !== "string" || !message.trim()) {
      res.status(400).json({ error: "Please type a question for the assistant." });
      return;
    }
    const systemInstruction = `You are the private Admin Assistant for Toria's Secret Delight Events and Academy.
You ONLY assist the business owner and authorized admins inside the admin dashboard.
Be warm, clear, concise, and easy to follow for someone without technical training.

Current verified business facts from the updated flyer and TikTok profile:
- Name: Toria's Secret Delight Events and Academy (Best Baking School in Owerri)
- Program: 3 Months Intensive Training
- Training Fee: \u20A6180,000
- Payment Policy: No refund. Installmental payment is allowed.
- Optional Accommodation: \u20A650,000
- Full Beginners' Start-Up Kit (11 items students go home with when they register): Digital Weight Scale, Whisk, Smoother, Comb, Measuring Cup, Rolling Pin, Palette Knife, Pizza Cutter, Piping Nozzle, Piping Bag, Board
- Cake courses (9): Vanilla Cake, Chocolate Cake, Red Velvet Cake, Carrot Cake, Strawberry Cake, Banana Bread Cake & varieties, Cream & Cookies Cake, Coconut Cake, Fruit Cakes (Wedding Cakes)
- Pastry courses (13): Doughnuts, Chinchin, Buns, Meatpie, Shawarma, Pizza, Burger, Sausage roll, Fishpie, Cinnamon rolls, Cookies & biscuits, Corndog, Small chops and puff
- Bonus benefits: Free handout, Yoghurt making, Room decoration, General group for continuous learning
- Certificate: Certificate to be awarded after class
- Practical notes: Academy provides training materials; students provide ingredients for each practical generally and go home with their cakes after each class; project practicals are individually provided by students.
- WhatsApp/Phone: +234 814 676 6952
- TikTok: @toriasecretdelight1 (https://www.tiktok.com/@toriasecretdelight1)
- Location: Human Race Junction, Poly Nekede, Owerri

Admin Dashboard Tabs you can guide the owner through:
1. "Website Text" \u2014 edit hero headline, subtitle, about text, bonus list, and training notes.
2. "Courses & Fees" \u2014 edit the \u20A6180,000 fee, \u20A650,000 accommodation, payment policy, 11-item start-up kit, and cake/pastry curriculum.
3. "Posts" \u2014 write, edit, or delete recent announcements.
4. "Highlights" \u2014 update the homepage featured highlights.
5. "Photos & Gallery" \u2014 upload photos straight from a phone or computer (automatically compressed!), replace initial AI images, or manage the gallery.
6. "Contact & Social" \u2014 update WhatsApp number, TikTok, Instagram, Facebook, and location.
7. "Preview" & "Publish Changes" \u2014 preview drafts safely before publishing live to the public website.
8. "Team & Security" \u2014 Master Admin can add Backup Admin/Moderators, view audit logs, or transfer ownership.

CRITICAL SAFETY RULE:
You CANNOT independently publish, delete, or modify live website data. Always remind the owner gently when suggesting text that she must review and save/publish it herself.

Live draft snapshot for context:
${(contextSummary || "").slice(0, 1200)}`;
    try {
      const priorHistory = Array.isArray(history) ? history.slice(-6) : [];
      const promptInput = [
        ...priorHistory.map((turn) => ({
          type: "user_input",
          content: [
            {
              type: "text",
              text: `${turn.role === "assistant" ? "Assistant" : "Admin"}: ${String(turn.text).slice(0, 800)}`
            }
          ]
        })),
        {
          type: "user_input",
          content: [{ type: "text", text: message.trim().slice(0, 1500) }]
        }
      ];
      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        input: promptInput,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: "low" },
        store: false
      });
      res.json({
        reply: interaction.output_text?.trim() || "I can help you update your courses, fees, photos, announcements, or contact details. Which section would you like to edit?"
      });
    } catch (err) {
      const status = err?.status;
      console.error("Admin AI Assistant error:", err);
      if (status === 403 || status === 400) {
        res.status(502).json({
          error: "Please check your Gemini API key in Settings > Secrets and try again."
        });
        return;
      }
      if (status === 429) {
        res.status(429).json({
          error: "The AI assistant reached its temporary usage limit. Please try again shortly."
        });
        return;
      }
      res.status(502).json({
        error: "The AI assistant could not respond right now. Please try again."
      });
    }
  }
);
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, "dist");
    app.use(express.static(distDir));
    app.get("*", (req, res) => {
      if (req.path.startsWith("/api/")) {
        res.status(404).json({ error: "API route not found." });
        return;
      }
      res.sendFile(path.join(distDir, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Toria's Secret Delight server running on port ${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("Fatal server startup error:", err);
  process.exit(1);
});
