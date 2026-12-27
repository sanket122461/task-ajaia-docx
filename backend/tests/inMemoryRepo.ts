import crypto from 'node:crypto';
import type {
  AccessRole,
  CreateDocumentInput,
  DocumentAttachmentInfo,
  DocumentDetail,
  DocumentRepository,
  DocumentShareInfo,
  DocumentSummary,
  SharePermission,
  UpdateDocumentInput,
  User,
} from '../src/types.js';
import { extractPlainText, sanitizeRichHtml } from '../src/utils/html.js';

interface StoredDoc {
  id: string;
  title: string;
  contentHtml: string;
  contentText: string;
  ownerId: string;
  sourceFilename: string | null;
  sourceType: string | null;
  createdAt: string;
  updatedAt: string;
}

interface StoredShare {
  id: string;
  documentId: string;
  sharedWithUserId: string;
  permission: SharePermission;
  sharedByUserId: string;
  createdAt: string;
}

export class InMemoryDocumentRepository implements DocumentRepository {
  private users: User[] = [
    {
      id: 'user-alice',
      name: 'Alice Chen',
      email: 'alice@docflow.dev',
      avatarColor: '#2563eb',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'user-bob',
      name: 'Bob Patel',
      email: 'bob@docflow.dev',
      avatarColor: '#059669',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'user-carol',
      name: 'Carol Kim',
      email: 'carol@docflow.dev',
      avatarColor: '#9333ea',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'user-dave',
      name: 'Dave Rivera',
      email: 'dave@docflow.dev',
      avatarColor: '#ea580c',
      createdAt: new Date().toISOString(),
    },
  ];

  private docs: StoredDoc[] = [];
  private shares: StoredShare[] = [];
  private attachments: DocumentAttachmentInfo[] = [];

  async healthCheck(): Promise<boolean> {
    return true;
  }

  async listUsers(): Promise<User[]> {
    return [...this.users];
  }

  async findUserById(id: string): Promise<User | null> {
    return this.users.find((u) => u.id === id) ?? null;
  }

  async findUserByEmail(email: string): Promise<User | null> {
    return (
      this.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase()) ?? null
    );
  }

  async createUser(input: { name: string; email: string; avatarColor?: string }): Promise<User> {
    const user: User = {
      id: `user-${crypto.randomUUID()}`,
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      avatarColor: input.avatarColor ?? '#2563eb',
      createdAt: new Date().toISOString(),
    };
    this.users.push(user);
    return user;
  }

  private getAccess(doc: StoredDoc, userId: string): AccessRole | null {
    if (doc.ownerId === userId) return 'owner';
    const share = this.shares.find(
      (s) => s.documentId === doc.id && s.sharedWithUserId === userId
    );
    return share ? share.permission : null;
  }

  async listDocumentsForUser(userId: string, search?: string): Promise<DocumentSummary[]> {
    const q = search?.trim().toLowerCase() ?? '';
    return this.docs
      .map((doc) => {
        const accessRole = this.getAccess(doc, userId);
        if (!accessRole) return null;
        const owner = this.users.find((u) => u.id === doc.ownerId)!;
        if (
          q &&
          !doc.title.toLowerCase().includes(q) &&
          !doc.contentText.toLowerCase().includes(q) &&
          !owner.name.toLowerCase().includes(q)
        ) {
          return null;
        }
        return {
          id: doc.id,
          title: doc.title,
          snippet: doc.contentText.slice(0, 110) || 'Empty document',
          ownerId: doc.ownerId,
          ownerName: owner.name,
          ownerEmail: owner.email,
          ownerAvatarColor: owner.avatarColor,
          accessRole,
          shareCount: this.shares.filter((s) => s.documentId === doc.id).length,
          attachmentCount: this.attachments.filter((a) => a.documentId === doc.id).length,
          sourceFilename: doc.sourceFilename,
          sourceType: doc.sourceType,
          createdAt: doc.createdAt,
          updatedAt: doc.updatedAt,
        } satisfies DocumentSummary;
      })
      .filter((x): x is DocumentSummary => x !== null)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async getDocumentAccess(
    documentId: string,
    userId: string
  ): Promise<{ exists: boolean; accessRole: AccessRole | null; ownerId: string | null }> {
    const doc = this.docs.find((d) => d.id === documentId);
    if (!doc) return { exists: false, accessRole: null, ownerId: null };
    return {
      exists: true,
      accessRole: this.getAccess(doc, userId),
      ownerId: doc.ownerId,
    };
  }

  async getDocumentById(documentId: string, userId: string): Promise<DocumentDetail | null> {
    const doc = this.docs.find((d) => d.id === documentId);
    if (!doc) return null;
    const accessRole = this.getAccess(doc, userId);
    if (!accessRole) return null;
    const owner = this.users.find((u) => u.id === doc.ownerId)!;

    const shares: DocumentShareInfo[] = this.shares
      .filter((s) => s.documentId === doc.id)
      .map((s) => {
        const u = this.users.find((usr) => usr.id === s.sharedWithUserId)!;
        return {
          id: s.id,
          documentId: s.documentId,
          userId: u.id,
          userName: u.name,
          userEmail: u.email,
          userAvatarColor: u.avatarColor,
          permission: s.permission,
          sharedByUserId: s.sharedByUserId,
          createdAt: s.createdAt,
        };
      });

    const attachments = this.attachments.filter((a) => a.documentId === doc.id);

    return {
      id: doc.id,
      title: doc.title,
      snippet: doc.contentText.slice(0, 110) || 'Empty document',
      contentHtml: doc.contentHtml,
      contentText: doc.contentText,
      ownerId: doc.ownerId,
      ownerName: owner.name,
      ownerEmail: owner.email,
      ownerAvatarColor: owner.avatarColor,
      accessRole,
      shareCount: shares.length,
      attachmentCount: attachments.length,
      sourceFilename: doc.sourceFilename,
      sourceType: doc.sourceType,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
      shares,
      attachments,
    };
  }

  async createDocument(input: CreateDocumentInput): Promise<DocumentDetail> {
    const now = new Date().toISOString();
    const cleanHtml = sanitizeRichHtml(input.contentHtml);
    const doc: StoredDoc = {
      id: `doc-${crypto.randomUUID()}`,
      title: input.title.trim() || 'Untitled Document',
      contentHtml: cleanHtml,
      contentText: extractPlainText(cleanHtml),
      ownerId: input.ownerId,
      sourceFilename: input.sourceFilename ?? null,
      sourceType: input.sourceType ?? null,
      createdAt: now,
      updatedAt: now,
    };
    this.docs.push(doc);
    return (await this.getDocumentById(doc.id, input.ownerId))!;
  }

  async updateDocument(
    documentId: string,
    userId: string,
    input: UpdateDocumentInput
  ): Promise<DocumentDetail> {
    const doc = this.docs.find((d) => d.id === documentId);
    if (!doc) throw new Error('Document not found');
    if (input.title !== undefined) {
      doc.title = input.title.trim() || 'Untitled Document';
    }
    if (input.contentHtml !== undefined) {
      doc.contentHtml = sanitizeRichHtml(input.contentHtml);
      doc.contentText = extractPlainText(doc.contentHtml);
    }
    doc.updatedAt = new Date().toISOString();
    return (await this.getDocumentById(documentId, userId))!;
  }

  async deleteDocument(documentId: string): Promise<boolean> {
    const idx = this.docs.findIndex((d) => d.id === documentId);
    if (idx === -1) return false;
    this.docs.splice(idx, 1);
    this.shares = this.shares.filter((s) => s.documentId !== documentId);
    this.attachments = this.attachments.filter((a) => a.documentId !== documentId);
    return true;
  }

  async upsertShare(input: {
    documentId: string;
    sharedWithUserId: string;
    permission: SharePermission;
    sharedByUserId: string;
  }): Promise<DocumentShareInfo[]> {
    const existing = this.shares.find(
      (s) =>
        s.documentId === input.documentId && s.sharedWithUserId === input.sharedWithUserId
    );
    if (existing) {
      existing.permission = input.permission;
      existing.sharedByUserId = input.sharedByUserId;
    } else {
      this.shares.push({
        id: `share-${crypto.randomUUID()}`,
        documentId: input.documentId,
        sharedWithUserId: input.sharedWithUserId,
        permission: input.permission,
        sharedByUserId: input.sharedByUserId,
        createdAt: new Date().toISOString(),
      });
    }
    const detail = await this.getDocumentById(input.documentId, input.sharedByUserId);
    return detail?.shares ?? [];
  }

  async removeShare(documentId: string, sharedWithUserId: string): Promise<boolean> {
    const before = this.shares.length;
    this.shares = this.shares.filter(
      (s) => !(s.documentId === documentId && s.sharedWithUserId === sharedWithUserId)
    );
    return this.shares.length < before;
  }

  async addAttachment(input: {
    documentId: string;
    uploadedByUserId: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    storageFilename: string;
  }): Promise<DocumentAttachmentInfo> {
    const uploader = this.users.find((u) => u.id === input.uploadedByUserId)!;
    const att: DocumentAttachmentInfo = {
      id: `att-${crypto.randomUUID()}`,
      documentId: input.documentId,
      uploadedByUserId: input.uploadedByUserId,
      uploadedByName: uploader.name,
      originalName: input.originalName,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      storageFilename: input.storageFilename,
      createdAt: new Date().toISOString(),
    };
    this.attachments.unshift(att);
    return att;
  }

  async getAttachmentById(attachmentId: string): Promise<DocumentAttachmentInfo | null> {
    return this.attachments.find((a) => a.id === attachmentId) ?? null;
  }

  async deleteAttachment(attachmentId: string): Promise<DocumentAttachmentInfo | null> {
    const idx = this.attachments.findIndex((a) => a.id === attachmentId);
    if (idx === -1) return null;
    const [removed] = this.attachments.splice(idx, 1);
    return removed;
  }
}
