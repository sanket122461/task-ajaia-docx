import { useRef, useState } from 'react';
import { Download, Paperclip, Trash2, Upload } from 'lucide-react';
import { api } from '../api/client';
import {
  SUPPORTED_ATTACHMENT_EXTENSIONS,
  type DocumentAttachmentInfo,
} from '../types';

interface AttachmentBarProps {
  documentId: string;
  userId: string;
  readOnly: boolean;
  attachments: DocumentAttachmentInfo[];
  onUploaded: (attachment: DocumentAttachmentInfo) => void;
  onDeleted: (attachmentId: string) => void;
  onError: (message: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AttachmentBar({
  documentId,
  userId,
  readOnly,
  attachments,
  onUploaded,
  onDeleted,
  onError,
}: AttachmentBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const ext = file.name.includes('.')
      ? `.${file.name.split('.').pop()?.toLowerCase()}`
      : '';
    if (!SUPPORTED_ATTACHMENT_EXTENSIONS.includes(ext)) {
      onError(
        `Unsupported attachment type "${ext || 'unknown'}". Allowed: ${SUPPORTED_ATTACHMENT_EXTENSIONS.join(', ')}.`
      );
      return;
    }

    setUploading(true);
    try {
      const res = await api.uploadAttachment(userId, documentId, file);
      onUploaded(res.attachment);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Attachment upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (attachmentId: string) => {
    try {
      await api.deleteAttachment(userId, attachmentId);
      onDeleted(attachmentId);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to delete attachment.');
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Paperclip className="h-4 w-4 text-slate-500" />
          <span className="text-sm font-medium text-slate-800">
            Attachments ({attachments.length})
          </span>
          <span className="text-xs text-slate-400">
            Supported: .txt, .md, .docx, .pdf, .png, .jpg, .webp (max 5 MB)
          </span>
        </div>

        {!readOnly && (
          <div>
            <input
              ref={inputRef}
              type="file"
              accept={SUPPORTED_ATTACHMENT_EXTENSIONS.join(',')}
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              {uploading ? 'Uploading...' : 'Attach File'}
            </button>
          </div>
        )}
      </div>

      {attachments.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {attachments.map((att) => (
            <div
              key={att.id}
              className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
            >
              <a
                href={api.attachmentDownloadUrl(userId, att.id)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline"
              >
                <Download className="h-3.5 w-3.5" />
                {att.originalName}
              </a>
              <span className="text-slate-400">{formatBytes(att.sizeBytes)}</span>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => handleDelete(att.id)}
                  title="Remove attachment"
                  className="rounded p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
