import type { NextFunction, Request, Response } from 'express';
import type { DocumentRepository, User } from '../types.js';

declare global {
  namespace Express {
    interface Request {
      currentUser?: User;
    }
  }
}

export function requireUser(repo: DocumentRepository) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const headerUserId = req.header('x-user-id')?.trim();
      const queryUserId =
        typeof req.query.userId === 'string' ? req.query.userId.trim() : undefined;
      const userId = headerUserId || queryUserId;

      if (!userId) {
        res.status(401).json({
          error: 'Authentication required. Select or sign in as a user (missing x-user-id).',
        });
        return;
      }

      const user = await repo.findUserById(userId);
      if (!user) {
        res.status(401).json({
          error: `Unknown user "${userId}". Please sign in again.`,
        });
        return;
      }

      req.currentUser = user;
      next();
    } catch (err) {
      next(err);
    }
  };
}
