# NewCo Vendor Network — Harbor Island Assessment Prototype

A focused full-stack prototype turning raw home-service vendor intake packets into evidence-linked, staff-verified records governed by `fixtures/demo_policy.json` (`as_of_date = 2026-12-08`).

**Workflow:** `Vendor intake → AI-prepared draft → staff review/correction → policy-gated approval → approved-vendor list`

---

## Quick Start (Setup, Seed, Run, Test & Eval)

```bash
# 1. Install dependencies (Node.js 22+ recommended)
npm install

# 2. Configure environment (defaults to keyless Simulated Fixture mode)
cp .env.example .env

# 3. Seed SQLite with Vendor A, Vendor B, Staff Reviewer, and policy categories
npm run seed

# 4. Run API (http://localhost:3001) + Web UI (http://localhost:5173)
npm run dev
```

### Verification Commands & Actual Observed Results

```bash
# Full monorepo TypeScript check & production build
npm run typecheck && npm run build
# Observed: exit 0 across @newco/shared, @newco/api, and @newco/web (Vite bundle built in ~1.5s)

# Focused unit & integration test suite (Vitest + Supertest + in-memory SQLite)
npm test
# Observed: Test Files 9 passed (9) | Tests 25 passed (25) in ~1.8s
#   - Critical Outcome 1 (RBAC own-vendor isolation & staff-only approval): PASS
#   - Critical Outcome 2 (Pricing basis/qualifiers survive extraction & SQLite persistence): PASS
#   - Critical Outcome 3 (Missing, unverified, or expired credentials block approval + post-approval demotion): PASS
#   - AI failure manual fallback & v1 -> v2 correction persistence: PASS

# Focused v1 vs v2 prompt improvement evaluation (fixture mode by default; pass -- --live for Gemini)
npm run eval
# Observed: v1 (baseline) 8/11 checks passed -> v2 (hardened) 11/11 checks passed (VN-003 fixed, zero regressions)

# Capture one genuine live Google Gemini model + narrow tool trace (requires GEMINI_API_KEY in .env)
npm run trace:live -- VN-003 v2
```

### Demo Credentials (Seeded Accounts)

| Role | Label | Email | Password | Permissions |
| --- | --- | --- | --- | --- |
| `vendor` | Vendor A · Tide HVAC Demo LLC (`vendor-001`) | `taylor@tide-hvac.example` | `vendor-a-demo` | Own record & intake only; cannot view Vendor B, verify, or approve (`403`) |
| `vendor` | Vendor B · Marsh Garden Demo (`vendor-002`) | `alex@marsh-garden.example` | `vendor-b-demo` | Own record & intake only; cannot view Vendor A, verify, or approve (`403`) |
| `staff` | Staff Reviewer · Harbor Island Ops | `reviewer@newco.example` | `staff-demo` | Full review queue, credential verification, corrections, `v1/v2` comparison, approval & directory |

`VN-003` (Island Clean Demo) is available as synthetic test/pasteable intake data on the Staff Intake Desk to demonstrate expired insurance blocking and `v1 → v2` learning.

---

## Model Configuration & Product AI Architecture

See `.env.example` for all variables. The product AI sits behind a SOLID `IExtractionProvider` port:

- **Live Model Mode (`AI_MODE=live` + `GEMINI_API_KEY`)**: Uses Google Gemini (`@google/genai` >= `3.8.0` Interactions API, default `GEMINI_MODEL=gemini-4-hydrogen`, stateless `store: false`). The model chooses when to invoke one narrow, strictly read-only tool — **`check_policy_and_credentials`** — which evaluates category rules, Harbor Island coverage, and inclusive expiry math deterministically against `as_of_date = 2026-12-08`.
- **Deterministic Fixture Mode (`AI_MODE=fixture`, default)**: Runs without API keys, invokes the exact same `check_policy_and_credentials` tool locally, and labels every UI badge, API payload, and trace as **`Simulated Fixture`**.
- **Untrusted Input & Failure Fallback**: Packet text is wrapped inside escaped `<untrusted_vendor_packet>` XML delimiters; AI output is Zod-validated and stripped of any status/verification claims (AI creates drafts only; receipt of a COI/license reference never verifies it). If the model fails (or "Simulate AI Provider Failure" is toggled on Intake), the raw packet persists verbatim and manual entry/review remains fully operational.

> **Genuine Model/Tool Trace Note**: Before recording Loom/submitting, set `GEMINI_API_KEY` in `.env` (gitignored) and run `npm run trace:live -- VN-003 v2` (or set `AI_MODE=live` in the UI) to record the genuine live Gemini + `check_policy_and_credentials` trace and screen capture.

### 1. System Architecture

```mermaid
flowchart TB
  subgraph Web["apps/web — React 19 + Vite + TypeScript + Tailwind v4"]
    UI_Auth["Demo Login & Session Shell\n(Vendor A, Vendor B, Staff)"]
    UI_Intake["Intake Desk\n(Raw Packet Paste, v1/v2, Failure Toggle)"]
    UI_Review["Staff Split Review Desk\n(Citations, Corrections, v1/v2 Diff, Policy Gate)"]
    UI_Dir["Approved Vendors Directory\n(Non-Comparable Pricing Basis Cards)"]
  end

  subgraph Shared["packages/shared — Zod Contracts & Domain Schemas"]
    Zod["Auth, Policy, Pricing, Credential,\nAiDraftProposal & Correction Schemas"]
  end

  subgraph Api["apps/api — Express 5 + TypeScript (SOLID Composition Root)"]
    HTTP["HTTP Routes & RBAC Middleware\n(Signed HttpOnly Cookie + Bearer Token)"]
    AppSvc["Application Services\n(Auth, VendorIntake, VendorReview, Correction)"]

    subgraph Domain["Pure Domain Core (Zero Framework/DB Coupling)"]
      Policy["ApprovalPolicyEngine\n(6 Rules from demo_policy.json)"]
      Expiry["evaluateCredentialExpiry\n(Inclusive vs PolicyAnchoredClock 2026-12-08)"]
      Pricing["PricingValidator\n(Preserves Basis, Ranges & Null Quotes)"]
      Guard["UntrustedInputGuard\n(XML Delimiters, Tag Escaping, Draft-Only Strip)"]
    end

    subgraph Agent["Product AI Layer (IExtractionProvider Port)"]
      Prompts["PromptRegistry\n(Versioned v1 Baseline / v2 Hardened)"]
      Live["GeminiExtractionProvider\n(@google/genai Interactions API, store: false)"]
      Fixture["FixtureExtractionProvider\n(Keyless Simulated Fixture Mode)"]
      Tool["Read-Only Narrow Tool\ncheck_policy_and_credentials"]
    end

    Repos["Parameterized SQLite Repositories\n(User, Vendor, AiRun, Correction, Policy)"]
  end

  DB[("SQLite (better-sqlite3)\nusers, service_categories, vendors,\nvendor_packets, vendor_pricing_items,\nvendor_credentials, ai_runs,\nreviewer_corrections")]

  Web -->|"REST JSON + Session Cookie"| HTTP
  Web -.-> Zod
  Api -.-> Zod
  HTTP --> AppSvc
  AppSvc --> Domain
  AppSvc --> Agent
  AppSvc --> Repos
  Prompts --> Live
  Prompts --> Fixture
  Live -->|"Model-chosen function_call"| Tool
  Fixture -->|"Deterministic tool call"| Tool
  Tool -->|"Read-only IPolicyReader + IClock"| Policy
  Tool --> Expiry
  Repos --> DB
```

### 2. Product AI Agent, Narrow Tool & Intake-to-Approval Workflow

```mermaid
sequenceDiagram
  autonumber
  actor User as Vendor / Staff
  participant API as VendorIntakeService (API)
  participant Guard as UntrustedInputGuard + PricingValidator
  participant Agent as IExtractionProvider (Gemini Live or Fixture)
  participant Tool as check_policy_and_credentials (Read-Only Tool)
  participant DB as SQLite (Atomic Tx)
  actor Staff as Authenticated Staff Reviewer

  User->>API: POST /api/vendors/intake (raw packet + prompt v1/v2)
  Note over API,DB: Own-vendor RBAC checked first - approved vendors blocked (403)
  API->>DB: Save immutable vendor_packets row (verbatim text + packet_id)

  API->>Guard: wrapUntrustedPacket() escapes XML tags & attributes
  Guard->>Agent: Extract draft with versioned Prompt (v1 or v2) + narrow tool schema

  alt Model succeeds (Live Gemini or clearly labeled Simulated Fixture)
    Agent->>Tool: function_call: check_policy_and_credentials(category, areas, expiry dates)
    Note over Tool: Strictly read-only (IPolicyReader + IClock 2026-12-08). Zero DB write or approval access.
    Tool-->>Agent: Policy findings (Harbor Island coverage, HVAC license rule, valid/expired days)
    Agent-->>Guard: Structured JSON draft (fields, verbatim citations[], conflict/missing flags[])
    Guard->>Guard: Zod parse, strip any status/verified claims, enforce null quote_required amounts
    Guard-->>API: Sanitized AiDraftProposal + ToolCallTrace[]
    API->>DB: Atomic Tx: save ai_runs trace + update draft (status: in_review, credentials: unverified)
    API-->>User: 201 Created (AI draft with provenance & citations)
  else Model fails, times out, or Simulate Failure toggled
    Agent-->>API: AiProviderError
    API->>DB: Save ai_runs (status: failed, error_message)
    API-->>User: 201 Created (aiFallback: true — raw packet preserved for manual entry)
  end

  Staff->>API: Inspect split desk, click citations, log corrections (POST /corrections)
  opt Versioned Learning Verification (VN-003)
    Staff->>API: POST /ai-rerun (compare Prompt v1 vs Prompt v2 on same packet)
  end
  Staff->>API: POST /credentials/:id/verify (explicit staff verification, receipt != verification)
  Staff->>API: POST /api/vendors/:id/approve
  Note over API: ApprovalPolicyEngine evaluates all 6 demo_policy.json rules as of 2026-12-08
  alt All 6 rules pass (e.g. VN-001, VN-002 after staff verification)
    API->>DB: Mark status = approved (approved_by, approved_at)
    API-->>Staff: 200 OK — Published to Approved Harbor Island Vendors Directory
  else Missing, unverified, or expired credential (e.g. VN-003 expired 2026-11-30)
    API-->>Staff: 422 APPROVAL_POLICY_BLOCKED (exact policy blockers list)
  end
```

---

## One Learning, Demonstrated (`VN-003` · Prompt `v1 → v2`)

- **Logged Reviewer Correction**: Staff submits `VN-003` (Island Clean Demo) under `v1` (controlled baseline), logs a persisted correction in SQLite (`reviewer_corrections`: original suggestion, corrected value, verbatim packet source quote, reason, actor, timestamp) because `v1` accepted `"We are fully insured"` without flagging expired `DEMO-COI-003` (`2026-11-30` vs `2026-12-08`) and dropped the `$420` upper estimate and `"final price only after walkthrough"` qualifier.
- **Versioned Improvement (`v2`)**: `PromptRegistry` versions `v2` to (1) require calling `check_policy_and_credentials` before finalizing flags, (2) cross-check self-attestations against dated evidence to emit `INSURANCE_CLAIM_CONFLICT`, and (3) preserve full price ranges and qualifiers verbatim without averaging or inventing amounts.
- **Before vs After (`npm run eval` & UI `Compare v1 vs v2`)**: On `VN-003`, `v1` scores `0/3` checks (missed tool call, missed conflict, dropped `$420`/walkthrough qualifier); `v2` scores `3/3` checks while maintaining `100%` on `VN-001`, `VN-002`, and prompt-injection resilience (`11/11` total).
- **Why it helped & what remains unproven**: Explicit contradiction rules + deterministic tool date math eliminated false trust in self-attestations on `VN-003`. What remains unproven is generalization across messy real-world documents (multi-page PDFs, scanned COIs, ambiguous multi-tier seasonal pricing, or non-English intake notes).

---

## Key Decisions, Assumptions & Scope Judgment

- **SOLID Layering & Category Extensibility**: Domain rules (`ApprovalPolicyEngine`, `evaluateCredentialExpiry`, `PricingValidator`, `UntrustedInputGuard`) are framework-free pure TypeScript. Supported service categories live in SQLite's `service_categories` table seeded from `demo_policy.json`; extending beyond `HVAC`, `Cleaning`, and `Landscaping` requires only inserting a row (`name`, `license_required`, `active`) without touching route or policy code.
- **Non-Comparable Pricing Integrity**: `vendor_pricing_items` stores `pricing_basis` (`hourly`, `per_visit`, `starting_at`, `quote_required`), nullable integer cents (`amount_min_cents`/`amount_max_cents` enforced `NULL` for `quote_required`), minimums, additional fees, and verbatim `source_quote` — rendering distinct basis chips rather than a misleading comparable dollar column.
- **Post-Approval Safety Invariant**: Any mutation or credential rejection that causes an already-approved vendor to violate `demo_policy.json` automatically demotes it back to `in_review` and removes it from the Approved Vendors directory; vendors cannot overwrite approved records via `PATCH` or `POST /intake`.
- **Feature Deliberately Left Out**: Automated credential expiration alerts / renewal outreach workflows. Explicitly excluded per assessment scope so engineering time went into airtight RBAC, pricing fidelity, provenance UX, and automated verification.
- **One Assumption to Validate with the Client**: Currently, if a previously approved vendor's credential becomes unverified or edited, the system immediately removes them from the Approved Directory (`in_review`) until re-approved. With NewCo ops, I would validate whether they want immediate dispatch removal or a staff-visible grace/expiring-soon warning state, and whether vendors can span multiple service categories (e.g., HVAC + Plumbing).
- **Assumptions**: `VN-003` represents an emailed vendor packet pasted by staff on Intake; `as_of_date = 2026-12-08` is injected via `PolicyAnchoredClock`; no real W-9/TIN/COI files are stored (synthetic flags/references only).
- **Actual Time**: ~1h 45m total (architecture/planning, SOLID full-stack implementation, dual supervisor code & browser audits, automated tests/evals, README, and English walkthrough video — well within the 6h cap).
- **Known Gaps & Unfinished Items**: (1) Live Gemini trace requires supplying `GEMINI_API_KEY` locally via `npm run trace:live`; (2) UI uses single-category selection per vendor; (3) `VendorReviewDesk.tsx` could be further split into sub-components as review fields grow.
- **Next Three Priorities**: (1) Capture and version a real multi-packet regression benchmark once anonymized historical Harbor Island packets exist; (2) add optimistic concurrency/versioning and audit logs on vendor field edits for multi-staff teams; (3) add structured COI/license document attachment storage (S3/R2 signed URLs) behind virus scanning and retention rules.

---

## Coding-Agent Workflow (Separate from the Product AI Agent)

*The notes below describe how coding agents assisted during development — completely separate from the product's in-app Gemini intake drafting agent.*

1. **Planning & Design**: Used a planning interview to align on monorepo boundaries, `@google/genai` Interactions API tool calling, SQLite schema, and UI provenance cues. *Result:* Approved `implementation_plan.md` before coding. *My decision:* Anchored evaluation dates to an injectable `IClock` (`2026-12-08`) and placed the repo cleanly in `newco-vendor-network/` to keep assessment PDFs untouched.
2. **Implementation**: Delegated boilerplate scaffolding across `packages/shared`, `apps/api`, and `apps/web` (SOLID repos, Express routes, React split desk). *Result:* Full end-to-end prototype compiling cleanly on first build. *My verification:* Reviewed `@google/genai` v3.8.0 docs directly to confirm current Interactions API (`ai.interactions.create`, `store: false`, `response_format`) and rejected deprecated SDK patterns.
3. **Testing**: Generated unit tests (`expiryEvaluator`, `pricingValidator`, `approvalPolicyEngine`, `untrustedInputGuard`, `sessionTokenService`), the 3 critical API integration suites, and the focused `v1 → v2` eval CLI. *Result:* 25/25 Vitest assertions and 11/11 `v2` eval checks passing. *My verification:* Ran all suites locally against real SQLite `:memory:` and verified failure modes (401/403/422/503 fallback).
4. **Review**: Ran two independent supervisor passes — a read-only code/security/SOLID auditor and a live browser E2E/UX verifier. *Result:* Caught concrete defects (post-approval demotion gap, vendor `/intake` bypass on approved records, `.env` path depth bug in scripts, decimal dollar input reset, bottom-right toast occlusion). *My decision:* Fixed every critical and medium defect immediately and added regression tests.
5. **Handoff**: Drafted this README and verified exact command outputs against a fresh seed/build/test cycle. *My decision:* Trimmed prose strictly to the ~2-page assessment target and omitted any separate AI diary.

### Relevant Edit-and-Check Trace (Supervisor Review → Fix → Re-Verify)

1. **Audit Finding**: Code supervisor flagged that rejecting a verified credential on an already-`approved` vendor left `status = 'approved'` in SQLite and kept serving the vendor in `GET /api/vendors/approved`, and that `POST /api/vendors/intake` did not block approved vendors from mutating their own record.
2. **Edit**: Added `enforceApprovedInvariant()` in `apps/api/src/application/vendorReviewService.ts`, cleared `approved_by_user_id`/`approved_at` when demoting in `sqliteVendorRepository.ts`, blocked approved vendor `/intake` (`403`) in `vendorIntakeService.ts`, and added HTTP integration assertions in `apps/api/tests/integration/approval-policy-gate.test.ts`.
3. **Check**: Re-ran `npm test` → `Test Files 9 passed (9) | Tests 25 passed (25)` (including `approval-policy-gate.test.ts` confirming `403` on approved-vendor intake and automatic demotion + removal from `/api/vendors/approved` on COI rejection).

### Agent Suggestion Changed or Rejected

- **Rejected / Scoped Down**: Rather than adopting an ORM layer (Drizzle/Prisma) or an expansive multi-metric LLM evaluation harness with synthetic extra datasets, I kept **plain parameterized SQLite repositories** (zero codegen, immediate transparency for the 30-minute live follow-up) and constrained `npm run eval` to a **focused 4-case `v1 → v2` check** over the three supplied fixtures plus one prompt-injection probe, staying faithful to the PDF's scope discipline.
