import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FilePlus2,
  FileText,
  FileUp,
  Menu,
  Save,
  Search,
  Share2,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { api } from './api/client';
import { AttachmentBar } from './components/AttachmentBar';
import { AuthModal } from './components/AuthModal';
import { ImportModal } from './components/ImportModal';
import { RichTextEditor } from './components/RichTextEditor';
import { ShareModal } from './components/ShareModal';
import type {
  DocumentDetail,
  DocumentSummary,
  SharePermission,
  User,
} from './types';

const STORAGE_USER_KEY = 'docflow_active_user_id';
const STORAGE_DOC_KEY = 'docflow_active_doc_id';

type SaveStatus = 'saved' | 'dirty' | 'saving';

function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function App() {
  const [users, setUsers] = useState<User[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [activeDoc, setActiveDoc] = useState<DocumentDetail | null>(null);

  const [draftTitle, setDraftTitle] = useState('');
  const [draftHtml, setDraftHtml] = useState('<p></p>');
  const [syncVersion, setSyncVersion] = useState(0);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');

  const [searchQuery, setSearchQuery] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [loadingApp, setLoadingApp] = useState(true);

  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);

  const [banner, setBanner] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const autoSaveTimerRef = useRef<number | null>(null);
  const activeDocIdRef = useRef<string | null>(null);

  const showError = useCallback((text: string) => {
    setBanner({ type: 'error', text });
  }, []);

  const showSuccess = useCallback((text: string) => {
    setBanner({ type: 'success', text });
  }, []);

  useEffect(() => {
    if (!banner || banner.type === 'error') return;
    const id = window.setTimeout(() => setBanner(null), 3500);
    return () => window.clearTimeout(id);
  }, [banner]);

  const loadDocumentDetail = useCallback(
    async (userId: string, docId: string) => {
      try {
        const res = await api.getDocument(userId, docId);
        setActiveDoc(res.document);
        activeDocIdRef.current = res.document.id;
        localStorage.setItem(STORAGE_DOC_KEY, res.document.id);
        setDraftTitle(res.document.title);
        setDraftHtml(res.document.contentHtml);
        setSyncVersion((v) => v + 1);
        setSaveStatus('saved');
      } catch (err) {
        showError(err instanceof Error ? err.message : 'Unable to open document.');
      }
    },
    [showError]
  );

  const refreshDocuments = useCallback(
    async (userId: string, query?: string, selectDocId?: string) => {
      setLoadingDocs(true);
      try {
        const res = await api.listDocuments(userId, query);
        setDocuments(res.documents);

        const targetId =
          selectDocId ?? activeDocIdRef.current ?? localStorage.getItem(STORAGE_DOC_KEY);
        const existsInList = targetId && res.documents.some((d) => d.id === targetId);

        if (existsInList && targetId) {
          if (activeDocIdRef.current !== targetId) {
            await loadDocumentDetail(userId, targetId);
          }
        } else if (res.documents.length > 0 && !query) {
          await loadDocumentDetail(userId, res.documents[0].id);
        } else if (res.documents.length === 0 && !query) {
          setActiveDoc(null);
          activeDocIdRef.current = null;
        }
      } catch (err) {
        showError(err instanceof Error ? err.message : 'Failed to load documents.');
      } finally {
        setLoadingDocs(false);
      }
    },
    [loadDocumentDetail, showError]
  );

  // Bootstrap users and restore active user on initial load
  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const { users: loadedUsers } = await api.listUsers();
        if (cancelled) return;
        setUsers(loadedUsers);

        const savedUserId = localStorage.getItem(STORAGE_USER_KEY);
        const initialUser =
          loadedUsers.find((u) => u.id === savedUserId) ?? loadedUsers[0] ?? null;

        if (initialUser) {
          setCurrentUser(initialUser);
          localStorage.setItem(STORAGE_USER_KEY, initialUser.id);
          await refreshDocuments(initialUser.id);
        } else {
          setShowAuthModal(true);
        }
      } catch (err) {
        showError(
          err instanceof Error
            ? err.message
            : 'Cannot connect to backend API. Ensure MySQL and backend server are running.'
        );
      } finally {
        if (!cancelled) setLoadingApp(false);
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, [refreshDocuments, showError]);

  // Search debounce
  useEffect(() => {
    if (!currentUser) return;
    const handle = window.setTimeout(() => {
      refreshDocuments(currentUser.id, searchQuery);
    }, 220);
    return () => window.clearTimeout(handle);
  }, [searchQuery, currentUser, refreshDocuments]);

  const persistActiveChanges = useCallback(
    async (overrideTitle?: string, overrideHtml?: string) => {
      if (!currentUser || !activeDoc) return;
      if (activeDoc.accessRole === 'view') return;

      const titleToSave = (overrideTitle ?? draftTitle).trim() || 'Untitled Document';
      const htmlToSave = overrideHtml ?? draftHtml;

      setSaveStatus('saving');
      try {
        const res = await api.updateDocument(currentUser.id, activeDoc.id, {
          title: titleToSave,
          contentHtml: htmlToSave,
        });
        setActiveDoc(res.document);
        setDraftTitle(res.document.title);
        setSaveStatus('saved');
        setDocuments((prev) =>
          prev.map((d) =>
            d.id === res.document.id
              ? {
                  ...d,
                  title: res.document.title,
                  snippet: res.document.snippet,
                  updatedAt: res.document.updatedAt,
                }
              : d
          )
        );
      } catch (err) {
        setSaveStatus('dirty');
        showError(err instanceof Error ? err.message : 'Failed to save document.');
      }
    },
    [activeDoc, currentUser, draftHtml, draftTitle, showError]
  );

  // Schedule auto-save whenever dirty
  useEffect(() => {
    if (saveStatus !== 'dirty' || !activeDoc || activeDoc.accessRole === 'view') return;
    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
    }
    autoSaveTimerRef.current = window.setTimeout(() => {
      persistActiveChanges();
    }, 1200);
    return () => {
      if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);
    };
  }, [saveStatus, draftTitle, draftHtml, activeDoc, persistActiveChanges]);

  const handleSelectUser = async (user: User) => {
    setCurrentUser(user);
    localStorage.setItem(STORAGE_USER_KEY, user.id);
    localStorage.removeItem(STORAGE_DOC_KEY);
    activeDocIdRef.current = null;
    setActiveDoc(null);
    setShowAuthModal(false);
    setSearchQuery('');
    await refreshDocuments(user.id);
    showSuccess(`Signed in as ${user.name}`);
  };

  const handleLoginOrRegister = async (email: string, name?: string) => {
    const res = await api.loginOrRegister(email, name);
    const { users: refreshedUsers } = await api.listUsers();
    setUsers(refreshedUsers);
    await handleSelectUser(res.user);
  };

  const handleCreateDocument = async () => {
    if (!currentUser) return;
    try {
      const res = await api.createDocument(currentUser.id, {
        title: 'Untitled Document',
        contentHtml: '<p></p>',
      });
      setActiveDoc(res.document);
      activeDocIdRef.current = res.document.id;
      localStorage.setItem(STORAGE_DOC_KEY, res.document.id);
      setDraftTitle(res.document.title);
      setDraftHtml(res.document.contentHtml);
      setSyncVersion((v) => v + 1);
      setSaveStatus('saved');
      setSidebarOpen(false);
      await refreshDocuments(currentUser.id, searchQuery, res.document.id);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to create document.');
    }
  };

  const handleDeleteDocument = async () => {
    if (!currentUser || !activeDoc) return;
    if (!window.confirm(`Delete "${activeDoc.title}" permanently?`)) return;
    try {
      const deletedId = activeDoc.id;
      await api.deleteDocument(currentUser.id, deletedId);
      activeDocIdRef.current = null;
      localStorage.removeItem(STORAGE_DOC_KEY);
      setActiveDoc(null);
      await refreshDocuments(currentUser.id, searchQuery);
      showSuccess('Document deleted.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to delete document.');
    }
  };

  const handleImportFile = async (file: File, mode: 'create' | 'append') => {
    if (!currentUser) return;
    const res = await api.importDocumentFile(currentUser.id, file, {
      mode,
      documentId: mode === 'append' ? activeDoc?.id : undefined,
    });
    setShowImportModal(false);
    setActiveDoc(res.document);
    activeDocIdRef.current = res.document.id;
    localStorage.setItem(STORAGE_DOC_KEY, res.document.id);
    setDraftTitle(res.document.title);
    setDraftHtml(res.document.contentHtml);
    setSyncVersion((v) => v + 1);
    setSaveStatus('saved');
    await refreshDocuments(currentUser.id, searchQuery, res.document.id);
    showSuccess(
      mode === 'append'
        ? `Imported "${file.name}" into "${res.document.title}".`
        : `Created "${res.document.title}" from "${file.name}".`
    );
  };

  const handleGrantShare = async (input: {
    userId?: string;
    email?: string;
    permission: SharePermission;
  }) => {
    if (!currentUser || !activeDoc) return;
    const res = await api.shareDocument(currentUser.id, activeDoc.id, input);
    setActiveDoc((prev) =>
      prev ? { ...prev, shares: res.shares, shareCount: res.shares.length } : prev
    );
    await refreshDocuments(currentUser.id, searchQuery, activeDoc.id);
    showSuccess('Sharing permissions updated.');
  };

  const handleRevokeShare = async (targetUserId: string) => {
    if (!currentUser || !activeDoc) return;
    const res = await api.revokeShare(currentUser.id, activeDoc.id, targetUserId);
    setActiveDoc((prev) =>
      prev ? { ...prev, shares: res.shares, shareCount: res.shares.length } : prev
    );
    await refreshDocuments(currentUser.id, searchQuery, activeDoc.id);
    showSuccess('Access revoked.');
  };

  const ownedDocs = useMemo(
    () => documents.filter((d) => d.accessRole === 'owner'),
    [documents]
  );
  const sharedDocs = useMemo(
    () => documents.filter((d) => d.accessRole !== 'owner'),
    [documents]
  );

  const isReadOnly = activeDoc?.accessRole === 'view';

  if (loadingApp) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-600">
        Loading DocFlow workspace...
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-100 text-slate-900">
      {/* Top Navbar */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-3 sm:px-5">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            aria-label="Toggle document sidebar"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs">
              <FileText className="h-4 w-4" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-slate-900">DocFlow</span>
              <span className="ml-2 hidden rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500 sm:inline-block">
                MySQL Collaborative Docs
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {activeDoc && (
            <>
              <span
                className={`hidden items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium sm:inline-flex ${
                  saveStatus === 'saved'
                    ? 'bg-emerald-50 text-emerald-700'
                    : saveStatus === 'saving'
                    ? 'bg-blue-50 text-blue-700'
                    : 'bg-amber-50 text-amber-700'
                }`}
              >
                {saveStatus === 'saved'
                  ? 'Saved'
                  : saveStatus === 'saving'
                  ? 'Saving...'
                  : 'Unsaved changes'}
              </span>

              {!isReadOnly && (
                <button
                  type="button"
                  onClick={() => persistActiveChanges()}
                  disabled={saveStatus === 'saving'}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  <span className="hidden sm:inline">Save</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowShareModal(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
              >
                <Share2 className="h-4 w-4" />
                <span>Share</span>
                {activeDoc.shares.length > 0 && (
                  <span className="rounded-full bg-blue-500 px-1.5 py-0.5 text-xs leading-none">
                    {activeDoc.shares.length}
                  </span>
                )}
              </button>

              {activeDoc.accessRole === 'owner' && (
                <button
                  type="button"
                  onClick={handleDeleteDocument}
                  title="Delete document"
                  aria-label="Delete document"
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </>
          )}

          {currentUser && (
            <button
              type="button"
              onClick={() => setShowAuthModal(true)}
              className="ml-1 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 py-1 pl-1.5 pr-3 text-sm font-medium text-slate-700 hover:bg-slate-100"
              title="Switch active user"
            >
              <span
                className="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-white"
                style={{ backgroundColor: currentUser.avatarColor }}
              >
                {currentUser.name.slice(0, 2).toUpperCase()}
              </span>
              <span className="hidden max-w-[110px] truncate md:inline">{currentUser.name}</span>
              <Users className="h-3.5 w-3.5 text-slate-400" />
            </button>
          )}
        </div>
      </header>

      {/* Banner Notification */}
      {banner && (
        <div
          className={`flex items-center justify-between px-4 py-2 text-sm ${
            banner.type === 'error'
              ? 'border-b border-red-200 bg-red-50 text-red-800'
              : 'border-b border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="rounded p-1 hover:bg-black/5"
            aria-label="Dismiss notification"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Workspace Body */}
      <div className="relative flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside
          className={`${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full'
          } absolute inset-y-0 left-0 z-30 flex w-80 shrink-0 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0`}
        >
          <div className="space-y-2.5 border-b border-slate-200 p-3.5">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleCreateDocument}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <FilePlus2 className="h-4 w-4" />
                New Doc
              </button>
              <button
                type="button"
                onClick={() => setShowImportModal(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <FileUp className="h-4 w-4" />
                Import File
              </button>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search documents..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-3">
            {loadingDocs && documents.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">Loading documents...</p>
            ) : (
              <>
                {/* Owned by Me */}
                <section>
                  <div className="mb-1.5 flex items-center justify-between px-2">
                    <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Owned by Me
                    </h2>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                      {ownedDocs.length}
                    </span>
                  </div>

                  {ownedDocs.length === 0 ? (
                    <p className="px-2 py-2 text-xs text-slate-400">
                      No owned documents yet.
                    </p>
                  ) : (
                    <ul className="space-y-1">
                      {ownedDocs.map((doc) => {
                        const selected = activeDoc?.id === doc.id;
                        return (
                          <li key={doc.id}>
                            <button
                              type="button"
                              onClick={() => {
                                if (currentUser) loadDocumentDetail(currentUser.id, doc.id);
                                setSidebarOpen(false);
                              }}
                              className={`w-full rounded-xl px-3 py-2.5 text-left transition-colors ${
                                selected
                                  ? 'bg-blue-50 ring-1 ring-blue-200'
                                  : 'hover:bg-slate-50'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate text-sm font-semibold text-slate-900">
                                  {doc.title}
                                </span>
                                <span className="shrink-0 rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                                  Owner
                                </span>
                              </div>
                              <p className="mt-0.5 truncate text-xs text-slate-500">
                                {doc.snippet}
                              </p>
                              <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                                <span>{formatRelativeTime(doc.updatedAt)}</span>
                                {doc.shareCount > 0 && (
                                  <span className="text-blue-600">
                                    Shared ({doc.shareCount})
                                  </span>
                                )}
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>

                {/* Shared with Me */}
                <section>
                  <div className="mb-1.5 flex items-center justify-between px-2">
                    <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Shared with Me
                    </h2>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                      {sharedDocs.length}
                    </span>
                  </div>

                  {sharedDocs.length === 0 ? (
                    <p className="px-2 py-2 text-xs text-slate-400">
                      Nothing shared with you yet.
                    </p>
                  ) : (
                    <ul className="space-y-1">
                      {sharedDocs.map((doc) => {
                        const selected = activeDoc?.id === doc.id;
                        return (
                          <li key={doc.id}>
                            <button
                              type="button"
                              onClick={() => {
                                if (currentUser) loadDocumentDetail(currentUser.id, doc.id);
                                setSidebarOpen(false);
                              }}
                              className={`w-full rounded-xl px-3 py-2.5 text-left transition-colors ${
                                selected
                                  ? 'bg-emerald-50 ring-1 ring-emerald-200'
                                  : 'hover:bg-slate-50'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate text-sm font-semibold text-slate-900">
                                  {doc.title}
                                </span>
                                <span
                                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                    doc.accessRole === 'edit'
                                      ? 'bg-emerald-100 text-emerald-700'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {doc.accessRole === 'edit' ? 'Can Edit' : 'View Only'}
                                </span>
                              </div>
                              <p className="mt-0.5 truncate text-xs text-slate-500">
                                {doc.snippet}
                              </p>
                              <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                                <span>By {doc.ownerName}</span>
                                <span>{formatRelativeTime(doc.updatedAt)}</span>
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              </>
            )}
          </div>
        </aside>

        {/* Main Editor Area */}
        <main className="flex flex-1 flex-col overflow-hidden p-3 sm:p-5">
          {activeDoc && currentUser ? (
            <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-3 overflow-hidden">
              {/* Document Title & Metadata Header */}
              <div className="rounded-xl border border-slate-200 bg-white px-5 py-3.5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <input
                    type="text"
                    value={draftTitle}
                    readOnly={isReadOnly}
                    aria-label="Document title"
                    onChange={(e) => {
                      setDraftTitle(e.target.value);
                      setSaveStatus('dirty');
                    }}
                    onBlur={() => {
                      if (saveStatus === 'dirty') persistActiveChanges();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.currentTarget.blur();
                        persistActiveChanges();
                      }
                    }}
                    placeholder="Untitled Document"
                    className="min-w-[200px] flex-1 bg-transparent text-xl font-bold text-slate-900 placeholder:text-slate-300 focus:outline-none sm:text-2xl"
                  />

                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                      activeDoc.accessRole === 'owner'
                        ? 'bg-blue-50 text-blue-700'
                        : activeDoc.accessRole === 'edit'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {activeDoc.accessRole === 'owner'
                      ? 'Owned by you'
                      : activeDoc.accessRole === 'edit'
                      ? `Shared by ${activeDoc.ownerName} • Can Edit`
                      : `Shared by ${activeDoc.ownerName} • View Only`}
                  </span>
                </div>

                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                  <span>Owner: {activeDoc.ownerName}</span>
                  <span>Updated {formatRelativeTime(activeDoc.updatedAt)}</span>
                  {activeDoc.sourceFilename && (
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                      Imported from {activeDoc.sourceFilename}
                    </span>
                  )}
                </div>
              </div>

              {/* Rich Text Editor */}
              <RichTextEditor
                documentId={activeDoc.id}
                contentHtml={draftHtml}
                syncVersion={syncVersion}
                readOnly={Boolean(isReadOnly)}
                ownerName={activeDoc.ownerName}
                onChange={(html) => {
                  setDraftHtml(html);
                  setSaveStatus('dirty');
                }}
                onSaveShortcut={() => persistActiveChanges()}
              />

              {/* Document Attachments */}
              <AttachmentBar
                documentId={activeDoc.id}
                userId={currentUser.id}
                readOnly={Boolean(isReadOnly)}
                attachments={activeDoc.attachments}
                onUploaded={(att) => {
                  setActiveDoc((prev) =>
                    prev
                      ? {
                          ...prev,
                          attachments: [att, ...prev.attachments],
                          attachmentCount: prev.attachments.length + 1,
                        }
                      : prev
                  );
                  showSuccess(`Attached "${att.originalName}".`);
                }}
                onDeleted={(attachmentId) => {
                  setActiveDoc((prev) =>
                    prev
                      ? {
                          ...prev,
                          attachments: prev.attachments.filter((a) => a.id !== attachmentId),
                          attachmentCount: Math.max(0, prev.attachments.length - 1),
                        }
                      : prev
                  );
                  showSuccess('Attachment removed.');
                }}
                onError={showError}
              />
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <FileText className="mb-3 h-12 w-12 text-slate-300" />
              <h2 className="text-lg font-semibold text-slate-800">No document selected</h2>
              <p className="mt-1 max-w-sm text-sm text-slate-500">
                Create a new rich-text document, import a .txt / .md / .docx file, or pick a
                shared document from the sidebar.
              </p>
              <div className="mt-5 flex gap-3">
                <button
                  type="button"
                  onClick={handleCreateDocument}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                >
                  <FilePlus2 className="h-4 w-4" />
                  Create Document
                </button>
                <button
                  type="button"
                  onClick={() => setShowImportModal(true)}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <FileUp className="h-4 w-4" />
                  Import File
                </button>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Modals */}
      {showAuthModal && (
        <AuthModal
          users={users}
          currentUser={currentUser}
          canClose={Boolean(currentUser)}
          onSelectUser={handleSelectUser}
          onLoginOrRegister={handleLoginOrRegister}
          onClose={() => setShowAuthModal(false)}
        />
      )}

      {showShareModal && activeDoc && currentUser && (
        <ShareModal
          doc={activeDoc}
          users={users}
          currentUser={currentUser}
          onClose={() => setShowShareModal(false)}
          onGrantShare={handleGrantShare}
          onRevokeShare={handleRevokeShare}
        />
      )}

      {showImportModal && (
        <ImportModal
          hasEditableActiveDoc={Boolean(activeDoc && activeDoc.accessRole !== 'view')}
          activeDocTitle={activeDoc?.title}
          onClose={() => setShowImportModal(false)}
          onImport={handleImportFile}
        />
      )}
    </div>
  );
}
