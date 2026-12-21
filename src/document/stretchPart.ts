import { offAxisWords } from './offAxisText';
import type { Board, Cut, CutFrom, HoleRow, ProfileCut, ProfileEnd } from './types';
import type { Units } from '../units/length';
import { biscuitSlotsAcross, slotKindWord } from './biscuitText';
import { hasBiscuitSlots } from './biscuitSlots';
import { stretchCut } from './cuts';
import { rebaseAngleCuts, rebaseCurves, rebaseProfiles } from './resizeEnd';
import { rebaseHoles } from './holeRebase';
import { hasCompoundCut, throughOf, touchedRegion } from './angleCuts';
import { HOLE_COUNT_MAX, holeRegion } from './holes';
import { honouredHoles } from './holeFaults';
import { curveOutline, recessView, spanOf, uvDims } from './curves';
import { endPos, runDim } from './profiles';
import { tenonZone } from './roundTenons';
import { hasRectTenons } from './rectTenons';
import { hasMortises } from './mortises';
import { hasMiterSlots } from './miterSlots';
import { hasMiterKeys } from './miterKeys';
import { keyedAcross } from './keyText';
import { dovetailFaults, dovetailZones } from './dovetails';
import { dovetailsOf } from './dovetailModel';
import { fingerSets, relaidFingerCuts } from './boxJoints';
import { leans } from './lean';
import { mirrorDim } from './frames';
import { axisDimensions, endFacing, fromWorldOffset } from './geometry';
import { partBounds } from './worldBounds';
import {
  boxJointsAcross, boxJointsOdd, boxJointsTooShort, compoundText, crosses, curvesAndStopped, offPitch, rowTooLong, dovetailsAcross, dovetailsTooNarrow, leansText, mortisesText, rectTenonsText, splinedText, tenonCentred,
  thicker, tooShort,
} from './stretchText';

/**
 * One world part stretched at a line (parametric-resize spec §4.2, §5): the ONE place a spanning part grows by `delta` on
 * the part dimension `d` world axis `k` carries (`axisDimensions`, inv 44), its features following their side of the
 * line, or the refusal sentence. Pure: `b` (a WORLD part, as `worldParts` returns it) is never mutated.
 *
 * `s` is the line's WORLD coordinate on `k`; everything past it (the +k side) moves by `delta`. The part's `far` end is the
 * one facing world +k (`endFacing(b, k, 1)`), which a turn may make its MIN end. Every feature is judged in part terms on
 * `d` against the BAND: `[u, u]` on a grow, the removed wood on a shrink (`[u, u + |δ|]` toward a max far end,
 * `[u − |δ|, u]` toward a min one), with `u` the line's part-local station. A feature wholly on the fixed side is NEAR and
 * keeps its distance to the fixed end; one wholly toward `far` is FAR and keeps its distance to the moving end; anything
 * else CROSSES. Near and far reuse each kind's existing rebase helper on a one-feature copy: NEAR shifts the numbers
 * measured from `far`, FAR those measured from the fixed end (spec §5, amended in planning). `resizeEnd` is NOT used: its
 * rebase keeps far features fixed in the world, which is the opposite of a stretch.
 *
 * Refusal order (Global Constraints; the corner joints moved ahead of the per-feature lists by the controller's ruling,
 * because finger notches are rectangular cuts that `stretchCut` would otherwise lengthen silently or refuse with the
 * generic `cut` sentence): thickness, lean, compound, rectangular tenons, mortises (apron tenons spec §6: refused whole), miter slots, miter keys,
 * face biscuit slots (butt biscuits spec §9: each refused whole),
 * too short, finger sets, dovetails, cuts, angle cuts, holes, curves,
 * curves-and-stopped-profiles, profiles, tenons. Exact: the grown dimension is `was + delta`, every shifted number one addition;
 * `position` is kept (the min corner is before the line). A list nothing changes is the SAME array, an entry nothing
 * changes the SAME object, and an absent `tenons`/`dovetails` key stays absent (invs 58, 62).
 */
export function stretchPart(b: Board, k: 0 | 1 | 2, s: number, delta: number, units: Units): Board | { refused: string } {
  const EPS = 1e-9;
  const name = b.name;
  const refuse = (refused: string) => ({ refused });
  const d = axisDimensions(b)[k];
  if (d === 'thickness') return refuse(thicker(name));
  if (leans(b)) return refuse(offAxisWords(b, leansText(name)));
  if (hasCompoundCut(b)) return refuse(compoundText(name));
  // Apron tenons spec §6: a spanning part with a rectangular tenon or a mortise refuses whole, wherever the line is (the
  // return below spreads `b`, so a far mortise would keep its old station: nothing here rebases either).
  if (hasRectTenons(b)) return refuse(rectTenonsText(name));
  if (hasMortises(b)) return refuse(mortisesText(name));
  // Splined miters spec §9: a slot's stations ride the miter, which a stretch would move; refuse whole like a mortise.
  if (hasMiterSlots(b)) return refuse(splinedText(name, slotKindWord(b.miterSlots)!));
  // Keyed miters spec §9: a kerf's `at` rides the corner's edge, which a stretch would move; refuse whole, as a slot.
  if (hasMiterKeys(b)) return refuse(keyedAcross(name));
  // Butt biscuits spec §9: a face slot's numbers are measured from a face or an end the stretch would move; refuse whole, as a slot.
  if (hasBiscuitSlots(b)) return refuse(biscuitSlotsAcross(name));
  const box = partBounds(b);
  if (delta < 0 && box.max[k] < s - delta - EPS) return refuse(tooShort(name, delta, units));

  const far: CutFrom = endFacing(b, k, 1);
  const fixed: CutFrom = far === 'max' ? 'min' : 'max';
  // The line's part-local station: the world offset from the min corner, read through the turn (inv 44).
  const u = fromWorldOffset(b, k, s - box.min[k]);
  const band: [number, number] = delta >= 0 ? [u, u] : far === 'max' ? [u, u - delta] : [u + delta, u];
  /** A span on `d` against the band. A span touching the band counts as on the side its body is on; a zero-width span
   *  at the line on a grow is near (as `stretchCut`). */
  const side = ([lo, hi]: readonly [number, number]): 'near' | 'far' | 'crosses' => {
    const belowBand = hi <= band[0] + EPS;
    const aboveBand = lo >= band[1] - EPS;
    if (far === 'max' ? belowBand : aboveBand) return 'near';
    if (far === 'max' ? aboveBand : belowBand) return 'far';
    return 'crosses';
  };
  /** The end whose measured numbers gain `delta`: `far` for a near feature, the fixed end for a far one. */
  const endFor = (place: 'near' | 'far'): CutFrom => (place === 'near' ? far : fixed);

  // Corner joints (S3): on `dim` a line in a zone refuses. `d` is never the thickness here, so `dim !== d` means `d` is J.
  // fu 547 residue (stretch box-joint corners design R1, R2): along J a set whose span the line crosses is RE-LAID over the grown
  // span (`relaidFingerCuts`, inv 61's layout; its cuts leave the `stretchCut` pass); one wholly on one side follows its side
  // there, as any cut. `stretchPlan` requires the corner's mate to re-lay with it (R3). Refused: a part jointed on both dims, a
  // shrink whose removed wood is not inside the span, too few fingers, an even count on a span-read (uneven) set.
  const sets = fingerSets(b);
  const relaidSets = new Map<string, Cut[]>();
  for (const f of sets) {
    const zone: [number, number] = f.end === 'min' ? [0, f.depth] : [b[f.dim] - f.depth, b[f.dim]];
    if (f.dim === d) {
      if (side(zone) === 'crosses') return refuse(boxJointsAcross(name));
      continue;
    }
    const span: [number, number] = f.span ?? [0, b[d]];
    if (side(span) !== 'crosses') continue;
    if (sets.some((g) => g.dim === d) || band[0] < span[0] - EPS || band[1] > span[1] + EPS) return refuse(boxJointsAcross(name));
    // Ids counted from the STORED J min: a user mirrored along J (inv 44, by the flag) reads it at its part-local max.
    const out = relaidFingerCuts(f, f.layout.length + delta, far, b.mirrored && mirrorDim(b) === d ? 'max' : 'min');
    if (out === 'short') return refuse(boxJointsTooShort(name));
    if (out === 'even') return refuse(boxJointsOdd(name));
    // The new notches take the place of the set's first cut in LIST order (frame-free: a mirrored linked user's part-local
    // order is reversed, its list order is the Shape's).
    const first = b.cuts.find((c) => f.cutIds.includes(c.id))!.id;
    for (const id of f.cutIds) relaidSets.set(id, id === first ? out : []);
  }
  const dovetails = dovetailsOf(b);
  if (dovetails.length > 0) {
    const zones = dovetailZones(b);
    // fu 547 (stretch dovetail corners design R1): along its J (`dim !== d`) a dovetail re-lays itself from the grown span, its
    // entry kept; `stretchPlan` requires every mate grown with it (R2), and the result must not fault it (R3, below).
    if (dovetails.some((dv, i) => dv.dim === d && side(zones[i]![d]) === 'crosses')) return refuse(dovetailsAcross(name));
  }

  // Rectangular cuts: `stretchCut` holds the per-side rule, and a crossing cut's growth (spec §5's `cuts` row).
  let cutCrosses = false;
  const stretched = sameList(b.cuts, (c) => {
    if (relaidSets.has(c.id)) return c;
    const out = stretchCut(b, c, d, band, far, delta);
    if (out === 'crosses') { cutCrosses = true; return c; }
    return out;
  });
  // A re-laid set's notches take the place of its first one, in segment order.
  const cuts = relaidSets.size === 0 ? stretched : stretched.flatMap((c) => relaidSets.get(c.id) ?? [c]);
  if (cutCrosses) return refuse(crosses(name, 'cut'));

  // Angle cuts: a crossing one would change its angle. One that removes nothing (`touchedRegion` null) has no span and
  // is kept as it is. One running straight THROUGH `d` (an edge chamfer or bevel along the length) is a PRISM along `d`:
  // it has no number on `d`, so the stretch only lengthens it — unchanged, never crossing (controller Ruling 2).
  for (const a of b.angleCuts) {
    if (throughOf(a) === d) continue;
    const r = touchedRegion(b, a);
    if (r && side(r[d]) === 'crosses') return refuse(crosses(name, a.kind));
  }
  const angleCuts = sameList(b.angleCuts, (a) => {
    if (throughOf(a) === d) return a;
    const r = touchedRegion(b, a);
    if (!r) return a;
    const tmp = { ...b, angleCuts: [a] };
    rebaseAngleCuts(tmp, d, endFor(side(r[d]) as 'near' | 'far'), delta);
    return tmp.angleCuts[0]!;
  });

  /** A crossing row re-laid at its pitch (fu 546), `null` when it cannot be (a bore across the band, or none left), `'pitch'`
   *  when the holes kept in the wood do not lie on one lattice of its pitch, `'cap'` past `HOLE_COUNT_MAX` (the loader drops such a
   *  row and `capFault` counts it as none: the store's gate would let it through). Each hole's distance from the row's own end `E` (`alongFrom`): a near one keeps it when `E` is the fixed end and gains `δ` when `E` moves; a far one
   *  the other way round; a bore inside a shrink's removed band is dropped. The rest must sit on `first + j·pitch` (1e-9): the new
   *  row runs from the least to the greatest, every lattice point a hole (a grow's gap filled). */
  function relay(r: HoleRow): HoleRow | null | 'pitch' | 'cap' {
    // A row NOT along `d`, or of one bore (or a zero pitch), has every bore at one span on `d`: crossing, each bore crosses the band
    // (null below), or a shrink's band holds them all (none kept, null). So only a row along `d` reaches the lattice.
    const moves = r.alongFrom === far;
    const kept: number[] = [];
    for (const h of bores) {
      if (h.row !== r.id) continue;
      const [a, z] = holeRegion(h)[d];
      const inside = delta < 0 && a >= band[0] - EPS && z <= band[1] + EPS;
      if (inside) continue;
      const place = side([a, z]);
      if (place === 'crosses') return null;
      const at = r.station + h.index * r.pitch;
      kept.push(at + ((place === 'near') === moves ? delta : 0));
    }
    if (kept.length === 0) return null;
    const first = Math.min(...kept);
    const last = Math.max(...kept);
    const steps = Math.round((last - first) / r.pitch);
    for (const v of kept) { const j = Math.round((v - first) / r.pitch); if (Math.abs(first + j * r.pitch - v) > EPS) return 'pitch'; }
    if (steps + 1 > HOLE_COUNT_MAX) return 'cap';
    return { ...r, station: first, count: steps + 1 };
  }

  // Hole rows: the pitch can't stretch (S2). A row's span is every bore's box (`holeRegion`), so a row bored into the
  // end face that moves is far and keeps its numbers (`rebaseHoles` never shifts a `face === d` row).
  // Every hole once, a cam-paired hole's stored point dropped (pointed bottoms spec §6: judged flat).
  const bores = honouredHoles(b);
  const rowSide = b.holes.map((r) => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const h of bores) {
      if (h.row !== r.id) continue;
      const [a, z] = holeRegion(h)[d];
      lo = Math.min(lo, a);
      hi = Math.max(hi, z);
    }
    return side([lo, hi]);
  });
  // fu 546 (stretch hole rows design R1–R3): a crossing row along `d` whose every bore lies on one side of the band is re-laid at
  // its pitch, each hole kept in the wood; one with a bore across the band, or not along `d`, still refuses.
  const relaid = b.holes.map((r, i) => (rowSide[i] === 'crosses' ? relay(r) : null));
  for (const [i, x] of relaid.entries()) {
    if (rowSide[i] !== 'crosses') continue;
    if (x === null) return refuse(crosses(name, 'hole row'));
    if (x === 'pitch') return refuse(offPitch(name, b.holes[i]!.pitch, units));
    if (x === 'cap') return refuse(rowTooLong(name, HOLE_COUNT_MAX));
  }
  const holes = sameList(b.holes, (r, i) => {
    const x = relaid[i];
    if (x !== null && x !== undefined && x !== 'pitch' && x !== 'cap') return x;
    const tmp = { ...b, holes: [r] };
    rebaseHoles(tmp, d, endFor(rowSide[i] as 'near' | 'far'), delta);
    return tmp.holes[0]!;
  });

  // Curves: an arc can't stretch. A curve THROUGH `d` is a prism along it (its outline has no number on `d`): the stretch
  // only lengthens the extrusion, so it passes unchanged (controller Ruling 2). Otherwise its span is its outline's
  // (chord vertices on the true arc, `curveOutline`) on whichever of u, v is `d`.
  const curveSide = b.curves.map((c) => {
    // fu 365 (recesses spec R12): a recess along `d` has a span (its view's); a line through it is refused, else it rides its face.
    if (c.through === d) {
      const sp = spanOf(recessView(b, c));
      return sp && side([sp.lo, sp.hi]) === 'crosses' ? 'crosses' as const : 'prism' as const;
    }
    const i = uvDims(c.through)[0] === d ? 0 : 1;
    let lo = Infinity;
    let hi = -Infinity;
    for (const p of curveOutline(b, c).pts) { lo = Math.min(lo, p[i]!); hi = Math.max(hi, p[i]!); }
    return side([lo, hi]);
  });
  if (curveSide.includes('crosses')) return refuse(crosses(name, 'curve'));
  // A profile on a curved part follows the outline (`carriesProfiles`). An All round run, or an End to end run (through at
  // both ends), has no station on the outline: its path is re-derived from the grown outline at read time, and no curve
  // crosses the line (above), so it passes unchanged (fu 550). A Stopped run's stations on a curved outline are not
  // re-traced here: refused whole, as before. A shrink that removes a whole straight run between two arcs leaves the arcs
  // tangent; `faceOutline` drops the zero chord (measured, fu 550).
  if (b.curves.length > 0 && b.profiles.some((p) => !stationFree(p))) return refuse(curvesAndStopped(name));
  const curves = sameList(b.curves, (c, i) => {
    if (curveSide[i] === 'prism') return c;
    const tmp = { ...b, curves: [c] };
    rebaseCurves(tmp, d, endFor(curveSide[i] as 'near' | 'far'), delta);
    return tmp.curves[0]!;
  });

  // Profiles, per STATION (spec §5: a run along `d` grows by δ): a profile's two stations may lie on opposite sides, so
  // one one-profile copy can't take one end. Each station `{ side, from, at }` whose side runs along `d` is judged by
  // its position (`endPos`) and rebased by `rebaseProfiles` on a copy holding a run of that ONE station at both ends
  // (`rebaseProfiles`' own rule, one addition). `through` ends and `loop` runs sit at an end or go round, and need
  // nothing; a station whose side runs along the other dimension sits at an end of `d` and follows it. On a shrink a
  // station inside the removed band crosses.
  let profileCrosses = false;
  const station = (e: ProfileEnd): ProfileEnd => {
    if ('through' in e || runDim(e.side) !== d) return e;
    const x = endPos(b, e);
    const place = side([x, x]);
    if (place === 'crosses') { profileCrosses = true; return e; }
    const tmp = { ...b, profiles: [{ ...PROBE, run: { start: e, end: e } }] };
    rebaseProfiles(tmp, d, endFor(place), delta);
    return (tmp.profiles[0]!.run as { start: ProfileEnd }).start;
  };
  const profiles = sameList(b.profiles, (p) => {
    if (!('start' in p.run)) return p;
    const start = station(p.run.start);
    const end = station(p.run.end);
    return start === p.run.start && end === p.run.end ? p : { ...p, run: { start, end } };
  });
  if (profileCrosses) return refuse(crosses(name, 'profile'));

  // Round tenons sit on the length's ends, centred on the section: a line across the width runs through the centring,
  // and one along the length must clear each tenon's zone. A tenon is stored end-relative, so it follows its end as is.
  if (b.tenons && b.tenons.length > 0) {
    if (d !== 'length') return refuse(tenonCentred(name));
    if (b.tenons.some((t) => side(tenonZone(b, t).length) === 'crosses')) return refuse(crosses(name, 'round tenon'));
  }

  // Bands, hardware, dovetails and tenons are unchanged once they pass: bands follow their side automatically, the
  // rest are measured from their end.
  const out: Board = { ...b, [d]: b[d] + delta, cuts, angleCuts, holes, curves, profiles };
  // fu 547 R3: an across-J dovetail gains no fault (a shrink crowding its tails for their stored count).
  if (dovetails.some((dv) => dv.dim !== d && dovetailFaults(out, dv).some((f) => !dovetailFaults(b, dv).includes(f)))) {
    return refuse(dovetailsTooNarrow(name));
  }
  return out;
}

/** A run with no station: All round, or End to end (through at both ends). */
const stationFree = (p: ProfileCut): boolean => !('start' in p.run) || ('through' in p.run.start && 'through' in p.run.end);

/** A placeholder profile carrying one station through `rebaseProfiles` (only its `run` is read). */
const PROBE: Omit<ProfileCut, 'run'> = { id: '', face: 'max', kind: 'roundover', size: 0, facing: 'face' };

/** `list` mapped by `f`; the SAME array when every entry comes back as the same object. */
function sameList<T>(list: T[], f: (x: T, i: number) => T): T[] {
  const out = list.map(f);
  return out.every((x, i) => x === list[i]) ? list : out;
}
