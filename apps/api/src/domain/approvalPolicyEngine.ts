import type {
  ApprovalGateResult,
  ApprovalRuleResult,
  CredentialRecord,
  PricingItem,
  VendorSummary,
} from '@newco/shared';
import { evaluateCredentialExpiry } from './expiryEvaluator.js';
import { PricingValidator } from './pricingValidator.js';
import type { IClock, IPolicyReader } from './ports.js';

export interface ApprovalEvaluationInput {
  vendor: Pick<
    VendorSummary,
    | 'companyName'
    | 'contactName'
    | 'contactEmail'
    | 'contactPhone'
    | 'serviceCategory'
    | 'serviceAreas'
  >;
  pricingItems: PricingItem[];
  credentials: CredentialRecord[];
}

const NEGATED_COVERAGE_RE = /\b(not|no|outside|excluding|except|don't|do not|cannot)\b/i;

export function coversTargetServiceArea(
  serviceAreas: string[],
  targetServiceArea: string,
): boolean {
  const normalizedTarget = targetServiceArea.trim().toLowerCase();
  return serviceAreas.some((area) => {
    const trimmed = area.trim().toLowerCase();
    if (!trimmed) return false;
    if (trimmed === normalizedTarget) return true;
    const idx = trimmed.indexOf(normalizedTarget);
    if (idx === -1) return false;
    const prefix = trimmed.slice(0, idx);
    return !NEGATED_COVERAGE_RE.test(prefix);
  });
}

/**
 * Deterministic policy engine enforcing all six requirements in fixtures/demo_policy.json.
 * Pure domain service: no HTTP or SQLite dependencies.
 */
export class ApprovalPolicyEngine {
  private readonly pricingValidator = new PricingValidator();

  constructor(
    private readonly policyReader: IPolicyReader,
    private readonly clock: IClock,
  ) {}

  evaluate(input: ApprovalEvaluationInput): ApprovalGateResult {
    const policy = this.policyReader.getPolicy();
    const asOfDate = this.clock.asOfDate();
    const rules: ApprovalRuleResult[] = [];

    // 1. Company and contact information
    const hasCompany = Boolean(input.vendor.companyName?.trim());
    const hasContactName = Boolean(input.vendor.contactName?.trim());
    const hasContactChannel = Boolean(
      input.vendor.contactEmail?.trim() || input.vendor.contactPhone?.trim(),
    );
    const contactPassed = hasCompany && hasContactName && hasContactChannel;
    rules.push({
      key: 'company_and_contact',
      label: 'Company and contact information',
      passed: contactPassed,
      detail: contactPassed
        ? `${input.vendor.companyName} — ${input.vendor.contactName}`
        : 'Requires company name, contact name, and email or phone.',
    });

    // 2. Service category
    const category = input.vendor.serviceCategory?.trim() ?? null;
    const categorySupported = this.policyReader.isCategorySupported(category);
    rules.push({
      key: 'service_category',
      label: 'Supported service category',
      passed: categorySupported,
      detail: categorySupported
        ? `Category "${category}" is active in NewCo policy.`
        : `Service category must be one of: ${policy.service_categories.join(', ')}.`,
    });

    // 3. Explicit Harbor Island service coverage
    const coversHarbor = coversTargetServiceArea(
      input.vendor.serviceAreas,
      policy.target_service_area,
    );
    rules.push({
      key: 'target_service_area',
      label: `Explicit ${policy.target_service_area} service coverage`,
      passed: coversHarbor,
      detail: coversHarbor
        ? `Explicitly covers ${policy.target_service_area} (${input.vendor.serviceAreas.join(', ')}).`
        : `Must explicitly list ${policy.target_service_area} in service areas.`,
    });

    // 4. Pricing basis stated (quote_required is acceptable)
    const pricingCheck = this.pricingValidator.validateAll(input.pricingItems);
    const hasPricing = input.pricingItems.length > 0 && pricingCheck.valid;
    rules.push({
      key: 'pricing_basis',
      label: 'Pricing basis stated (quote required acceptable)',
      passed: hasPricing,
      detail: hasPricing
        ? `${input.pricingItems.length} structured pricing item(s) preserving basis and qualifiers.`
        : input.pricingItems.length === 0
          ? 'At least one pricing item with an explicit basis is required.'
          : pricingCheck.errors.join(' '),
    });

    // 5. Insurance evidence reviewed and unexpired
    const insurance = input.credentials.find((c) => c.credentialType === 'insurance');
    rules.push(this.evaluateCredentialRule('insurance', insurance, asOfDate, true));

    // 6. License evidence reviewed and unexpired for HVAC (or any license-required category)
    const licenseRequired = this.policyReader.isLicenseRequired(category);
    const license = input.credentials.find((c) => c.credentialType === 'license');
    rules.push(this.evaluateCredentialRule('license', license, asOfDate, licenseRequired));

    const blockers = rules.filter((r) => !r.passed).map((r) => `${r.label}: ${r.detail}`);

    return {
      eligible: blockers.length === 0,
      asOfDate,
      rules,
      blockers,
    };
  }

  private evaluateCredentialRule(
    type: 'insurance' | 'license',
    record: CredentialRecord | undefined,
    asOfDate: string,
    required: boolean,
  ): ApprovalRuleResult {
    const key =
      type === 'insurance' ? 'insurance_verified_unexpired' : 'license_verified_unexpired';
    const label =
      type === 'insurance'
        ? 'Insurance evidence verified and unexpired'
        : 'License evidence verified and unexpired (required for HVAC)';

    if (!required) {
      return {
        key,
        label,
        passed: true,
        detail: 'Not required for this service category.',
      };
    }

    if (!record) {
      return {
        key,
        label,
        passed: false,
        detail: `Missing required ${type} evidence record.`,
      };
    }

    const expiry = evaluateCredentialExpiry(record.expiresOn, asOfDate, true);

    if (expiry.status === 'expired') {
      return {
        key,
        label,
        passed: false,
        detail: `${record.referenceId ?? type} is expired — ${expiry.detail}`,
      };
    }

    if (expiry.status === 'missing_expiry') {
      return {
        key,
        label,
        passed: false,
        detail: `${record.referenceId ?? type}: ${expiry.detail}`,
      };
    }

    if (record.verificationStatus !== 'verified') {
      return {
        key,
        label,
        passed: false,
        detail: `${record.referenceId ?? type} is "${record.verificationStatus}" (receipt of reference is not staff verification; staff must review and verify before approval).`,
      };
    }

    return {
      key,
      label,
      passed: true,
      detail: `${record.referenceId ?? type} verified by staff. ${expiry.detail}`,
    };
  }
}
