import cors from 'cors';
import express, { type Express } from 'express';
import { errorHandler } from './middleware/errorHandler.js';
import { createAuthRouter } from './routes/auth.js';
import { createDocumentsRouter } from './routes/documents.js';
import type { DocumentRepository } from './types.js';
import {
  SUPPORTED_ATTACHMENT_EXTENSIONS,
  SUPPORTED_IMPORT_EXTENSIONS,
} from './utils/html.js';

export interface CreateAppOptions {
  corsOrigin?: string;
  uploadDir: string;
}

export function createApp(repo: DocumentRepository, options: CreateAppOptions): Express {
  const app = express();

  app.use(
    cors({
      origin: options.corsOrigin === '*' || !options.corsOrigin ? true : options.corsOrigin.split(','),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', async (_req, res) => {
    try {
      await repo.healthCheck();
      res.json({
        status: 'ok',
        database: 'connected',
        supportedImportTypes: SUPPORTED_IMPORT_EXTENSIONS,
        supportedAttachmentTypes: SUPPORTED_ATTACHMENT_EXTENSIONS,
        maxFileSizeBytes: 5 * 1024 * 1024,
      });
    } catch (err) {
      res.status(503).json({
        status: 'error',
        database: 'disconnected',
        error: err instanceof Error ? err.message : 'Database connection failed',
      });
    }
  });

  app.use('/api', createAuthRouter(repo));
  app.use('/api', createDocumentsRouter(repo, options.uploadDir));

  app.use(errorHandler);
  return app;
}
