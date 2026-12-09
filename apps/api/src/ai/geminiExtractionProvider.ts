import { GoogleGenAI, type Interactions } from '@google/genai';
import type { ToolCallTrace } from '@newco/shared';
import { AiProviderError } from '../domain/errors.js';
import type {
  ExtractionProviderResult,
  ExtractionRequest,
  IExtractionProvider,
} from '../domain/ports.js';
import {
  sanitizeAiDraftProposal,
  wrapUntrustedPacket,
} from '../domain/untrustedInputGuard.js';
import { DRAFT_PROPOSAL_JSON_SCHEMA } from './draftJsonSchema.js';
import {
  POLICY_TOOL_DECLARATION,
  POLICY_TOOL_NAME,
  PolicyToolExecutor,
} from './policyTool.js';
import { PromptRegistry } from './promptRegistry.js';

export interface GeminiProviderConfig {
  apiKey: string;
  modelName: string;
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 30_000;

function parseJsonResponse(text: string | null | undefined): unknown {
  if (!text || text.trim().length === 0) {
    throw new Error('Model returned empty text response.');
  }
  const trimmed = text.trim();
  const unfenced = trimmed.startsWith('```')
    ? trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
    : trimmed;
  return JSON.parse(unfenced);
}

/**
 * Live Google Gemini extraction adapter using `@google/genai` (>= 3.8.0) Interactions API.
 * Uses client-side state (`store: false`) so confidential vendor packets are not stored
 * server-side, while executing the model-chosen narrow tool `check_policy_and_credentials`.
 */
export class GeminiExtractionProvider implements IExtractionProvider {
  public readonly executionMode = 'live_model' as const;
  public readonly modelName: string;
  private readonly timeoutMs: number;
  private readonly client: GoogleGenAI;

  constructor(
    config: GeminiProviderConfig,
    private readonly policyTool: PolicyToolExecutor,
    private readonly promptRegistry: PromptRegistry,
  ) {
    this.modelName = config.modelName;
    this.timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.client = new GoogleGenAI({ apiKey: config.apiKey });
  }

  async extract(request: ExtractionRequest): Promise<ExtractionProviderResult> {
    const started = performance.now();
    const prompt = this.promptRegistry.get(request.promptVersion);
    const wrappedInput = wrapUntrustedPacket({
      packetId: request.packetId,
      sourceType: request.sourceType,
      rawText: request.rawText,
    });

    const history: Interactions.Step[] = [
      {
        type: 'user_input',
        content: [
          {
            type: 'text',
            text: `Extract a structured vendor draft proposal from this intake packet.\n\n${wrappedInput}`,
          },
        ],
      },
    ];

    const toolCalls: ToolCallTrace[] = [];
    const responseFormat = {
      type: 'text' as const,
      mime_type: 'application/json' as const,
      schema: DRAFT_PROPOSAL_JSON_SCHEMA,
    };

    try {
      // Turn 1: provide both narrow read-only tool AND structured JSON response_format.
      let response = await this.client.interactions.create(
        {
          model: this.modelName,
          system_instruction: prompt.systemInstruction,
          input: history,
          tools: [POLICY_TOOL_DECLARATION],
          response_format: responseFormat,
          store: false,
        },
        { signal: AbortSignal.timeout(this.timeoutMs) },
      );

      const maxToolRounds = 3;
      let round = 0;

      while (round < maxToolRounds) {
        const functionCalls = (response.steps ?? []).filter(
          (step): step is Interactions.FunctionCallStep => step.type === 'function_call',
        );
        if (functionCalls.length === 0) {
          break;
        }

        round += 1;
        history.push(...(response.steps ?? []));

        for (const call of functionCalls) {
          if (call.name !== POLICY_TOOL_NAME) {
            history.push({
              type: 'function_result',
              name: call.name ?? 'unknown_tool',
              call_id: call.id ?? `unknown-${round}`,
              is_error: true,
              result: [
                {
                  type: 'text',
                  text: JSON.stringify({
                    error: `Tool "${call.name}" is not permitted.`,
                  }),
                },
              ],
            });
            continue;
          }

          try {
            const { output, trace } = this.policyTool.execute(call.arguments);
            toolCalls.push(trace);
            history.push({
              type: 'function_result',
              name: call.name,
              call_id: call.id ?? `call-${round}`,
              result: [{ type: 'text', text: JSON.stringify(output) }],
            });
          } catch (toolErr) {
            const toolMsg =
              toolErr instanceof Error ? toolErr.message : 'Invalid tool arguments';
            history.push({
              type: 'function_result',
              name: call.name,
              call_id: call.id ?? `call-${round}`,
              is_error: true,
              result: [{ type: 'text', text: JSON.stringify({ error: toolMsg }) }],
            });
          }
        }

        // On the final allowed round, omit tools so the model must emit final structured JSON
        // without leaving any unanswered function_call steps.
        const allowMoreTools = round < maxToolRounds;
        response = await this.client.interactions.create(
          {
            model: this.modelName,
            system_instruction: prompt.systemInstruction,
            input: history,
            ...(allowMoreTools ? { tools: [POLICY_TOOL_DECLARATION] } : {}),
            response_format: responseFormat,
            store: false,
          },
          { signal: AbortSignal.timeout(this.timeoutMs) },
        );
      }

      // Parse AND validate with Zod; if either fails (and no pending function_calls), do one clean formatting retry.
      let proposedDraft;
      try {
        const parsed = parseJsonResponse(response.output_text);
        proposedDraft = sanitizeAiDraftProposal(parsed, request.rawText, request.sourceType);
      } catch {
        const trailingModelSteps = (response.steps ?? []).filter(
          (step) => step.type !== 'function_call',
        );
        history.push(...trailingModelSteps, {
          type: 'user_input',
          content: [
            {
              type: 'text',
              text: 'Return ONLY a valid JSON object strictly matching the required vendor draft schema (all amounts in integer USD cents, null for quote_required, ISO YYYY-MM-DD dates).',
            },
          ],
        });
        const formatted = await this.client.interactions.create(
          {
            model: this.modelName,
            system_instruction: prompt.systemInstruction,
            input: history,
            response_format: responseFormat,
            store: false,
          },
          { signal: AbortSignal.timeout(this.timeoutMs) },
        );
        const parsedRetry = parseJsonResponse(formatted.output_text);
        proposedDraft = sanitizeAiDraftProposal(
          parsedRetry,
          request.rawText,
          request.sourceType,
        );
      }

      const durationMs = Math.max(1, Math.round(performance.now() - started));

      return {
        executionMode: this.executionMode,
        modelName: this.modelName,
        promptVersion: request.promptVersion,
        toolCalls,
        proposedDraft,
        durationMs,
      };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unknown Gemini extraction failure';
      throw new AiProviderError(
        `Gemini extraction failed: ${message}. You can continue with manual entry and review.`,
        { provider: 'gemini', modelName: this.modelName },
      );
    }
  }
}
