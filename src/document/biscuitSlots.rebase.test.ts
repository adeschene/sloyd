import { describe, expect, it } from 'vitest';
import { createBoard } from './document';
import type { BiscuitSlot, Board } from './types';
import { biscuitSpec } from './biscuitModel';
import { faceSlotPrism, rebaseBiscuitSlots, storableBiscuitSlot } from './biscuitSlots';
import { axisDimensions } from './geometry';
import { toWorld } from './snapPoints';
import { resizeEnd } from './resizeEnd';

/*
 * Fu 857: a part end's move (`resizeEnd`) keeps every face biscuit slot where it is in the wood, as it keeps hole rows and
 * mortises (`rebaseMortises`' rule): a `station` measured from the moved end along that dimension, or an `inset` measured from it
 * across, shifts by the amount; a slot ON the moved end's face moves with the face (its numbers are measured in that face's plane,
 * and the end rule still refuses a joint there); every other slot is the same object.
 */
const SP = biscuitSpec('20');
const slot = (over: Partial<BiscuitSlot>): BiscuitSlot => ({
  id: 'bs', face: 'thickness', from: 'min', along: 'width', alongFrom: 'min', station: 2, long: SP.long,
  acrossFrom: 'min', inset: 3, short: SP.short, depth: SP.depth, biscuit: '20', ...over,
});

describe('rebaseBiscuitSlots (fu 857)', () => {
  const A = slot({ id: 'a', along: 'length', alongFrom: 'min', station: 3, acrossFrom: 'min', inset: 1 });   // station from length min
  const B = slot({ id: 'b', along: 'width', acrossFrom: 'min', inset: 3 });                                  // inset from length min
  const C = slot({ id: 'c', along: 'width', acrossFrom: 'max', inset: 3 });                                  // inset from length max
  const D = slot({ id: 'd', face: 'length', from: 'min', along: 'width', acrossFrom: 'min', inset: 0.2 });   // on the length min end
  const E = slot({ id: 'e', along: 'length', alongFrom: 'max', station: 3, acrossFrom: 'min', inset: 1 });   // station from length max
  const SS = [A, B, C, D, E];

  it('a station or inset measured from the moved end shifts by the amount; the rest are the same objects', () => {
    const out = rebaseBiscuitSlots(SS, 'length', 'min', 0.5);
    expect(out[0]).toEqual({ ...A, station: 3.5 });
    expect(out[1]).toEqual({ ...B, inset: 3.5 });
    expect(out[2]).toBe(C);
    expect(out[3]).toBe(D);
    expect(out[4]).toBe(E);
    // Entries are replaced, never mutated (flat twins and Shapes share them).
    expect(A.station).toBe(3);
    expect(B.inset).toBe(3);
  });

  it('the max end: the other two shift', () => {
    const out = rebaseBiscuitSlots(SS, 'length', 'max', -0.25);
    expect(out[0]).toBe(A);
    expect(out[1]).toBe(B);
    expect(out[2]).toEqual({ ...C, inset: 2.75 });
    expect(out[3]).toBe(D);
    expect(out[4]).toEqual({ ...E, station: 2.75 });
  });

  it('the SAME array when nothing moves (a width move here touches none)', () => {
    const only = [C, D];
    expect(rebaseBiscuitSlots(only, 'length', 'min', 0.5)).toBe(only);
    expect(rebaseBiscuitSlots(SS, 'width', 'max', 0.5)).toBe(SS);
  });

  it('a slot on the moved dimension\'s OTHER face (face === d, the far end) is the same object', () => {
    const far = slot({ id: 'f', face: 'length', from: 'max', along: 'width', acrossFrom: 'min', inset: 0.2 });
    const list = [far];
    expect(rebaseBiscuitSlots(list, 'length', 'min', 0.5)).toBe(list);
  });
});

describe('storableBiscuitSlot (fu 857: the loader\'s numbers, validateBiscuitSlots)', () => {
  it('station and inset at or above 0 are storable; below 0 is not (a trim cut the slot off)', () => {
    expect(storableBiscuitSlot(slot({ station: 0, inset: 0 }))).toBe(true);
    expect(storableBiscuitSlot(slot({ station: -1e-12 }))).toBe(false);
    expect(storableBiscuitSlot(slot({ inset: -0.5 }))).toBe(false);
  });
});

/** The slot's mouth corners in world space. */
const worldMouth = (b: Board, s: BiscuitSlot) =>
  faceSlotPrism(b, s).mouth.map((p) => toWorld(b, { length: p[0]!, width: p[1]!, thickness: p[2]! }));

describe('resizeEnd keeps face slots in their world place (fu 857)', () => {
  // A carcase side, upright along Y, 30" × 12" × 3/4"; slots on its broad face, set out from each end and across.
  const part = (ss: BiscuitSlot[]): Board => createBoard({
    id: 'p', name: 'Side', posture: 'upright', rotation: 0, length: 30, width: 12, thickness: 0.75, position: [0, 0, 0], biscuitSlots: ss,
  });
  const cases: [string, BiscuitSlot][] = [
    ['station from the min end', slot({ along: 'length', alongFrom: 'min', station: 5, acrossFrom: 'min', inset: 4 })],
    ['station from the max end', slot({ along: 'length', alongFrom: 'max', station: 5, acrossFrom: 'max', inset: 4 })],
    ['inset from the min end', slot({ along: 'width', alongFrom: 'min', station: 3, acrossFrom: 'min', inset: 8 })],
    ['inset from the max end', slot({ along: 'width', alongFrom: 'max', station: 3, acrossFrom: 'max', inset: 8 })],
  ];
  for (const [name, sl] of cases) {
    for (const side of [-1, 1] as const) {
      for (const amount of [0.75, -0.5]) {
        it(`${name}: the ${side < 0 ? 'min' : 'max'} side ${amount > 0 ? 'grows' : 'shrinks'}, the mouth stays put`, () => {
          const b = part([sl]);
          const was = worldMouth(b, sl);
          const k = axisDimensions(b).indexOf('length');
          resizeEnd(b, k, side, amount);
          const now = worldMouth(b, b.biscuitSlots![0]!);
          now.forEach((p, i) => p.forEach((x, j) => expect(x).toBeCloseTo(was[i]![j]!, 12)));
        });
      }
    }
  }

  it('a face-slot-free part gets no key (G5)', () => {
    const b = createBoard({ id: 'p', name: 'Side', posture: 'upright', rotation: 0, length: 30, width: 12, thickness: 0.75, position: [0, 0, 0] });
    resizeEnd(b, axisDimensions(b).indexOf('length'), 1, 0.5);
    expect('biscuitSlots' in b).toBe(false);
  });

  it('nothing moved: the stored array is kept (identity feeds memos and write-back, BB-R4)', () => {
    const sl = slot({ along: 'width', acrossFrom: 'max', inset: 8 });
    const b = part([sl]);
    const list = b.biscuitSlots;
    resizeEnd(b, axisDimensions(b).indexOf('length'), -1, 0.5);   // inset is from the max end: the min end's move leaves it
    expect(b.biscuitSlots).toBe(list);
  });

  it('two slots from the same side keep their canonical order (both shift: a rebase never reorders)', () => {
    const x = slot({ id: 'x', along: 'length', alongFrom: 'min', station: 2, acrossFrom: 'min', inset: 4 });
    const y = slot({ id: 'y', along: 'length', alongFrom: 'min', station: 4, acrossFrom: 'max', inset: 4 });
    const b = part([x, y]);
    expect(b.biscuitSlots!.map((s) => s.id)).toEqual(['x', 'y']);
    resizeEnd(b, axisDimensions(b).indexOf('length'), -1, 3);
    expect(b.biscuitSlots!.map((s) => [s.id, s.station])).toEqual([['x', 5], ['y', 7]]);
  });
});
