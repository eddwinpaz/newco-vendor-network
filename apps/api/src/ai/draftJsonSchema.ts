/**
 * JSON Schema passed to Gemini Interactions API `response_format` so the model's output
 * conforms cleanly to AiDraftProposalSchema before Zod validation.
 */
export const DRAFT_PROPOSAL_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    companyName: { type: ['string', 'null'] },
    contactName: { type: ['string', 'null'] },
    contactEmail: { type: ['string', 'null'] },
    contactPhone: { type: ['string', 'null'] },
    preferredLanguage: { type: ['string', 'null'] },
    serviceCategory: {
      type: ['string', 'null'],
      description: 'One of the supported categories (HVAC, Cleaning, Landscaping) or null.',
    },
    serviceAreas: {
      type: 'array',
      items: { type: 'string' },
      description: 'Explicitly covered service areas stated in the packet.',
    },
    availabilityRegular: { type: ['string', 'null'] },
    availabilityEmergency: { type: ['string', 'null'] },
    w9Received: { type: 'boolean' },
    agreementAccepted: { type: 'boolean' },
    pricingItems: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          serviceScope: { type: 'string' },
          pricingBasis: {
            type: 'string',
            enum: ['hourly', 'per_visit', 'starting_at', 'quote_required'],
          },
          amountMinCents: {
            type: ['integer', 'null'],
            minimum: 0,
            description:
              'Integer USD cents (e.g., $175 => 17500, $95 => 9500). MUST be null for quote_required.',
          },
          amountMaxCents: {
            type: ['integer', 'null'],
            minimum: 0,
            description:
              'Upper bound in integer USD cents for a stated price range (e.g., $290-$420 => 42000), or null if single price / quote_required.',
          },
          currency: { type: 'string', description: 'ISO currency code, e.g. USD.' },
          minimumTerms: { type: ['string', 'null'] },
          additionalFees: { type: ['string', 'null'] },
          qualifiers: { type: ['string', 'null'] },
          effectiveDate: {
            type: ['string', 'null'],
            description: 'ISO calendar date YYYY-MM-DD, or null if unstated.',
          },
          sourceQuote: {
            type: 'string',
            description: 'Exact verbatim quote from the vendor packet.',
          },
        },
        required: [
          'serviceScope',
          'pricingBasis',
          'amountMinCents',
          'amountMaxCents',
          'currency',
          'minimumTerms',
          'additionalFees',
          'qualifiers',
          'effectiveDate',
          'sourceQuote',
        ],
      },
    },
    credentials: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          credentialType: { type: 'string', enum: ['insurance', 'license'] },
          referenceId: { type: ['string', 'null'] },
          claimedInText: { type: ['string', 'null'] },
          expiresOn: {
            type: ['string', 'null'],
            description: 'ISO calendar date YYYY-MM-DD, or null if missing.',
          },
          evidenceSupplied: { type: 'boolean' },
          sourceQuote: {
            type: 'string',
            description: 'Exact verbatim quote from the vendor packet.',
          },
        },
        required: [
          'credentialType',
          'referenceId',
          'claimedInText',
          'expiresOn',
          'evidenceSupplied',
          'sourceQuote',
        ],
      },
    },
    citations: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          fieldPath: { type: 'string' },
          quote: { type: 'string' },
        },
        required: ['fieldPath', 'quote'],
      },
    },
    flags: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          code: { type: 'string' },
          severity: { type: 'string', enum: ['conflict', 'missing', 'warning'] },
          fieldPath: { type: 'string' },
          message: { type: 'string' },
          evidenceQuotes: { type: 'array', items: { type: 'string' } },
        },
        required: ['code', 'severity', 'fieldPath', 'message', 'evidenceQuotes'],
      },
    },
    summaryNote: { type: 'string' },
  },
  required: [
    'companyName',
    'contactName',
    'contactEmail',
    'contactPhone',
    'preferredLanguage',
    'serviceCategory',
    'serviceAreas',
    'availabilityRegular',
    'availabilityEmergency',
    'w9Received',
    'agreementAccepted',
    'pricingItems',
    'credentials',
    'citations',
    'flags',
    'summaryNote',
  ],
};
