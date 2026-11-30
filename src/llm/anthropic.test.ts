import { describe, expect, it, vi } from 'vitest';
import Anthropic from '@anthropic-ai/sdk';
import { AnthropicClient, CLAUDE_MODELS, DEFAULT_MODEL, PRICED_MODELS, checkAnthropicKey, isOfferedModel, toLlmError, usageOf } from './anthropic';
import { isSettingsError } from './types';

// Error instances built from the SDK's OWN classes without depending on
// their constructor signatures.
const sdkError = (cls: Function, props: Record<string, unknown> = {}) =>
  Object.assign(Object.create(cls.prototype), { message: 'x', ...props });
const live = new AbortController().signal;

describe('toLlmError', () => {
  it.each([
    [sdkError(Anthropic.APIError, { status: 401 }), 'auth'],
    [sdkError(Anthropic.APIError, { status: 403 }), 'auth'],
    [sdkError(Anthropic.APIError, { status: 429 }), 'rate-limit'],
    [sdkError(Anthropic.APIError, { status: 529 }), 'overloaded'],
    [sdkError(Anthropic.APIError, { status: 500 }), 'overloaded'],
    [sdkError(Anthropic.APIError, { status: 400 }), 'other'],
    [sdkError(Anthropic.APIConnectionError), 'network'],
    [sdkError(Anthropic.APIUserAbortError), 'cancelled'],
    [new TypeError('boom'), 'other'],
  ])('maps %o to %s', (e, kind) => {
    expect(toLlmError(e, live).kind).toBe(kind);
  });
  it('carries the API\'s own explanation on an otherwise-unmapped error', () => {
    const e = sdkError(Anthropic.APIError, { status: 400, message: '400 {"type":"invalid_request_error","message":"max_tokens too large"}' });
    const got = toLlmError(e, live);
    expect(got.kind).toBe('other');
    expect(got.message).toContain('max_tokens too large');
  });
  it('words a 5xx as a server error, keeping the retryable kind; 529 stays "overloaded"', () => {
    const e500 = toLlmError(sdkError(Anthropic.APIError, { status: 500 }), live);
    expect(e500.kind).toBe('overloaded');
    expect(e500.message).toMatch(/server error/i);
    expect(e500.message).not.toMatch(/overloaded/i);
    // Regression guard (green before and after): 529 keeps its own wording.
    expect(toLlmError(sdkError(Anthropic.APIError, { status: 529 }), live).message).toMatch(/overloaded/i);
  });
  it.each([
    ['overloaded_error', 'overloaded'],
    ['rate_limit_error', 'rate-limit'],
    // Fu 169: the API's internal error mid-stream is a 500 without the status — the same "try again shortly" class.
    ['api_error', 'overloaded'],
  ])('maps a mid-stream error (no status) by its typed `type` %s to %s', (type, kind) => {
    expect(toLlmError(sdkError(Anthropic.APIError, { status: undefined, type }), live).kind).toBe(kind);
  });
  it('words a mid-stream api_error as a server error, not as an overload', () => {
    const e = toLlmError(sdkError(Anthropic.APIError, { status: undefined, type: 'api_error' }), live);
    expect(e.message).toMatch(/server error/i);
  });
  it('reports anything after an abort as cancelled', () => {
    const c = new AbortController();
    c.abort();
    expect(toLlmError(new TypeError('x'), c.signal).kind).toBe('cancelled');
  });
});

function fakeSdk(message: Record<string, unknown>) {
  const stream = vi.fn(() => ({ finalMessage: async () => message }));
  return { sdk: { beta: { messages: { stream } } }, stream };
}
const msg = (over: Record<string, unknown>) => ({
  content: [{ type: 'text', text: '{"name":"x","parts":[]}' }],
  stop_reason: 'end_turn',
  usage: { input_tokens: 100, output_tokens: 50, cache_read_input_tokens: 20, cache_creation_input_tokens: 10 },
  ...over,
});
const req = { system: 'SYS', messages: [{ role: 'user', content: 'hi' }], schema: { type: 'object' } };

describe('AnthropicClient', () => {
  it('offers Opus 5.5 first, as the default', () => {
    expect(CLAUDE_MODELS[0].id).toBe('claude-opus-5-5');
    expect(DEFAULT_MODEL).toBe('claude-opus-5-5');
    expect(CLAUDE_MODELS.map((m) => m.id)).toContain('claude-sonnet-5-5');
  });

  it('sends the schema, cached system prompt, fallback and model, and streams', async () => {
    const { sdk, stream } = fakeSdk(msg({}));
    await new AnthropicClient('k', 'claude-sonnet-5-5', sdk as never).complete(req, live);
    const [params, opts] = stream.mock.calls[0] as unknown as [Record<string, any>, Record<string, any>];
    expect(params.model).toBe('claude-sonnet-5-5');
    expect(params.output_config.format).toEqual({ type: 'json_schema', schema: req.schema });
    expect(params.system).toEqual([{ type: 'text', text: 'SYS', cache_control: { type: 'ephemeral' } }]);
    expect(params.fallbacks).toBe('default');
    expect(params.betas).toContain('server-side-fallback-2026-07-01');
    expect(params.messages).toEqual(req.messages);
    expect(opts.signal).toBe(live);
  });

  it.each([
    // fu 887 (2026-11-30, the user's eye over 7 paid runs): Sonnet 5.5 at medium drew a bad table, at high a good one.
    ['claude-opus-5-5', 'medium'],
    ['claude-sonnet-5-5', 'high'],
  ])('sends %s its own effort, %s (fu 887)', async (model, effort) => {
    const { sdk, stream } = fakeSdk(msg({}));
    await new AnthropicClient('k', model, sdk as never).complete(req, live);
    const [params] = stream.mock.calls[0] as unknown as [Record<string, any>];
    expect(params.output_config.effort).toBe(effort);
  });

  it('sends every offered model a tuned effort, none falling through to the default', async () => {
    const tuned = new Set<string>();
    for (const { id } of CLAUDE_MODELS) {
      const { sdk, stream } = fakeSdk(msg({}));
      await new AnthropicClient('k', id, sdk as never).complete(req, live);
      tuned.add(`${id}:${(stream.mock.calls[0] as unknown as [Record<string, any>])[0].output_config.effort}`);
    }
    expect([...tuned].sort()).toEqual(['claude-opus-5-5:medium', 'claude-sonnet-5-5:high']);
  });

  it('parses JSON and returns the assistant turn verbatim', async () => {
    const m = msg({});
    const { sdk } = fakeSdk(m);
    const r = await new AnthropicClient('k', DEFAULT_MODEL, sdk as never).complete(req, live);
    expect(r.json).toEqual({ name: 'x', parts: [] });
    expect(r.assistantTurn).toEqual({ role: 'assistant', content: m.content });
    expect(r.usage).toEqual({ inputTokens: 100, outputTokens: 50, cacheReadTokens: 20, cacheWriteTokens: 10 });
  });

  it('marks a max_tokens stop as truncated, not an error', async () => {
    const { sdk } = fakeSdk(msg({ stop_reason: 'max_tokens' }));
    const r = await new AnthropicClient('k', DEFAULT_MODEL, sdk as never).complete(req, live);
    expect(r).toMatchObject({ json: null, unusable: 'truncated' });
  });

  it('parses only the text after the last fallback block, and keeps the turn verbatim', async () => {
    const content = [
      { type: 'text', text: '{"name":"Bo' },
      {
        type: 'fallback',
        from: { model: 'claude-opus-5-5' },
        to: { model: 'claude-sonnet-5-5' },
        trigger: { type: 'refusal', category: null },
      },
      { type: 'thinking', thinking: '', signature: 's' },
      { type: 'text', text: '{"name":"x","parts":[]}' },
    ];
    const { sdk } = fakeSdk(msg({ content }));
    const r = await new AnthropicClient('k', DEFAULT_MODEL, sdk as never).complete(req, live);
    expect(r.json).toEqual({ name: 'x', parts: [] });
    expect(r.unusable).toBeUndefined();
    expect((r.assistantTurn as { content: unknown }).content).toBe(content);
  });

  it('marks bad JSON as unparseable', async () => {
    const { sdk } = fakeSdk(msg({ content: [{ type: 'text', text: '{nope' }] }));
    const r = await new AnthropicClient('k', DEFAULT_MODEL, sdk as never).complete(req, live);
    expect(r).toMatchObject({ json: null, unusable: 'unparseable' });
  });

  it('turns a refusal into a refused LlmError', async () => {
    const { sdk } = fakeSdk(msg({ stop_reason: 'refusal' }));
    await expect(new AnthropicClient('k', DEFAULT_MODEL, sdk as never).complete(req, live))
      .rejects.toMatchObject({ kind: 'refused' });
  });

  it('estimates cost from the price table, null for an unknown model', () => {
    const u = { inputTokens: 1_000_000, outputTokens: 1_000_000, cacheReadTokens: 0, cacheWriteTokens: 0 };
    expect(new AnthropicClient('k', 'claude-opus-5-5', {} as never).estimateCostUsd(u)).toBeCloseTo(24);
    expect(new AnthropicClient('k', 'claude-sonnet-5-5', {} as never).estimateCostUsd(u)).toBeCloseTo(12);
    expect(new AnthropicClient('k', 'mystery', {} as never).estimateCostUsd(u)).toBeNull();
  });
});

describe('the API reason on a rejected key (fu 174)', () => {
  const body = (message: string) => ({ type: 'error', error: { type: 'authentication_error', message } });
  it('appends the API\'s own reason to the auth message', () => {
    const e = toLlmError(sdkError(Anthropic.APIError, { status: 401, error: body('invalid x-api-key') }), live);
    expect(e.kind).toBe('auth');
    expect(e.message).toBe('API key was rejected — check Settings. (invalid x-api-key)');
  });
  it('keeps the plain message when the API gave no reason', () => {
    expect(toLlmError(sdkError(Anthropic.APIError, { status: 401 }), live).message).toBe('API key was rejected — check Settings.');
  });
});

describe('checkAnthropicKey (fu 174)', () => {
  const sdkWith = (list: () => Promise<unknown>) => ({ models: { list: vi.fn(list) } });
  it('lists one model — a free call — and reports a working key as valid', async () => {
    const sdk = sdkWith(async () => ({ data: [] }));
    expect(await checkAnthropicKey('k', sdk as never)).toEqual({ status: 'valid' });
    expect(sdk.models.list).toHaveBeenCalledWith({ limit: 1 });
  });
  it('reports a rejected key with the API\'s reason', async () => {
    const sdk = sdkWith(() => Promise.reject(sdkError(Anthropic.APIError, {
      status: 401, error: { type: 'error', error: { type: 'authentication_error', message: 'API key is invalid.' } },
    })));
    expect(await checkAnthropicKey('k', sdk as never)).toEqual({ status: 'rejected', reason: 'API key is invalid.' });
  });
  it('a 403 is a rejection too, with a fallback reason when the API gave none', async () => {
    const sdk = sdkWith(() => Promise.reject(sdkError(Anthropic.APIError, { status: 403 })));
    expect(await checkAnthropicKey('k', sdk as never)).toEqual({ status: 'rejected', reason: 'the key was not accepted.' });
  });
  it.each([
    ['offline', sdkError(Anthropic.APIConnectionError)],
    ['rate limited', sdkError(Anthropic.APIError, { status: 429 })],
    ['overloaded', sdkError(Anthropic.APIError, { status: 529 })],
    ['anything else', new TypeError('boom')],
  ])('cannot check when %s — the caller saves anyway', async (_n, err) => {
    expect(await checkAnthropicKey('k', sdkWith(() => Promise.reject(err)) as never)).toEqual({ status: 'unchecked' });
  });
});

describe('R16: what a call was billed (G8)', () => {
  const tokens = (i: number, o: number, r = 0, w = 0) => ({ input_tokens: i, output_tokens: o, cache_read_input_tokens: r, cache_creation_input_tokens: w });
  const M = 1_000_000;

  it('prices the 5.5 cache reads at 0.05x input (pricing page, read 2026-11-29): Sonnet 5.5 is $0.10, not $0.20', () => {
    const u = { inputTokens: 0, outputTokens: 0, cacheReadTokens: M, cacheWriteTokens: 0 };
    expect(new AnthropicClient('k', 'claude-sonnet-5-5', {} as never).estimateCostUsd(u)).toBeCloseTo(0.1);
    expect(new AnthropicClient('k', 'claude-opus-5-5', {} as never).estimateCostUsd(u)).toBeCloseTo(0.2);
  });

  it('prices every offered model, and the models the default fallback routes to', () => {
    for (const m of CLAUDE_MODELS) expect(PRICED_MODELS).toContain(m.id);
    for (const m of ['claude-opus-5', 'claude-opus-4-8', 'claude-sonnet-5']) expect(PRICED_MODELS).toContain(m);
    // A fallback target is priced, never offered.
    expect(CLAUDE_MODELS.map((m) => m.id)).not.toContain('claude-opus-5');
  });

  it('reads the top level when no iteration is reported', () => {
    expect(usageOf(tokens(100, 50, 20, 10), 'claude-opus-5-5'))
      .toEqual({ inputTokens: 100, outputTokens: 50, cacheReadTokens: 20, cacheWriteTokens: 10 });
  });

  it('reads iterations INSTEAD of the top level: the declined attempt counts, on its own model, the top level is not added', () => {
    const u = usageOf({
      ...tokens(412, 264),
      iterations: [
        { type: 'message', model: 'claude-opus-5-5', ...tokens(535, 40) },
        { type: 'fallback_message', model: 'claude-opus-4-8', ...tokens(412, 264) },
      ],
    }, 'claude-opus-5-5');
    expect(u).toEqual({
      inputTokens: 535, outputTokens: 40, cacheReadTokens: 0, cacheWriteTokens: 0,
      elsewhere: [{ model: 'claude-opus-4-8', tokens: { inputTokens: 412, outputTokens: 264, cacheReadTokens: 0, cacheWriteTokens: 0 } }],
    });
  });

  it('a null iteration model is the requested one', () => {
    const u = usageOf({ ...tokens(1, 1), iterations: [{ type: 'message', model: null, ...tokens(7, 3) }] }, 'claude-sonnet-5-5');
    expect(u).toEqual({ inputTokens: 7, outputTokens: 3, cacheReadTokens: 0, cacheWriteTokens: 0 });
  });

  it('prices tokens elsewhere at that model\'s rates, and an unknown model at the dearest rates — never left out', () => {
    const c = new AnthropicClient('k', 'claude-opus-5-5', {} as never);
    const none = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };
    const out = { ...none, outputTokens: M };
    // Opus 4.8 output is $25, not Opus 5.5's $20.
    expect(c.estimateCostUsd({ ...none, elsewhere: [{ model: 'claude-opus-4-8', tokens: out }] })).toBeCloseTo(25);
    // An unknown model: the dearest output rate in the table ($25), plus the own part.
    expect(c.estimateCostUsd({ ...out, elsewhere: [{ model: 'claude-mystery-9', tokens: out }] })).toBeCloseTo(20 + 25);
  });

  it('a refusal carries what it was billed', async () => {
    const { sdk } = fakeSdk(msg({ stop_reason: 'refusal', content: [], usage: tokens(900, 30) }));
    await expect(new AnthropicClient('k', DEFAULT_MODEL, sdk as never).complete(req, live))
      .rejects.toMatchObject({ kind: 'refused', usage: { inputTokens: 900, outputTokens: 30 } });
  });

  it('a full context window is truncated; any stop but end_turn is never parsed as an answer', async () => {
    const run = async (stop_reason: string) =>
      new AnthropicClient('k', DEFAULT_MODEL, fakeSdk(msg({ stop_reason })).sdk as never).complete(req, live);
    expect(await run('model_context_window_exceeded')).toMatchObject({ json: null, unusable: 'truncated' });
    for (const r of ['pause_turn', 'tool_use', 'stop_sequence']) expect(await run(r)).toMatchObject({ json: null, unusable: 'unparseable' });
    expect((await run('end_turn')).json).toEqual({ name: 'x', parts: [] });
  });

  it('a connection dropped mid-reply (the browser\'s TypeError from the body read) is a network error; after an abort it is a cancel', async () => {
    const failing = { beta: { messages: { stream: () => ({ finalMessage: async () => { throw new TypeError('network error'); } }) } } };
    await expect(new AnthropicClient('k', DEFAULT_MODEL, failing as never).complete(req, live)).rejects.toMatchObject({ kind: 'network' });
    const c = new AbortController();
    c.abort();
    await expect(new AnthropicClient('k', DEFAULT_MODEL, failing as never).complete(req, c.signal)).rejects.toMatchObject({ kind: 'cancelled' });
  });

  it.each([
    [sdkError(Anthropic.APIError, { status: 404 })],
    [sdkError(Anthropic.APIError, { status: undefined, type: 'not_found_error' })],
  ])('a model the API does not serve is a settings error, with the API\'s reason (G4)', (e) => {
    const got = toLlmError(e, live);
    expect(got.kind).toBe('model');
    expect(got.message).toMatch(/choose another/);
    expect(isSettingsError(got)).toBe(true);
  });

  it('only offered ids pass the gate', () => {
    expect(isOfferedModel('claude-opus-5-5')).toBe(true);
    expect(isOfferedModel('claude-opus-4-8')).toBe(false);
  });

  it('through the SDK\'s REAL stream: the final message_delta\'s iterations reach the usage (a fallback before any output)', async () => {
    const ev = (type: string, data: Record<string, unknown>) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
    const body = [
      ev('message_start', { message: { id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-4-8', content: [], stop_reason: null, stop_sequence: null, usage: tokens(412, 1) } }),
      ev('content_block_start', { index: 0, content_block: { type: 'fallback', from: { model: 'claude-opus-5-5' }, to: { model: 'claude-opus-4-8' }, trigger: { type: 'refusal', category: 'cyber' } } }),
      ev('content_block_stop', { index: 0 }),
      ev('content_block_start', { index: 1, content_block: { type: 'text', text: '' } }),
      ev('content_block_delta', { index: 1, delta: { type: 'text_delta', text: '{"name":"x","parts":[]}' } }),
      ev('content_block_stop', { index: 1 }),
      ev('message_delta', {
        delta: { stop_reason: 'end_turn', stop_sequence: null },
        usage: { ...tokens(412, 264), iterations: [
          { type: 'message', model: 'claude-opus-5-5', ...tokens(535, 0) },
          { type: 'fallback_message', model: 'claude-opus-4-8', ...tokens(412, 264) },
        ] },
      }),
      ev('message_stop', {}),
    ].join('');
    let sent: Headers | null = null;
    const sdk = new Anthropic({
      apiKey: 'k', dangerouslyAllowBrowser: true, maxRetries: 0,
      fetch: async (_url, init) => {
        sent = new Headers(init?.headers);
        return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } });
      },
    });
    const c = new AnthropicClient('k', 'claude-opus-5-5', sdk);
    const r = await c.complete(req, live);
    // R17: SDK 1.x sends API version 2026-10-21 and the key as a bearer token; the browser opt-in header still goes.
    const h = sent as Headers | null;
    expect(h?.get('anthropic-version')).toBe('2026-10-21');
    expect(h?.get('authorization')).toBe('Bearer k');
    expect(h?.get('anthropic-dangerous-direct-browser-access')).toBe('true');
    expect(h?.get('anthropic-beta')).toContain('server-side-fallback-2026-07-01');
    expect(r.json).toEqual({ name: 'x', parts: [] });
    expect(r.usage.inputTokens).toBe(535);
    expect(r.usage.elsewhere).toEqual([{ model: 'claude-opus-4-8', tokens: { inputTokens: 412, outputTokens: 264, cacheReadTokens: 0, cacheWriteTokens: 0 } }]);
    // $4 x 535 on Opus 5.5 + Opus 4.8's $5 x 412 in and $25 x 264 out.
    expect(c.estimateCostUsd(r.usage)).toBeCloseTo((535 * 4 + 412 * 5 + 264 * 25) / M, 10);
  });
});
