PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS service_categories (
  name TEXT PRIMARY KEY,
  license_required INTEGER NOT NULL DEFAULT 0 CHECK (license_required IN (0, 1)),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('vendor', 'staff')),
  vendor_id TEXT,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vendors (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  company_name TEXT,
  contact_name TEXT,
  contact_email TEXT,
  contact_phone TEXT,
  preferred_language TEXT,
  service_category TEXT,
  service_areas_json TEXT NOT NULL DEFAULT '[]',
  covers_target_area INTEGER NOT NULL DEFAULT 0 CHECK (covers_target_area IN (0, 1)),
  availability_regular TEXT,
  availability_emergency TEXT,
  w9_received INTEGER NOT NULL DEFAULT 0 CHECK (w9_received IN (0, 1)),
  agreement_accepted INTEGER NOT NULL DEFAULT 0 CHECK (agreement_accepted IN (0, 1)),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'in_review', 'approved', 'rejected')),
  approved_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  approved_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vendor_packets (
  id TEXT PRIMARY KEY,
  vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  packet_id TEXT NOT NULL,
  source_type TEXT NOT NULL,
  raw_text TEXT NOT NULL,
  submitted_by_user_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vendor_pricing_items (
  id TEXT PRIMARY KEY,
  vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  service_scope TEXT NOT NULL,
  pricing_basis TEXT NOT NULL CHECK (pricing_basis IN ('hourly', 'per_visit', 'starting_at', 'quote_required')),
  amount_min_cents INTEGER,
  amount_max_cents INTEGER,
  currency TEXT NOT NULL DEFAULT 'USD',
  minimum_terms TEXT,
  additional_fees TEXT,
  qualifiers TEXT,
  effective_date TEXT,
  source_quote TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS vendor_credentials (
  id TEXT PRIMARY KEY,
  vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  credential_type TEXT NOT NULL CHECK (credential_type IN ('insurance', 'license')),
  reference_id TEXT,
  claimed_in_text TEXT,
  expires_on TEXT,
  evidence_supplied INTEGER NOT NULL DEFAULT 0 CHECK (evidence_supplied IN (0, 1)),
  verification_status TEXT NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('unverified', 'verified', 'rejected')),
  verified_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  verified_at TEXT,
  verification_note TEXT,
  source_quote TEXT NOT NULL DEFAULT '',
  UNIQUE(vendor_id, credential_type)
);

CREATE TABLE IF NOT EXISTS ai_runs (
  id TEXT PRIMARY KEY,
  vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  packet_db_id TEXT NOT NULL REFERENCES vendor_packets(id) ON DELETE CASCADE,
  execution_mode TEXT NOT NULL CHECK (execution_mode IN ('live_model', 'simulated_fixture')),
  model_name TEXT NOT NULL,
  prompt_version TEXT NOT NULL CHECK (prompt_version IN ('v1', 'v2')),
  status TEXT NOT NULL CHECK (status IN ('succeeded', 'failed')),
  error_message TEXT,
  tool_calls_json TEXT NOT NULL DEFAULT '[]',
  proposed_draft_json TEXT,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  created_by_user_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reviewer_corrections (
  id TEXT PRIMARY KEY,
  vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  ai_run_id TEXT REFERENCES ai_runs(id) ON DELETE SET NULL,
  field_path TEXT NOT NULL,
  original_suggestion_json TEXT NOT NULL,
  corrected_value_json TEXT NOT NULL,
  source_quote TEXT NOT NULL,
  reason TEXT NOT NULL,
  actor_user_id TEXT NOT NULL REFERENCES users(id),
  actor_name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_vendors_owner ON vendors(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_vendors_status ON vendors(status);
CREATE INDEX IF NOT EXISTS idx_packets_vendor ON vendor_packets(vendor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pricing_vendor ON vendor_pricing_items(vendor_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_credentials_vendor ON vendor_credentials(vendor_id);
CREATE INDEX IF NOT EXISTS idx_ai_runs_vendor ON ai_runs(vendor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_corrections_vendor ON reviewer_corrections(vendor_id, created_at DESC);
