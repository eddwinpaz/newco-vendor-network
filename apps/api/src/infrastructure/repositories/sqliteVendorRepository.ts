import crypto from 'node:crypto';
import type Database from 'better-sqlite3';
import type {
  CredentialRecord,
  CredentialType,
  DraftCredentialProposal,
  PricingBasis,
  PricingItem,
  PricingItemInput,
  VendorPacketRecord,
  VendorStatus,
  VendorSummary,
  VerificationStatus,
} from '@newco/shared';
import { NotFoundError } from '../../domain/errors.js';
import type { IVendorRepository, UpsertVendorFields } from '../../domain/ports.js';

interface VendorRow {
  id: string;
  owner_user_id: string | null;
  company_name: string | null;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  preferred_language: string | null;
  service_category: string | null;
  service_areas_json: string;
  covers_target_area: number;
  availability_regular: string | null;
  availability_emergency: string | null;
  w9_received: number;
  agreement_accepted: number;
  status: VendorStatus;
  approved_by_user_id: string | null;
  approved_by_name: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
  latest_packet_id: string | null;
  latest_draft_json: string | null;
}

interface PacketRow {
  id: string;
  vendor_id: string;
  packet_id: string;
  source_type: string;
  raw_text: string;
  submitted_by_user_id: string;
  created_at: string;
}

interface PricingRow {
  id: string;
  vendor_id: string;
  service_scope: string;
  pricing_basis: PricingBasis;
  amount_min_cents: number | null;
  amount_max_cents: number | null;
  currency: string;
  minimum_terms: string | null;
  additional_fees: string | null;
  qualifiers: string | null;
  effective_date: string | null;
  source_quote: string;
  sort_order: number;
}

interface CredentialRow {
  id: string;
  vendor_id: string;
  credential_type: CredentialType;
  reference_id: string | null;
  claimed_in_text: string | null;
  expires_on: string | null;
  evidence_supplied: number;
  verification_status: VerificationStatus;
  verified_by_user_id: string | null;
  verified_by_name: string | null;
  verified_at: string | null;
  verification_note: string | null;
  source_quote: string;
}

const VENDOR_SUMMARY_SELECT = `
  SELECT
    v.*,
    u.name AS approved_by_name,
    (SELECT p.packet_id FROM vendor_packets p WHERE p.vendor_id = v.id ORDER BY p.created_at DESC LIMIT 1) AS latest_packet_id,
    (SELECT a.proposed_draft_json FROM ai_runs a WHERE a.vendor_id = v.id AND a.status = 'succeeded' ORDER BY a.created_at DESC LIMIT 1) AS latest_draft_json
  FROM vendors v
  LEFT JOIN users u ON u.id = v.approved_by_user_id
`;

export class SqliteVendorRepository implements IVendorRepository {
  constructor(private readonly db: Database.Database) {}

  runInTransaction<T>(fn: () => T): T {
    const tx = this.db.transaction(fn);
    return tx();
  }

  findSummaryById(id: string): VendorSummary | null {
    const row = this.db
      .prepare(`${VENDOR_SUMMARY_SELECT} WHERE v.id = ?`)
      .get(id) as VendorRow | undefined;
    return row ? this.mapVendorRow(row) : null;
  }

  listAllSummaries(): VendorSummary[] {
    const rows = this.db
      .prepare(`${VENDOR_SUMMARY_SELECT} ORDER BY v.updated_at DESC, v.id ASC`)
      .all() as VendorRow[];
    return rows.map((row) => this.mapVendorRow(row));
  }

  listByOwnerUserId(ownerUserId: string, boundVendorId?: string | null): VendorSummary[] {
    if (boundVendorId) {
      const rows = this.db
        .prepare(
          `${VENDOR_SUMMARY_SELECT} WHERE v.owner_user_id = ? OR v.id = ? ORDER BY v.updated_at DESC`,
        )
        .all(ownerUserId, boundVendorId) as VendorRow[];
      return rows.map((row) => this.mapVendorRow(row));
    }
    const rows = this.db
      .prepare(
        `${VENDOR_SUMMARY_SELECT} WHERE v.owner_user_id = ? ORDER BY v.updated_at DESC`,
      )
      .all(ownerUserId) as VendorRow[];
    return rows.map((row) => this.mapVendorRow(row));
  }

  listApprovedSummaries(): VendorSummary[] {
    const rows = this.db
      .prepare(
        `${VENDOR_SUMMARY_SELECT} WHERE v.status = 'approved' ORDER BY v.approved_at DESC, v.company_name ASC`,
      )
      .all() as VendorRow[];
    return rows.map((row) => this.mapVendorRow(row));
  }

  createVendor(input: {
    id: string;
    ownerUserId: string | null;
    nowIso: string;
    fields?: UpsertVendorFields;
  }): VendorSummary {
    const f = input.fields ?? {};
    this.db
      .prepare(
        `INSERT INTO vendors (
          id, owner_user_id, company_name, contact_name, contact_email, contact_phone,
          preferred_language, service_category, service_areas_json, covers_target_area,
          availability_regular, availability_emergency, w9_received, agreement_accepted,
          status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.id,
        input.ownerUserId,
        f.companyName ?? null,
        f.contactName ?? null,
        f.contactEmail ?? null,
        f.contactPhone ?? null,
        f.preferredLanguage ?? null,
        f.serviceCategory ?? null,
        JSON.stringify(f.serviceAreas ?? []),
        f.coversTargetArea ? 1 : 0,
        f.availabilityRegular ?? null,
        f.availabilityEmergency ?? null,
        f.w9Received ? 1 : 0,
        f.agreementAccepted ? 1 : 0,
        f.status ?? 'draft',
        input.nowIso,
        input.nowIso,
      );

    const created = this.findSummaryById(input.id);
    if (!created) throw new Error(`Failed to load created vendor ${input.id}`);
    return created;
  }

  updateVendorFields(
    id: string,
    fields: UpsertVendorFields,
    nowIso: string,
  ): VendorSummary {
    const existing = this.findSummaryById(id);
    if (!existing) throw new NotFoundError(`Vendor "${id}" not found`);

    const nextStatus = fields.status ?? existing.status;
    const clearApproval = nextStatus !== 'approved';

    this.db
      .prepare(
        `UPDATE vendors SET
          company_name = ?,
          contact_name = ?,
          contact_email = ?,
          contact_phone = ?,
          preferred_language = ?,
          service_category = ?,
          service_areas_json = ?,
          covers_target_area = ?,
          availability_regular = ?,
          availability_emergency = ?,
          w9_received = ?,
          agreement_accepted = ?,
          status = ?,
          approved_by_user_id = ?,
          approved_at = ?,
          updated_at = ?
        WHERE id = ?`,
      )
      .run(
        fields.companyName !== undefined ? fields.companyName : existing.companyName,
        fields.contactName !== undefined ? fields.contactName : existing.contactName,
        fields.contactEmail !== undefined ? fields.contactEmail : existing.contactEmail,
        fields.contactPhone !== undefined ? fields.contactPhone : existing.contactPhone,
        fields.preferredLanguage !== undefined
          ? fields.preferredLanguage
          : existing.preferredLanguage,
        fields.serviceCategory !== undefined
          ? fields.serviceCategory
          : existing.serviceCategory,
        JSON.stringify(
          fields.serviceAreas !== undefined ? fields.serviceAreas : existing.serviceAreas,
        ),
        (fields.coversTargetArea !== undefined
          ? fields.coversTargetArea
          : existing.coversTargetArea)
          ? 1
          : 0,
        fields.availabilityRegular !== undefined
          ? fields.availabilityRegular
          : existing.availabilityRegular,
        fields.availabilityEmergency !== undefined
          ? fields.availabilityEmergency
          : existing.availabilityEmergency,
        (fields.w9Received !== undefined ? fields.w9Received : existing.w9Received) ? 1 : 0,
        (fields.agreementAccepted !== undefined
          ? fields.agreementAccepted
          : existing.agreementAccepted)
          ? 1
          : 0,
        nextStatus,
        clearApproval ? null : existing.approvedByUserId,
        clearApproval ? null : existing.approvedAt,
        nowIso,
        id,
      );

    return this.findSummaryById(id)!;
  }

  markApproved(id: string, staffUserId: string, nowIso: string): VendorSummary {
    const existing = this.findSummaryById(id);
    if (!existing) throw new NotFoundError(`Vendor "${id}" not found`);

    this.db
      .prepare(
        `UPDATE vendors
         SET status = 'approved', approved_by_user_id = ?, approved_at = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(staffUserId, nowIso, nowIso, id);

    return this.findSummaryById(id)!;
  }

  markRejected(id: string, nowIso: string): VendorSummary {
    const existing = this.findSummaryById(id);
    if (!existing) throw new NotFoundError(`Vendor "${id}" not found`);

    this.db
      .prepare(
        `UPDATE vendors
         SET status = 'rejected', approved_by_user_id = NULL, approved_at = NULL, updated_at = ?
         WHERE id = ?`,
      )
      .run(nowIso, id);

    return this.findSummaryById(id)!;
  }

  addPacket(input: {
    id: string;
    vendorId: string;
    packetId: string;
    sourceType: string;
    rawText: string;
    submittedByUserId: string;
    createdAt: string;
  }): VendorPacketRecord {
    this.db
      .prepare(
        `INSERT INTO vendor_packets (id, vendor_id, packet_id, source_type, raw_text, submitted_by_user_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.id,
        input.vendorId,
        input.packetId,
        input.sourceType,
        input.rawText,
        input.submittedByUserId,
        input.createdAt,
      );

    return {
      id: input.id,
      vendorId: input.vendorId,
      packetId: input.packetId,
      sourceType: input.sourceType,
      rawText: input.rawText,
      submittedByUserId: input.submittedByUserId,
      createdAt: input.createdAt,
    };
  }

  listPackets(vendorId: string): VendorPacketRecord[] {
    const rows = this.db
      .prepare(
        'SELECT * FROM vendor_packets WHERE vendor_id = ? ORDER BY created_at DESC',
      )
      .all(vendorId) as PacketRow[];
    return rows.map((row) => ({
      id: row.id,
      vendorId: row.vendor_id,
      packetId: row.packet_id,
      sourceType: row.source_type,
      rawText: row.raw_text,
      submittedByUserId: row.submitted_by_user_id,
      createdAt: row.created_at,
    }));
  }

  findPacketById(packetDbId: string): VendorPacketRecord | null {
    const row = this.db
      .prepare('SELECT * FROM vendor_packets WHERE id = ?')
      .get(packetDbId) as PacketRow | undefined;
    if (!row) return null;
    return {
      id: row.id,
      vendorId: row.vendor_id,
      packetId: row.packet_id,
      sourceType: row.source_type,
      rawText: row.raw_text,
      submittedByUserId: row.submitted_by_user_id,
      createdAt: row.created_at,
    };
  }

  replacePricingItems(vendorId: string, items: PricingItemInput[]): PricingItem[] {
    const tx = this.db.transaction((list: PricingItemInput[]) => {
      this.db.prepare('DELETE FROM vendor_pricing_items WHERE vendor_id = ?').run(vendorId);
      const insert = this.db.prepare(
        `INSERT INTO vendor_pricing_items (
          id, vendor_id, service_scope, pricing_basis, amount_min_cents, amount_max_cents,
          currency, minimum_terms, additional_fees, qualifiers, effective_date, source_quote, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      list.forEach((item, index) => {
        // Always mint server-side UUIDs to prevent cross-vendor PK collision probes.
        insert.run(
          `price-${crypto.randomUUID()}`,
          vendorId,
          item.serviceScope,
          item.pricingBasis,
          item.amountMinCents ?? null,
          item.amountMaxCents ?? null,
          item.currency || 'USD',
          item.minimumTerms ?? null,
          item.additionalFees ?? null,
          item.qualifiers ?? null,
          item.effectiveDate ?? null,
          item.sourceQuote ?? '',
          index,
        );
      });
    });

    tx(items);
    return this.listPricingItems(vendorId);
  }

  listPricingItems(vendorId: string): PricingItem[] {
    const rows = this.db
      .prepare(
        'SELECT * FROM vendor_pricing_items WHERE vendor_id = ? ORDER BY sort_order ASC',
      )
      .all(vendorId) as PricingRow[];
    return rows.map((row) => ({
      id: row.id,
      vendorId: row.vendor_id,
      serviceScope: row.service_scope,
      pricingBasis: row.pricing_basis,
      amountMinCents: row.amount_min_cents,
      amountMaxCents: row.amount_max_cents,
      currency: row.currency,
      minimumTerms: row.minimum_terms,
      additionalFees: row.additional_fees,
      qualifiers: row.qualifiers,
      effectiveDate: row.effective_date,
      sourceQuote: row.source_quote,
      sortOrder: row.sort_order,
    }));
  }

  replaceDraftCredentials(
    vendorId: string,
    credentials: DraftCredentialProposal[],
  ): CredentialRecord[] {
    // Deduplicate by credentialType (DB enforces UNIQUE(vendor_id, credential_type)).
    const deduped = Array.from(
      new Map(credentials.map((c) => [c.credentialType, c])).values(),
    );
    // Preserve staff verification ONLY if all substantive credential facts are unchanged.
    const existing = this.listCredentials(vendorId);
    const tx = this.db.transaction((list: DraftCredentialProposal[]) => {
      this.db.prepare('DELETE FROM vendor_credentials WHERE vendor_id = ?').run(vendorId);
      const insert = this.db.prepare(
        `INSERT INTO vendor_credentials (
          id, vendor_id, credential_type, reference_id, claimed_in_text, expires_on,
          evidence_supplied, verification_status, verified_by_user_id, verified_at,
          verification_note, source_quote
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );

      for (const cred of list) {
        const match = existing.find(
          (e) =>
            e.credentialType === cred.credentialType &&
            e.referenceId === (cred.referenceId ?? null) &&
            e.expiresOn === (cred.expiresOn ?? null) &&
            e.evidenceSupplied === Boolean(cred.evidenceSupplied) &&
            e.claimedInText === (cred.claimedInText ?? null),
        );
        insert.run(
          match?.id ?? `cred-${crypto.randomUUID()}`,
          vendorId,
          cred.credentialType,
          cred.referenceId ?? null,
          cred.claimedInText ?? null,
          cred.expiresOn ?? null,
          cred.evidenceSupplied ? 1 : 0,
          match ? match.verificationStatus : 'unverified',
          match ? match.verifiedByUserId : null,
          match ? match.verifiedAt : null,
          match ? match.verificationNote : null,
          cred.sourceQuote ?? '',
        );
      }
    });

    tx(deduped);
    return this.listCredentials(vendorId);
  }

  listCredentials(vendorId: string): CredentialRecord[] {
    const rows = this.db
      .prepare(
        `SELECT c.*, u.name AS verified_by_name
         FROM vendor_credentials c
         LEFT JOIN users u ON u.id = c.verified_by_user_id
         WHERE c.vendor_id = ?
         ORDER BY c.credential_type ASC`,
      )
      .all(vendorId) as CredentialRow[];
    return rows.map((row) => this.mapCredentialRow(row));
  }

  findCredentialById(credentialId: string): CredentialRecord | null {
    const row = this.db
      .prepare(
        `SELECT c.*, u.name AS verified_by_name
         FROM vendor_credentials c
         LEFT JOIN users u ON u.id = c.verified_by_user_id
         WHERE c.id = ?`,
      )
      .get(credentialId) as CredentialRow | undefined;
    return row ? this.mapCredentialRow(row) : null;
  }

  updateCredentialVerification(input: {
    credentialId: string;
    verificationStatus: VerificationStatus;
    verifiedByUserId: string | null;
    verifiedAt: string | null;
    verificationNote: string | null;
  }): CredentialRecord {
    const existing = this.findCredentialById(input.credentialId);
    if (!existing) throw new NotFoundError(`Credential "${input.credentialId}" not found`);

    this.db
      .prepare(
        `UPDATE vendor_credentials
         SET verification_status = ?, verified_by_user_id = ?, verified_at = ?, verification_note = ?
         WHERE id = ?`,
      )
      .run(
        input.verificationStatus,
        input.verifiedByUserId,
        input.verifiedAt,
        input.verificationNote,
        input.credentialId,
      );

    return this.findCredentialById(input.credentialId)!;
  }

  private mapVendorRow(row: VendorRow): VendorSummary {
    let flagCount = 0;
    let conflictCount = 0;
    if (row.latest_draft_json) {
      try {
        const draft = JSON.parse(row.latest_draft_json) as {
          flags?: Array<{ severity?: string }>;
        };
        flagCount = draft.flags?.length ?? 0;
        conflictCount =
          draft.flags?.filter((f) => f.severity === 'conflict').length ?? 0;
      } catch {
        // Ignore malformed legacy JSON
      }
    }

    return {
      id: row.id,
      ownerUserId: row.owner_user_id,
      companyName: row.company_name,
      contactName: row.contact_name,
      contactEmail: row.contact_email,
      contactPhone: row.contact_phone,
      preferredLanguage: row.preferred_language,
      serviceCategory: row.service_category,
      serviceAreas: JSON.parse(row.service_areas_json || '[]') as string[],
      coversTargetArea: row.covers_target_area === 1,
      availabilityRegular: row.availability_regular,
      availabilityEmergency: row.availability_emergency,
      w9Received: row.w9_received === 1,
      agreementAccepted: row.agreement_accepted === 1,
      status: row.status,
      approvedByUserId: row.approved_by_user_id,
      approvedByName: row.approved_by_name ?? null,
      approvedAt: row.approved_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      latestPacketId: row.latest_packet_id ?? null,
      flagCount,
      conflictCount,
    };
  }

  private mapCredentialRow(row: CredentialRow): CredentialRecord {
    return {
      id: row.id,
      vendorId: row.vendor_id,
      credentialType: row.credential_type,
      referenceId: row.reference_id,
      claimedInText: row.claimed_in_text,
      expiresOn: row.expires_on,
      evidenceSupplied: row.evidence_supplied === 1,
      verificationStatus: row.verification_status,
      verifiedByUserId: row.verified_by_user_id,
      verifiedByName: row.verified_by_name ?? null,
      verifiedAt: row.verified_at,
      verificationNote: row.verification_note,
      sourceQuote: row.source_quote,
    };
  }
}
