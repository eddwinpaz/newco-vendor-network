import { z } from 'zod';

export const DemoPolicySchema = z.object({
  assessment_only: z.boolean(),
  as_of_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  currency: z.string(),
  target_service_area: z.string(),
  service_categories: z.array(z.string()).min(1),
  license_required_categories: z.array(z.string()),
  approval_requirements: z.array(z.string()),
  expiry_rule: z.string(),
  authority: z.string(),
  pricing_rule: z.string(),
  learning_rule: z.string(),
  scope_note: z.string(),
  classification: z.string(),
  assessment_scope: z.string(),
});
export type DemoPolicy = z.infer<typeof DemoPolicySchema>;

export const ServiceCategoryConfigSchema = z.object({
  name: z.string(),
  licenseRequired: z.boolean(),
  active: z.boolean(),
});
export type ServiceCategoryConfig = z.infer<typeof ServiceCategoryConfigSchema>;

export const CredentialDateStatusSchema = z.enum([
  'valid',
  'expired',
  'missing_expiry',
  'not_provided',
]);
export type CredentialDateStatus = z.infer<typeof CredentialDateStatusSchema>;

export const PolicyCheckToolInputSchema = z.object({
  service_category: z.string().nullable(),
  service_areas: z.array(z.string()).default([]),
  insurance_expiry_date: z.string().nullable(),
  license_expiry_date: z.string().nullable(),
});
export type PolicyCheckToolInput = z.infer<typeof PolicyCheckToolInputSchema>;

export const PolicyCheckToolOutputSchema = z.object({
  as_of_date: z.string(),
  target_service_area: z.string(),
  supported_category: z.boolean(),
  supported_categories: z.array(z.string()),
  covers_target_service_area: z.boolean(),
  license_required: z.boolean(),
  insurance_date_status: CredentialDateStatusSchema,
  insurance_days_until_expiry: z.number().int().nullable(),
  license_date_status: CredentialDateStatusSchema,
  license_days_until_expiry: z.number().int().nullable(),
  policy_blockers: z.array(z.string()),
});
export type PolicyCheckToolOutput = z.infer<typeof PolicyCheckToolOutputSchema>;

export const ApprovalRuleResultSchema = z.object({
  key: z.enum([
    'company_and_contact',
    'service_category',
    'target_service_area',
    'pricing_basis',
    'insurance_verified_unexpired',
    'license_verified_unexpired',
  ]),
  label: z.string(),
  passed: z.boolean(),
  detail: z.string(),
});
export type ApprovalRuleResult = z.infer<typeof ApprovalRuleResultSchema>;

export const ApprovalGateResultSchema = z.object({
  eligible: z.boolean(),
  asOfDate: z.string(),
  rules: z.array(ApprovalRuleResultSchema),
  blockers: z.array(z.string()),
});
export type ApprovalGateResult = z.infer<typeof ApprovalGateResultSchema>;
