import type { IClock } from './ports.js';

/**
 * Assessment-deterministic clock: pins policy/expiry evaluation to `as_of_date`
 * from demo_policy.json (2026-12-08) while providing real UTC timestamps for audit events.
 */
export class PolicyAnchoredClock implements IClock {
  constructor(private readonly fixedAsOfDate: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fixedAsOfDate)) {
      throw new Error(`Invalid ISO calendar date for PolicyAnchoredClock: ${fixedAsOfDate}`);
    }
  }

  asOfDate(): string {
    return this.fixedAsOfDate;
  }

  nowIso(): string {
    return new Date().toISOString();
  }
}

export class FixedClock implements IClock {
  constructor(
    private readonly fixedDate: string,
    private readonly fixedTimestamp = `${fixedDate}T12:00:00.000Z`,
  ) {}

  asOfDate(): string {
    return this.fixedDate;
  }

  nowIso(): string {
    return this.fixedTimestamp;
  }
}
