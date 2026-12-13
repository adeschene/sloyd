import type { Board, CutFrom, Dimension, Mortise, Region } from './types';
import type { Units } from '../units/length';
import { DIMENSION_ORDER, snapStep } from './geometry';
import { worldBox, worldSolids, type Box } from './designCheck';
import { acrossOf } from './holeTilt';
import { MIN_PIN_SKIN, mortisePinHoles, pinFarWall } from './mortises';
import { EPS } from './tolerance';

/*
 * ---- The stopped drawbore pin's derived readers (stopped pin spec S5, S6; fu 1058) ----
 *
 * Here, not in `drawbore.ts` (the spec's words): the cover test reads `worldSolids` (designCheck.ts), which imports bodies.ts,
 * which imports `drawbore.ts`' `pinHoles`, so `drawbore.ts` reading it would close a cycle. The closure-wide default,
 * `defaultDrawborePlace`, is in drawborePlan.ts beside the decision it runs.
 */

/** Inches: how far out from the face the slab over a pin's mouth reaches (spec S5). Thin, so only a part ON the face covers. */
const COVER_SLAB = 1 / 32;

/** Which other world part covers each mouth of a pinned mortise's bore (spec S5): the entry on the `pinFrom` face, and for a
 *  through pin the exit on the opposite face (null for a stopped one, which has no exit). Each is a world part id or null. */
type PinMouthCover = { entry: string | null; exit: string | null };

/** Two world boxes share positive volume on every axis (more than EPS): a part merely touching the slab's edge does not cover. */
const overlaps = (a: Box, b: Box): boolean => [0, 1, 2].every((i) => Math.min(a.max[i]!, b.max[i]!) - Math.max(a.min[i]!, b.min[i]!) > EPS);

/**
 * THE covered-mouth reader (stopped pin spec S5, fu 1058): a NOTE, derived, never stored and never a fault (a pin never unbuilds or
 * unseats, inv 67; a covered tip may be trimmed flush before the second part goes on). `parts` are the world parts, `b` the mortised
 * world part, `m` its pinned mortise (null cover for an unpinned one). A mouth is covered by the FIRST other part (in `parts` order)
 * one of whose SOLIDS (`worldSolids`, inv 38) shares volume with a thin slab on the face over the mouth: the bore's prism read as
 * `boreHull` reads it (the disc's square, `2r` a side, centred on the bore's axis), `COVER_SLAB` out from the face, mapped to the
 * world by `worldBox` (inv 2's ONE mapping).
 *
 * The joint's own tenon part, `tenonPartId`, is never a cover (Claude's call, the spec's "that is the tenon, not a cover"): the WHOLE
 * part is excluded. A clean pin's disc lies inside the mortise's span along its axis (`leaves-mortise`), so inside the mortised part
 * along that axis; the tenon part's real wood outside the mortised part lies beyond the mortise's face plane, so the only wood of it
 * level with a mouth is its tenon, inside the mortise and never over an across face. `worldSolids` does not model a rect tenon (a
 * tenoned part's box is its full section, shoulders' waste included), so a tenon part fuller across than the mortised part (an apron
 * proud of a leg's face) would read its own tenon's box as a cover at BOTH mouths. Excluding the part, not just its tenon's box,
 * needs no reading of where the shoulder lies.
 *
 * A PAIR (two pins spec T6, fu 1063): a mouth is covered when EITHER bore's is (both share one face; the first covering part in
 * `parts` order over either bore's slab, the `−` bore's slab read first).
 */
export function pinMouthCover(parts: readonly Board[], b: Board, m: Mortise, tenonPartId?: string): PinMouthCover {
  const hs = mortisePinHoles(b, m);
  if (hs.length === 0) return { entry: null, exit: null };
  const across = acrossOf(m);
  const a = DIMENSION_ORDER.indexOf(across);
  const others = parts.filter((p) => p.id !== b.id && p.id !== tenonPartId);
  const solids = others.map((p) => ({ id: p.id, boxes: worldSolids(p) }));
  const slab = (h: (typeof hs)[number], face: CutFrom): Box => {
    const region = {} as Region;
    DIMENSION_ORDER.forEach((d: Dimension, i) => {
      region[d] = i === a ? (face === 'min' ? [-COVER_SLAB, 0] : [b[across], b[across] + COVER_SLAB])
        : [h.centre[i]! - h.radius, h.centre[i]! + h.radius];
    });
    return worldBox(b, region);
  };
  const coverOf = (face: CutFrom): string | null => {
    const ss = hs.map((h) => slab(h, face));
    return solids.find((o) => o.boxes.some((x) => ss.some((s) => overlaps(x, s))))?.id ?? null;
  };
  const from = m.pinFrom as CutFrom;
  return { entry: coverOf(from), exit: hs[0]!.through ? coverOf(from === 'min' ? 'max' : 'min') : null };
}

/** Inches: a stopped pin's default reach past one diameter of bearing in the far cheek (spec S6): a sixteenth. */
const STOP_PAST = 1 / 16;

/**
 * A stopped pin's default depth for pinned mortise `m` (from ITS `pinFrom` face; spec S6): one diameter of bearing past the far wall
 * (`pinFarWall`, the `stops-short` bound) plus a sixteenth, rounded UP to the drag grid (`snapStep`: 1/16", or 1 mm; the 1e-9 slack
 * keeps a value on the grid on it). Unbounded: the caller checks it against `MIN_PIN_SKIN` (a depth past it is `breaks-out`).
 */
export function stoppedPinDepth(b: Board, m: Mortise, units: Units): number {
  const step = snapStep(units);
  const raw = pinFarWall(b, m) + (m.pinDiameter as number) + STOP_PAST;
  return units.display === 'metric-mm' ? Math.ceil(raw * 25.4 - 1e-9) / 25.4 : Math.ceil(raw / step - 1e-9) * step;
}

/** The side and depth `defaultPinPlace` picks: `depth` absent means right through. */
export type PinPlace = { from: CutFrom; depth?: number };

/**
 * The panel's default side and depth when a joint is pinned from None (stopped pin spec S6, D7 amended again; fu 1058), decided
 * AFTER the offset (`defaultPinOffset`): `spec` is the pin as the panel will send it, `offset` included. Bored from a side whose mouth
 * is not covered (`pinMouthCover`), `min` first; both covered, `min`. Right through, unless the far mouth (from that side) is
 * covered: then STOPPED at `stoppedPinDepth`, held under `part[across] − MIN_PIN_SKIN` (past it, through: a stop that would break out
 * is no stop). `tenonPartId` is the joint's own tenon part (never a cover).
 */
export function defaultPinPlace(parts: readonly Board[], b: Board, m: Mortise, spec: { diameter: number; at: number; offset: number; spacing?: number }, units: Units,
  tenonPartId?: string): PinPlace {
  const { pinDiameter: _d, pinAt: _a, pinFrom: _f, pinOffset: _o, pinDepth: _p, pinSpacing: _s, pinStagger: _g, ...rest } = m;
  const pinned = (from: CutFrom): Mortise => ({ ...rest, pinDiameter: spec.diameter, pinAt: spec.at, pinFrom: from, ...(spec.offset !== 0 ? { pinOffset: spec.offset } : {}),
    ...(spec.spacing !== undefined ? { pinSpacing: spec.spacing } : {}) });
  // One through bore from `min` reads both faces: its entry is the min face, its exit the max face.
  const cover = pinMouthCover(parts, b, pinned('min'), tenonPartId);
  const covered = { min: cover.entry !== null, max: cover.exit !== null };
  const from: CutFrom = !covered.min ? 'min' : !covered.max ? 'max' : 'min';
  if (!covered[from === 'min' ? 'max' : 'min']) return { from };
  const depth = stoppedPinDepth(b, pinned(from), units);
  return depth <= b[acrossOf(m)] - MIN_PIN_SKIN + EPS ? { from, depth } : { from };
}

