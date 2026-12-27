import { Platform } from 'react-native';
import type {
  DocumentAttachmentInfo,
  DocumentDetail,
  DocumentShareInfo,
  DocumentSummary,
  SharePermission,
  User,
} from '../types';

export const DEFAULT_API_BASE =
  Platform.OS === 'android' ? 'http://10.0.2.2:4000/api' : 'http://localhost:4000/api';

async function apiFetch<T>(
  baseUrl: string,
  path: string,
  options: RequestInit = {},
  userId?: string
): Promise<T> {
  const headers = new Headers(options.headers);
  if (userId) headers.set('x-user-id', userId);
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${baseUrl.replace(/\/$/, '')}${path}`, {
    ...options,
    headers,
  });

  const isJson = res.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await res.json() : null;
  if (!res.ok) {
    throw new Error(
      (data && typeof data.error === 'string' && data.error) || `API error (${res.status})`
    );
  }
  return data as T;
}

export const mobileApi = {
  listUsers(baseUrl: string): Promise<{ users: User[] }> {
    return apiFetch(baseUrl, '/users');
  },

  loginOrRegister(
    baseUrl: string,
    email: string,
    name?: string
  ): Promise<{ user: User; created: boolean }> {
    return apiFetch(baseUrl, '/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, ...(name ? { name } : {}) }),
    });
  },

  listDocuments(
    baseUrl: string,
    userId: string,
    query?: string
  ): Promise<{ documents: DocumentSummary[]; ownedCount: number; sharedCount: number }> {
    const suffix = query?.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
    return apiFetch(baseUrl, `/documents${suffix}`, {}, userId);
  },

  getDocument(
    baseUrl: string,
    userId: string,
    documentId: string
  ): Promise<{ document: DocumentDetail }> {
    return apiFetch(baseUrl, `/documents/${encodeURIComponent(documentId)}`, {}, userId);
  },

  createDocument(
    baseUrl: string,
    userId: string,
    title: string
  ): Promise<{ document: DocumentDetail }> {
    return apiFetch(
      baseUrl,
      '/documents',
      {
        method: 'POST',
        body: JSON.stringify({ title, contentHtml: '<p></p>' }),
      },
      userId
    );
  },

  updateDocument(
    baseUrl: string,
    userId: string,
    documentId: string,
    input: { title?: string; contentHtml?: string }
  ): Promise<{ document: DocumentDetail }> {
    return apiFetch(
      baseUrl,
      `/documents/${encodeURIComponent(documentId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
      userId
    );
  },

  deleteDocument(baseUrl: string, userId: string, documentId: string): Promise<void> {
    return apiFetch(
      baseUrl,
      `/documents/${encodeURIComponent(documentId)}`,
      { method: 'DELETE' },
      userId
    );
  },

  importFile(
    baseUrl: string,
    userId: string,
    file: { uri: string; name: string; mimeType?: string }
  ): Promise<{ document: DocumentDetail }> {
    const form = new FormData();
    form.append('file', {
      uri: file.uri,
      name: file.name,
      type: file.mimeType || 'application/octet-stream',
    } as unknown as Blob);

    return apiFetch(
      baseUrl,
      '/documents/import',
      {
        method: 'POST',
        body: form,
      },
      userId
    );
  },

  uploadAttachment(
    baseUrl: string,
    userId: string,
    documentId: string,
    file: { uri: string; name: string; mimeType?: string }
  ): Promise<{ attachment: DocumentAttachmentInfo }> {
    const form = new FormData();
    form.append('file', {
      uri: file.uri,
      name: file.name,
      type: file.mimeType || 'application/octet-stream',
    } as unknown as Blob);

    return apiFetch(
      baseUrl,
      `/documents/${encodeURIComponent(documentId)}/attachments`,
      {
        method: 'POST',
        body: form,
      },
      userId
    );
  },

  shareDocument(
    baseUrl: string,
    userId: string,
    documentId: string,
    input: { userId: string; permission: SharePermission }
  ): Promise<{ shares: DocumentShareInfo[] }> {
    return apiFetch(
      baseUrl,
      `/documents/${encodeURIComponent(documentId)}/shares`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
      userId
    );
  },

  revokeShare(
    baseUrl: string,
    userId: string,
    documentId: string,
    targetUserId: string
  ): Promise<{ shares: DocumentShareInfo[] }> {
    return apiFetch(
      baseUrl,
      `/documents/${encodeURIComponent(documentId)}/shares/${encodeURIComponent(targetUserId)}`,
      { method: 'DELETE' },
      userId
    );
  },
};
