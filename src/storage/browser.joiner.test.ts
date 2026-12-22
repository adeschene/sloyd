import { BrowserStorageAdapter } from './browser';

/** The key, spelled out: a test reads what is stored, never the module's own constant. */
const KEY = 'sloyd.joiner.v1';
const reader = (raw?: string) => { localStorage.clear(); if (raw !== undefined) localStorage.setItem(KEY, raw); return new BrowserStorageAdapter(localStorage); };
afterEach(() => localStorage.clear());

describe('the small biscuit sizes the shop has (fu 860)', () => {
  it('none until ticked, and a read writes nothing', async () => {
    expect(await reader().getSmallBiscuits()).toEqual([]);
    expect(localStorage.length).toBe(0);
  });

  it('round-trips under its own key, larger first; none ticked is stored as none', async () => {
    const a = reader();
    expect(await a.setSmallBiscuits(['FF', 'H9'])).toBe(true);
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ layout: 1, small: ['H9', 'FF'] });
    expect(await a.getSmallBiscuits()).toEqual(['H9', 'FF']);
    await a.setSmallBiscuits([]);
    expect(await a.getSmallBiscuits()).toEqual([]);
  });

  it.each([
    ['not JSON', '{', []], ['null', 'null', []], ['an array', '[]', []], ['another layout', '{"layout":2,"small":["FF"]}', []],
    ['not a list', '{"layout":1,"small":"FF"}', []], ['a standard size and a stranger', '{"layout":1,"small":["20","XX","FF"]}', ['FF']],
  ])('%s reads as what is usable', async (_n, raw, want) => {
    expect(await reader(raw).getSmallBiscuits()).toEqual(want);
  });

  it('no storage: reads none, and a write says false', async () => {
    const a = new BrowserStorageAdapter(null);
    expect(await a.getSmallBiscuits()).toEqual([]);
    expect(await a.setSmallBiscuits(['FF'])).toBe(false);
  });

  it('a full store says false, and never throws', async () => {
    const full = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } } as unknown as Storage;
    expect(await new BrowserStorageAdapter(full).setSmallBiscuits(['FF'])).toBe(false);
  });
});
