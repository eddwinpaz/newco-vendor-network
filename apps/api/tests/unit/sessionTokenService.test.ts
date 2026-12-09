import { describe, expect, it } from 'vitest';
import { HmacSessionTokenService } from '../../src/infrastructure/auth/sessionTokenService.js';

describe('HmacSessionTokenService', () => {
  const service = new HmacSessionTokenService('unit-test-secret-at-least-16-chars', 60);

  it('signs and verifies a valid user session', () => {
    const token = service.sign({
      id: 'user-vendor-a',
      email: 'taylor@tide-hvac.example',
      name: 'Taylor Demo',
      role: 'vendor',
      vendorId: 'vendor-001',
    });

    const decoded = service.verify(token);
    expect(decoded?.id).toBe('user-vendor-a');
    expect(decoded?.role).toBe('vendor');
    expect(decoded?.vendorId).toBe('vendor-001');
  });

  it('rejects tampered tokens and expired tokens', () => {
    const token = service.sign({
      id: 'user-vendor-a',
      email: 'taylor@tide-hvac.example',
      name: 'Taylor Demo',
      role: 'vendor',
      vendorId: 'vendor-001',
    });

    const [payload, sig] = token.split('.');
    const tamperedPayload = Buffer.from(
      JSON.stringify({
        user: {
          id: 'user-vendor-a',
          email: 'taylor@tide-hvac.example',
          name: 'Taylor Demo',
          role: 'staff',
          vendorId: null,
        },
        exp: Math.floor(Date.now() / 1000) + 3600,
      }),
    ).toString('base64url');

    expect(service.verify(`${tamperedPayload}.${sig}`)).toBeNull();
    expect(service.verify(`${payload}.bad-sig`)).toBeNull();

    const expiredService = new HmacSessionTokenService(
      'unit-test-secret-at-least-16-chars',
      -10,
    );
    const expired = expiredService.sign({
      id: 'u1',
      email: 'a@b.example',
      name: 'A',
      role: 'staff',
      vendorId: null,
    });
    expect(service.verify(expired)).toBeNull();
  });
});
