import { BrowserStorageAdapter } from './browser';

/** The key, spelled out: a test reads what is stored, never the module's own constant. */
const LABELS_KEY = 'sloyd.labels.v1';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  full = false;
  broken = false;
  get length() { return this.map.size; }
  clear() { this.map.clear(); }
  key(i: number) { return [...this.map.keys()][i] ?? null; }
  getItem(k: string) { if (this.broken) throw new Error('SecurityError'); return this.map.get(k) ?? null; }
  removeItem(k: string) { this.map.delete(k); }
  setItem(k: string, v: string) {
    if (this.full) throw Object.assign(new Error('QuotaExceededError'), { name: 'QuotaExceededError' });
    this.map.set(k, v);
  }
}

describe('label stock storage (fu 529)', () => {
  it('reads null when nothing is stored, and writes nothing on a read', async () => {
    const store = new MemoryStorage();
    expect(await new BrowserStorageAdapter(store).getLabelStock()).toBeNull();
    expect(store.length).toBe(0);
  });

  it('round-trips the id under its own key', async () => {
    const store = new MemoryStorage();
    const a = new BrowserStorageAdapter(store);
    expect(await a.setLabelStock('avery-5163')).toBe(true);
    expect(JSON.parse(store.getItem(LABELS_KEY)!)).toEqual({ layout: 1, stock: 'avery-5163' });
    expect(await a.getLabelStock()).toBe('avery-5163');
  });

  it.each([
    ['not JSON', '{'],
    ['an array', '[]'],
    ['another layout', JSON.stringify({ layout: 2, stock: 'avery-5160' })],
    ['a non-string stock', JSON.stringify({ layout: 1, stock: 5160 })],
    ['an empty stock', JSON.stringify({ layout: 1, stock: '' })],
  ])('an unusable value (%s) reads as null, never throws', async (_n, raw) => {
    const store = new MemoryStorage();
    store.setItem(LABELS_KEY, raw);
    expect(await new BrowserStorageAdapter(store).getLabelStock()).toBeNull();
  });

  it('a full or unreadable store: the write says false, the read says null, neither throws', async () => {
    const store = new MemoryStorage();
    const a = new BrowserStorageAdapter(store);
    store.full = true;
    expect(await a.setLabelStock('l7160')).toBe(false);
    store.full = false;
    await a.setLabelStock('l7160');
    store.broken = true;
    expect(await a.getLabelStock()).toBeNull();
  });
});

describe('the typed label stock (fu 528)', () => {
  const g = { page: 'letter' as const, cols: 2, rows: 5, width: 4, height: 2, top: 0.5, left: 0.15625, colPitch: 4.1875, rowPitch: 2 };
  it('round-trips beside the id; each write keeps the other', async () => {
    const store = new MemoryStorage();
    const a = new BrowserStorageAdapter(store);
    expect(await a.setLabelStock('custom')).toBe(true);
    expect(await a.setCustomLabelStock(g)).toBe(true);
    expect(await a.setLabelStock('l7160')).toBe(true);
    expect(JSON.parse(store.getItem(LABELS_KEY)!)).toEqual({ layout: 1, stock: 'l7160', custom: g });
    expect(await a.getCustomLabelStock()).toEqual(g);
    expect(await a.getLabelStock()).toBe('l7160');
  });
  it('a fu 529 record (no custom) reads none; nothing stored reads none', async () => {
    const store = new MemoryStorage();
    expect(await new BrowserStorageAdapter(store).getCustomLabelStock()).toBeNull();
    store.setItem(LABELS_KEY, JSON.stringify({ layout: 1, stock: 'avery-5160' }));
    expect(await new BrowserStorageAdapter(store).getCustomLabelStock()).toBeNull();
  });
  it.each([
    ['another page', { ...g, page: 'legal' }],
    ['a fractional column count', { ...g, cols: 2.5 }],
    ['no rows', { ...g, rows: 0 }],
    ['a zero width', { ...g, width: 0 }],
    ['a negative margin', { ...g, top: -0.1 }],
    ['a negative left margin', { ...g, left: -0.1 }],
    ['a non-finite pitch', { ...g, colPitch: null }],
  ])('a malformed typed stock (%s) reads as none, never throws', async (_n, c) => {
    const store = new MemoryStorage();
    store.setItem(LABELS_KEY, JSON.stringify({ layout: 1, stock: 'custom', custom: c }));
    expect(await new BrowserStorageAdapter(store).getCustomLabelStock()).toBeNull();
  });
  it('stores exactly the geometry, even when handed a whole stock (id, name and unit never leak)', async () => {
    const store = new MemoryStorage();
    await new BrowserStorageAdapter(store).setCustomLabelStock({ ...g, id: 'custom', name: 'x', unit: 'in' } as typeof g);
    expect(JSON.parse(store.getItem(LABELS_KEY)!).custom).toEqual(g);
  });
  it('a margin of 0 is kept', async () => {
    const store = new MemoryStorage();
    store.setItem(LABELS_KEY, JSON.stringify({ layout: 1, custom: { ...g, left: 0 } }));
    expect(await new BrowserStorageAdapter(store).getCustomLabelStock()).toEqual({ ...g, left: 0 });
  });
});

