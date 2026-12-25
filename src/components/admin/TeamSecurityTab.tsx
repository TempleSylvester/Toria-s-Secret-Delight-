import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  ShieldAlert,
  UserCheck,
  UserPlus,
  UserX,
} from 'lucide-react';
import {
  SecuritySummaryResponse,
  changeMasterPasscode,
  fetchSecuritySummary,
  performEmergencyTakeover,
  transferOwnershipServer,
  upsertServerAdmin,
} from '../../lib/adminApi';
import {
  acknowledgeSecurityAlertFirestore,
  loadSecurityAlertsFirestore,
  syncAdminRosterDoc,
  writeAuditLogFirestore,
  writeSecurityAlertFirestore,
} from '../../lib/siteDataService';
import {
  AdminPermissions,
  AdminRole,
  SecurityAlertItem,
  encodeEmailKey,
} from '../../types/site';

interface TeamSecurityTabProps {
  currentEmail: string;
  currentRole: AdminRole;
  onRoleChanged: () => void;
}

const DEFAULT_MOD_PERMS: AdminPermissions = {
  canEditContent: false,
  canEditCourses: false,
  canEditPosts: true,
  canEditHighlights: false,
  canEditGallery: true,
  canEditContact: false,
  canPublish: false,
};

const FULL_PERMS: AdminPermissions = {
  canEditContent: true,
  canEditCourses: true,
  canEditPosts: true,
  canEditHighlights: true,
  canEditGallery: true,
  canEditContact: true,
  canPublish: true,
};

const PERM_LABELS: Array<{ key: keyof AdminPermissions; label: string }> = [
  { key: 'canEditContent', label: 'Edit website text & story' },
  { key: 'canEditCourses', label: 'Edit classes & fees' },
  { key: 'canEditPosts', label: 'Manage updates & posts' },
  { key: 'canEditHighlights', label: 'Manage highlights' },
  { key: 'canEditGallery', label: 'Manage photos & gallery' },
  { key: 'canEditContact', label: 'Update contact & social links' },
  { key: 'canPublish', label: 'Publish changes to live site' },
];

function formatRoleLabel(role: AdminRole): string {
  if (role === 'master') return 'Owner';
  if (role === 'backup') return 'Backup Owner';
  return 'Helper';
}

export const TeamSecurityTab: React.FC<TeamSecurityTabProps> = ({
  currentEmail,
  currentRole,
  onRoleChanged,
}) => {
  const [summary, setSummary] = useState<SecuritySummaryResponse | null>(null);
  const [alerts, setAlerts] = useState<SecurityAlertItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Passcode rotation (Owner only)
  const [currentPasscode, setCurrentPasscode] = useState('');
  const [newPasscode, setNewPasscode] = useState('');
  const [showPasscodes, setShowPasscodes] = useState(false);
  const [changingCode, setChangingCode] = useState(false);

  // Add/update team member form
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<AdminRole>('moderator');
  const [newPerms, setNewPerms] = useState<AdminPermissions>(DEFAULT_MOD_PERMS);
  const [issuedTakeoverCode, setIssuedTakeoverCode] = useState<{
    email: string;
    code: string;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Ownership transfer state
  const [transferTarget, setTransferTarget] = useState('');
  const [transferConfirm, setTransferConfirm] = useState('');
  const [stayAsBackup, setStayAsBackup] = useState(true);

  // Backup Owner Recovery state
  const [takeoverCode, setTakeoverCode] = useState('');
  const [takeoverReason, setTakeoverReason] = useState('');
  const [takeoverConfirm, setTakeoverConfirm] = useState('');
  const [revokeOldMaster, setRevokeOldMaster] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const [sec, fbAlerts] = await Promise.all([
        fetchSecuritySummary(),
        loadSecurityAlertsFirestore(),
      ]);
      setSummary(sec);
      setAlerts(fbAlerts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load team settings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleChangePasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    if (newPasscode.trim().length < 6) {
      setError('New passcode must be at least 6 characters.');
      return;
    }
    setChangingCode(true);
    try {
      await changeMasterPasscode(currentPasscode, newPasscode);
      setCurrentPasscode('');
      setNewPasscode('');
      setMessage('Your passcode has been updated. Other devices will need to sign in again.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change passcode.');
    } finally {
      setChangingCode(false);
    }
  };

  const handleSaveMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setIssuedTakeoverCode(null);
    const normalized = newEmail.trim().toLowerCase();
    const perms = newRole === 'master' || newRole === 'backup' ? FULL_PERMS : newPerms;

    try {
      const res = await upsertServerAdmin({
        email: normalized,
        displayName: newName.trim() || normalized.split('@')[0],
        role: newRole,
        permissions: perms,
        active: true,
        generateTakeoverCode: newRole === 'backup',
      });

      await syncAdminRosterDoc({
        email: normalized,
        emailKey: encodeEmailKey(normalized),
        displayName: newName.trim() || normalized.split('@')[0],
        role: newRole,
        permissions: perms,
        active: true,
        addedBy: currentEmail,
      }).catch(() => {});

      await writeAuditLogFirestore({
        action: 'Added team member',
        actorRole: currentRole,
        target: normalized,
        details: `Added ${normalized} as ${formatRoleLabel(newRole)}.`,
        severity: 'info',
      });

      if (res.takeoverPasscode) {
        setIssuedTakeoverCode({ email: normalized, code: res.takeoverPasscode });
      }
      setMessage(`${normalized} has been added as ${formatRoleLabel(newRole)}.`);
      setNewEmail('');
      setNewName('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save team member.');
    }
  };

  const handleRevokeToggle = async (
    targetEmail: string,
    role: AdminRole,
    active: boolean,
    displayName: string,
    permissions: AdminPermissions
  ) => {
    setError('');
    setMessage('');
    try {
      await upsertServerAdmin({
        email: targetEmail,
        displayName,
        role,
        permissions,
        active: !active,
      });
      await syncAdminRosterDoc({
        email: targetEmail,
        emailKey: encodeEmailKey(targetEmail),
        displayName,
        role,
        permissions,
        active: !active,
        addedBy: currentEmail,
      }).catch(() => {});
      await writeSecurityAlertFirestore({
        title: !active ? 'Access Restored' : 'Access Removed',
        message: `${currentEmail} ${!active ? 'restored' : 'removed'} access for ${targetEmail}.`,
        severity: 'warning',
      });
      await writeAuditLogFirestore({
        action: !active ? 'Restored access' : 'Removed access',
        actorRole: currentRole,
        target: targetEmail,
        details: `${!active ? 'Restored' : 'Removed'} website manager access.`,
        severity: 'warning',
      });
      setMessage(`${targetEmail} access ${!active ? 'restored' : 'removed'}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handleTransferOwnership = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      const res = await transferOwnershipServer({
        targetEmail: transferTarget,
        confirmation: transferConfirm.trim(),
        demoteSelfToBackup: stayAsBackup,
      });
      await writeSecurityAlertFirestore({
        title: 'Owner Changed',
        message: `${res.previousMasterEmail} handed ownership to ${res.newMasterEmail}.`,
        severity: 'critical',
      });
      await writeAuditLogFirestore({
        action: 'Changed owner',
        actorRole: 'master',
        target: res.newMasterEmail,
        details: `Handed website ownership to ${res.newMasterEmail}.`,
        severity: 'critical',
      });
      setMessage(`Ownership handed over to ${res.newMasterEmail}. Refreshing your view...`);
      setTransferConfirm('');
      onRoleChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change owner.');
    }
  };

  const handleEmergencyTakeover = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      const res = await performEmergencyTakeover({
        takeoverPasscode: takeoverCode.trim(),
        confirmation: takeoverConfirm.trim(),
        reason: takeoverReason.trim(),
        revokePreviousMaster: revokeOldMaster,
      });
      await writeSecurityAlertFirestore({
        title: res.alertTitle,
        message: res.alertMessage,
        severity: 'critical',
      });
      await writeAuditLogFirestore({
        action: 'Backup owner recovery',
        actorRole: 'backup->master',
        target: res.previousMasterEmail,
        details: res.alertMessage,
        severity: 'critical',
      });
      setMessage('Recovery complete. You are now the owner.');
      setTakeoverCode('');
      setTakeoverConfirm('');
      setTakeoverReason('');
      onRoleChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Recovery could not be completed.');
    }
  };

  const handleAckAlert = async (id: string) => {
    await acknowledgeSecurityAlertFirestore(id);
    setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, acknowledged: true } : a)));
  };

  const otherActiveAdmins = (summary?.admins || []).filter(
    (a) => a.active && a.email !== currentEmail
  );

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-bold">Team & Access</h2>
      </div>

      {message && (
        <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-4 py-3 text-sm text-emerald-900 dark:text-emerald-100">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-4 py-3 text-sm text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {issuedTakeoverCode && (
        <div className="rounded-2xl bg-[#FFF8DB] dark:bg-[#3B2E06]/60 border border-[#F5C400] p-5 text-[#230613] dark:text-[#FEF9C3]">
          <p className="font-semibold text-sm flex items-center gap-2">
            <KeyRound className="w-4 h-4" />
            Save This Backup Recovery Code for {issuedTakeoverCode.email}
          </p>
          <p className="text-xs mt-1 leading-relaxed opacity-90">
            Share this privately with your Backup Owner. It is shown only once and helps restore access if you ever lose your Google account.
          </p>
          <div className="mt-3 flex items-center gap-3">
            <code className="px-4 py-2 rounded-xl bg-white dark:bg-[#1B0610] text-[#2B0215] dark:text-white font-mono text-base font-bold tracking-wider">
              {issuedTakeoverCode.code}
            </code>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(issuedTakeoverCode.code);
                setCopiedCode(true);
                setTimeout(() => setCopiedCode(false), 1800);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#2B0215] text-white text-xs font-semibold"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedCode ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>
      )}

      {/* Alerts */}
      {alerts.some((a) => !a.acknowledged) && (
        <div className="rounded-3xl bg-white dark:bg-[#220915] border border-rose-300 dark:border-rose-800 p-6 space-y-3">
          <h3 className="font-semibold text-base flex items-center gap-2 text-rose-700 dark:text-rose-300">
            <ShieldAlert className="w-5 h-5" />
            Important Notices
          </h3>
          {alerts
            .filter((a) => !a.acknowledged)
            .map((a) => (
              <div
                key={a.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3 border-t border-[#6E0B35]/10 dark:border-[#F6CFE0]/10"
              >
                <div>
                  <p className="text-sm font-semibold">{a.title}</p>
                  <p className="text-xs text-[#5C3144] dark:text-[#E5C6D4] mt-0.5">{a.message}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleAckAlert(a.id)}
                  className="px-3.5 py-1.5 rounded-full border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 text-xs font-semibold hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C] self-start sm:self-auto"
                >
                  Got it
                </button>
              </div>
            ))}
        </div>
      )}

      {/* Team Members */}
      <div className="rounded-3xl bg-white dark:bg-[#220915] border border-[#6E0B35]/12 dark:border-[#F6CFE0]/15 p-6">
        <h3 className="font-semibold text-lg mb-4">People With Access</h3>
        {loading ? (
          <p className="text-sm text-[#7A5264] dark:text-[#B993A5]">Loading team...</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-[#6E0B35]/12 dark:border-[#F6CFE0]/12 text-xs text-[#7A5264] dark:text-[#B993A5]">
                  <th className="py-2.5 pr-4 font-medium">Person</th>
                  <th className="py-2.5 pr-4 font-medium">Role</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  {currentRole === 'master' && (
                    <th className="py-2.5 font-medium text-right">Action</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {(summary?.admins || []).map((a) => (
                  <tr
                    key={a.email}
                    className="border-b border-[#6E0B35]/8 dark:border-[#F6CFE0]/8"
                  >
                    <td className="py-3 pr-4">
                      <p className="font-medium text-[#2B0215] dark:text-[#FCEEF4]">
                        {a.displayName}
                      </p>
                      <p className="text-xs text-[#7A5264] dark:text-[#B993A5]">{a.email}</p>
                    </td>
                    <td className="py-3 pr-4 font-medium">{formatRoleLabel(a.role)}</td>
                    <td className="py-3 pr-4 text-xs font-medium">
                      {a.active ? 'Active' : 'Removed'}
                    </td>
                    {currentRole === 'master' && (
                      <td className="py-3 text-right">
                        {a.email !== currentEmail && (
                          <button
                            type="button"
                            onClick={() =>
                              handleRevokeToggle(
                                a.email,
                                a.role,
                                a.active,
                                a.displayName,
                                a.permissions
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C]"
                          >
                            {a.active ? (
                              <>
                                <UserX className="w-3.5 h-3.5 text-rose-600" />
                                Remove
                              </>
                            ) : (
                              <>
                                <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                                Restore
                              </>
                            )}
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Owner: Change Passcode */}
      {currentRole === 'master' && (
        <div className="rounded-3xl bg-white dark:bg-[#220915] border border-[#6E0B35]/12 dark:border-[#F6CFE0]/15 p-6 space-y-4">
          <h3 className="font-semibold text-lg flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-[#C80B60] dark:text-[#F5C400]" />
            Change Passcode
          </h3>
          {summary?.usingEnvPasscode ? (
            <p className="text-sm text-[#5C3144] dark:text-[#E5C6D4] leading-relaxed">
              Your passcode cannot be changed here. Contact whoever set up this website if you need a new one.
            </p>
          ) : (
            <form onSubmit={handleChangePasscode} className="space-y-4 max-w-xl">
              <p className="text-xs text-[#7A5264] dark:text-[#B993A5] leading-relaxed">
                Signed-in devices stay signed in for 30 days. Changing your passcode signs out all other devices immediately.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Current passcode</label>
                  <div className="relative">
                    <input
                      type={showPasscodes ? 'text' : 'password'}
                      required
                      value={currentPasscode}
                      onChange={(e) => setCurrentPasscode(e.target.value)}
                      placeholder="Current passcode"
                      className="w-full pl-4 pr-10 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasscodes((v) => !v)}
                      aria-label={showPasscodes ? 'Hide passcodes' : 'Show passcodes'}
                      className="absolute inset-y-0 right-0 px-3 flex items-center text-[#7A5264] dark:text-[#B993A5]"
                    >
                      {showPasscodes ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">New passcode</label>
                  <input
                    type={showPasscodes ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={newPasscode}
                    onChange={(e) => setNewPasscode(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={changingCode || !currentPasscode || newPasscode.trim().length < 6}
                className="px-6 py-2.5 rounded-full bg-[#C80B60] text-white text-sm font-semibold hover:bg-[#A6084F] disabled:opacity-50"
              >
                {changingCode ? 'Updating...' : 'Update Passcode'}
              </button>
            </form>
          )}
        </div>
      )}

      {/* Owner: Add Team Member & Change Owner */}
      {currentRole === 'master' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleSaveMember}
            className="rounded-3xl bg-white dark:bg-[#220915] border border-[#6E0B35]/12 dark:border-[#F6CFE0]/15 p-6 space-y-4"
          >
            <h3 className="font-semibold text-lg flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-[#C80B60] dark:text-[#F5C400]" />
              Add or Update a Team Member
            </h3>

            <div>
              <label className="block text-xs font-medium mb-1">Google Email Address</label>
              <input
                type="email"
                required
                placeholder="helper@gmail.com"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Name</label>
                <input
                  type="text"
                  placeholder="Ada"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Role</label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as AdminRole)}
                  className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
                >
                  <option value="moderator">Helper (Limited)</option>
                  <option value="backup">Backup Owner</option>
                  <option value="master">Co-Owner</option>
                </select>
              </div>
            </div>

            {newRole === 'moderator' && (
              <div className="rounded-2xl bg-[#FDF2F7] dark:bg-[#2C0D1C] p-4 space-y-2">
                <p className="text-xs font-semibold">What they can edit</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {PERM_LABELS.map((p) => (
                    <label key={p.key} className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={newPerms[p.key]}
                        onChange={(e) =>
                          setNewPerms((prev) => ({ ...prev, [p.key]: e.target.checked }))
                        }
                        className="accent-[#C80B60]"
                      />
                      <span>{p.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <button
              type="submit"
              className="px-6 py-2.5 rounded-full bg-[#C80B60] text-white text-sm font-semibold hover:bg-[#A6084F]"
            >
              Save Team Member
            </button>
          </form>

          <form
            onSubmit={handleTransferOwnership}
            className="rounded-3xl bg-white dark:bg-[#220915] border border-[#6E0B35]/12 dark:border-[#F6CFE0]/15 p-6 space-y-4"
          >
            <h3 className="font-semibold text-lg flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[#C80B60] dark:text-[#F5C400]" />
              Change Owner
            </h3>
            <p className="text-xs text-[#7A5264] dark:text-[#B993A5] leading-relaxed">
              Hand full website ownership to another person on your team. Everyone will be signed out right away to keep things safe.
            </p>

            <div>
              <label className="block text-xs font-medium mb-1">Choose New Owner</label>
              <select
                required
                value={transferTarget}
                onChange={(e) => setTransferTarget(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm"
              >
                <option value="">Select a team member...</option>
                {otherActiveAdmins.map((a) => (
                  <option key={a.email} value={a.email}>
                    {a.displayName} ({a.email})
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={stayAsBackup}
                onChange={(e) => setStayAsBackup(e.target.checked)}
                className="accent-[#C80B60]"
              />
              Keep my account as Backup Owner
            </label>

            <div>
              <label className="block text-xs font-medium mb-1">
                Type <strong>TRANSFER OWNERSHIP</strong> to confirm
              </label>
              <input
                type="text"
                required
                value={transferConfirm}
                onChange={(e) => setTransferConfirm(e.target.value)}
                placeholder="TRANSFER OWNERSHIP"
                className="w-full px-4 py-2.5 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-sm font-mono"
              />
            </div>

            <button
              type="submit"
              disabled={!transferTarget || transferConfirm.trim() !== 'TRANSFER OWNERSHIP'}
              className="px-6 py-2.5 rounded-full bg-[#3D041E] text-white text-sm font-semibold hover:bg-[#5A072B] disabled:opacity-45"
            >
              Change Owner
            </button>
          </form>
        </div>
      )}

      {/* Backup Owner Recovery */}
      {currentRole === 'backup' && (
        <form
          onSubmit={handleEmergencyTakeover}
          className="rounded-3xl bg-amber-50/70 dark:bg-[#2E1A09] border border-amber-300 dark:border-amber-700 p-6 space-y-4"
        >
          <h3 className="font-semibold text-lg flex items-center gap-2 text-amber-900 dark:text-amber-100">
            <ShieldAlert className="w-5 h-5" />
            Backup Owner Recovery
          </h3>
          <p className="text-sm text-amber-900/90 dark:text-amber-100/90 leading-relaxed">
            Use this only if the owner can no longer open their Google account. Enter your recovery code and a short note explaining why.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Recovery Code</label>
              <input
                type="text"
                required
                value={takeoverCode}
                onChange={(e) => setTakeoverCode(e.target.value)}
                placeholder="TORIA-XXXXXX-XXXXXX"
                className="w-full px-4 py-2.5 rounded-xl border border-amber-400/60 bg-white dark:bg-[#1B0610] text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">
                Type <strong>EMERGENCY TAKEOVER</strong>
              </label>
              <input
                type="text"
                required
                value={takeoverConfirm}
                onChange={(e) => setTakeoverConfirm(e.target.value)}
                placeholder="EMERGENCY TAKEOVER"
                className="w-full px-4 py-2.5 rounded-xl border border-amber-400/60 bg-white dark:bg-[#1B0610] text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Short note</label>
            <textarea
              required
              rows={2}
              value={takeoverReason}
              onChange={(e) => setTakeoverReason(e.target.value)}
              placeholder="Explain briefly why recovery is needed."
              className="w-full px-4 py-2.5 rounded-xl border border-amber-400/60 bg-white dark:bg-[#1B0610] text-sm"
            />
          </div>

          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={revokeOldMaster}
              onChange={(e) => setRevokeOldMaster(e.target.checked)}
              className="accent-[#C80B60]"
            />
            Remove access for the old owner account
          </label>

          <button
            type="submit"
            disabled={takeoverConfirm.trim() !== 'EMERGENCY TAKEOVER' || !takeoverCode.trim()}
            className="px-6 py-2.5 rounded-full bg-amber-700 text-white text-sm font-semibold hover:bg-amber-800 disabled:opacity-45"
          >
            Complete Recovery
          </button>
        </form>
      )}

      {/* Recent Activity */}
      {(currentRole === 'master' || currentRole === 'backup') && (
        <div className="rounded-3xl bg-white dark:bg-[#220915] border border-[#6E0B35]/12 dark:border-[#F6CFE0]/15 p-6">
          <h3 className="font-semibold text-lg mb-4">Recent Activity</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm text-left">
              <thead>
                <tr className="border-b border-[#6E0B35]/12 dark:border-[#F6CFE0]/12 text-xs text-[#7A5264] dark:text-[#B993A5]">
                  <th className="py-2 pr-4 font-medium">When</th>
                  <th className="py-2 pr-4 font-medium">Action</th>
                  <th className="py-2 pr-4 font-medium">By</th>
                  <th className="py-2 font-medium">Details</th>
                </tr>
              </thead>
              <tbody>
                {(summary?.auditEvents || []).map((ev) => (
                  <tr
                    key={ev.id}
                    className="border-b border-[#6E0B35]/8 dark:border-[#F6CFE0]/8"
                  >
                    <td className="py-2.5 pr-4 whitespace-nowrap tabular-nums text-[#7A5264] dark:text-[#B993A5]">
                      {new Date(ev.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-4 font-medium whitespace-nowrap">
                      {ev.action}
                    </td>
                    <td className="py-2.5 pr-4 text-[#5C3144] dark:text-[#E5C6D4]">
                      {ev.actorEmail}
                    </td>
                    <td className="py-2.5 text-[#5C3144] dark:text-[#E5C6D4]">{ev.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
