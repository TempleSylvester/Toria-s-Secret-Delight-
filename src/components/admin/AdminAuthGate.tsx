import React, { useState } from 'react';
import { ArrowLeft, ExternalLink, Eye, EyeOff, KeyRound } from 'lucide-react';
import {
  SessionStatusResponse,
  setupMasterPasscode,
  verifyMasterPasscode,
} from '../../lib/adminApi';

interface AdminAuthGateProps {
  firebaseEmail: string | null;
  sessionStatus: SessionStatusResponse | null;
  authLoading: boolean;
  rememberDevice: boolean;
  onChangeRememberDevice: (checked: boolean) => void;
  onGoogleSignIn: (remember: boolean) => Promise<void>;
  onSignOut: () => Promise<void>;
  onUnlocked: (remember: boolean) => void | Promise<void>;
  onBackToSite: () => void;
}

export const AdminAuthGate: React.FC<AdminAuthGateProps> = ({
  firebaseEmail,
  sessionStatus,
  authLoading,
  rememberDevice,
  onChangeRememberDevice,
  onGoogleSignIn,
  onSignOut,
  onUnlocked,
  onBackToSite,
}) => {
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSetupPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (passcode.trim().length < 6) {
      setError('Please choose a passcode with at least 6 characters.');
      return;
    }
    if (passcode !== confirmPasscode) {
      setError('The two passcodes do not match. Please try again.');
      return;
    }
    setBusy(true);
    try {
      await setupMasterPasscode(passcode, confirmPasscode, rememberDevice);
      setPasscode('');
      setConfirmPasscode('');
      await onUnlocked(rememberDevice);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your passcode.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!passcode.trim()) return;
    setBusy(true);
    try {
      await verifyMasterPasscode(passcode, rememberDevice);
      setPasscode('');
      await onUnlocked(rememberDevice);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Incorrect passcode. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const renderRememberCheckbox = (id: string) => (
    <label
      htmlFor={id}
      className="flex items-start gap-2.5 cursor-pointer select-none text-sm text-[#4A1C31] dark:text-[#ECCBD9]"
    >
      <input
        id={id}
        type="checkbox"
        checked={rememberDevice}
        onChange={(e) => onChangeRememberDevice(e.target.checked)}
        className="mt-0.5 h-4 w-4 rounded border-[#6E0B35]/30 dark:border-[#F6CFE0]/30 accent-[#C80B60] cursor-pointer"
      />
      <span>
        <span className="font-medium block leading-snug">Remember this device</span>
        <span className="text-xs text-[#7A5264] dark:text-[#B993A5]">
          Stay signed in for 30 days
        </span>
      </span>
    </label>
  );

  return (
    <div className="relative overflow-hidden min-h-screen bg-[#FDF2F7] dark:bg-[#16050D] text-[#230613] dark:text-[#FCEEF4] flex flex-col justify-center px-4 py-10">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 texture-silk-hero" />
      <div className="relative z-10 max-w-md w-full mx-auto">
        <button
          type="button"
          onClick={onBackToSite}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#6E0B35] dark:text-[#F6CFE0] hover:underline mb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Website
        </button>

        <div className="rounded-3xl bg-white dark:bg-[#220915] border border-[#6E0B35]/15 dark:border-[#F6CFE0]/15 p-7 sm:p-8 shadow-xl shadow-[#6E0B35]/5 dark:shadow-black/40">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-11 h-11 rounded-2xl bg-[#FDF2F7] dark:bg-[#3D041E] text-[#C80B60] dark:text-[#F5C400] flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold text-[#2B0215] dark:text-white leading-tight">
                Sign In
              </h1>
              <p className="text-xs text-[#7A5264] dark:text-[#B993A5]">
                Toria's Secret Delight
              </p>
            </div>
          </div>

          {error && (
            <div className="mb-5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-4 py-3 text-sm text-rose-800 dark:text-rose-200">
              {error}
            </div>
          )}

          {authLoading ? (
            <div className="py-10 text-center text-sm text-[#7A5264] dark:text-[#B993A5]">
              Please wait...
            </div>
          ) : !firebaseEmail ? (
            <div className="space-y-4">
              {renderRememberCheckbox('remember-device-google')}

              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setError('');
                  setBusy(true);
                  try {
                    await onGoogleSignIn(rememberDevice);
                  } catch (err) {
                    const code =
                      typeof err === 'object' && err !== null && 'code' in err
                        ? String((err as { code: unknown }).code)
                        : '';
                    if (code === 'auth/popup-closed-by-user') {
                      setError(
                        'The sign-in window closed before finishing. Please try again, or open this page in your browser below.'
                      );
                    } else if (code === 'auth/popup-blocked') {
                      setError(
                        'Your browser blocked the sign-in window. Please allow pop-ups or open this page in your browser below.'
                      );
                    } else if (code === 'auth/cancelled-popup-request') {
                      setError('A previous sign-in window was still open. Please try again.');
                    } else if (code === 'auth/unauthorized-domain') {
                      setError('This web address is not set up for sign-in yet.');
                    } else if (code === 'auth/network-request-failed') {
                      setError('Please check your internet connection and try again.');
                    } else {
                      setError('Could not sign in right now. Please try again.');
                    }
                  } finally {
                    setBusy(false);
                  }
                }}
                className="w-full py-3.5 px-5 rounded-full bg-[#C80B60] text-white font-semibold text-sm hover:bg-[#A6084F] disabled:opacity-60 transition-colors flex items-center justify-center gap-2"
              >
                {busy ? 'Opening Google...' : 'Continue with Google'}
              </button>

              <div className="pt-1 text-center">
                <a
                  href="/admin"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6E0B35] dark:text-[#F6CFE0] hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open in browser
                </a>
              </div>
            </div>
          ) : sessionStatus && !sessionStatus.authorized ? (
            <div className="space-y-4">
              <p className="text-sm text-[#5C3144] dark:text-[#E5C6D4] leading-relaxed">
                This account does not have access.
              </p>
              <button
                type="button"
                onClick={onSignOut}
                className="w-full py-3 rounded-full border border-[#6E0B35]/25 dark:border-[#F6CFE0]/25 text-sm font-semibold hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C]"
              >
                Try another account
              </button>
            </div>
          ) : sessionStatus && !sessionStatus.passcodeSet ? (
            sessionStatus.role === 'master' ? (
              <form onSubmit={handleSetupPasscode} className="space-y-4">
                <p className="text-sm text-[#5C3144] dark:text-[#E5C6D4] leading-relaxed">
                  Set up your passcode to continue.
                </p>

                <div>
                  <label htmlFor="new-passcode" className="block text-sm font-medium mb-1.5">
                    New passcode
                  </label>
                  <div className="relative">
                    <input
                      id="new-passcode"
                      type={showPasscode ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder="At least 6 characters"
                      value={passcode}
                      onChange={(e) => setPasscode(e.target.value)}
                      className="w-full pl-4 pr-11 py-3 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-base focus:outline-none focus:ring-2 focus:ring-[#C80B60]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasscode((v) => !v)}
                      aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                      className="absolute inset-y-0 right-0 px-3.5 flex items-center text-[#7A5264] dark:text-[#B993A5]"
                    >
                      {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="confirm-passcode" className="block text-sm font-medium mb-1.5">
                    Confirm passcode
                  </label>
                  <input
                    id="confirm-passcode"
                    type={showPasscode ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Type it again"
                    value={confirmPasscode}
                    onChange={(e) => setConfirmPasscode(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-base focus:outline-none focus:ring-2 focus:ring-[#C80B60]"
                  />
                </div>

                {renderRememberCheckbox('remember-device-setup')}

                <button
                  type="submit"
                  disabled={busy || passcode.trim().length < 6 || !confirmPasscode}
                  className="w-full py-3 rounded-full bg-[#C80B60] text-white font-semibold text-sm hover:bg-[#A6084F] disabled:opacity-50"
                >
                  {busy ? 'Saving...' : 'Save & Continue'}
                </button>

                <button
                  type="button"
                  onClick={onSignOut}
                  className="w-full text-xs text-[#7A5264] dark:text-[#B993A5] hover:underline pt-1"
                >
                  Sign out
                </button>
              </form>
            ) : (
              <div className="space-y-4">
                <p className="text-sm text-[#5C3144] dark:text-[#E5C6D4] leading-relaxed">
                  Sign-in is not ready yet. Ask the site owner to finish setup.
                </p>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="w-full py-3 rounded-full border border-[#6E0B35]/25 dark:border-[#F6CFE0]/25 text-sm font-semibold hover:bg-[#FDF2F7] dark:hover:bg-[#2C0D1C]"
                >
                  Sign out
                </button>
              </div>
            )
          ) : (
            <form onSubmit={handleVerifyPasscode} className="space-y-5">
              <div>
                <label htmlFor="admin-passcode" className="block text-sm font-medium mb-2">
                  Enter your passcode
                </label>
                <div className="relative">
                  <input
                    id="admin-passcode"
                    type={showPasscode ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Passcode"
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    className="w-full pl-4 pr-11 py-3 rounded-xl border border-[#6E0B35]/20 dark:border-[#F6CFE0]/20 bg-[#FFFAFC] dark:bg-[#16050D] text-base focus:outline-none focus:ring-2 focus:ring-[#C80B60]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasscode((v) => !v)}
                    aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                    className="absolute inset-y-0 right-0 px-3.5 flex items-center text-[#7A5264] dark:text-[#B993A5]"
                  >
                    {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {renderRememberCheckbox('remember-device-passcode')}

              <button
                type="submit"
                disabled={busy || !passcode.trim()}
                className="w-full py-3 rounded-full bg-[#C80B60] text-white font-semibold text-sm hover:bg-[#A6084F] disabled:opacity-50"
              >
                {busy ? 'Signing in...' : 'Continue'}
              </button>

              <button
                type="button"
                onClick={onSignOut}
                className="w-full text-xs text-[#7A5264] dark:text-[#B993A5] hover:underline"
              >
                Use a different account
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
