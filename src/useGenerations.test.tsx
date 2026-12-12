import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useGenerations } from './useGenerations';
import { LlmError } from './llm/types';
import type { LlmClient, LlmRequest, LlmResult } from './llm/types';
import { CONCEPTS_SCHEMA } from './generate/concepts';
import type { GenerateSettings } from './generate/prompt';
import { storage } from './storage';
import { useStore } from './store/store';
import { BUILT_IN_BAND } from './document/bandModel';
import { bandFaults } from './document/banding';
import type { BandType, Board, SloydDocument } from './document/types';

vi.mock('./storage', () => ({
  storage: { available: true, createProject: vi.fn() },
}));
const createProject = storage.createProject as unknown as ReturnType<typeof vi.fn>;

const settings: GenerateSettings = {
  description: 'a box', width: null, depth: null, height: null, material: 'any', style: 'any', detail: 'simple',
};
const usage = { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 };
const GOOD = {
  name: 'Bench',
  parts: [{ name: 'Top', role: '', angles: [], holes: [], bands: [], profiles: [], material: 'pine', at: { x: 0, y: 0, z: 0 }, size: { x: 10, y: 1, z: 10 } }],
  assemblies: [],
};
const ok = (): Promise<LlmResult> => Promise.resolve({ json: GOOD, assistantTurn: {}, usage });

function client(complete: LlmClient['complete']): LlmClient {
  return { complete: vi.fn(complete), userTurn: (t) => t, estimateCostUsd: () => 0.01 };
}
const setup = () => {
  const onCreated = vi.fn();
  const onStorageVerdict = vi.fn();
  const hook = renderHook(() => useGenerations({ onCreated, onStorageVerdict }));
  return { ...hook, onCreated, onStorageVerdict };
};

const CONCEPTS = { concepts: [
  { title: 'Four legs', brief: 'Legs and aprons.' },
  { title: 'Trestle base', brief: 'Two slab ends and a stretcher.' },
  { title: 'Slab sides', brief: 'Two slabs carry the top.' },
] };
const isPlan = (req: LlmRequest) => req.schema === CONCEPTS_SCHEMA;
/** Planning calls go to `plan`, run calls to `run`. */
function planned(plan: LlmClient['complete'], run: LlmClient['complete'] = ok) {
  return client((req, signal) => (isPlan(req) ? plan(req, signal) : run(req, signal)));
}
const calls = (c: LlmClient) => (c.complete as ReturnType<typeof vi.fn>).mock.calls.map(([req]) => req as LlmRequest);
const runFirstMessages = (c: LlmClient) => calls(c).filter((r) => !isPlan(r)).map((r) => r.messages[0] as string);
const planOk = (json: unknown = CONCEPTS) => async (): Promise<LlmResult> => ({ json, assistantTurn: {}, usage });
const abortable = (_req: LlmRequest, signal: AbortSignal) => new Promise<LlmResult>((_, reject) => {
  signal.addEventListener('abort', () => reject(new LlmError('cancelled', 'Cancelled.')));
});

beforeEach(() => {
  let n = 0;
  createProject.mockReset().mockImplementation(async () => `p${++n}`);
});

describe('useGenerations', () => {
  it('writes each finished design as a project WITHOUT activating it, lettered A/B/C', async () => {
    const { result, onCreated } = setup();
    act(() => result.current.start(client(ok), settings, 3));
    await waitFor(() => expect(result.current.live).toBe(0));
    expect(createProject).toHaveBeenCalledTimes(3);
    for (const call of createProject.mock.calls) expect(call[1]).toEqual({ activate: false });
    expect(createProject.mock.calls.map((c) => c[0].name).sort()).toEqual(['Bench — A', 'Bench — B', 'Bench — C']);
    expect(result.current.rows.map((r) => r.status)).toEqual(['ready', 'ready', 'ready']);
    expect(onCreated).toHaveBeenCalledTimes(3);
  });

  it('does not suffix a single generation', async () => {
    const { result } = setup();
    act(() => result.current.start(client(ok), settings, 1));
    await waitFor(() => expect(result.current.live).toBe(0));
    expect(createProject.mock.calls[0][0].name).toBe('Bench');
  });

  it('never touches the open document or its undo history', async () => {
    const before = useStore.getState().doc;
    const past = useStore.getState().past.length;
    const { result } = setup();
    act(() => result.current.start(client(ok), settings, 2));
    await waitFor(() => expect(result.current.live).toBe(0));
    expect(useStore.getState().doc).toBe(before);
    expect(useStore.getState().past.length).toBe(past);
  });

  it('ignores start() while a batch is live — a double click is one batch', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const c = client(async () => { await gate; return ok(); });
    const { result } = setup();
    act(() => result.current.start(c, settings, 1));
    act(() => result.current.start(c, settings, 1));
    expect(result.current.rows).toHaveLength(1);
    release();
    await waitFor(() => expect(result.current.live).toBe(0));
    expect(createProject).toHaveBeenCalledTimes(1);
  });

  it('cancel writes nothing for runs still in flight', async () => {
    const c = planned(planOk(), (_req, signal) => new Promise((_, reject) => {
      signal.addEventListener('abort', () => reject(new LlmError('cancelled', 'Cancelled.')));
    }));
    const { result } = setup();
    act(() => result.current.start(c, settings, 2));
    await waitFor(() => expect(result.current.rows.every((r) => r.status === 'designing')).toBe(true));
    act(() => result.current.cancel());
    await waitFor(() => expect(result.current.live).toBe(0));
    expect(createProject).not.toHaveBeenCalled();
    expect(result.current.rows.map((r) => r.status)).toEqual(['cancelled', 'cancelled']);
  });

  it('a cancel landing after the model ANSWERED still writes nothing', async () => {
    const { result } = setup();
    // The client resolves with a good design despite the abort — the race
    // the post-run guard exists for; runGeneration itself never checks it.
    const c = client(async () => {
      act(() => result.current.cancel());
      return ok();
    });
    act(() => result.current.start(c, settings, 1));
    await waitFor(() => expect(result.current.live).toBe(0));
    expect(createProject).not.toHaveBeenCalled();
    expect(result.current.rows[0].status).toBe('cancelled');
  });

  it('shows a round after an unusable answer as retrying, with its round number', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    let n = 0;
    const c = client(async () => {
      if (++n === 1) return { json: null, unusable: 'unparseable', assistantTurn: {}, usage };
      await gate;
      return ok();
    });
    const { result } = setup();
    act(() => result.current.start(c, settings, 1));
    await waitFor(() => expect(result.current.rows[0].status).toBe('retrying'));
    expect(result.current.rows[0]).toMatchObject({ status: 'retrying', round: 1 });
    expect(result.current.rows[0].issues).toBeUndefined();
    release();
    await waitFor(() => expect(result.current.live).toBe(0));
    expect(result.current.rows[0].status).toBe('ready');
  });

  // R16 (G4): a model the API does not serve is a setting too — every sibling would fail the same way.
  it.each([
    ['an auth failure', 'auth', 'API key was rejected — check Settings.'],
    ['a model failure', 'model', 'The Claude API does not offer the model chosen in Settings — choose another.'],
  ] as const)('%s stops every run and says why on each row', async (_n, kind, message) => {
    let n = 0;
    const c = planned(planOk(), (_req, signal) => {
      if (++n === 1) return Promise.reject(new LlmError(kind, message));
      return new Promise((_, reject) => {
        signal.addEventListener('abort', () => reject(new LlmError('cancelled', 'Cancelled.')));
      });
    });
    const { result } = setup();
    act(() => result.current.start(c, settings, 3));
    await waitFor(() => expect(result.current.live).toBe(0));
    expect(result.current.rows.every((r) => r.status === 'failed' && r.error === message)).toBe(true);
    expect(createProject).not.toHaveBeenCalled();
  });

  it('a rate limit fails only its own run', async () => {
    let n = 0;
    const c = planned(planOk(), () => (++n === 1 ? Promise.reject(new LlmError('rate-limit', 'Rate limited.')) : ok()));
    const { result } = setup();
    act(() => result.current.start(c, settings, 2));
    await waitFor(() => expect(result.current.live).toBe(0));
    expect(result.current.rows.map((r) => r.status).sort()).toEqual(['failed', 'ready']);
  });

  it('reports a failed project write and asks App to refresh the storage verdict', async () => {
    createProject.mockResolvedValue(null);
    const { result, onStorageVerdict } = setup();
    act(() => result.current.start(client(ok), settings, 1));
    await waitFor(() => expect(result.current.live).toBe(0));
    expect(result.current.rows[0]).toMatchObject({ status: 'failed', error: expect.stringMatching(/storage/i) });
    expect(onStorageVerdict).toHaveBeenCalled();
  });
  // fu 168: an attempt that answered, then a call that failed — the first call's tokens were spent and are reported.
  it('reports what was spent before a failing call (fu 168)', async () => {
    const { result } = setup();
    let n = 0;
    const c: LlmClient = {
      complete: vi.fn(async () => {
        n += 1;
        if (n === 1) return { json: {}, assistantTurn: {}, usage: { ...usage, inputTokens: 300 } };
        throw new LlmError('network', 'Network error.');
      }),
      userTurn: (t) => t,
      estimateCostUsd: (u) => u.inputTokens / 100,
    };
    act(() => result.current.start(c, settings, 1));
    await waitFor(() => expect(result.current.live).toBe(0));
    expect(result.current.rows[0]).toMatchObject({ status: 'failed', costUsd: 3 });
  });

  it('reports no cost when the first call fails (fu 168)', async () => {
    const { result } = setup();
    const c: LlmClient = {
      complete: vi.fn(async () => { throw new LlmError('network', 'Network error.'); }),
      userTurn: (t) => t,
      estimateCostUsd: (u) => u.inputTokens / 100,
    };
    act(() => result.current.start(c, settings, 1));
    await waitFor(() => expect(result.current.live).toBe(0));
    expect(result.current.rows[0]).toMatchObject({ status: 'failed', costUsd: null });
  });

});

describe('useGenerations — batch planning (fu 164)', () => {
  it('a batch of 1 makes no planning call and shows no plan line', async () => {
    const c = planned(planOk());
    const { result } = setup();
    act(() => result.current.start(c, settings, 1));
    expect(result.current.rows[0].status).toBe('designing');
    await waitFor(() => expect(result.current.live).toBe(0));
    expect(calls(c).some(isPlan)).toBe(false);
    expect(result.current.plan).toBeNull();
    expect(runFirstMessages(c)[0]).not.toContain('Design this version');
    expect(result.current.rows[0].concept).toBeUndefined();
  });

  it('plans ONCE, first, then gives each run a DIFFERENT concept', async () => {
    const c = planned(planOk());
    const { result } = setup();
    act(() => result.current.start(c, settings, 3));
    await waitFor(() => expect(result.current.live).toBe(0));
    const all = calls(c);
    expect(all.filter(isPlan)).toHaveLength(1);
    expect(isPlan(all[0])).toBe(true);
    const firsts = runFirstMessages(c);
    expect(firsts).toHaveLength(3);
    CONCEPTS.concepts.forEach((k, i) => {
      expect(firsts[i].endsWith(`Design this version: ${k.title} — ${k.brief}`)).toBe(true);
    });
    expect(result.current.rows.map((r) => r.concept)).toEqual(['Four legs', 'Trestle base', 'Slab sides']);
    expect(result.current.plan).toEqual({ status: 'ready', costUsd: 0.01 });
    expect(createProject).toHaveBeenCalledTimes(3);
  });

  it('rows wait, and NO run starts, while planning is out', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const c = planned(async () => { await gate; return planOk()(); });
    const { result } = setup();
    act(() => result.current.start(c, settings, 2));
    await waitFor(() => expect(calls(c)).toHaveLength(1));
    expect(result.current.rows.map((r) => r.status)).toEqual(['waiting', 'waiting']);
    expect(result.current.plan).toEqual({ status: 'planning', costUsd: null });
    expect(result.current.live).toBe(2);
    release();
    await waitFor(() => expect(result.current.live).toBe(0));
    expect(calls(c)).toHaveLength(3);
  });

  it.each([
    ['an unusable reply', async (): Promise<LlmResult> => ({ json: null, unusable: 'unparseable', assistantTurn: {}, usage }), 0.01],
    ['too few concepts', planOk({ concepts: [CONCEPTS.concepts[0]] }), 0.01],
    ['an overload', () => Promise.reject(new LlmError('overloaded', 'Overloaded.')), null],
    // Fu 175: every non-auth, non-cancel kind shares the fallback branch; pin each, not only the overload.
    ['a rate limit', () => Promise.reject(new LlmError('rate-limit', 'Rate limited.')), null],
    ['a network failure', () => Promise.reject(new LlmError('network', 'Could not reach the Claude API.')), null],
    ['another API error', () => Promise.reject(new LlmError('other', 'The Claude API returned an error: 400')), null],
    // R16 (G8): a refusal can be billed; what it says it cost is shown, not dropped.
    ['a billed refusal', () => Promise.reject(new LlmError('refused', 'The model declined this request.', usage)), 0.01],
    ['an unbilled refusal', () => Promise.reject(new LlmError('refused', 'The model declined this request.')), null],
  ] as const)('falls back to the built-in roles on %s, and the runs still go', async (_n, plan, cost) => {
    const c = planned(plan);
    const { result } = setup();
    act(() => result.current.start(c, settings, 3));
    await waitFor(() => expect(result.current.live).toBe(0));
    expect(result.current.plan).toEqual({ status: 'fallback', costUsd: cost });
    expect(result.current.rows.map((r) => r.concept)).toEqual(['Conventional', 'Minimal', 'Different support']);
    expect(runFirstMessages(c)[1]).toContain('Design this version: Minimal — ');
    expect(createProject).toHaveBeenCalledTimes(3);
  });

  // Fu 175: a throw from the client's cost function after planning escaped the batch's async block, so no run started and
  // the batch stayed live until a reload. A cost that cannot be worked out is shown as unknown (null), never fatal.
  it('a cost function that throws leaves the batch running, its costs unknown', async () => {
    const c = planned(planOk());
    c.estimateCostUsd = () => { throw new Error('no price for this model'); };
    const { result } = setup();
    act(() => result.current.start(c, settings, 2));
    await waitFor(() => expect(result.current.live).toBe(0));
    expect(result.current.plan).toEqual({ status: 'ready', costUsd: null });
    expect(result.current.rows.map((r) => [r.status, r.costUsd])).toEqual([['ready', null], ['ready', null]]);
    expect(createProject).toHaveBeenCalledTimes(2);
  });

  it('a rejected key during planning fails every row and starts no run', async () => {
    const c = planned(() => Promise.reject(new LlmError('auth', 'API key was rejected — check Settings.')));
    const { result } = setup();
    act(() => result.current.start(c, settings, 3));
    await waitFor(() => expect(result.current.live).toBe(0));
    expect(calls(c)).toHaveLength(1);
    expect(result.current.plan).toMatchObject({ status: 'failed', error: 'API key was rejected — check Settings.' });
    expect(result.current.rows.every((r) => r.status === 'failed' && r.error?.includes('API key'))).toBe(true);
    expect(createProject).not.toHaveBeenCalled();
  });

  it('cancel during planning starts no run and writes nothing', async () => {
    const c = planned(abortable);
    const { result } = setup();
    act(() => result.current.start(c, settings, 2));
    act(() => result.current.cancel());
    await waitFor(() => expect(result.current.live).toBe(0));
    expect(calls(c)).toHaveLength(1);
    expect(result.current.plan?.status).toBe('cancelled');
    expect(result.current.rows.map((r) => r.status)).toEqual(['cancelled', 'cancelled']);
    expect(createProject).not.toHaveBeenCalled();
  });

  it('a cancel landing as planning RESOLVES still starts no run', async () => {
    const { result } = setup();
    // Planning answers despite the abort. Without the post-planning check the
    // runs would start, and the post-RUN guard would still write nothing — so
    // this asserts on run CALLS, not only on writes.
    const c = planned(async () => {
      act(() => result.current.cancel());
      return planOk()();
    });
    act(() => result.current.start(c, settings, 2));
    await waitFor(() => expect(result.current.live).toBe(0));
    expect(calls(c)).toHaveLength(1);
    expect(result.current.rows.map((r) => r.status)).toEqual(['cancelled', 'cancelled']);
    expect(result.current.plan?.status).toBe('cancelled');
    expect(createProject).not.toHaveBeenCalled();
  });

  it('a batch of 1 after a planned batch clears the plan line', async () => {
    const c = planned(planOk());
    const { result } = setup();
    act(() => result.current.start(c, settings, 2));
    await waitFor(() => expect(result.current.live).toBe(0));
    expect(result.current.plan).not.toBeNull();
    act(() => result.current.start(c, settings, 1));
    expect(result.current.plan).toBeNull();
    await waitFor(() => expect(result.current.live).toBe(0));
  });
});

// fu 1044: a finished design's untouched built-in takes the remembered tape's price and length allowance, read at write time,
// never a judged field (thickness, tape width), so the written project faults exactly as the run that counted its issues.
describe('useGenerations: the remembered tape (fu 1044)', () => {
  const BANDED = { ...GOOD, parts: [{ ...GOOD.parts[0], size: { x: 10, y: 0.75, z: 10 }, bands: [{ edge: '+x', edging: 'veneer' }] }] };
  const banded = (): Promise<LlmResult> => Promise.resolve({ json: BANDED, assistantTurn: {}, usage });
  // Narrower than the 3/4" top: copying its width would fault the band the run judged sound.
  const narrow: BandType = { ...BUILT_IN_BAND, name: 'Birch tape', tapeWidth: 0.5, thickness: 0.02, lengthAllowance: 1, pricePerFoot: 0.35 };
  const withLibrary = (lib: readonly BandType[]) => {
    const hook = renderHook((p: { lib: readonly BandType[] }) => useGenerations({ onCreated: vi.fn(), onStorageVerdict: vi.fn(), bandLibrary: p.lib }), { initialProps: { lib } });
    return hook;
  };
  const written = (): SloydDocument => createProject.mock.calls[0][0] as SloydDocument;

  it('writes the price and length allowance only, and the issue count still holds', async () => {
    const { result } = withLibrary([narrow]);
    act(() => result.current.start(client(banded), settings, 1));
    await waitFor(() => expect(result.current.live).toBe(0));
    expect(result.current.rows[0]!.issues).toBe(0);
    expect(written().bandTypes).toEqual([{ ...BUILT_IN_BAND, lengthAllowance: 1, pricePerFoot: 0.35 }]);
    const top = written().boards[0] as Board; // a lone part: no Shape
    expect('bands' in top && top.bands.length).toBe(1);
    expect(bandFaults(top, written().bandTypes)).toEqual([]);
  });

  it('reads the library at write time, not at the click', async () => {
    let answer: (r: LlmResult) => void = () => {};
    const pending = () => new Promise<LlmResult>((res) => { answer = res; });
    const { result, rerender } = withLibrary([]);
    act(() => result.current.start(client(pending), settings, 1));
    rerender({ lib: [narrow] });
    await act(async () => { answer({ json: BANDED, assistantTurn: {}, usage }); });
    await waitFor(() => expect(result.current.live).toBe(0));
    expect(written().bandTypes[0]).toMatchObject({ pricePerFoot: 0.35, lengthAllowance: 1 });
  });

  it('writes the built-in untouched with no remembered tape (or a failed read, which App passes as [])', async () => {
    const { result } = withLibrary([{ id: 't', name: 'Tape', kind: 'tape', thickness: 0, lengthAllowance: 0.5, tapeWidth: 0.875, pricePerFoot: 0.4 }]);
    act(() => result.current.start(client(banded), settings, 1));
    await waitFor(() => expect(result.current.live).toBe(0));
    expect(written().bandTypes).toEqual([BUILT_IN_BAND]);
  });
});
