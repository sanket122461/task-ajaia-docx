import crypto from 'node:crypto';
import type mysql from 'mysql2/promise';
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
} from '../types.js';
import { extractPlainText, sanitizeRichHtml } from '../utils/html.js';

const AVATAR_COLORS = ['#2563eb', '#059669', '#9333ea', '#ea580c', '#0891b2', '#db2777'];

function toIso(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  return String(val ?? new Date().toISOString());
}

function makeSnippet(text: string): string {
  const collapsed = text.replace(/\s+/g, ' ').trim();
  if (!collapsed) return 'Empty document';
  return collapsed.length > 110 ? `${collapsed.slice(0, 107)}...` : collapsed;
}

function mapUser(row: mysql.RowDataPacket): User {
  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    avatarColor: String(row.avatar_color),
    createdAt: toIso(row.created_at),
  };
}

export class MySqlDocumentRepository implements DocumentRepository {
  constructor(private readonly pool: mysql.Pool) {}

  async healthCheck(): Promise<boolean> {
    await this.pool.query('SELECT 1');
    return true;
  }

  async listUsers(): Promise<User[]> {
    const [rows] = await this.pool.query<mysql.RowDataPacket[]>(
      `SELECT id, name, email, avatar_color, created_at FROM users ORDER BY name ASC`
    );
    return rows.map(mapUser);
  }

  async findUserById(id: string): Promise<User | null> {
    const [rows] = await this.pool.query<mysql.RowDataPacket[]>(
      `SELECT id, name, email, avatar_color, created_at FROM users WHERE id = ? LIMIT 1`,
      [id]
    );
    return rows.length > 0 ? mapUser(rows[0]) : null;
  }

  async findUserByEmail(email: string): Promise<User | null> {
    const [rows] = await this.pool.query<mysql.RowDataPacket[]>(
      `SELECT id, name, email, avatar_color, created_at FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1`,
      [email.trim()]
    );
    return rows.length > 0 ? mapUser(rows[0]) : null;
  }

  async createUser(input: { name: string; email: string; avatarColor?: string }): Promise<User> {
    const id = crypto.randomUUID();
    const avatarColor =
      input.avatarColor ?? AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
    await this.pool.execute(
      `INSERT INTO users (id, name, email, avatar_color) VALUES (?, ?, ?, ?)`,
      [id, input.name.trim(), input.email.trim().toLowerCase(), avatarColor]
    );
    const created = await this.findUserById(id);
    if (!created) throw new Error('Failed to load newly created user.');
    return created;
  }

  async listDocumentsForUser(userId: string, search?: string): Promise<DocumentSummary[]> {
    const params: unknown[] = [userId, userId, userId];
    let searchClause = '';
    if (search && search.trim()) {
      const pattern = `%${search.trim()}%`;
      searchClause = ` AND (d.title LIKE ? OR d.content_text LIKE ? OR owner.name LIKE ?)`;
      params.push(pattern, pattern, pattern);
    }

    const [rows] = await this.pool.query<mysql.RowDataPacket[]>(
      `
      SELECT
        d.id,
        d.title,
        d.content_text,
        d.owner_id,
        d.source_filename,
        d.source_type,
        d.created_at,
        d.updated_at,
        owner.name AS owner_name,
        owner.email AS owner_email,
        owner.avatar_color AS owner_avatar_color,
        CASE
          WHEN d.owner_id = ? THEN 'owner'
          ELSE ds.permission
        END AS access_role,
        (SELECT COUNT(*) FROM document_shares s WHERE s.document_id = d.id) AS share_count,
        (SELECT COUNT(*) FROM document_attachments a WHERE a.document_id = d.id) AS attachment_count
      FROM documents d
      INNER JOIN users owner ON owner.id = d.owner_id
      LEFT JOIN document_shares ds ON ds.document_id = d.id AND ds.shared_with_user_id = ?
      WHERE (d.owner_id = ? OR ds.shared_with_user_id IS NOT NULL)
      ${searchClause}
      ORDER BY d.updated_at DESC
      `,
      params
    );

    return rows.map((row) => ({
      id: String(row.id),
      title: String(row.title),
      snippet: makeSnippet(String(row.content_text ?? '')),
      ownerId: String(row.owner_id),
      ownerName: String(row.owner_name),
      ownerEmail: String(row.owner_email),
      ownerAvatarColor: String(row.owner_avatar_color),
      accessRole: String(row.access_role) as AccessRole,
      shareCount: Number(row.share_count ?? 0),
      attachmentCount: Number(row.attachment_count ?? 0),
      sourceFilename: row.source_filename ? String(row.source_filename) : null,
      sourceType: row.source_type ? String(row.source_type) : null,
      createdAt: toIso(row.created_at),
      updatedAt: toIso(row.updated_at),
    }));
  }

  async getDocumentAccess(
    documentId: string,
    userId: string
  ): Promise<{ exists: boolean; accessRole: AccessRole | null; ownerId: string | null }> {
    const [rows] = await this.pool.query<mysql.RowDataPacket[]>(
      `
      SELECT
        d.owner_id,
        CASE
          WHEN d.owner_id = ? THEN 'owner'
          ELSE ds.permission
        END AS access_role
      FROM documents d
      LEFT JOIN document_shares ds ON ds.document_id = d.id AND ds.shared_with_user_id = ?
      WHERE d.id = ?
      LIMIT 1
      `,
      [userId, userId, documentId]
    );

    if (rows.length === 0) {
      return { exists: false, accessRole: null, ownerId: null };
    }
    return {
      exists: true,
      accessRole: rows[0].access_role ? (String(rows[0].access_role) as AccessRole) : null,
      ownerId: String(rows[0].owner_id),
    };
  }

  async getDocumentById(documentId: string, userId: string): Promise<DocumentDetail | null> {
    const [rows] = await this.pool.query<mysql.RowDataPacket[]>(
      `
      SELECT
        d.id,
        d.title,
        d.content_html,
        d.content_text,
        d.owner_id,
        d.source_filename,
        d.source_type,
        d.created_at,
        d.updated_at,
        owner.name AS owner_name,
        owner.email AS owner_email,
        owner.avatar_color AS owner_avatar_color,
        CASE
          WHEN d.owner_id = ? THEN 'owner'
          ELSE ds.permission
        END AS access_role
      FROM documents d
      INNER JOIN users owner ON owner.id = d.owner_id
      LEFT JOIN document_shares ds ON ds.document_id = d.id AND ds.shared_with_user_id = ?
      WHERE d.id = ? AND (d.owner_id = ? OR ds.shared_with_user_id IS NOT NULL)
      LIMIT 1
      `,
      [userId, userId, documentId, userId]
    );

    if (rows.length === 0) return null;
    const row = rows[0];
    const shares = await this.listShares(documentId);
    const attachments = await this.listAttachments(documentId);

    return {
      id: String(row.id),
      title: String(row.title),
      snippet: makeSnippet(String(row.content_text ?? '')),
      contentHtml: String(row.content_html ?? '<p></p>'),
      contentText: String(row.content_text ?? ''),
      ownerId: String(row.owner_id),
      ownerName: String(row.owner_name),
      ownerEmail: String(row.owner_email),
      ownerAvatarColor: String(row.owner_avatar_color),
      accessRole: String(row.access_role) as AccessRole,
      shareCount: shares.length,
      attachmentCount: attachments.length,
      sourceFilename: row.source_filename ? String(row.source_filename) : null,
      sourceType: row.source_type ? String(row.source_type) : null,
      createdAt: toIso(row.created_at),
      updatedAt: toIso(row.updated_at),
      shares,
      attachments,
    };
  }

  async createDocument(input: CreateDocumentInput): Promise<DocumentDetail> {
    const id = crypto.randomUUID();
    const cleanHtml = sanitizeRichHtml(input.contentHtml);
    const plainText = extractPlainText(cleanHtml);
    await this.pool.execute(
      `INSERT INTO documents (id, title, content_html, content_text, owner_id, source_filename, source_type)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.title.trim() || 'Untitled Document',
        cleanHtml,
        plainText,
        input.ownerId,
        input.sourceFilename ?? null,
        input.sourceType ?? null,
      ]
    );

    const created = await this.getDocumentById(id, input.ownerId);
    if (!created) throw new Error('Failed to load newly created document.');
    return created;
  }

  async updateDocument(
    documentId: string,
    userId: string,
    input: UpdateDocumentInput
  ): Promise<DocumentDetail> {
    const sets: string[] = [];
    const params: (string | number | boolean | null)[] = [];

    if (input.title !== undefined) {
      sets.push('title = ?');
      params.push(input.title.trim() || 'Untitled Document');
    }
    if (input.contentHtml !== undefined) {
      const cleanHtml = sanitizeRichHtml(input.contentHtml);
      const plainText = extractPlainText(cleanHtml);
      sets.push('content_html = ?', 'content_text = ?');
      params.push(cleanHtml, plainText);
    }

    if (sets.length > 0) {
      sets.push('updated_at = CURRENT_TIMESTAMP');
      params.push(documentId);
      await this.pool.execute(`UPDATE documents SET ${sets.join(', ')} WHERE id = ?`, params);
    }

    const updated = await this.getDocumentById(documentId, userId);
    if (!updated) throw new Error('Failed to load updated document.');
    return updated;
  }

  async deleteDocument(documentId: string): Promise<boolean> {
    const [result] = await this.pool.execute<mysql.ResultSetHeader>(
      `DELETE FROM documents WHERE id = ?`,
      [documentId]
    );
    return result.affectedRows > 0;
  }

  async listShares(documentId: string): Promise<DocumentShareInfo[]> {
    const [rows] = await this.pool.query<mysql.RowDataPacket[]>(
      `
      SELECT
        ds.id,
        ds.document_id,
        ds.shared_with_user_id,
        ds.permission,
        ds.shared_by_user_id,
        ds.created_at,
        u.name AS user_name,
        u.email AS user_email,
        u.avatar_color AS user_avatar_color
      FROM document_shares ds
      INNER JOIN users u ON u.id = ds.shared_with_user_id
      WHERE ds.document_id = ?
      ORDER BY ds.created_at ASC
      `,
      [documentId]
    );

    return rows.map((row) => ({
      id: String(row.id),
      documentId: String(row.document_id),
      userId: String(row.shared_with_user_id),
      userName: String(row.user_name),
      userEmail: String(row.user_email),
      userAvatarColor: String(row.user_avatar_color),
      permission: String(row.permission) as SharePermission,
      sharedByUserId: String(row.shared_by_user_id),
      createdAt: toIso(row.created_at),
    }));
  }

  async upsertShare(input: {
    documentId: string;
    sharedWithUserId: string;
    permission: SharePermission;
    sharedByUserId: string;
  }): Promise<DocumentShareInfo[]> {
    const id = crypto.randomUUID();
    await this.pool.execute(
      `
      INSERT INTO document_shares (id, document_id, shared_with_user_id, permission, shared_by_user_id)
      VALUES (?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        permission = VALUES(permission),
        shared_by_user_id = VALUES(shared_by_user_id)
      `,
      [id, input.documentId, input.sharedWithUserId, input.permission, input.sharedByUserId]
    );
    return this.listShares(input.documentId);
  }

  async removeShare(documentId: string, sharedWithUserId: string): Promise<boolean> {
    const [result] = await this.pool.execute<mysql.ResultSetHeader>(
      `DELETE FROM document_shares WHERE document_id = ? AND shared_with_user_id = ?`,
      [documentId, sharedWithUserId]
    );
    return result.affectedRows > 0;
  }

  async listAttachments(documentId: string): Promise<DocumentAttachmentInfo[]> {
    const [rows] = await this.pool.query<mysql.RowDataPacket[]>(
      `
      SELECT
        a.id,
        a.document_id,
        a.uploaded_by_user_id,
        a.original_name,
        a.mime_type,
        a.size_bytes,
        a.storage_filename,
        a.created_at,
        u.name AS uploaded_by_name
      FROM document_attachments a
      INNER JOIN users u ON u.id = a.uploaded_by_user_id
      WHERE a.document_id = ?
      ORDER BY a.created_at DESC
      `,
      [documentId]
    );

    return rows.map((row) => ({
      id: String(row.id),
      documentId: String(row.document_id),
      uploadedByUserId: String(row.uploaded_by_user_id),
      uploadedByName: String(row.uploaded_by_name),
      originalName: String(row.original_name),
      mimeType: String(row.mime_type),
      sizeBytes: Number(row.size_bytes),
      storageFilename: String(row.storage_filename),
      createdAt: toIso(row.created_at),
    }));
  }

  async addAttachment(input: {
    documentId: string;
    uploadedByUserId: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    storageFilename: string;
  }): Promise<DocumentAttachmentInfo> {
    const id = crypto.randomUUID();
    await this.pool.execute(
      `INSERT INTO document_attachments
        (id, document_id, uploaded_by_user_id, original_name, mime_type, size_bytes, storage_filename)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.documentId,
        input.uploadedByUserId,
        input.originalName,
        input.mimeType,
        input.sizeBytes,
        input.storageFilename,
      ]
    );
    await this.pool.execute(`UPDATE documents SET updated_at = CURRENT_TIMESTAMP WHERE id = ?`, [
      input.documentId,
    ]);
    const attachment = await this.getAttachmentById(id);
    if (!attachment) throw new Error('Failed to load newly created attachment.');
    return attachment;
  }

  async getAttachmentById(attachmentId: string): Promise<DocumentAttachmentInfo | null> {
    const [rows] = await this.pool.query<mysql.RowDataPacket[]>(
      `
      SELECT
        a.id,
        a.document_id,
        a.uploaded_by_user_id,
        a.original_name,
        a.mime_type,
        a.size_bytes,
        a.storage_filename,
        a.created_at,
        u.name AS uploaded_by_name
      FROM document_attachments a
      INNER JOIN users u ON u.id = a.uploaded_by_user_id
      WHERE a.id = ?
      LIMIT 1
      `,
      [attachmentId]
    );

    if (rows.length === 0) return null;
    const row = rows[0];
    return {
      id: String(row.id),
      documentId: String(row.document_id),
      uploadedByUserId: String(row.uploaded_by_user_id),
      uploadedByName: String(row.uploaded_by_name),
      originalName: String(row.original_name),
      mimeType: String(row.mime_type),
      sizeBytes: Number(row.size_bytes),
      storageFilename: String(row.storage_filename),
      createdAt: toIso(row.created_at),
    };
  }

  async deleteAttachment(attachmentId: string): Promise<DocumentAttachmentInfo | null> {
    const existing = await this.getAttachmentById(attachmentId);
    if (!existing) return null;
    await this.pool.execute(`DELETE FROM document_attachments WHERE id = ?`, [attachmentId]);
    return existing;
  }
}
