import { describe, expect, it } from 'vitest';
import { flatDocument } from '../../document/document';
import type { Board, FlatDocument, SloydDocument } from '../../document/document';
import { squareStoolDocument } from '../../document/stoolFixture';
import { sameJoined } from './unjoin';
import { biscuitCarcase, biscuitMiterFrameWithPanel, keyedBoxBottomUnder, splinedBoxBottomUnder } from './slotJoineryFixtures';

/**
 * fu 970 D5: `sameJoined` (the read-back gate) compares the stored joint features, so a read-back that moves a slot, a
 * kerf, a mortise or a rect tenon is refused instead of passing unseen.
 */
type Key = 'mortises' | 'rectTenons' | 'miterSlots' | 'miterKeys' | 'biscuitSlots';

/** `flat` with entry 0 of `kind` on the first part carrying one moved by 0.25 in `field`. */
function shifted(flat: FlatDocument, kind: Key, field: string): FlatDocument {
  const copy = structuredClone(flat);
  const part = copy.boards.find((b) => (b[kind]?.length ?? 0) > 0);
  if (!part) throw new Error(`no part carries ${kind}`);
  const e = part[kind]![0] as unknown as Record<string, number>;
  if (typeof e[field] !== 'number') throw new Error(`${kind}[0].${field} is not a number`);
  e[field] += 0.25;
  return copy;
}

const mortise = { id: 'm1', face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station: 2, acrossFrom: 'min', inset: 0.5, long: 1, short: 0.25, depth: 0.5 } as const;
const rectTenon = { id: 'r1', end: 'min', length: 1, width: 1, widthFrom: 'min', widthInset: 0.25, thickness: 0.5, thicknessFrom: 'min', thicknessInset: 0.25 } as const;
const stoolWith = (patch: Partial<Board>): FlatDocument => {
  const doc: SloydDocument = squareStoolDocument();
  const flat = flatDocument(doc);
  return { ...flat, boards: flat.boards.map((b, i) => (i === 0 ? { ...b, ...patch } : b)) };
};

const cases: [string, FlatDocument, Key, string][] = [
  ['a miter slot station', flatDocument(splinedBoxBottomUnder()), 'miterSlots', 'station'],
  ['a miter key kerf at', flatDocument(keyedBoxBottomUnder()), 'miterKeys', 'at'],
  ['a face biscuit slot station', flatDocument(biscuitCarcase()), 'biscuitSlots', 'station'],
  ['a mortise station', stoolWith({ mortises: [{ ...mortise }] }), 'mortises', 'station'],
  ['a rect tenon offset', stoolWith({ rectTenons: [{ ...rectTenon }] }), 'rectTenons', 'widthInset'],
];

describe('sameJoined compares stored joint features', () => {
  it.each(cases)('refuses %s moved by 1/4"', (_n, flat, kind, field) => {
    expect(sameJoined(flat, structuredClone(flat))).toBe(true);
    expect(sameJoined(flat, shifted(flat, kind, field))).toBe(false);
  });
  it('a biscuit miter slot is compared too', () => {
    const flat = flatDocument(biscuitMiterFrameWithPanel());
    expect(sameJoined(flat, structuredClone(flat))).toBe(true);
    expect(sameJoined(flat, shifted(flat, 'miterSlots', 'station'))).toBe(false);
  });
  it('numbers within the tolerance are the same; a dropped entry or changed enum is not', () => {
    const flat = stoolWith({ mortises: [{ ...mortise }] });
    const near = structuredClone(flat);
    near.boards[0]!.mortises![0]!.station += 1e-12;
    expect(sameJoined(flat, near)).toBe(true);
    const enumChanged = structuredClone(flat);
    enumChanged.boards[0]!.mortises![0]!.from = 'min';
    expect(sameJoined(flat, enumChanged)).toBe(false);
    const dropped = structuredClone(flat);
    delete dropped.boards[0]!.mortises;
    expect(sameJoined(flat, dropped)).toBe(false);
  });
  it('a key present as undefined reads as absent (fu 978 (l)); a defined value against an absent key does not', () => {
    const flat = stoolWith({ mortises: [{ ...mortise }] });
    const undef = structuredClone(flat);
    (undef.boards[0]!.mortises![0] as unknown as Record<string, unknown>).through = undefined;
    expect(sameJoined(flat, undef)).toBe(true);
    expect(sameJoined(undef, flat)).toBe(true);
    const defined = structuredClone(flat);
    (defined.boards[0]!.mortises![0] as unknown as Record<string, unknown>).through = true;
    expect(sameJoined(undef, defined)).toBe(false);
  });
  it('ids are ignored, a longer list, an extra key and a different key set are not the same', () => {
    const flat = stoolWith({ mortises: [{ ...mortise }] });
    const fresh = structuredClone(flat);
    fresh.boards[0]!.mortises![0]!.id = 'minted';
    expect(sameJoined(flat, fresh)).toBe(true);
    const longer = structuredClone(flat);
    longer.boards[0]!.mortises!.push({ ...mortise, id: 'm2' });
    expect(sameJoined(flat, longer)).toBe(false);
    expect(sameJoined(longer, flat)).toBe(false);
    const extra = structuredClone(flat);
    (extra.boards[0]!.mortises![0] as unknown as Record<string, unknown>).twist = 0.1;
    expect(sameJoined(flat, extra)).toBe(false);
    expect(sameJoined(extra, flat)).toBe(false);
    // Same key COUNT, different key: an undefined-valued key in one list is not the other's present one.
    const a = structuredClone(flat);
    const b = structuredClone(flat);
    (a.boards[0]!.mortises![0] as unknown as Record<string, unknown>).twist = undefined;
    (b.boards[0]!.mortises![0] as unknown as Record<string, unknown>).through = true;
    expect(sameJoined(a, b)).toBe(false);
  });
});
