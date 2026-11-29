/**
 * The provider seam — the StorageAdapter move applied to the network. The
 * generation loop talks to this, never to a provider SDK, so a second
 * provider is a second implementation rather than a second code path.
 *
 * `LlmMessage` is OPAQUE to callers: they append exactly what `complete`
 * hands back and build user turns only through `userTurn`. That is what lets
 * each provider carry its own message shape — and it is what keeps the
 * history append-only (spec §4.5): a caller that cannot read a message
 * cannot edit one.
 */
export type LlmMessage = unknown;

export interface LlmTokens {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

/**
 * What calls spent. The four counts are on the client's OWN model; `elsewhere` holds tokens billed on another model
 * (a server-side fallback, R16), each priced at that model's rates. Absent when there are none, so a call no fallback
 * touched reads exactly as before.
 */
export interface LlmUsage extends LlmTokens {
  elsewhere?: { model: string; tokens: LlmTokens }[];
}

export const ZERO_USAGE: LlmUsage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };

export function addTokens(a: LlmTokens, b: LlmTokens): LlmTokens {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    cacheReadTokens: a.cacheReadTokens + b.cacheReadTokens,
    cacheWriteTokens: a.cacheWriteTokens + b.cacheWriteTokens,
  };
}

export function addUsage(a: LlmUsage, b: LlmUsage): LlmUsage {
  const out: LlmUsage = addTokens(a, b);
  const by = new Map<string, LlmTokens>();
  for (const e of [...(a.elsewhere ?? []), ...(b.elsewhere ?? [])]) {
    const had = by.get(e.model);
    by.set(e.model, had ? addTokens(had, e.tokens) : e.tokens);
  }
  if (by.size > 0) out.elsewhere = [...by].map(([model, tokens]) => ({ model, tokens }));
  return out;
}

/** True when any token was spent, on any model. */
export function spentAny(u: LlmUsage): boolean {
  const any = (t: LlmTokens) => t.inputTokens + t.outputTokens + t.cacheReadTokens + t.cacheWriteTokens > 0;
  return any(u) || (u.elsewhere ?? []).some((e) => any(e.tokens));
}

export interface LlmRequest {
  system: string;
  messages: LlmMessage[];
  /** Structured-output JSON schema the response must match. */
  schema: Record<string, unknown>;
}

export interface LlmResult {
  /** Parsed output, or null when the attempt produced nothing usable. */
  json: unknown | null;
  unusable?: 'truncated' | 'unparseable';
  /** Append verbatim; never edit. */
  assistantTurn: LlmMessage;
  usage: LlmUsage;
}

/**
 * A closed set, so the UI can say one plain sentence per kind. `truncated`
 * and `unparseable` are deliberately NOT here: they are unusable ATTEMPTS
 * inside the repair loop, not failures of the call.
 */
export type LlmErrorKind = 'auth' | 'model' | 'rate-limit' | 'overloaded' | 'refused' | 'network' | 'cancelled' | 'other';

export class LlmError extends Error {
  readonly kind: LlmErrorKind;
  /** What the failed call itself was billed, when the reply said (a refusal, R16); the loop adds it to the run's spend. */
  readonly usage?: LlmUsage;
  constructor(kind: LlmErrorKind, message: string, usage?: LlmUsage) {
    super(message);
    this.name = 'LlmError';
    this.kind = kind;
    if (usage) this.usage = usage;
  }
}

/** A setting the user must change (the key, the model): every later call fails the same way, so nothing falls back. */
export const isSettingsError = (e: unknown): boolean => e instanceof LlmError && (e.kind === 'auth' || e.kind === 'model');

export interface LlmClient {
  /** One call. Streams internally; resolves with the final result; rejects with LlmError. */
  complete(req: LlmRequest, signal: AbortSignal): Promise<LlmResult>;
  /** A user turn in this provider's message shape. */
  userTurn(text: string): LlmMessage;
  /** Estimated cost in US dollars, or null when the model's price is unknown. */
  estimateCostUsd(usage: LlmUsage): number | null;
}
