import React, { useEffect, useState } from 'react';
import { Check, Copy, KeyRound, Plus, Shield, Trash2, X } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { ApiTokenItem } from '../types';
import { copyTextToClipboard } from '../utils/format';
import { ThemeToggle } from './ThemeToggle';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
}

export function SettingsModal({ open, onClose }: SettingsModalProps) {
  const { user, setUser } = useAuth();
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [autoParseLinks, setAutoParseLinks] = useState(user?.autoParseLinks ?? true);
  const [showComposerByDefault, setShowComposerByDefault] = useState(
    user?.showComposerByDefault ?? false
  );
  const [prefMessage, setPrefMessage] = useState<string | null>(null);

  const [currentPasscode, setCurrentPasscode] = useState('');
  const [newPasscode, setNewPasscode] = useState('');
  const [passMessage, setPassMessage] = useState<string | null>(null);
  const [passError, setPassError] = useState<string | null>(null);

  const [tokens, setTokens] = useState<ApiTokenItem[]>([]);
  const [newTokenName, setNewTokenName] = useState('');
  const [createdTokenSecret, setCreatedTokenSecret] = useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDisplayName(user?.displayName || '');
    setAutoParseLinks(user?.autoParseLinks ?? true);
    setShowComposerByDefault(user?.showComposerByDefault ?? false);
    setPrefMessage(null);
    setPassMessage(null);
    setPassError(null);
    setCreatedTokenSecret(null);

    api
      .getTokens()
      .then((res) => setTokens(res.tokens))
      .catch(() => setTokens([]));
  }, [open, user]);

  if (!open || !user) return null;

  async function handleSavePreferences(e: React.FormEvent) {
    e.preventDefault();
    setPrefMessage(null);
    const res = await api.updatePreferences({
      displayName: displayName.trim(),
      autoParseLinks,
      showComposerByDefault,
    });
    setUser(res.user);
    setPrefMessage('Preferences saved.');
  }

  async function handleChangePasscode(e: React.FormEvent) {
    e.preventDefault();
    setPassMessage(null);
    setPassError(null);
    try {
      await api.changePasscode(currentPasscode, newPasscode);
      setCurrentPasscode('');
      setNewPasscode('');
      setPassMessage('6-digit access code updated.');
    } catch (err) {
      setPassError(err instanceof Error ? err.message : 'Could not update code');
    }
  }

  async function handleCreateToken(e: React.FormEvent) {
    e.preventDefault();
    if (!newTokenName.trim()) return;
    const res = await api.createToken(newTokenName.trim());
    setCreatedTokenSecret(res.token.rawToken || null);
    setNewTokenName('');
    const listRes = await api.getTokens();
    setTokens(listRes.tokens);
  }

  async function handleRevokeToken(id: number) {
    await api.revokeToken(id);
    setTokens((prev) =>
      prev.map((t) => (t.id === id ? { ...t, revokedAt: new Date().toISOString() } : t))
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Workspace settings"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900 sm:p-6">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Settings
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5 overflow-hidden" />
          </button>
        </div>

        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                Appearance
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Choose system, light, or dark theme
              </p>
            </div>
            <ThemeToggle />
          </div>

          <form
            onSubmit={handleSavePreferences}
            className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800"
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Clipboard Preferences
            </h3>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Display Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={120}
                className="input-field w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={autoParseLinks}
                onChange={(e) => setAutoParseLinks(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              <span>Automatically parse pasted links into readable article text</span>
            </label>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                New clip box default
              </label>
              <select
                value={showComposerByDefault ? 'open' : 'hidden'}
                onChange={(e) => setShowComposerByDefault(e.target.value === 'open')}
                className="input-field w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="hidden">Hidden until + button is tapped</option>
                <option value="open">Always visible at the top</option>
              </select>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-emerald-600 dark:text-emerald-400">
                {prefMessage}
              </span>
              <button
                type="submit"
                className="rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                Save Preferences
              </button>
            </div>
          </form>

          <form
            onSubmit={handleChangePasscode}
            className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800"
          >
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-indigo-600 dark:text-indigo-400 overflow-hidden" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Change 6-Digit Access Code
              </h3>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="password"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                value={currentPasscode}
                onChange={(e) => setCurrentPasscode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Current 6-digit code"
                className="input-field rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm tracking-widest text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                type="password"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                value={newPasscode}
                onChange={(e) => setNewPasscode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="New 6-digit code"
                className="input-field rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm tracking-widest text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-rose-600 dark:text-rose-400">
                {passError || ''}
                {!passError && passMessage && (
                  <span className="text-emerald-600 dark:text-emerald-400">{passMessage}</span>
                )}
              </span>
              <button
                type="submit"
                disabled={currentPasscode.length !== 6 || newPasscode.length !== 6}
                className="rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
              >
                Update Code
              </button>
            </div>
          </form>

          <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-indigo-600 dark:text-indigo-400 overflow-hidden" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                API Keys (Shortcuts & Scripts)
              </h3>
            </div>
            <form onSubmit={handleCreateToken} className="flex gap-2">
              <input
                type="text"
                value={newTokenName}
                onChange={(e) => setNewTokenName(e.target.value)}
                placeholder="Key label (e.g. iPhone Shortcut)"
                maxLength={120}
                className="input-field flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="submit"
                disabled={!newTokenName.trim()}
                className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5 overflow-hidden" />
                Create
              </button>
            </form>

            {createdTokenSecret && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-900 dark:bg-emerald-950/50">
                <p className="mb-1 text-xs font-medium text-emerald-800 dark:text-emerald-200">
                  Copy this key now — it will not be shown again:
                </p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 truncate rounded-lg bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                    {createdTokenSecret}
                  </code>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await copyTextToClipboard(createdTokenSecret);
                      if (ok) {
                        setCopiedSecret(true);
                        setTimeout(() => setCopiedSecret(false), 1800);
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white"
                  >
                    {copiedSecret ? (
                      <Check className="h-3.5 w-3.5 overflow-hidden" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 overflow-hidden" />
                    )}
                    {copiedSecret ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              {tokens.filter((t) => !t.revokedAt).map((token) => (
                <div
                  key={token.id}
                  className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/70"
                >
                  <div>
                    <span className="font-medium text-slate-900 dark:text-white">
                      {token.name}
                    </span>
                    <span className="ml-2 font-mono text-slate-500">
                      {token.tokenPrefix}...
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRevokeToken(token.id)}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/60"
                  >
                    <Trash2 className="h-3.5 w-3.5 overflow-hidden" />
                    Revoke
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
