import { useState } from 'react';
import { Check, LogIn, UserPlus, X } from 'lucide-react';
import type { User } from '../types';

interface AuthModalProps {
  users: User[];
  currentUser: User | null;
  canClose: boolean;
  onSelectUser: (user: User) => void;
  onLoginOrRegister: (email: string, name?: string) => Promise<void>;
  onClose: () => void;
}

export function AuthModal({
  users,
  currentUser,
  canClose,
  onSelectUser,
  onLoginOrRegister,
  onClose,
}: AuthModalProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim()) {
      setError('Email address is required.');
      return;
    }
    setBusy(true);
    try {
      await onLoginOrRegister(email.trim(), name.trim() || undefined);
      setName('');
      setEmail('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 id="auth-modal-title" className="text-lg font-semibold text-slate-900">
              Switch or Sign In User
            </h2>
            <p className="text-xs text-slate-500">
              Pick a seeded demo account to test ownership &amp; sharing, or create a new one.
            </p>
          </div>
          {canClose && (
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close user switcher"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <div className="space-y-5 overflow-y-auto p-5">
          <div>
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Available Accounts
            </div>
            <div className="grid grid-cols-1 gap-2">
              {users.map((u) => {
                const active = currentUser?.id === u.id;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => onSelectUser(u)}
                    className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                      active
                        ? 'border-blue-500 bg-blue-50/70'
                        : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                        style={{ backgroundColor: u.avatarColor }}
                      >
                        {u.name.slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-slate-900">{u.name}</div>
                        <div className="truncate text-xs text-slate-500">{u.email}</div>
                      </div>
                    </div>
                    {active && <Check className="h-4 w-4 shrink-0 text-blue-600" />}
                  </button>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3 border-t border-slate-200 pt-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <UserPlus className="h-3.5 w-3.5" />
              Sign In or Register New User
            </div>

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}

            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Full name (required for new account)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address (e.g. sam@docflow.dev)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <LogIn className="h-4 w-4" />
              {busy ? 'Signing in...' : 'Continue with Email'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
