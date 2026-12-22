import { chamferFields } from './angleCuts';
import type { AngleCut, BandType, Board, CurveCut, ProfileCut } from './types';
import { curveFaults, spanOf } from './curves';
import { geometryBoard, profileFaults, profileFields, profileFromFields, viewProfileFaults, type ProfileFields } from './profiles';
import { nextId } from './ids';
import { toWorld } from './snapPoints';
import { holeFaults } from './holeFaults';
import { distinctFaults, faultKey } from './holeText';
import { addedMortiseFaults, mortisesOf } from './mortises';

/**
 * Round (turned) stock (fu 477, round stock spec R1): nothing about it is stored. A round part is square stock with four End to end
 * roundovers of half its width along its long edges; `roundOf` is the ONE recogniser and this file its ONE home. Pure, no → units.
 */

/** Inches: how far a size may miss half the width and still be the round. */
const EPS = 1e-9;
type View = ReturnType<typeof geometryBoard>;

/** The diameter of a geometry view's round and the four roundovers that make it, or null. */
export function roundOf(view: View): { diameter: number; curves: CurveCut[] } | null {
  const d = view.width;
  if (Math.abs(d - view.thickness) > EPS) return null;
  // Every straight profile along the length must be one of the four: a fifth is not a plain round.
  const along = view.curves.filter((c) => c.through === 'length' && profileFields(c) !== null);
  if (along.length !== 4) return null;
  const ok = along.every((c) => {
    const f = profileFields(c)!;
    return f.kind === 'roundover' && (f.fillet ?? 0) === 0 && Math.abs(f.size - d / 2) <= EPS && !spanOf(c)
      && curveFaults(view, c).length === 0 && viewProfileFaults(c).length === 0;
  });
  return ok && new Set(along.map((c) => { const f = profileFields(c)!; return `${f.uFrom}|${f.vFrom}`; })).size === 4 ? { diameter: d, curves: along } : null;
}

/** The diameter of round stock, or null. */
export const roundStock = (b: Board): number | null => (b.profiles.length < 4 ? null : roundOf(geometryBoard(b))?.diameter ?? null);

/** Whether a profile runs along the length only: one a round replaces. */
const alongLength = (p: ProfileCut) => 'start' in p.run && p.run.start.side.across === 'width' && p.run.end.side.across === 'width'
  && p.run.start.side.from === p.run.end.side.from;

/** A long-edge chamfer the turning takes away whole: its flat lies outside the circle (an octagon's just touches it). */
function turnedAway(b: Board, c: AngleCut): boolean {
  const f = c.kind === 'chamfer' ? chamferFields(c, b) : null;
  if (!f || f.face !== 'width' || f.along !== 'thickness') return false;
  const r = b.width / 2;
  return (r / f.legFace + r / f.legAlong - 1) / Math.hypot(1 / f.legFace, 1 / f.legAlong) >= r - EPS;
}

/** `b` turned round at its own width: its long edges' profiles replaced by the four, a chamfer the turning takes away dropped (square
 *  to octagon to round). A round part keeps the four's ids. */
export function turnedRound(b: Board): Board {
  const rest = b.profiles.filter((p) => !alongLength(p));
  const four = (['min', 'max'] as const).flatMap((uFrom) => (['min', 'max'] as const).map((vFrom): ProfileCut => {
    const f: ProfileFields = { through: 'length', uFrom, vFrom, kind: 'roundover', facing: 'v', size: b.width / 2 };
    const p = profileFromFields(f);
    const was = b.profiles.find((x) => alongLength(x) && x.face === p.face && 'start' in x.run && x.run.start.side.from === uFrom);
    return { id: was?.id ?? nextId(), ...p };
  }));
  return { ...b, profiles: [...rest, ...four], ...(b.angleCuts.some((c) => turnedAway(b, c)) ? { angleCuts: b.angleCuts.filter((c) => !turnedAway(b, c)) } : {}) };
}

/** `b` with its long edges square again. */
export const squaredAgain = (b: Board): Board => ({ ...b, profiles: b.profiles.filter((p) => !alongLength(p)) });

/** `b` at another section, kept on its centre line in the world (R2), leaning and swung parts too. */
export function resizedSection(b: Board, d: number): Board {
  const next = { ...b, width: d, thickness: d };
  const centre = (x: Board) => toWorld(x, { length: x.length / 2, width: x.width / 2, thickness: x.thickness / 2 });
  const [was, is] = [centre(b), centre(next)];
  return { ...next, position: [0, 1, 2].map((i) => b.position[i]! + (was[i]! - is[i]!)) as [number, number, number] };
}

/** What turning `before` into `after` (round again, or at another diameter) would break: another profile or a corner, a hole or a
 *  mortise (only a fault the edit ADDS), or null. Tenons and corner joints are the store's own deciders'. */
export function roundRefusal(before: Board, after: Board, bandTypes?: readonly BandType[]): 'profile' | 'hole' | 'mortise' | null {
  if (roundStock(after) === null || after.profiles.some((p) => profileFaults(after, p).length > 0 && !before.profiles.some((q) => q.id === p.id && profileFaults(before, q).length > 0))) return 'profile';
  for (const row of after.holes) {
    const had = new Set(distinctFaults(holeFaults(before, row)).map(faultKey));
    if (distinctFaults(holeFaults(after, row)).some((f) => !had.has(faultKey(f)))) return 'hole';
  }
  return mortisesOf(after).some((m) => addedMortiseFaults(before, after, m.id, bandTypes).length > 0) ? 'mortise' : null;
}
