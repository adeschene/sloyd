import { describe, expect, it } from 'vitest';
import { biscuitLens, miterSlotLines, slotFace, slotHull, slotPlanes, slotVoid } from './miterSlots';
import { miterCut, miterRatio, type MiterFields } from './angleCuts';
import { biscuitSpec } from './biscuitModel';
import { biscuitFrame } from './biscuitFixtures';
import { createBoard } from './document';
import type { AngleCut, Board, BiscuitSize, CutFrom, MiterSlot } from './types';
import snapshotRaw from './miterSlots.lensIdentity.snapshot.json?raw';

/*
 * Butt biscuits Task 2 (spec §3, "The lens stays ONE reader"): the miter slot's lens readers pinned BIT FOR BIT, recorded from the
 * code BEFORE the lens core was factored out (`lensOn`): both kinds of `biscuitLens`, `slotHull`, `slotPlanes`, `slotVoid` and
 * `miterSlotLines` (clean and clipped), for every biscuit slot of `biscuitFixtures.ts` (at each size) and more, a plain stopped
 * and a through slot included. Every number is compared exactly (its shortest round-trip text, `-0` told apart), so a refactor
 * that moves one ulp fails here. Each reader's numbers are stored as one comma-joined string.
 */

function mitered(dims: { length: number; width: number; thickness: number }, f: MiterFields): Board {
  const b = createBoard({ name: 'P', ...dims });
  return { ...b, angleCuts: [{ id: 'm', ...miterCut(f, b) } as AngleCut] };
}

/** A slot at `size`'s numbers, centred on the face, encoded from min/min, or from max/max at the same place. */
function slotOn(b: Board, end: CutFrom, size: BiscuitSize, o: { max?: boolean; inset?: number; long?: number; depth?: number; station?: number } = {}): MiterSlot {
  const f = slotFace(b, end)!;
  const sp = biscuitSpec(size);
  const long = o.long ?? sp.long;
  const station = o.station ?? (f.U - long) / 2;
  const inset = o.inset ?? (f.V - sp.short) / 2;
  const side: CutFrom = o.max ? 'max' : 'min';
  return {
    id: 's', end, stationFrom: side, station: o.max ? f.U - station - long : station, long,
    insetFrom: side, inset: o.max ? f.V - inset - sp.short : inset, short: sp.short, depth: o.depth ?? sp.depth, biscuit: size,
  };
}

const ENDS: CutFrom[] = ['min', 'max'];

function cases(): { label: string; b: Board; s: MiterSlot }[] {
  const out: { label: string; b: Board; s: MiterSlot }[] = [];
  // Every biscuit slot of `biscuitFixtures.ts` (the frame's eight, at each size), then frame and case miters at 45° and 30° beside it.
  for (const size of ['0', '10', '20'] as const) {
    for (const b of biscuitFrame(size)) for (const s of b.miterSlots!) out.push({ label: `frame #${size} ${b.id} ${s.id}`, b, s });
  }
  for (const ratio of [1, miterRatio(30)]) {
    for (const end of ENDS) {
      const fr = mitered({ length: 20, width: 3, thickness: 0.75 }, { end, across: 'width', longSide: end, ratio });
      out.push({ label: `mitered frame ${ratio} ${end}`, b: fr, s: slotOn(fr, end, '10') });
      const cs = mitered({ length: 20, width: 10, thickness: 0.75 }, { end, across: 'thickness', longSide: 'min', ratio });
      out.push({ label: `mitered case ${ratio} ${end}`, b: cs, s: slotOn(cs, end, '20') });
    }
  }
  const fr = mitered({ length: 20, width: 3, thickness: 0.75 }, { end: 'max', across: 'width', longSide: 'max', ratio: 1 });
  out.push({ label: 'max-encoded off-centre', b: fr, s: slotOn(fr, 'max', '10', { max: true, inset: 0.1, station: 0.7 }) });
  const cs = mitered({ length: 20, width: 10, thickness: 0.75 }, { end: 'min', across: 'thickness', longSide: 'max', ratio: 1 });
  out.push({ label: 'max-encoded case #0', b: cs, s: slotOn(cs, 'min', '0', { max: true, station: 2.25 }) });
  // No positive depth: the box-outline branch; a mouth run off the face: the clipped lines.
  out.push({ label: 'degenerate depth 0', b: fr, s: slotOn(fr, 'max', '10', { depth: 0 }) });
  out.push({ label: 'off the face', b: fr, s: slotOn(fr, 'max', '10', { station: 3 }) });
  // A plain stopped slot and a through slot: no lens (null), and their hull, planes, void and lines pinned as well, so the lens
  // refactor cannot move a non-biscuit slot either.
  const { biscuit: _b, ...plain } = slotOn(fr, 'max', '10', { station: 0.6 });
  void _b;
  out.push({ label: 'plain stopped slot', b: fr, s: plain });
  out.push({ label: 'through slot', b: fr, s: { id: 't', end: 'max', through: true, insetFrom: 'min', inset: 0.25, short: 0.125, depth: 0.4 } });
  return out;
}

/** Every number reachable from `x`, in key order, as its exact text (`String` round-trips a double; `-0` is told apart). */
function numbers(x: unknown, out: string[] = []): string[] {
  if (typeof x === 'number') out.push(Object.is(x, -0) ? '-0' : String(x));
  else if (x === null || x === undefined) out.push(String(x));
  else if (Array.isArray(x)) x.forEach((y) => numbers(y, out));
  else if (typeof x === 'object') for (const k of Object.keys(x as object)) numbers((x as Record<string, unknown>)[k], out);
  return out;
}

function readers(b: Board, s: MiterSlot) {
  return {
    judged: biscuitLens(b, s, 'judged'), drawn: biscuitLens(b, s, 'drawn'),
    hull: slotHull(b, s), planes: slotPlanes(b, s), void: slotVoid(b, s),
    clean: miterSlotLines(b, s, true), clipped: miterSlotLines(b, s, false),
  };
}

function actual(): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  for (const { label, b, s } of cases()) {
    const r = readers(b, s);
    out[label] = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, numbers(v).join(',')]));
  }
  return out;
}

describe('the miter biscuit lens readers, bit for bit (recorded before the lens core, butt biscuits Task 2)', () => {
  const snap = JSON.parse(snapshotRaw) as Record<string, Record<string, string>>;
  const got = actual();

  it('covers every recorded case and no other', () => {
    expect(Object.keys(got)).toEqual(Object.keys(snap));
    expect(Object.keys(got).length).toBe(38);
  });

  it.each(Object.keys(snap))('%s', (label) => {
    for (const k of Object.keys(snap[label]!)) {
      const want = snap[label]![k]!.split(',');
      const have = got[label]![k]!.split(',');
      expect(have.length, k).toBe(want.length);
      have.forEach((v, i) => expect(v, `${k}[${i}]`).toBe(want[i]));
    }
  });
});
