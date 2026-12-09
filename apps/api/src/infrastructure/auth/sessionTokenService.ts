import crypto from 'node:crypto';
import { SessionUserSchema, type SessionUser } from '@newco/shared';
import type { ISessionTokenService } from '../../domain/ports.js';

interface TokenPayload {
  user: SessionUser;
  exp: number;
}

const DEFAULT_TTL_SECONDS = 60 * 60 * 12; // 12 hours

export class HmacSessionTokenService implements ISessionTokenService {
  constructor(
    private readonly secret: string,
    private readonly ttlSeconds = DEFAULT_TTL_SECONDS,
  ) {
    if (!secret || secret.length < 16) {
      throw new Error('SESSION_SECRET must be at least 16 characters long');
    }
  }

  sign(user: SessionUser): string {
    const payload: TokenPayload = {
      user: SessionUserSchema.parse(user),
      exp: Math.floor(Date.now() / 1000) + this.ttlSeconds,
    };
    const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf-8').toString(
      'base64url',
    );
    const signature = this.computeSignature(encodedPayload);
    return `${encodedPayload}.${signature}`;
  }

  verify(token: string): SessionUser | null {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encodedPayload, providedSig] = parts;
    if (!encodedPayload || !providedSig) return null;

    const expectedSig = this.computeSignature(encodedPayload);
    const providedBuf = Buffer.from(providedSig, 'utf-8');
    const expectedBuf = Buffer.from(expectedSig, 'utf-8');
    if (providedBuf.length !== expectedBuf.length) return null;
    if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) return null;

    try {
      const parsed = JSON.parse(
        Buffer.from(encodedPayload, 'base64url').toString('utf-8'),
      ) as Partial<TokenPayload>;
      if (typeof parsed.exp !== 'number' || parsed.exp < Math.floor(Date.now() / 1000)) {
        return null;
      }
      const userResult = SessionUserSchema.safeParse(parsed.user);
      return userResult.success ? userResult.data : null;
    } catch {
      return null;
    }
  }

  private computeSignature(encodedPayload: string): string {
    return crypto
      .createHmac('sha256', this.secret)
      .update(encodedPayload)
      .digest('base64url');
  }
}
