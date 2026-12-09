import type { PricingItemInput } from '@newco/shared';
import { ValidationError } from './errors.js';

export interface PricingValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Enforces demo_policy.json pricing_rule:
 * "Preserve basis, qualifiers, minimums, fees and source; do not invent an amount
 * or compare unlike units as equivalent."
 */
export class PricingValidator {
  validateItem(item: PricingItemInput, index = 0): PricingValidationResult {
    const errors: string[] = [];
    const label = `Pricing item #${index + 1} ("${item.serviceScope}")`;

    if (item.pricingBasis === 'quote_required') {
      if (item.amountMinCents !== null || item.amountMaxCents !== null) {
        errors.push(
          `${label}: quote_required items must not invent a numeric amount (keep amountMinCents and amountMaxCents null).`,
        );
      }
    } else {
      if (item.amountMinCents === null) {
        errors.push(
          `${label}: ${item.pricingBasis} pricing requires an explicit stated amount (or switch basis to quote_required).`,
        );
      }
      if (
        item.amountMinCents !== null &&
        item.amountMaxCents !== null &&
        item.amountMaxCents < item.amountMinCents
      ) {
        errors.push(
          `${label}: maximum amount (${item.amountMaxCents}) cannot be less than minimum amount (${item.amountMinCents}).`,
        );
      }
    }

    return { valid: errors.length === 0, errors };
  }

  validateAll(items: PricingItemInput[]): PricingValidationResult {
    const errors = items.flatMap((item, idx) => this.validateItem(item, idx).errors);
    return { valid: errors.length === 0, errors };
  }

  assertValid(items: PricingItemInput[]): void {
    const result = this.validateAll(items);
    if (!result.valid) {
      throw new ValidationError('Invalid pricing configuration', result.errors);
    }
  }
}
