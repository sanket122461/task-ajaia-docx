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

export const SUPPORTED_IMPORT_EXTENSIONS = ['.txt', '.md', '.docx'];
export const SUPPORTED_ATTACHMENT_EXTENSIONS = [
  '.txt',
  '.md',
  '.docx',
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
];
