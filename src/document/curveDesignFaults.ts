import type { Board, CurveCut, FlatDocument } from './types';
import type { CurveFault } from './curves';
import type { Units } from '../units/length';
import type { Violation } from './designCheck';
import { archFields, bowFields, cornerFields, curveFaults, uvDims } from './curves';
import { curveFaultText } from './curveText';
import { edgeName, endWord } from './holeText';
import { localToDir } from './taperWorld';
import { worldCurves } from './curveWorld';
import { NONE_CARRIED, type CarriedFeatures } from './featureCarry';

/**
 * Where a curve is, in the design's words (`dirs[0]` for an arch or a bow, the two faces for a corner, as `worldCurves`
 * writes them, then its world values in decimal inches, so two curves of one kind on one edge read, key and dedupe apart —
 * profiles' stopped-span precedent) and in the bench's (`edgeName`, as `curveLine` names it). Kind `curve`: no design form
 * (never on an authored part, which is the only part judged; kept so a fault is never under-reported).
 */
function placeOf(b: Board, c: CurveCut): { kind: string; world: string; bench: string } {
  const w = worldCurves({ ...b, curves: [c] })?.[0];
  const n = (x: number) => +x.toFixed(3);
  const arch = archFields(c) ?? bowFields(c, b);
  if (w && w.kind !== 'corner' && arch) {
    const side = uvDims(c.through).find((d) => d !== arch.along)!;
    const values = w.kind === 'arch' ? ` from ${n(w.values[0]!)} to ${n(w.values[1]!)}` : ` rising ${n(w.values[0]!)}`;
    return { kind: w.kind, world: `${w.dirs[0]!}${values}`, bench: edgeName({ dim: side, side: arch.side }) };
  }
  const corner = cornerFields(c);
  if (w && w.kind === 'corner' && corner) {
    const [u, v] = uvDims(c.through);
    return { kind: 'corner', world: `${w.dirs[0]}/${w.dirs[1]} of radius ${n(w.values[0]!)}`, bench: `${edgeName({ dim: u, side: corner.uFrom })} and ${edgeName({ dim: v, side: corner.vFrom })}` };
  }
  return { kind: 'curve', world: `its ${c.through}`, bench: `its ${c.through}` };
}

/** A fault in the MODEL's words (the controller's ruling): the edge it runs past as a world direction (`localToDir`), never
 *  the part's length/width words of `curveFaultText`, which stays the person's (`shown`). */
const worldFaultText = (b: Board, f: CurveFault): string =>
  f.kind === 'runs-off' ? `runs past its ${localToDir(b, f.edge!.dim, f.edge!.side)} ${endWord(f.edge!.dim)}` : curveFaultText(f);

/**
 * The STRICT curve faults of a converted design (AI-curves spec §4.1): one `'curve-fault'` per (part, curve, fault kind), in
 * `curveFaults`' order, the curve named by its kind and edge in world words (`message`, as the design writes `dirs`) and in
 * the bench's words (`shown`). A faulted curve is stored, never rejected (inv 53: a later fault is KEPT and noted); this
 * feeds it back to the model. A part whose curves are CARRIED (`carried.curves`: an attempt's from `carriedInResult`, the original's from `carriedFeatures`; B10) is
 * skipped: the model never saw them, so a fault there is a round it cannot win (§1's anti-goal). Not part of checkDesign:
 * evaluateDesign adds it, and Refine's `preexisting` reads the original's. No length is printed, so `display` changes
 * nothing yet (taken as holeDesignFaults takes it). Every edge in `message` is a world direction, and the curve's world
 * values are in it, so the message is the curve's identity (the key `problemKey` and `collapseViolations` read).
 */
export function curveDesignFaults(flat: FlatDocument, _display: Units, carried: CarriedFeatures = NONE_CARRIED): Violation[] {
  const out: Violation[] = [];
  for (const b of flat.boards) {
    if (b.curves.length === 0 || carried.curves.has(b.name)) continue;
    const seen = new Set<string>();
    for (const c of b.curves) {
      const faults = curveFaults(b, c);
      if (faults.length === 0) continue;
      const at = placeOf(b, c);
      for (const f of faults) {
        const message = `${b.name}'s ${at.kind} on ${at.world} ${worldFaultText(b, f)}.`;
        if (seen.has(message)) continue;
        seen.add(message);
        out.push({ kind: 'curve-fault', parts: [b.name], message, shown: `${b.name}'s ${at.kind} on ${at.bench} ${curveFaultText(f)}.` });
      }
    }
  }
  return out;
}
