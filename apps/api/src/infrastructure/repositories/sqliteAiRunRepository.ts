import type Database from 'better-sqlite3';
import type {
  AiDraftProposal,
  AiRunRecord,
  ExecutionMode,
  PromptVersion,
  ToolCallTrace,
} from '@newco/shared';
import type { IAiRunRepository } from '../../domain/ports.js';

interface AiRunRow {
  id: string;
  vendor_id: string;
  packet_db_id: string;
  execution_mode: ExecutionMode;
  model_name: string;
  prompt_version: PromptVersion;
  status: 'succeeded' | 'failed';
  error_message: string | null;
  tool_calls_json: string;
  proposed_draft_json: string | null;
  duration_ms: number;
  created_by_user_id: string;
  created_at: string;
}

export class SqliteAiRunRepository implements IAiRunRepository {
  constructor(private readonly db: Database.Database) {}

  saveRun(run: AiRunRecord): AiRunRecord {
    this.db
      .prepare(
        `INSERT INTO ai_runs (
          id, vendor_id, packet_db_id, execution_mode, model_name, prompt_version,
          status, error_message, tool_calls_json, proposed_draft_json, duration_ms,
          created_by_user_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        run.id,
        run.vendorId,
        run.packetDbId,
        run.executionMode,
        run.modelName,
        run.promptVersion,
        run.status,
        run.errorMessage,
        JSON.stringify(run.toolCalls),
        run.proposedDraft ? JSON.stringify(run.proposedDraft) : null,
        run.durationMs,
        run.createdByUserId,
        run.createdAt,
      );
    return run;
  }

  listByVendorId(vendorId: string): AiRunRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM ai_runs WHERE vendor_id = ? ORDER BY created_at DESC')
      .all(vendorId) as AiRunRow[];
    return rows.map((row) => this.mapRow(row));
  }

  findById(runId: string): AiRunRecord | null {
    const row = this.db
      .prepare('SELECT * FROM ai_runs WHERE id = ?')
      .get(runId) as AiRunRow | undefined;
    return row ? this.mapRow(row) : null;
  }

  private mapRow(row: AiRunRow): AiRunRecord {
    return {
      id: row.id,
      vendorId: row.vendor_id,
      packetDbId: row.packet_db_id,
      executionMode: row.execution_mode,
      modelName: row.model_name,
      promptVersion: row.prompt_version,
      status: row.status,
      errorMessage: row.error_message,
      toolCalls: JSON.parse(row.tool_calls_json || '[]') as ToolCallTrace[],
      proposedDraft: row.proposed_draft_json
        ? (JSON.parse(row.proposed_draft_json) as AiDraftProposal)
        : null,
      durationMs: row.duration_ms,
      createdByUserId: row.created_by_user_id,
      createdAt: row.created_at,
    };
  }
}
