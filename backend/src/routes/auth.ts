import { Router } from 'express';
import { z } from 'zod';
import type { DocumentRepository } from '../types.js';
import { HttpError } from '../middleware/errorHandler.js';

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(120).optional(),
});

export function createAuthRouter(repo: DocumentRepository): Router {
  const router = Router();

  router.get('/users', async (_req, res, next) => {
    try {
      const users = await repo.listUsers();
      res.json({ users });
    } catch (err) {
      next(err);
    }
  });

  router.post('/auth/login', async (req, res, next) => {
    try {
      const body = loginSchema.parse(req.body);
      const existing = await repo.findUserByEmail(body.email);
      if (existing) {
        res.json({ user: existing, created: false });
        return;
      }

      if (!body.name) {
        throw new HttpError(
          404,
          'No account found for that email. Provide your name to create a new account.'
        );
      }

      const created = await repo.createUser({
        name: body.name,
        email: body.email,
      });
      res.status(201).json({ user: created, created: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
