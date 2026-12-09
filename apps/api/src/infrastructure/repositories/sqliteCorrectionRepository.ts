import type Database from 'better-sqlite3';
import type { ReviewerCorrection } from '@newco/shared';
import type { ICorrectionRepository } from '../../domain/ports.js';

interface CorrectionRow {
  id: string;
  vendor_id: string;
  ai_run_id: string | null;
  field_path: string;
  original_suggestion_json: string;
  corrected_value_json: string;
  source_quote: string;
  reason: string;
  actor_user_id: string;
  actor_name: string;
  created_at: string;
}

export class SqliteCorrectionRepository implements ICorrectionRepository {
  constructor(private readonly db: Database.Database) {}

  saveCorrection(correction: ReviewerCorrection): ReviewerCorrection {
    this.db
      .prepare(
        `INSERT INTO reviewer_corrections (
          id, vendor_id, ai_run_id, field_path, original_suggestion_json,
          corrected_value_json, source_quote, reason, actor_user_id, actor_name, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        correction.id,
        correction.vendorId,
        correction.aiRunId,
        correction.fieldPath,
        JSON.stringify(correction.originalSuggestion),
        JSON.stringify(correction.correctedValue),
        correction.sourceQuote,
        correction.reason,
        correction.actorUserId,
        correction.actorName,
        correction.createdAt,
      );
    return correction;
  }

  listByVendorId(vendorId: string): ReviewerCorrection[] {
    const rows = this.db
      .prepare(
        'SELECT * FROM reviewer_corrections WHERE vendor_id = ? ORDER BY created_at DESC',
      )
      .all(vendorId) as CorrectionRow[];
    return rows.map((row) => ({
      id: row.id,
      vendorId: row.vendor_id,
      aiRunId: row.ai_run_id,
      fieldPath: row.field_path,
      originalSuggestion: JSON.parse(row.original_suggestion_json),
      correctedValue: JSON.parse(row.corrected_value_json),
      sourceQuote: row.source_quote,
      reason: row.reason,
      actorUserId: row.actor_user_id,
      actorName: row.actor_name,
      createdAt: row.created_at,
    }));
  }
}
