import Anthropic from '@anthropic-ai/sdk';
import { LlmError, addTokens } from './types';
import type { LlmClient, LlmMessage, LlmRequest, LlmResult, LlmTokens, LlmUsage } from './types';

export const CLAUDE_MODELS: { id: string; label: string }[] = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5' },
];
export const DEFAULT_MODEL = CLAUDE_MODELS[0].id;

/** Whether Settings still offers this model id (G4, R16). A stored id that is not offered is never sent. */
export const isOfferedModel = (id: string): boolean => CLAUDE_MODELS.some((m) => m.id === id);

type Price = { input: number; output: number; cacheRead: number; cacheWrite: number };
/**
 * $ per million tokens, from the pricing page (platform.claude.com/docs/en/about-claude/pricing, read 2026-11-29).
 * THE one place to update when prices change; the UI labels the result an estimate. Cache writes are the 5-minute
 * kind (1.25x input); cache reads are 0.05x input on the two 5.5 models and 0.1x on the rest.
 * Every offered model has a row (a test holds it); so do the models `fallbacks: 'default'` routes a refusal to
 * (Opus 5 and Opus 4.8 from Opus 5.5, Sonnet 5 from Sonnet 5.5), which are priced here and never offered.
 */
const PRICES: Record<string, Price> = {
  'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  'claude-opus-5': { input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25 },
  'claude-opus-4-8': { input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25 },
  'claude-sonnet-5': { input: 2, output: 10, cacheRead: 0.2, cacheWrite: 2.5 },
};
/** Test-only view of the table. */
export const PRICED_MODELS = Object.keys(PRICES);
/** Each rate at its highest in the table: what tokens on a model the table does not know are charged (R16, D15). */
const DEAREST: Price = Object.values(PRICES).reduce((a, p) => ({
  input: Math.max(a.input, p.input), output: Math.max(a.output, p.output),
  cacheRead: Math.max(a.cacheRead, p.cacheRead), cacheWrite: Math.max(a.cacheWrite, p.cacheWrite),
}));

const priced = (t: LlmTokens, p: Price) =>
  (t.inputTokens * p.input + t.outputTokens * p.output + t.cacheReadTokens * p.cacheRead + t.cacheWriteTokens * p.cacheWrite) / 1_000_000;

/**
 * Effort per model (spec §5.2, "effort fixed per model"), set explicitly: the API defaults differ (Opus 5.5 `medium`, Sonnet 5.5
 * `high`). Tuned 2026-11-30 (fu 887, 7 paid Generates of one side table, judged by the user's eye;
 * `docs/browser-verification-effort-sweep.md`): Opus `medium` was good 2 of 2; Opus `low` and `high` each drew a bad table or
 * none, with no gain over `medium`. Sonnet `medium` skipped thinking, needed a repair and drew a bad table; Sonnet `high` drew a
 * good one, at about twice Sonnet `medium`'s tokens (still about Opus `medium`'s cost). Retuning needs paid runs.
 * Only offered models are ever sent (`isOfferedModel`); a test holds that each has an entry.
 */
const EFFORT_BY_MODEL: Record<string, 'medium' | 'high'> = {
  'claude-opus-5-5': 'medium',
  'claude-sonnet-5-5': 'high',
};
/**
 * Streaming, so a large ceiling costs nothing unless used. 64,000 (R16, D16): Refine's output measured ~0.9 tokens per
 * character of the design, and a design at Refine's cap of 60 distinct parts measured (2026-11-29) 8,920 characters
 * plain, 16,360 with a hole row on each part, 24,297 with a profile on each; holes and profiles together pass 32,000,
 * which would truncate on every one of the loop's paid attempts.
 */
const MAX_TOKENS = 64000;

type ApiTokens = { input_tokens?: number | null; output_tokens?: number | null; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null };
const tokensOf = (u: ApiTokens): LlmTokens => ({
  inputTokens: u.input_tokens ?? 0,
  outputTokens: u.output_tokens ?? 0,
  cacheReadTokens: u.cache_read_input_tokens ?? 0,
  cacheWriteTokens: u.cache_creation_input_tokens ?? 0,
});

/**
 * What one reply was billed (G8, R16). With `fallbacks`, the top-level counts are ONLY the attempt that produced the
 * message; `usage.iterations` is the per-attempt record (a declined attempt as `message`, the one that served as
 * `fallback_message`), each on its own `model` (null: the requested one). When iterations are present they are read
 * instead of the top level, never added to it. A refusal before any output is billed only in some categories, and
 * which may change; every iteration is counted, so the estimate never undercounts (D15).
 */
export function usageOf(usage: ApiTokens & { iterations?: unknown }, own: string): LlmUsage {
  const its = Array.isArray(usage.iterations) ? usage.iterations as (ApiTokens & { model?: string | null })[] : [];
  if (its.length === 0) return tokensOf(usage);
  let mine = tokensOf({});
  const elsewhere = new Map<string, LlmTokens>();
  for (const it of its) {
    const t = tokensOf(it);
    const m = it.model ?? own;
    if (m === own) mine = addTokens(mine, t);
    else elsewhere.set(m, elsewhere.has(m) ? addTokens(elsewhere.get(m)!, t) : t);
  }
  return elsewhere.size > 0 ? { ...mine, elsewhere: [...elsewhere].map(([model, tokens]) => ({ model, tokens })) } : mine;
}


/** The slice of the SDK this client uses — what lets tests pass a fake. */
type SdkLike = Pick<Anthropic, 'beta'>;

/**
 * The API's own sentence from an error body (`{ error: { message } }`), or
 * null. Never the key: the body is the API's reply, not our request.
 */
function apiReason(e: InstanceType<typeof Anthropic.APIError>): string | null {
  const m = (e.error as { error?: { message?: unknown } } | undefined)?.error?.message;
  return typeof m === 'string' && m.trim() !== '' ? m.trim() : null;
}

export function toLlmError(e: unknown, signal: AbortSignal): LlmError {
  if (e instanceof LlmError) return e;
  if (signal.aborted || e instanceof Anthropic.APIUserAbortError) return new LlmError('cancelled', 'Cancelled.');
  if (e instanceof Anthropic.APIConnectionError) return new LlmError('network', 'Could not reach the Claude API.');
  if (e instanceof Anthropic.APIError) {
    // `status` is undefined for an error event mid-stream; the typed `type`
    // (the body's `error.type`) still says what happened.
    const { status, type } = e;
    if (status === 401 || status === 403) {
      // The API's reason, when it gave one (fu 174): "check Settings" alone
      // cannot tell a mistyped key from a revoked one.
      const reason = apiReason(e);
      return new LlmError('auth', `API key was rejected — check Settings.${reason ? ` (${reason})` : ''}`);
    }
    if (status === 404 || type === 'not_found_error') {
      // The model id is not served to this key (retired, or not yet granted): a setting, like a rejected key (G4, R16).
      const reason = apiReason(e);
      return new LlmError('model', `The Claude API does not offer the model chosen in Settings — choose another.${reason ? ` (${reason})` : ''}`);
    }
    if (status === 429 || type === 'rate_limit_error') {
      return new LlmError('rate-limit', 'Rate limited by the Claude API — try again shortly.');
    }
    if (status === 529 || type === 'overloaded_error') {
      return new LlmError('overloaded', 'The Claude API is overloaded — try again shortly.');
    }
    // Same retryable class as an overload, but not one — say what it was. Mid-stream the status is undefined and the
    // API's internal error arrives as `api_error` (fu 169).
    if ((status !== undefined && status >= 500) || type === 'api_error') {
      return new LlmError('overloaded', 'The Claude API had a server error — try again shortly.');
    }
    // The SDK's message is the status plus the API's error body (never the
    // key) — the API's own explanation, which is what makes this actionable.
    return new LlmError('other', `The Claude API returned an error: ${e.message}`);
  }
  return new LlmError('other', e instanceof Error ? e.message : 'Unexpected error.');
}

export class AnthropicClient implements LlmClient {
  private sdk: SdkLike;
  private model: string;

  constructor(apiKey: string, model: string, sdk?: SdkLike) {
    this.model = model;
    // The explicit browser opt-in: this app has no server, the key is the
    // user's own, and it never leaves their browser except to the API.
    this.sdk = sdk ?? new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  }

  userTurn(text: string): LlmMessage {
    return { role: 'user', content: text };
  }

  /** Null only when the client's OWN model has no price (it is not offered); tokens a fallback spent on a model the
   *  table does not know are charged at its dearest rates, never left out (D15). */
  estimateCostUsd(u: LlmUsage): number | null {
    const p = PRICES[this.model];
    if (!p) return null;
    return priced(u, p) + (u.elsewhere ?? []).reduce((sum, e) => sum + priced(e.tokens, PRICES[e.model] ?? DEAREST), 0);
  }

  async complete(req: LlmRequest, signal: AbortSignal): Promise<LlmResult> {
    let message;
    try {
      const stream = this.sdk.beta.messages.stream(
        {
          model: this.model,
          max_tokens: MAX_TOKENS,
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
          thinking: { type: 'adaptive' },
          output_config: { effort: EFFORT_BY_MODEL[this.model] ?? 'medium', format: { type: 'json_schema', schema: req.schema } },
          system: [{ type: 'text', text: req.system, cache_control: { type: 'ephemeral' } }],
          messages: req.messages as Anthropic.Beta.BetaMessageParam[],
        },
        { signal },
      );
      message = await stream.finalMessage();
    } catch (e) {
      // A connection that drops mid-response surfaces from the body read as the browser's own TypeError, unwrapped by the
      // SDK (G8, R16). Consequence: a real bug that throws a TypeError in this span also reads as a dropped connection, and
      // Add joinery falls back on it. What a dropped call was billed cannot be known.
      if (e instanceof TypeError && !signal.aborted) throw new LlmError('network', 'The connection to the Claude API dropped mid-reply — try again.');
      throw toLlmError(e, signal);
    }

    // Read before the refusal check: a refusal can be billed (mid-stream, or a billed category), G8.
    const usage = usageOf(message.usage, this.model);
    if (message.stop_reason === 'refusal') throw new LlmError('refused', 'The model declined this request.', usage);
    // Verbatim: the whole content, thinking blocks included (spec §4.5).
    const assistantTurn = { role: 'assistant', content: message.content };
    if (message.stop_reason === 'max_tokens' || message.stop_reason === 'model_context_window_exceeded') {
      return { json: null, unusable: 'truncated', assistantTurn, usage };
    }
    // No tools and no stop sequences are sent, so nothing but `end_turn` is a finished answer (R16).
    if (message.stop_reason !== 'end_turn') return { json: null, unusable: 'unparseable', assistantTurn, usage };
    // Only the answering model's text: with `fallbacks`, a declining model's
    // partial output stays in `content` AHEAD of a `fallback` block, and joining
    // it with the rescued answer would make that answer unparseable. The turn
    // above still carries everything — the server validates the block's position.
    let start = 0;
    message.content.forEach((b, i) => {
      if (b.type === 'fallback') start = i + 1;
    });
    const answer = message.content.slice(start);
    const text = answer.filter((b) => b.type === 'text').map((b) => (b as { text: string }).text).join('');
    try {
      return { json: JSON.parse(text), assistantTurn, usage };
    } catch {
      return { json: null, unusable: 'unparseable', assistantTurn, usage };
    }
  }
}

export type KeyCheck = { status: 'valid' } | { status: 'rejected'; reason: string } | { status: 'unchecked' };

/**
 * Checks a key with ONE FREE call — list one model — before Settings stores
 * it (fu 174). Only a 401/403 is a verdict on the key; anything else (offline,
 * rate limited, overloaded) is `unchecked`, and the caller saves anyway: a
 * network blip must not stop someone saving their key.
 */
export async function checkAnthropicKey(apiKey: string, sdk?: Pick<Anthropic, 'models'>): Promise<KeyCheck> {
  const client = sdk ?? new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  try {
    await client.models.list({ limit: 1 });
    return { status: 'valid' };
  } catch (e) {
    if (e instanceof Anthropic.APIError && (e.status === 401 || e.status === 403)) {
      return { status: 'rejected', reason: apiReason(e) ?? 'the key was not accepted.' };
    }
    return { status: 'unchecked' };
  }
}
