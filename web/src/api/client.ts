import type {
  DocumentAttachmentInfo,
  DocumentDetail,
  DocumentShareInfo,
  DocumentSummary,
  SharePermission,
  User,
} from '../types';

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '/api';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  userId?: string
): Promise<T> {
  const headers = new Headers(options.headers);
  if (userId) {
    headers.set('x-user-id', userId);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const isJson = response.headers.get('content-type')?.includes('application/json');
  const payload = isJson ? await response.json() : null;

  if (!response.ok) {
    const message =
      (payload && typeof payload.error === 'string' && payload.error) ||
      `Request failed (${response.status})`;
    throw new ApiError(response.status, message);
  }

  return payload as T;
}

export const api = {
  listUsers(): Promise<{ users: User[] }> {
    return request('/users');
  },

  loginOrRegister(email: string, name?: string): Promise<{ user: User; created: boolean }> {
    return request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, ...(name ? { name } : {}) }),
    });
  },

  listDocuments(
    userId: string,
    query?: string
  ): Promise<{ documents: DocumentSummary[]; ownedCount: number; sharedCount: number }> {
    const suffix = query?.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
    return request(`/documents${suffix}`, {}, userId);
  },

  getDocument(userId: string, documentId: string): Promise<{ document: DocumentDetail }> {
    return request(`/documents/${encodeURIComponent(documentId)}`, {}, userId);
  },

  createDocument(
    userId: string,
    input: { title: string; contentHtml?: string }
  ): Promise<{ document: DocumentDetail }> {
    return request(
      '/documents',
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
      userId
    );
  },

  updateDocument(
    userId: string,
    documentId: string,
    input: { title?: string; contentHtml?: string }
  ): Promise<{ document: DocumentDetail }> {
    return request(
      `/documents/${encodeURIComponent(documentId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
      userId
    );
  },

  deleteDocument(userId: string, documentId: string): Promise<{ deleted: boolean; id: string }> {
    return request(
      `/documents/${encodeURIComponent(documentId)}`,
      { method: 'DELETE' },
      userId
    );
  },

  importDocumentFile(
    userId: string,
    file: File,
    options?: { mode?: 'create' | 'append'; documentId?: string; title?: string }
  ): Promise<{ document: DocumentDetail; importedMode: string }> {
    const formData = new FormData();
    formData.append('file', file);
    if (options?.mode) formData.append('mode', options.mode);
    if (options?.documentId) formData.append('documentId', options.documentId);
    if (options?.title) formData.append('title', options.title);

    return request(
      '/documents/import',
      {
        method: 'POST',
        body: formData,
      },
      userId
    );
  },

  shareDocument(
    userId: string,
    documentId: string,
    input: { userId?: string; email?: string; permission: SharePermission }
  ): Promise<{ shares: DocumentShareInfo[] }> {
    return request(
      `/documents/${encodeURIComponent(documentId)}/shares`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
      userId
    );
  },

  revokeShare(
    userId: string,
    documentId: string,
    targetUserId: string
  ): Promise<{ shares: DocumentShareInfo[] }> {
    return request(
      `/documents/${encodeURIComponent(documentId)}/shares/${encodeURIComponent(targetUserId)}`,
      { method: 'DELETE' },
      userId
    );
  },

  uploadAttachment(
    userId: string,
    documentId: string,
    file: File
  ): Promise<{ attachment: DocumentAttachmentInfo }> {
    const formData = new FormData();
    formData.append('file', file);
    return request(
      `/documents/${encodeURIComponent(documentId)}/attachments`,
      {
        method: 'POST',
        body: formData,
      },
      userId
    );
  },

  deleteAttachment(userId: string, attachmentId: string): Promise<{ deleted: boolean }> {
    return request(
      `/attachments/${encodeURIComponent(attachmentId)}`,
      { method: 'DELETE' },
      userId
    );
  },

  attachmentDownloadUrl(userId: string, attachmentId: string): string {
    return `${API_BASE}/attachments/${encodeURIComponent(attachmentId)}/download?userId=${encodeURIComponent(userId)}`;
  },
};
