import { useState } from 'react';
import { FileUp, Upload, X } from 'lucide-react';
import { SUPPORTED_IMPORT_EXTENSIONS } from '../types';

interface ImportModalProps {
  hasEditableActiveDoc: boolean;
  activeDocTitle?: string;
  onClose: () => void;
  onImport: (file: File, mode: 'create' | 'append') => Promise<void>;
}

export function ImportModal({
  hasEditableActiveDoc,
  activeDocTitle,
  onClose,
  onImport,
}: ImportModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<'create' | 'append'>('create');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFilePick = (picked: File | null) => {
    setError(null);
    if (!picked) {
      setFile(null);
      return;
    }
    const ext = picked.name.includes('.')
      ? `.${picked.name.split('.').pop()?.toLowerCase()}`
      : '';
    if (!SUPPORTED_IMPORT_EXTENSIONS.includes(ext)) {
      setError(
        `Unsupported file type "${ext || 'unknown'}". Allowed types: ${SUPPORTED_IMPORT_EXTENSIONS.join(', ')}.`
      );
      setFile(null);
      return;
    }
    if (picked.size > 5 * 1024 * 1024) {
      setError('File exceeds the 5 MB upload limit.');
      setFile(null);
      return;
    }
    setFile(picked);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setError('Please choose a .txt, .md, or .docx file to import.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onImport(file, mode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import file.');
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-modal-title"
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <FileUp className="h-5 w-5 text-blue-600" />
            <h2 id="import-modal-title" className="text-lg font-semibold text-slate-900">
              Import File into Document
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close import dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="rounded-xl border border-blue-100 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-900">
            <strong>Supported file types:</strong> <code>.txt</code>, <code>.md</code>,{' '}
            <code>.docx</code> (max 5 MB). Headings, lists, bold, and italic formatting are
            converted into an editable rich-text document.
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}

          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center transition hover:border-blue-400 hover:bg-blue-50/30">
            <Upload className="mb-2 h-7 w-7 text-slate-400" />
            <span className="text-sm font-medium text-slate-700">
              {file ? file.name : 'Click to select a .txt, .md, or .docx file'}
            </span>
            <span className="mt-1 text-xs text-slate-500">
              {file ? `${(file.size / 1024).toFixed(1)} KB` : 'Max size 5 MB'}
            </span>
            <input
              type="file"
              accept=".txt,.md,.docx"
              onChange={(e) => handleFilePick(e.target.files?.[0] ?? null)}
              className="hidden"
            />
          </label>

          {hasEditableActiveDoc && (
            <div className="space-y-2 rounded-xl border border-slate-200 p-3">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Import Behavior
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="radio"
                  name="importMode"
                  checked={mode === 'create'}
                  onChange={() => setMode('create')}
                />
                Create a new editable document
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="radio"
                  name="importMode"
                  checked={mode === 'append'}
                  onChange={() => setMode('append')}
                />
                Append into &ldquo;{activeDocTitle}&rdquo;
              </label>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || !file}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {busy ? 'Importing...' : 'Import Document'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
