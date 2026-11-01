import { describe, expect, it } from 'vitest';
import { buildCutList, createBoard, createDocument, flatDocument } from './document';
import { applyDovetails, dovetailPlan } from './dovetails';
import { applyBoxJoints, boxJointPlan } from './boxJoints';
import { dovetailsOf } from './dovetailModel';
import { dovetailBenches } from './dovetailBench';
import { worldParts } from './tree';
import { IMPERIAL, type Units } from '../units/length';
import type { Board, SloydDocument } from './types';

/**
 * Uneven corners, the final-review fix (spec Amended (build) UC-SD4 as corrected): identical uneven drawers store
 * IDENTICAL plain margins wherever they sit, so the cut list (which compares exactly, inv 40) groups their Fronts. The
 * margins are recorded at the source (`planCorners`' `Corner.uneven`): one-sided, the non-zero margin is the two parts'
 * stored J sizes' difference; two-sided, `below` is snapped to the display lattice (1/64", 0.1 mm) when within 1e-9 of it
 * and `above` is the size difference less it. Every oracle here is the INPUT geometry: the drawers are built identical.
 */

const METRIC: Units = { display: 'metric-mm', precision: 1 };
const mm = (v: number) => v / 25.4;
type Kind = 'dovetails' | 'box';

/**
 * One butt drawer, `n` its suffix ('' or ' 2', …), its sides `h` tall at world Y `y`: Front/Back on edge along X (thickness
 * `t` on Z) between the sides, on edge turned 90 along Z (thickness `t` on X). The Front stands `below` lower and `above`
 * higher than its sides (its width `h + below + above`, its Y `y − below`). Drawer `z` sits at Z `z`.
 */
function drawer(n: string, y: number, z: number, o: { h: number; t: number; iw: number; id: number; below: number; above: number }): Board[] {
  const { h, t, iw, id, below, above } = o;
  const fb = (i: string, name: string, zz: number, tall: boolean) => createBoard({
    id: `${i}${n.trim()}`, name: `${name}${n}`, posture: 'on-edge', rotation: 0, length: iw,
    width: tall ? h + below + above : h, thickness: t, position: [t, tall ? y - below : y, z + zz],
  });
  const side = (i: string, name: string, x: number) => createBoard({
    id: `${i}${n.trim()}`, name: `${name}${n}`, posture: 'on-edge', rotation: 90, length: id + 2 * t, width: h, thickness: t,
    position: [x, y, z],
  });
  return [fb('f', 'Front', 0, true), fb('b', 'Back', id + t, false), side('l', 'Side left', 0), side('r', 'Side right', iw + t)];
}

const ok = <P,>(p: P | string): P => {
  if (typeof p === 'string') throw new Error(p);
  return p;
};
/** Joint every part of `doc` with `kind` (`w` the finger width for box joints). */
function jointAll(doc: SloydDocument, kind: Kind, w: number): SloydDocument {
  const ids = doc.boards.map((b) => b.id);
  return kind === 'dovetails'
    ? applyDovetails(doc, ok(dovetailPlan(doc, ids, { slope: 8, count: null, swap: false })))
    : applyBoxJoints(doc, ok(boxJointPlan(doc, ids, { width: w, swap: false })));
}
const part = (doc: SloydDocument, id: string) => worldParts(doc).find((b) => b.id === id)!;
/** What the cut list compares on the Front, ids aside: its dovetails, or its cuts (box joints, inv 40). */
const frontKey = (b: Board, kind: Kind) => JSON.stringify(kind === 'dovetails'
  ? dovetailsOf(b).map(({ id: _id, ...rest }) => rest)
  : b.cuts.map(({ id: _id, ...rest }) => rest));
const rowsNamed = (doc: SloydDocument, prefix: string) =>
  buildCutList(flatDocument(doc)).groups.flatMap((g) => g.rows).filter((r) => r.names.some((x) => x.startsWith(prefix)));

/** The reviewer's metric chest: `count` identical drawers 180 mm apart on Y, 140 mm sides, the Front 10 mm proud above and
 *  below, 18 mm stock. Box joints at 13 mm (an odd count over 140 mm). */
const CHEST = { h: mm(140), t: mm(18), iw: mm(400), id: mm(450), below: mm(10), above: mm(10) };
const chest = (count: number): SloydDocument => ({
  ...createDocument('Chest'), units: METRIC,
  boards: Array.from({ length: count }, (_, i) => drawer(i === 0 ? '' : ` ${i + 1}`, i * mm(180), 0, CHEST)).flat(),
});

describe.each(['dovetails', 'box'] as Kind[])('uneven margins at the source (%s): identical drawers group', (kind) => {
  const W = mm(13);

  it.each([2, 4])('a metric chest of %i identical drawers: ONE Front row, ×N, beside the Sides and Backs', (count) => {
    const out = jointAll(chest(count), kind, W);
    const fronts = rowsNamed(out, 'Front');
    expect(fronts).toHaveLength(1);
    expect(fronts[0]!.qty).toBe(count);
    const sides = rowsNamed(out, 'Side');
    expect(sides).toHaveLength(1);
    expect(sides[0]!.qty).toBe(2 * count);
    expect(rowsNamed(out, 'Back')).toHaveLength(1);
    // The plain wood is really there (the margins are stored on the Front), so this is the uneven path.
    const f = part(out, 'f');
    if (kind === 'dovetails') {
      for (const d of dovetailsOf(f)) {
        expect(Math.abs(d.plainMin! - mm(10))).toBeLessThanOrEqual(1e-9);
        expect(Math.abs(d.plainMax! - mm(10))).toBeLessThanOrEqual(1e-9);
      }
      // One bench drawing for every drawer: the benches the tail part's row draws are the same for each Side.
      const benches = new Set(worldParts(out).filter((b) => b.name.startsWith('Side'))
        .map((b) => JSON.stringify(dovetailBenches(b, METRIC))));
      expect(benches.size).toBe(1);
      expect(rowsNamed(out, '').filter((r) => r.benches !== undefined)).toHaveLength(1);
    }
  });

  /** One drawer at Y `y`, alone in its document, its Front's comparable fields after jointing. */
  const keyAt = (units: Units, y: number, o: { h: number; t: number; below: number; above: number }, w: number) => {
    const doc: SloydDocument = {
      ...createDocument('Drawer'), units, boards: drawer('', y, 0, { ...o, iw: 12, id: 16 }),
    };
    return frontKey(part(jointAll(doc, kind, w), 'f'), kind);
  };
  const SWEEP = Array.from({ length: 400 }, (_, k) => k * 0.37);

  it.each([
    ['imperial, one-sided (0.7" above)', IMPERIAL, { h: 5.25, t: 0.75, below: 0, above: 0.7 }, 0.75],
    ['imperial, one-sided (0.3" below)', IMPERIAL, { h: 5.25, t: 0.75, below: 0.3, above: 0 }, 0.75],
    ['imperial, two-sided on the lattice (19/64" below, 45/64" above)', IMPERIAL, { h: 5.25, t: 0.75, below: 19 / 64, above: 45 / 64 }, 0.75],
    ['metric, one-sided (10 mm above)', METRIC, { h: mm(140), t: mm(18), below: 0, above: mm(10) }, mm(13)],
    ['metric, two-sided on the lattice (10 mm, 10.3 mm)', METRIC, { h: mm(140), t: mm(18), below: mm(10), above: mm(10.3) }, mm(13)],
  ] as [string, Units, { h: number; t: number; below: number; above: number }, number][])(
    'the 400-height sweep, %s: one stored margin set', (_name, units, o, w) => {
      const keys = new Set(SWEEP.map((y) => keyAt(units, y, o, w)));
      expect(keys.size).toBe(1);
    });
});
