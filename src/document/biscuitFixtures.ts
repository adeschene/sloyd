import type { Board, MiterSlot } from './types';
import type { BiscuitSize } from './types';
import { slotFace } from './miterSlots';
import { biscuitSpec } from './biscuitModel';
import { rail, stile } from './splineFixtures';

// Test-only (never import from app code): the biscuited four-corner frame the biscuit joint tests share. splineFixtures' stile/rail
// at width 2 (a #10's 2.36" chord does not fit the 1.5" frame's face), one centred fault-free slot per end, every slot `size`.

export function centredBiscuitSlot(b: Board, id: string, end: 'min' | 'max', size: BiscuitSize): MiterSlot {
  const spec = biscuitSpec(size);
  const U = slotFace(b, end)!.U;
  return {
    id, end, stationFrom: 'min', station: (U - spec.long) / 2, long: spec.long, insetFrom: 'min', inset: (b.thickness - spec.short) / 2,
    short: spec.short, depth: spec.depth, biscuit: size,
  };
}

/** The frame's four parts (ids L, R, T, B), each end carrying a centred `size` biscuit slot: four joints, one pair each. */
export function biscuitFrame(size: BiscuitSize = '10'): Board[] {
  const w = 2;
  const parts = [stile('L', 'Left', 0, -1, { width: w }), stile('R', 'Right', 10, 1, { width: w }), rail('T', 'Top', true, { width: w }), rail('B', 'Bottom', false, { width: w })];
  return parts.map((b) => ({ ...b, miterSlots: (['min', 'max'] as const).map((e) => centredBiscuitSlot(b, `k${e}`, e, size)) }));
}
