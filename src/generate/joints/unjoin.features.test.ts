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

/** `flat` with entry 0 of `kind` on the part `name` (the first part carrying one when omitted) moved by 0.25 in `field`. */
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
});
