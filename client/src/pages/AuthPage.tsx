import React, { useState } from 'react';
import { ArrowRight, ClipboardCheck, Globe, Layers, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ThemeToggle } from '../components/ThemeToggle';

export function AuthPage() {
  const { authConfig, continueAuth, login } = useAuth();
  const [email, setEmail] = useState('');
  const [passcode, setPasscode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);

    try {
      if (authConfig.allowRegistration) {
        await continueAuth(email.trim(), passcode);
      } else {
        await login(email.trim(), passcode);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not access your clipboard.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)]">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-5 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <ClipboardCheck className="h-5 w-5 overflow-hidden" />
          </div>
          <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            Easyclip
          </span>
        </div>
        <ThemeToggle compact />
      </header>

      <main className="mx-auto grid max-w-5xl gap-8 px-4 pb-16 pt-4 sm:px-6 lg:grid-cols-12 lg:items-center lg:gap-10 lg:pt-14">
        <div className="min-w-0 space-y-5 lg:col-span-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700 dark:border-indigo-900/70 dark:bg-indigo-950/60 dark:text-indigo-300">
            Instant sync across devices
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
            Your online clipboard, ready in seconds.
          </h1>

          <p className="text-base leading-relaxed text-slate-600 dark:text-slate-300">
            Save snippets across organized lists, copy anything in one tap, or paste a
            web link to automatically extract and store clean article text.
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <Layers className="mb-2 h-5 w-5 text-indigo-600 dark:text-indigo-400 overflow-hidden" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Multiple Lists
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Keep Quick Clips, Reading, Code, and Work links neatly separated.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <Globe className="mb-2 h-5 w-5 text-emerald-600 dark:text-emerald-400 overflow-hidden" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Smart Link Reader
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Paste a link and automatically extract the article text for one-tap copy.
              </p>
            </div>
          </div>
        </div>

        <div className="min-w-0 lg:col-span-6">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-lg shadow-slate-200/40 dark:border-slate-800 dark:bg-slate-900 dark:shadow-none sm:p-8">
            <div className="mb-6">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                {authConfig.allowRegistration
                  ? 'Open or create your clipboard'
                  : 'Sign in to Easyclip'}
              </h2>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                {authConfig.allowRegistration
                  ? 'Enter your email and a 6-digit code. New emails are registered automatically.'
                  : 'Enter your registered email and 6-digit access code.'}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="email"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300"
                >
                  Email Address
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="input-field w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition-colors focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:bg-slate-800"
                />
              </div>

              <div>
                <label
                  htmlFor="passcode"
                  className="mb-1.5 flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300"
                >
                  <span>6-Digit Access Code</span>
                  <span className="inline-flex items-center gap-1 font-normal normal-case text-slate-400">
                    <Lock className="h-3 w-3 overflow-hidden" />
                    Numbers only
                  </span>
                </label>
                <input
                  id="passcode"
                  type="password"
                  required
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  autoComplete="current-password"
                  value={passcode}
                  onChange={(e) =>
                    setPasscode(e.target.value.replace(/\D/g, '').slice(0, 6))
                  }
                  placeholder="••••••"
                  className="input-field w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-center text-lg font-semibold tracking-[0.5em] text-slate-900 outline-none transition-colors focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:bg-slate-800"
                />
              </div>

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-300">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !email.trim() || passcode.length !== 6}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? 'Opening Clipboard...' : 'Continue to Clipboard'}
                <ArrowRight className="h-4 w-4 overflow-hidden" />
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
