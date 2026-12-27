export type SharePermission = 'view' | 'edit';
export type AccessRole = 'owner' | SharePermission;

export interface User {
  id: string;
  name: string;
  email: string;
  avatarColor: string;
  createdAt: string;
}

export interface DocumentShareInfo {
  id: string;
  documentId: string;
  userId: string;
  userName: string;
  userEmail: string;
  userAvatarColor: string;
  permission: SharePermission;
  sharedByUserId: string;
  createdAt: string;
}

export interface DocumentAttachmentInfo {
  id: string;
  documentId: string;
  uploadedByUserId: string;
  uploadedByName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  storageFilename: string;
  createdAt: string;
}

export interface DocumentSummary {
  id: string;
  title: string;
  snippet: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  ownerAvatarColor: string;
  accessRole: AccessRole;
  shareCount: number;
  attachmentCount: number;
  sourceFilename: string | null;
  sourceType: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentDetail extends DocumentSummary {
  contentHtml: string;
  contentText: string;
  shares: DocumentShareInfo[];
  attachments: DocumentAttachmentInfo[];
}

export interface CreateDocumentInput {
  title: string;
  contentHtml: string;
  ownerId: string;
  sourceFilename?: string | null;
  sourceType?: string | null;
}

export interface UpdateDocumentInput {
  title?: string;
  contentHtml?: string;
}

export interface DocumentRepository {
  healthCheck(): Promise<boolean>;
  listUsers(): Promise<User[]>;
  findUserById(id: string): Promise<User | null>;
  findUserByEmail(email: string): Promise<User | null>;
  createUser(input: { name: string; email: string; avatarColor?: string }): Promise<User>;

  listDocumentsForUser(userId: string, search?: string): Promise<DocumentSummary[]>;
  getDocumentById(documentId: string, userId: string): Promise<DocumentDetail | null>;
  getDocumentAccess(documentId: string, userId: string): Promise<{ exists: boolean; accessRole: AccessRole | null; ownerId: string | null }>;
  createDocument(input: CreateDocumentInput): Promise<DocumentDetail>;
  updateDocument(documentId: string, userId: string, input: UpdateDocumentInput): Promise<DocumentDetail>;
  deleteDocument(documentId: string): Promise<boolean>;

  upsertShare(input: {
    documentId: string;
    sharedWithUserId: string;
    permission: SharePermission;
    sharedByUserId: string;
  }): Promise<DocumentShareInfo[]>;
  removeShare(documentId: string, sharedWithUserId: string): Promise<boolean>;

  addAttachment(input: {
    documentId: string;
    uploadedByUserId: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    storageFilename: string;
  }): Promise<DocumentAttachmentInfo>;
  getAttachmentById(attachmentId: string): Promise<DocumentAttachmentInfo | null>;
  deleteAttachment(attachmentId: string): Promise<DocumentAttachmentInfo | null>;
}
