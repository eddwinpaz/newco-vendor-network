import { Router } from 'express';
import { LoginRequestSchema } from '@newco/shared';
import type { AuthService } from '../../application/authService.js';
import { DEMO_ACCOUNTS } from '../../infrastructure/db/seedDatabase.js';
import {
  SESSION_COOKIE_NAME,
  type createAuthMiddleware,
} from '../middleware/authMiddleware.js';

export function createAuthRouter(
  authService: AuthService,
  auth: ReturnType<typeof createAuthMiddleware>,
): Router {
  const router = Router();

  router.get('/demo-accounts', (_req, res) => {
    res.json({
      accounts: DEMO_ACCOUNTS.map((a) => ({
        id: a.id,
        email: a.email,
        password: a.password,
        name: a.name,
        role: a.role,
        vendorId: a.vendorId,
        label: a.label,
      })),
    });
  });

  router.post('/login', (req, res) => {
    const parsed = LoginRequestSchema.parse(req.body);
    const result = authService.login(parsed);

    res.cookie(SESSION_COOKIE_NAME, result.token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 12 * 60 * 60 * 1000,
    });

    res.json(result);
  });

  router.post('/logout', (_req, res) => {
    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    res.json({ ok: true });
  });

  router.get('/me', auth.requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  return router;
}
