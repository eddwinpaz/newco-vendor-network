import {
  PolicyCheckToolInputSchema,
  type PolicyCheckToolOutput,
  type ToolCallTrace,
} from '@newco/shared';
import { coversTargetServiceArea } from '../domain/approvalPolicyEngine.js';
import { evaluateCredentialExpiry } from '../domain/expiryEvaluator.js';
import type { IClock, IPolicyReader } from '../domain/ports.js';

export const POLICY_TOOL_NAME = 'check_policy_and_credentials';

export const POLICY_TOOL_DECLARATION = {
  type: 'function' as const,
  name: POLICY_TOOL_NAME,
  description:
    'Read-only Harbor Island vendor policy check. Given extracted service category, service areas, and ISO credential expiry dates (YYYY-MM-DD), evaluates category support, Harbor Island coverage, license requirement, and inclusive expiry status against NewCo as_of_date.',
  parameters: {
    type: 'object',
    properties: {
      service_category: {
        type: ['string', 'null'],
        description: 'Proposed service category, e.g. HVAC, Cleaning, or Landscaping.',
      },
      service_areas: {
        type: 'array',
        items: { type: 'string' },
        description: 'Explicit service areas stated in the vendor packet.',
      },
      insurance_expiry_date: {
        type: ['string', 'null'],
        description: 'Insurance COI expiry date in ISO YYYY-MM-DD format, or null if absent.',
      },
      license_expiry_date: {
        type: ['string', 'null'],
        description: 'Trade license expiry date in ISO YYYY-MM-DD format, or null if absent.',
      },
    },
    required: [
      'service_category',
      'service_areas',
      'insurance_expiry_date',
      'license_expiry_date',
    ],
  },
};

/**
 * Narrow, strictly read-only tool executor.
 * Interface Segregation: receives only IPolicyReader and IClock — never DB write repositories
 * or approval capabilities.
 */
export class PolicyToolExecutor {
  constructor(
    private readonly policyReader: IPolicyReader,
    private readonly clock: IClock,
  ) {}

  execute(rawArgs: unknown): { output: PolicyCheckToolOutput; trace: ToolCallTrace } {
    const start = performance.now();
    const parsed = PolicyCheckToolInputSchema.parse(rawArgs ?? {});
    const policy = this.policyReader.getPolicy();
    const asOfDate = this.clock.asOfDate();

    const supportedCategory = this.policyReader.isCategorySupported(parsed.service_category);
    const licenseRequired = this.policyReader.isLicenseRequired(parsed.service_category);
    const coversTarget = coversTargetServiceArea(
      parsed.service_areas,
      policy.target_service_area,
    );

    const insuranceEval = evaluateCredentialExpiry(
      parsed.insurance_expiry_date,
      asOfDate,
      parsed.insurance_expiry_date !== null,
    );
    const licenseEval = evaluateCredentialExpiry(
      parsed.license_expiry_date,
      asOfDate,
      parsed.license_expiry_date !== null,
    );

    const policyBlockers: string[] = [];
    if (!supportedCategory) {
      policyBlockers.push(
        `Category "${parsed.service_category ?? 'missing'}" is not in active categories (${policy.service_categories.join(', ')}).`,
      );
    }
    if (!coversTarget) {
      policyBlockers.push(
        `Packet does not explicitly confirm coverage for ${policy.target_service_area}.`,
      );
    }
    if (insuranceEval.status === 'expired') {
      policyBlockers.push(`Insurance evidence is expired: ${insuranceEval.detail}`);
    } else if (insuranceEval.status !== 'valid') {
      policyBlockers.push(`Insurance evidence requires review: ${insuranceEval.detail}`);
    }

    if (licenseRequired) {
      if (licenseEval.status === 'expired') {
        policyBlockers.push(`Required HVAC license is expired: ${licenseEval.detail}`);
      } else if (licenseEval.status !== 'valid') {
        policyBlockers.push(`Required HVAC license requires review: ${licenseEval.detail}`);
      }
    }

    const output: PolicyCheckToolOutput = {
      as_of_date: asOfDate,
      target_service_area: policy.target_service_area,
      supported_category: supportedCategory,
      supported_categories: policy.service_categories,
      covers_target_service_area: coversTarget,
      license_required: licenseRequired,
      insurance_date_status: insuranceEval.status,
      insurance_days_until_expiry: insuranceEval.daysUntilExpiry,
      license_date_status: licenseEval.status,
      license_days_until_expiry: licenseEval.daysUntilExpiry,
      policy_blockers: policyBlockers,
    };

    const durationMs = Math.max(1, Math.round(performance.now() - start));

    return {
      output,
      trace: {
        toolName: POLICY_TOOL_NAME,
        arguments: parsed as Record<string, unknown>,
        result: output as unknown as Record<string, unknown>,
        durationMs,
      },
    };
  }
}
