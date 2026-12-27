import { useState } from 'react';
import { Shield, Trash2, UserPlus, X } from 'lucide-react';
import type { DocumentDetail, SharePermission, User } from '../types';

interface ShareModalProps {
  doc: DocumentDetail;
  users: User[];
  currentUser: User;
  onClose: () => void;
  onGrantShare: (input: {
    userId?: string;
    email?: string;
    permission: SharePermission;
  }) => Promise<void>;
  onRevokeShare: (targetUserId: string) => Promise<void>;
}

export function ShareModal({
  doc,
  users,
  currentUser,
  onClose,
  onGrantShare,
  onRevokeShare,
}: ShareModalProps) {
  const isOwner = doc.accessRole === 'owner';
  const availableUsers = users.filter((u) => u.id !== doc.ownerId);

  const [selectedUserId, setSelectedUserId] = useState<string>(availableUsers[0]?.id ?? '');
  const [customEmail, setCustomEmail] = useState('');
  const [useEmailInput, setUseEmailInput] = useState(false);
  const [permission, setPermission] = useState<SharePermission>('edit');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (useEmailInput) {
        if (!customEmail.trim()) {
          setError('Please enter a user email.');
          setBusy(false);
          return;
        }
        await onGrantShare({ email: customEmail.trim(), permission });
        setCustomEmail('');
      } else {
        if (!selectedUserId) {
          setError('Please select a teammate.');
          setBusy(false);
          return;
        }
        await onGrantShare({ userId: selectedUserId, permission });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update sharing.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-modal-title"
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 id="share-modal-title" className="truncate text-lg font-semibold text-slate-900">
              Share &ldquo;{doc.title}&rdquo;
            </h2>
            <p className="text-xs text-slate-500">
              Control who can view or edit this document.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close share dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto p-5">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}

          {/* Document Owner */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <Shield className="h-3.5 w-3.5 text-blue-600" />
              Document Owner
            </div>
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                  style={{ backgroundColor: doc.ownerAvatarColor }}
                >
                  {doc.ownerName.slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-slate-900">
                    {doc.ownerName} {doc.ownerId === currentUser.id ? '(You)' : ''}
                  </div>
                  <div className="truncate text-xs text-slate-500">{doc.ownerEmail}</div>
                </div>
              </div>
              <span className="shrink-0 rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-700">
                Owner
              </span>
            </div>
          </div>

          {/* Grant access form (owner only) */}
          {isOwner ? (
            <form onSubmit={handleSubmit} className="space-y-3 rounded-xl border border-slate-200 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Grant access to another user
                </label>
                <button
                  type="button"
                  onClick={() => setUseEmailInput((v) => !v)}
                  className="text-xs font-medium text-blue-600 hover:underline"
                >
                  {useEmailInput ? 'Pick from team list' : 'Enter email manually'}
                </button>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                {useEmailInput ? (
                  <input
                    type="email"
                    value={customEmail}
                    onChange={(e) => setCustomEmail(e.target.value)}
                    placeholder="teammate@docflow.dev"
                    className="w-full min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                ) : (
                  <select
                    value={selectedUserId}
                    onChange={(e) => setSelectedUserId(e.target.value)}
                    className="w-full min-w-0 flex-1 truncate rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    {availableUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.email})
                      </option>
                    ))}
                  </select>
                )}

                <div className="flex shrink-0 items-center gap-2">
                  <select
                    value={permission}
                    onChange={(e) => setPermission(e.target.value as SharePermission)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="edit">Can Edit</option>
                    <option value="view">View Only</option>
                  </select>

                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    <UserPlus className="h-4 w-4" />
                    Share
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
              Only the document owner ({doc.ownerName}) can add or revoke collaborators.
            </div>
          )}

          {/* Current collaborators */}
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              People with access ({doc.shares.length})
            </h3>
            {doc.shares.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 py-4 text-center text-sm text-slate-500">
                Private document — not shared with anyone yet.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {doc.shares.map((share) => (
                  <li key={share.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                        style={{ backgroundColor: share.userAvatarColor }}
                      >
                        {share.userName.slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-slate-900">
                          {share.userName} {share.userId === currentUser.id ? '(You)' : ''}
                        </div>
                        <div className="truncate text-xs text-slate-500">{share.userEmail}</div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {isOwner ? (
                        <>
                          <select
                            aria-label={`Permission for ${share.userName}`}
                            value={share.permission}
                            disabled={busy}
                            onChange={(e) =>
                              onGrantShare({
                                userId: share.userId,
                                permission: e.target.value as SharePermission,
                              })
                            }
                            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700"
                          >
                            <option value="edit">Can Edit</option>
                            <option value="view">View Only</option>
                          </select>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onRevokeShare(share.userId)}
                            title="Revoke access"
                            className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                          {share.permission === 'edit' ? 'Can Edit' : 'View Only'}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
