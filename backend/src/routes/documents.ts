import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { HttpError } from '../middleware/errorHandler.js';
import { requireUser } from '../middleware/auth.js';
import type { DocumentRepository } from '../types.js';
import {
  SUPPORTED_ATTACHMENT_EXTENSIONS,
  SUPPORTED_IMPORT_EXTENSIONS,
  UnsupportedFileTypeError,
  parseImportedFileToHtml,
  sanitizeRichHtml,
} from '../utils/html.js';

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

const createDocumentSchema = z.object({
  title: z.string().trim().min(1, 'Document title cannot be empty.').max(255).default('Untitled Document'),
  contentHtml: z.string().max(2_000_000).optional().default('<p></p>'),
});

const updateDocumentSchema = z
  .object({
    title: z.string().trim().min(1, 'Document title cannot be empty.').max(255).optional(),
    contentHtml: z.string().max(2_000_000).optional(),
  })
  .refine((val) => val.title !== undefined || val.contentHtml !== undefined, {
    message: 'Provide at least title or contentHtml to update.',
  });

const shareSchema = z
  .object({
    userId: z.string().trim().min(1).optional(),
    email: z.string().trim().email('Please provide a valid email address.').optional(),
    permission: z.enum(['view', 'edit']),
  })
  .refine((val) => Boolean(val.userId || val.email), {
    message: 'Select a user or enter a valid email address to share with.',
  });

function getFileExt(name: string): string {
  return path.extname(name).toLowerCase();
}

function paramStr(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

export function createDocumentsRouter(repo: DocumentRepository, uploadDir: string): Router {
  const router = Router();
  const auth = requireUser(repo);

  const memoryUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_FILE_BYTES },
  });

  // Ensure upload directory exists for attachments
  fs.mkdir(uploadDir, { recursive: true }).catch((err) => {
    console.error('Failed to ensure upload directory:', err);
  });

  router.get('/documents', auth, async (req, res, next) => {
    try {
      const search = typeof req.query.q === 'string' ? req.query.q : undefined;
      const documents = await repo.listDocumentsForUser(req.currentUser!.id, search);
      const ownedCount = documents.filter((d) => d.accessRole === 'owner').length;
      const sharedCount = documents.length - ownedCount;
      res.json({
        documents,
        ownedCount,
        sharedCount,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/documents', auth, async (req, res, next) => {
    try {
      const body = createDocumentSchema.parse(req.body ?? {});
      const doc = await repo.createDocument({
        title: body.title,
        contentHtml: body.contentHtml,
        ownerId: req.currentUser!.id,
      });
      res.status(201).json({ document: doc });
    } catch (err) {
      next(err);
    }
  });

  router.post('/documents/import', auth, memoryUpload.single('file'), async (req, res, next) => {
    try {
      if (!req.file) {
        throw new HttpError(400, 'Please select a file (.txt, .md, or .docx) to import.');
      }

      const ext = getFileExt(req.file.originalname);
      if (!SUPPORTED_IMPORT_EXTENSIONS.includes(ext as (typeof SUPPORTED_IMPORT_EXTENSIONS)[number])) {
        throw new UnsupportedFileTypeError(
          `Unsupported file type "${ext || 'unknown'}". Supported import types: ${SUPPORTED_IMPORT_EXTENSIONS.join(', ')}.`
        );
      }

      const parsed = await parseImportedFileToHtml(req.file.buffer, req.file.originalname);
      const mode = typeof req.body?.mode === 'string' ? req.body.mode : 'create';
      const targetDocId = typeof req.body?.documentId === 'string' ? req.body.documentId.trim() : '';

      if (mode === 'append' && targetDocId) {
        const access = await repo.getDocumentAccess(targetDocId, req.currentUser!.id);
        if (!access.exists) throw new HttpError(404, 'Target document not found.');
        if (access.accessRole !== 'owner' && access.accessRole !== 'edit') {
          throw new HttpError(403, 'You do not have edit permission on the target document.');
        }

        const existing = await repo.getDocumentById(targetDocId, req.currentUser!.id);
        if (!existing) throw new HttpError(404, 'Target document not found.');

        const mergedHtml = sanitizeRichHtml(
          `${existing.contentHtml}<hr><h3>Imported from ${req.file.originalname}</h3>${parsed.contentHtml}`
        );
        const updated = await repo.updateDocument(targetDocId, req.currentUser!.id, {
          contentHtml: mergedHtml,
        });
        res.json({ document: updated, importedMode: 'append' });
        return;
      }

      const doc = await repo.createDocument({
        title: typeof req.body?.title === 'string' && req.body.title.trim() ? req.body.title.trim() : parsed.title,
        contentHtml: parsed.contentHtml,
        ownerId: req.currentUser!.id,
        sourceFilename: req.file.originalname,
        sourceType: parsed.sourceType,
      });

      res.status(201).json({ document: doc, importedMode: 'create' });
    } catch (err) {
      next(err);
    }
  });

  router.get('/documents/:id', auth, async (req, res, next) => {
    try {
      const docId = paramStr(req.params.id);
      const access = await repo.getDocumentAccess(docId, req.currentUser!.id);
      if (!access.exists) {
        throw new HttpError(404, 'Document not found.');
      }
      if (!access.accessRole) {
        throw new HttpError(403, 'You do not have access to this document.');
      }
      const doc = await repo.getDocumentById(docId, req.currentUser!.id);
      res.json({ document: doc });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/documents/:id', auth, async (req, res, next) => {
    try {
      const docId = paramStr(req.params.id);
      const body = updateDocumentSchema.parse(req.body ?? {});
      const access = await repo.getDocumentAccess(docId, req.currentUser!.id);
      if (!access.exists) {
        throw new HttpError(404, 'Document not found.');
      }
      if (access.accessRole !== 'owner' && access.accessRole !== 'edit') {
        throw new HttpError(403, 'View-only collaborators cannot modify this document.');
      }
      const doc = await repo.updateDocument(docId, req.currentUser!.id, body);
      res.json({ document: doc });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/documents/:id', auth, async (req, res, next) => {
    try {
      const docId = paramStr(req.params.id);
      const access = await repo.getDocumentAccess(docId, req.currentUser!.id);
      if (!access.exists) {
        throw new HttpError(404, 'Document not found.');
      }
      if (access.accessRole !== 'owner') {
        throw new HttpError(403, 'Only the document owner can delete this document.');
      }

      const detail = await repo.getDocumentById(docId, req.currentUser!.id);
      if (detail) {
        for (const att of detail.attachments) {
          const fullPath = path.join(uploadDir, att.storageFilename);
          await fs.unlink(fullPath).catch(() => undefined);
        }
      }

      await repo.deleteDocument(docId);
      res.json({ deleted: true, id: docId });
    } catch (err) {
      next(err);
    }
  });

  router.post('/documents/:id/shares', auth, async (req, res, next) => {
    try {
      const docId = paramStr(req.params.id);
      const body = shareSchema.parse(req.body ?? {});
      const access = await repo.getDocumentAccess(docId, req.currentUser!.id);
      if (!access.exists) {
        throw new HttpError(404, 'Document not found.');
      }
      if (access.accessRole !== 'owner') {
        throw new HttpError(403, 'Only the document owner can manage sharing.');
      }

      const targetUser = body.userId
        ? await repo.findUserById(body.userId)
        : await repo.findUserByEmail(body.email!);

      if (!targetUser) {
        throw new HttpError(404, 'Recipient user not found. Ask them to sign in first or pick a team member.');
      }

      if (targetUser.id === req.currentUser!.id) {
        throw new HttpError(400, 'You already own this document and cannot share it with yourself.');
      }

      const shares = await repo.upsertShare({
        documentId: docId,
        sharedWithUserId: targetUser.id,
        permission: body.permission,
        sharedByUserId: req.currentUser!.id,
      });

      res.json({ shares });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/documents/:id/shares/:targetUserId', auth, async (req, res, next) => {
    try {
      const docId = paramStr(req.params.id);
      const targetUserId = paramStr(req.params.targetUserId);
      const access = await repo.getDocumentAccess(docId, req.currentUser!.id);
      if (!access.exists) {
        throw new HttpError(404, 'Document not found.');
      }
      if (access.accessRole !== 'owner') {
        throw new HttpError(403, 'Only the document owner can revoke access.');
      }

      const removed = await repo.removeShare(docId, targetUserId);
      if (!removed) {
        throw new HttpError(404, 'Share entry not found.');
      }
      const doc = await repo.getDocumentById(docId, req.currentUser!.id);
      res.json({ shares: doc?.shares ?? [] });
    } catch (err) {
      next(err);
    }
  });

  router.post('/documents/:id/attachments', auth, memoryUpload.single('file'), async (req, res, next) => {
    try {
      const docId = paramStr(req.params.id);
      const access = await repo.getDocumentAccess(docId, req.currentUser!.id);
      if (!access.exists) {
        throw new HttpError(404, 'Document not found.');
      }
      if (access.accessRole !== 'owner' && access.accessRole !== 'edit') {
        throw new HttpError(403, 'View-only collaborators cannot attach files.');
      }

      if (!req.file) {
        throw new HttpError(400, 'Please choose a file to attach.');
      }

      const ext = getFileExt(req.file.originalname);
      if (
        !SUPPORTED_ATTACHMENT_EXTENSIONS.includes(
          ext as (typeof SUPPORTED_ATTACHMENT_EXTENSIONS)[number]
        )
      ) {
        throw new UnsupportedFileTypeError(
          `Unsupported attachment type "${ext || 'unknown'}". Allowed types: ${SUPPORTED_ATTACHMENT_EXTENSIONS.join(', ')}.`
        );
      }

      await fs.mkdir(uploadDir, { recursive: true });
      const storageFilename = `${crypto.randomUUID()}${ext}`;
      const fullPath = path.join(uploadDir, storageFilename);
      await fs.writeFile(fullPath, req.file.buffer);

      const attachment = await repo.addAttachment({
        documentId: docId,
        uploadedByUserId: req.currentUser!.id,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype || 'application/octet-stream',
        sizeBytes: req.file.size,
        storageFilename,
      });

      res.status(201).json({ attachment });
    } catch (err) {
      next(err);
    }
  });

  router.get('/attachments/:attachmentId/download', auth, async (req, res, next) => {
    try {
      const attachmentId = paramStr(req.params.attachmentId);
      const attachment = await repo.getAttachmentById(attachmentId);
      if (!attachment) {
        throw new HttpError(404, 'Attachment not found.');
      }

      const access = await repo.getDocumentAccess(attachment.documentId, req.currentUser!.id);
      if (!access.exists || !access.accessRole) {
        throw new HttpError(403, 'You do not have permission to download this attachment.');
      }

      const fullPath = path.join(uploadDir, attachment.storageFilename);
      res.download(fullPath, attachment.originalName);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/attachments/:attachmentId', auth, async (req, res, next) => {
    try {
      const attachmentId = paramStr(req.params.attachmentId);
      const attachment = await repo.getAttachmentById(attachmentId);
      if (!attachment) {
        throw new HttpError(404, 'Attachment not found.');
      }

      const access = await repo.getDocumentAccess(attachment.documentId, req.currentUser!.id);
      if (!access.exists) {
        throw new HttpError(404, 'Parent document not found.');
      }
      if (access.accessRole !== 'owner' && access.accessRole !== 'edit') {
        throw new HttpError(403, 'View-only collaborators cannot delete attachments.');
      }

      await repo.deleteAttachment(attachment.id);
      const fullPath = path.join(uploadDir, attachment.storageFilename);
      await fs.unlink(fullPath).catch(() => undefined);

      res.json({ deleted: true, id: attachment.id });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
