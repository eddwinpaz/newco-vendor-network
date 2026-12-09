import type { NextFunction, Request, Response } from 'express';
import type { SessionUser } from '@newco/shared';
import { ForbiddenError, UnauthorizedError } from '../../domain/errors.js';
import type { ISessionTokenService } from '../../domain/ports.js';

export const SESSION_COOKIE_NAME = 'newco_session';

declare global {
  namespace Express {
    interface Request {
      user?: SessionUser;
    }
  }
}

export function extractTokenFromRequest(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice('Bearer '.length).trim();
    if (bearer.length > 0) return bearer;
  }
  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }
  return null;
}

export function createAuthMiddleware(tokenService: ISessionTokenService) {
  function requireAuth(req: Request, _res: Response, next: NextFunction): void {
    const token = extractTokenFromRequest(req);
    if (!token) {
      return next(new UnauthorizedError('Please sign in with a demo session.'));
    }
    const user = tokenService.verify(token);
    if (!user) {
      return next(new UnauthorizedError('Session is invalid or expired. Please sign in again.'));
    }
    req.user = user;
    next();
  }

  function requireStaff(req: Request, _res: Response, next: NextFunction): void {
    if (!req.user) {
      return next(new UnauthorizedError());
    }
    if (req.user.role !== 'staff') {
      return next(
        new ForbiddenError(
          'Staff reviewer permissions are required for this endpoint.',
        ),
      );
    }
    next();
  }

  return { requireAuth, requireStaff };
}
