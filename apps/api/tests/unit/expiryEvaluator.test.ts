import { describe, expect, it } from 'vitest';
import { evaluateCredentialExpiry } from '../../src/domain/expiryEvaluator.js';

describe('evaluateCredentialExpiry (inclusive policy rule vs 2026-12-08)', () => {
  const AS_OF = '2026-12-08';

  it('treats future expiry date as valid with exact days remaining', () => {
    const res = evaluateCredentialExpiry('2027-03-31', AS_OF);
    expect(res.status).toBe('valid');
    expect(res.daysUntilExpiry).toBe(113);
  });

  it('treats expiry equal to as_of_date as valid inclusively', () => {
    const res = evaluateCredentialExpiry('2026-12-08', AS_OF);
    expect(res.status).toBe('valid');
    expect(res.daysUntilExpiry).toBe(0);
  });

  it('marks VN-003 insurance expiry (2026-11-30) as expired by 8 days', () => {
    const res = evaluateCredentialExpiry('2026-11-30', AS_OF);
    expect(res.status).toBe('expired');
    expect(res.daysUntilExpiry).toBe(-8);
  });

  it('marks one day prior as expired', () => {
    const res = evaluateCredentialExpiry('2026-12-07', AS_OF);
    expect(res.status).toBe('expired');
    expect(res.daysUntilExpiry).toBe(-1);
  });

  it('flags missing or unparseable expiry for staff review', () => {
    expect(evaluateCredentialExpiry(null, AS_OF).status).toBe('missing_expiry');
    expect(evaluateCredentialExpiry('', AS_OF).status).toBe('missing_expiry');
    expect(evaluateCredentialExpiry('2026-02-30', AS_OF).status).toBe('missing_expiry');
  });

  it('returns not_provided when credential is absent', () => {
    expect(evaluateCredentialExpiry(null, AS_OF, false).status).toBe('not_provided');
  });
});
