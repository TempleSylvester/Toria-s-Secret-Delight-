import { auth } from './firebase';
import { AdminPermissions, AdminRole, MediaAsset } from '../types/site';

async function getAuthHeaders(): Promise<HeadersInit> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in first.');
  const idToken = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${idToken}`,
    'X-Requested-With': 'fetch',
  };
}

async function parseJsonOrThrow(res: Response) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Something went wrong. Please try again.');
  }
  return data;
}

export interface SessionStatusResponse {
  authorized: boolean;
  email: string;
  displayName?: string;
  role?: AdminRole;
  permissions?: AdminPermissions;
  passcodeSet?: boolean;
  usingEnvPasscode?: boolean;
  sessionActive?: boolean;
  ephemeralSecretWarning?: boolean;
}

export async function fetchSessionStatus(): Promise<SessionStatusResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/session/status', {
    headers,
    credentials: 'include',
  });
  return parseJsonOrThrow(res);
}

function isEmbeddedFrame(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export async function setupMasterPasscode(
  passcode: string,
  confirmPasscode: string,
  rememberDevice = false
): Promise<{
  verified: boolean;
  rememberDevice?: boolean;
  role: AdminRole;
  permissions: AdminPermissions;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/code/setup', {
    method: 'POST',
    headers,
    credentials: 'include',
    body: JSON.stringify({
      passcode,
      confirmPasscode,
      rememberDevice,
      embedded: isEmbeddedFrame(),
    }),
  });
  return parseJsonOrThrow(res);
}

export async function verifyMasterPasscode(
  passcode: string,
  rememberDevice = false
): Promise<{
  verified: boolean;
  rememberDevice?: boolean;
  role: AdminRole;
  permissions: AdminPermissions;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/code/verify', {
    method: 'POST',
    headers,
    credentials: 'include',
    body: JSON.stringify({
      passcode,
      rememberDevice,
      embedded: isEmbeddedFrame(),
    }),
  });
  return parseJsonOrThrow(res);
}

export async function changeMasterPasscode(
  currentPasscode: string,
  newPasscode: string
): Promise<{ changed: boolean }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/code/change', {
    method: 'POST',
    headers,
    credentials: 'include',
    body: JSON.stringify({
      currentPasscode,
      newPasscode,
      embedded: isEmbeddedFrame(),
    }),
  });
  return parseJsonOrThrow(res);
}

export async function logoutAdminSession(): Promise<void> {
  if (!auth.currentUser) return;
  const headers = await getAuthHeaders();
  await fetch('/api/admin/logout', {
    method: 'POST',
    headers,
    credentials: 'include',
  });
}

export interface ServerAuditEvent {
  id: string;
  action: string;
  actorEmail: string;
  actorRole: string;
  target?: string;
  details: string;
  severity: 'info' | 'warning' | 'critical';
  createdAt: string;
}

export interface SecuritySummaryResponse {
  admins: Array<{
    email: string;
    displayName: string;
    role: AdminRole;
    permissions: AdminPermissions;
    active: boolean;
    hasTakeoverPasscode: boolean;
    addedBy: string;
    updatedAt: string;
  }>;
  previousMasterEmail: string | null;
  lastTakeoverAt: string | null;
  usingEnvPasscode: boolean;
  ephemeralSecretWarning: boolean;
  auditEvents: ServerAuditEvent[];
}

export async function fetchSecuritySummary(): Promise<SecuritySummaryResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/security-summary', {
    headers,
    credentials: 'include',
  });
  return parseJsonOrThrow(res);
}

export async function upsertServerAdmin(payload: {
  email: string;
  displayName?: string;
  role: AdminRole;
  permissions?: Partial<AdminPermissions>;
  active?: boolean;
  generateTakeoverCode?: boolean;
}): Promise<{ success: boolean; takeoverPasscode?: string; admin: unknown }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/team/upsert', {
    method: 'POST',
    headers,
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res);
}

export async function transferOwnershipServer(payload: {
  targetEmail: string;
  confirmation: string;
  demoteSelfToBackup: boolean;
}): Promise<{ success: boolean; newMasterEmail: string; previousMasterEmail: string }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/team/transfer-ownership', {
    method: 'POST',
    headers,
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res);
}

export async function performEmergencyTakeover(payload: {
  takeoverPasscode: string;
  confirmation: string;
  reason: string;
  revokePreviousMaster: boolean;
}): Promise<{
  success: boolean;
  previousMasterEmail: string;
  newMasterEmail: string;
  alertTitle: string;
  alertMessage: string;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/emergency-takeover', {
    method: 'POST',
    headers,
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res);
}

export async function listUploadedMedia(): Promise<MediaAsset[]> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/media', {
    headers,
    credentials: 'include',
  });
  const data = await parseJsonOrThrow(res);
  return Array.isArray(data.items) ? data.items : [];
}

export async function uploadOptimizedMedia(payload: {
  dataUrl: string;
  filename: string;
  label?: string;
}): Promise<MediaAsset> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/upload', {
    method: 'POST',
    headers,
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow(res);
  return data.asset;
}

export async function deleteUploadedMedia(id: string): Promise<void> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/admin/media/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers,
    credentials: 'include',
  });
  await parseJsonOrThrow(res);
}

export async function askAdminAssistant(payload: {
  message: string;
  contextSummary: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
}): Promise<string> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/admin/assistant', {
    method: 'POST',
    headers,
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow(res);
  return data.reply;
}
