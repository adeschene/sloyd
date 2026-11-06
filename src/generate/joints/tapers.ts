import type { AngleConflict, AngleCut, Board, FlatDocument, Region, SloydDocument, TaperConflict } from '../../document/document';
import { flatDocument, jointRefusal } from '../../document/document';
import { FACE_SLOT_REFUSAL, slotKindWord } from '../../document/biscuitText';
import { hasBiscuitSlots } from '../../document/biscuitSlots';
import { hasCompoundCut, taperFields, throughOf, touchedRegion } from '../../document/angleCuts';
import { axisDimensions, endFacing, spanFromWorldOffset } from '../../document/geometry';
import { TOUCH, jointViolations, worldBox } from '../../document/designCheck';
import type { Violation } from '../../document/designCheck';
import type { Units } from '../../units/length';
import { boxOf } from './pocket';
import { tenonSection } from './recipes';
import { findSites } from './sites';
import { leans } from '../../document/lean';
import { hasTenons } from '../../document/roundTenons';
import { hasRectTenons } from '../../document/rectTenons';
import { hasMortises } from '../../document/mortises';
import { hasMiterSlots } from '../../document/miterSlots';
import { hasMiterKeys } from '../../document/miterKeys';
import { KEY_REFUSAL } from '../../document/keyText';
import type { Site } from './sites';

/**
 * The taper-at-joint rule (AI-tapers spec §4.1): every site's contact patch on a tapered
 * part must lie on square wood — outside each taper's `[0, start)` from its thin end
 * (`start` itself allowed). Sites stay on BOX contacts on purpose: on flat-wood contacts a
 * rail meeting a taper would lose its contact and be left a silent butt. One conflict per
 * tapered part — the smallest `nearest` — sorted by part. Pure.
 */
export function taperConflicts(flat: FlatDocument, sites: readonly Site[]): TaperConflict[] {
  const best = new Map<number, TaperConflict>();
  for (const s of sites) {
    const e = boxOf(flat.boards[s.enter]!);
    const r = boxOf(flat.boards[s.receive]!);
    // `Site.side` is the ENTERING part's touching face; the receiver touches with the opposite one.
    const sides: [number, number, -1 | 1][] = [[s.enter, s.receive, s.side], [s.receive, s.enter, (-s.side) as -1 | 1]];
    for (const [part, other, side] of sides) {
      const b = flat.boards[part]!;
      const tapers = b.angleCuts.filter((c) => c.kind === 'taper').map((c) => taperFields(c, b)).filter((t) => t.amount > 0);
      if (tapers.length === 0) continue;
      const L = axisDimensions(b).indexOf('length');
      // The patch's span along the part's length, as stations from its min end.
      let s0: number;
      let s1: number;
      if (L === s.axis) {
        // The joint is ON an end: which one faces the other part.
        s0 = s1 = endFacing(b, L, side) === 'min' ? 0 : b.length;
      } else {
        const lo = Math.max(e.min[L]!, r.min[L]!) - b.position[L]!;
        const hi = Math.min(e.max[L]!, r.max[L]!) - b.position[L]!;
        [s0, s1] = spanFromWorldOffset(b, L, [lo, hi]);
      }
      for (const t of tapers) {
        const nearest = Math.max(0, t.end === 'min' ? s0 : b.length - s1);
        // `nearest` is computed (a world difference), `start` is typed: allow float noise only (invariant 22).
        if (nearest >= t.start - 1e-9) continue;
        const prev = best.get(part);
        if (!prev || nearest < prev.nearest) best.set(part, { part, other, end: t.end, nearest });
      }
    }
  }
  return [...best.values()].sort((x, y) => x.part - y.part);
}

/**
 * Spec §3's tenon-clearance exception: a cut running straight through the entering part's joined end (its `through` is
 * the part's dimension along the site's axis) whose touched box's cross-section is disjoint from the tenon's — thickness
 * [cheek, thickness − cheek] × width [shoulder, width − shoulder] — touching allowed (cheek is computed: float noise only,
 * invariant 22). The tenon is the narrowest joint joinery can choose at that site, so every joint kind stays whole.
 */
function clearsTenon(b: Board, c: AngleCut, t: Region, axis: number): boolean {
  if (throughOf(c) !== axisDimensions(b)[axis]) return false;
  const { cheek, shoulder } = tenonSection(b.thickness, b.width);
  const section = { thickness: [cheek, b.thickness - cheek], width: [shoulder, b.width - shoulder] } as const;
  return (['width', 'thickness'] as const).some((d) => t[d][1] <= section[d][0] + 1e-9 || t[d][0] >= section[d][1] - 1e-9);
}

/**
 * The angle-at-joint rule for miters, bevels and chamfers (AI-angles spec §3): a cut conflicts with a site when its
 * touched box (in world space through `worldBox`) reaches the contact plane and overlaps the site's box-contact patch with
 * positive area (both in-plane spans above TOUCH, the box contacts' own tolerance). Tapers are `taperConflicts`' job and
 * skipped here, and so is a miter on the RECEIVING part of a face-against-edge (rabbet) site. On the ENTERING part of an end-into-face site — the part joinery lengthens — a cut measured along or into
 * that length that removes wood at the joined end conflicts however small (final review I2), and a cut that clears the
 * tenon (`clearsTenon`) does not. One
 * conflict per part (its first site in site order), sorted by part. Pure.
 */
export function angleConflicts(flat: FlatDocument, sites: readonly Site[]): AngleConflict[] {
  const found = new Map<number, AngleConflict>();
  for (const s of sites) {
    const e = boxOf(flat.boards[s.enter]!);
    const r = boxOf(flat.boards[s.receive]!);
    const plane = s.side === 1 ? e.max[s.axis]! : e.min[s.axis]!;
    const inPlane = [0, 1, 2].filter((k) => k !== s.axis);
    for (const part of [s.enter, s.receive]) {
      if (found.has(part)) continue;
      const b = flat.boards[part]!;
      for (const c of b.angleCuts) {
        if (c.kind === 'taper') continue;
        const t = touchedRegion(b, c);
        if (!t) continue;
        // A rabbet at a thin panel's edge (final review I2, the user's ruling): the rabbet runs along the RECEIVING part's
        // edge and out through a miter at its end — a mitered box on a thin bottom — so the joint stays whole. Any other
        // kind on that part (a chamfer or bevel on the edge) would eat the rabbet and keeps the overlap rule.
        if (s.kind === 'face-against-edge' && part === s.receive && c.kind === 'miter') continue;
        if (part === s.enter && s.kind === 'end-into-face') {
          // The growing part (final review I2, the user's ruling): joinery lengthens it at this end, so a cut measured
          // along or into that length (`rebaseAngleCuts` keeps its line fixed) would run on into the new wood. One that
          // removes wood AT the joined end refuses, however small its overlap with the patch.
          const L = axisDimensions(b)[s.axis]!;
          const end = endFacing(b, s.axis, s.side);
          const atEnd = end === 'min' ? t[L][0] <= 1e-9 : t[L][1] >= b[L] - 1e-9;
          if ((c.along === L || c.face === L) && atEnd) {
            found.set(part, { part, other: s.receive, kind: c.kind });
            break;
          }
          if (clearsTenon(b, c, t, s.axis)) continue;
        }
        const w = worldBox(b, t);
        const reaches = plane >= w.min[s.axis]! - 1e-9 && plane <= w.max[s.axis]! + 1e-9;
        const overlaps = inPlane.every((k) =>
          Math.min(e.max[k]!, r.max[k]!, w.max[k]!) - Math.max(e.min[k]!, r.min[k]!, w.min[k]!) > TOUCH);
        if (reaches && overlaps) {
          found.set(part, { part, other: part === s.enter ? s.receive : s.enter, kind: c.kind });
          break;
        }
      }
    }
  }
  return [...found.values()].sort((x, y) => x.part - y.part);
}

/** Who is asking (splayed legs spec §8): the leaning refusal names its caller, so each entry point speaks its own verbatim
 *  sentence from the ONE decider. */
export type JoineryEntry = 'joinery' | 'repair' | 'refine';

const LEANING_TEXT: Record<JoineryEntry, (name: string) => string> = {
  joinery: (n) => `Add joinery can't join a leaning part yet: ${n}.`,
  repair: (n) => `Repair can't join a leaning part yet: ${n}.`,
  refine: (n) => `Refine can't keep joints with a leaning part yet: ${n}.`,
};

/**
 * The leaning refusal (splayed legs spec §8), `joineryRefusal`'s FIRST step: a document with a leaning part is refused
 * whole, naming its first leaning part in flat order. Pocket cuts, sites and the joint read-back are box-based
 * (`pocketFor`, `boxOf`; inv 41) and an angled socket is not a rectangular cut. Exported for the two callers that must
 * decide it BEFORE a box-based step of their own and without the angle-at-joint rules: Repair (`repairDocument`, which
 * accepts tapers) and a joined Refine (`plainForRefine`, before its joint gate). Pure.
 */
export function leaningRefusal(entry: JoineryEntry, flat: FlatDocument): string | null {
  const b = flat.boards.find(leans);
  return b ? LEANING_TEXT[entry](b.name) : null;
}

const TENON_TEXT: Record<JoineryEntry, (name: string) => string> = {
  joinery: (n) => `Add joinery can't join a part with a round tenon yet: ${n}.`,
  repair: (n) => `Repair can't join a part with a round tenon yet: ${n}.`,
  refine: (n) => `Refine can't keep joints with a part with a round tenon yet: ${n}.`,
};

/**
 * The round-tenon refusal (round tenons spec §9), `joineryRefusal`'s SECOND step, after `leaningRefusal`: a document with
 * a part carrying a round tenon is refused whole, naming its first such part in flat order (v1; a later chunk can rule
 * kinds out per site instead). A flat part is resolved, so a Shape's tenon counts for every user; a faulted tenon counts.
 * Exported for the same two callers as `leaningRefusal` (Repair and a joined Refine). Pure.
 */
export function tenonRefusal(entry: JoineryEntry, flat: FlatDocument): string | null {
  const b = flat.boards.find(hasTenons);
  return b ? TENON_TEXT[entry](b.name) : null;
}

const RECT_JOINT_TEXT: Record<JoineryEntry, (name: string) => string> = {
  joinery: (n) => `Add joinery can't join a part with a tenon or mortise yet: ${n}.`,
  repair: (n) => `Repair can't join a part with a tenon or mortise yet: ${n}.`,
  refine: (n) => `Refine can't keep joints with a part with a tenon or mortise yet: ${n}.`,
};

/**
 * The tenon-or-mortise refusal (apron tenons spec §6), `joineryRefusal`'s THIRD step, after `tenonRefusal`: a document with
 * a part carrying a rectangular tenon or a mortise is refused whole, naming its first such part in flat order. Joinery's
 * read-back and recipes are box-based (`pocketFor`, `resizeEnd`), and neither key is a cut: a re-join would grow a tenoned
 * part past its shoulders or move an end out from under a mortise's station. A flat part is resolved, so a Shape's keys
 * count for every user; a faulted tenon or mortise counts. Exported for the same two callers as `tenonRefusal` (Repair and
 * a joined Refine). Pure.
 */
export function rectJointRefusal(entry: JoineryEntry, flat: FlatDocument): string | null {
  const b = flat.boards.find((x) => hasRectTenons(x) || hasMortises(x));
  return b ? RECT_JOINT_TEXT[entry](b.name) : null;
}

const SPLINE_TEXT: Record<JoineryEntry, (name: string, kind: string) => string> = {
  joinery: (n, k) => `Add joinery can't join a part with a ${k} miter yet: ${n}.`,
  repair: (n, k) => `Repair can't join a part with a ${k} miter yet: ${n}.`,
  refine: (n, k) => `Refine can't keep joints with a part with a ${k} miter yet: ${n}.`,
};

/**
 * The splined-miter refusal (splined miters spec §9, C8), `joineryRefusal`'s step after `rectJointRefusal`: a document with a
 * part carrying a miter slot is refused whole, naming its first such part in flat order. A slot is not a cut, and a re-join
 * would move the miter out from under it. A flat part is resolved, so a Shape's slots count for every user. Exported for the
 * same two callers as `tenonRefusal` (Repair and a joined Refine). Pure.
 */
export function splineRefusal(entry: JoineryEntry, flat: FlatDocument): string | null {
  const b = flat.boards.find(hasMiterSlots);
  return b ? SPLINE_TEXT[entry](b.name, slotKindWord(b.miterSlots)!) : null;
}

/**
 * The keyed-miter refusal (keyed miters spec §9), `joineryRefusal`'s step after `splineRefusal`: a document with a part carrying
 * a key kerf is refused whole, naming its first such part in flat order. A kerf is not a cut, and a re-join would move the miter
 * out from under it. A flat part is resolved, so a Shape's kerfs count for every user. Exported for the same two callers as
 * `splineRefusal` (Repair and a joined Refine). Pure.
 */
export function keyRefusal(entry: JoineryEntry, flat: FlatDocument): string | null {
  const b = flat.boards.find(hasMiterKeys);
  return b ? KEY_REFUSAL[entry](b.name) : null;
}

/**
 * The face-biscuit-slot refusal (butt biscuits spec §9; inv 41), `joineryRefusal`'s step after `keyRefusal`: a document with a part
 * carrying a face biscuit slot is refused whole, naming its first such part in flat order. A slot is not a cut, and a re-join's
 * resize would move the face out from under it (or the slot with an end measured from it). A flat part is resolved, so a Shape's
 * slots count for every user. Exported for the same two callers as `splineRefusal` (Repair and a joined Refine). Pure.
 */
export function faceSlotRefusal(entry: JoineryEntry, flat: FlatDocument): string | null {
  const b = flat.boards.find(hasBiscuitSlots);
  return b ? FACE_SLOT_REFUSAL[entry](b.name) : null;
}

const COMPOUND_TEXT: Record<JoineryEntry, (name: string) => string> = {
  joinery: (n) => `Add joinery can't join a part with a compound end cut yet: ${n}.`,
  repair: (n) => `Repair can't join a part with a compound end cut yet: ${n}.`,
  refine: (n) => `Refine can't keep joints with a part with a compound end cut yet: ${n}.`,
};

/**
 * The compound-cut refusal (square-set legs spec §4), `joineryRefusal`'s FOURTH step, after `rectJointRefusal`: a document
 * with a part carrying a compound end miter (`hasCompoundCut`) is refused whole, naming its first such part in flat
 * order. Only Level the ends makes one, on a leaning part (refused by the first step), so it fires only after Clear lean;
 * `rebaseAngleCuts` and the box-based read-back are then never reached for one. A flat part is resolved, so a Shape's cut
 * counts for every user. Exported for the same two callers as `tenonRefusal` (Repair and a joined Refine). Pure.
 */
export function compoundRefusal(entry: JoineryEntry, flat: FlatDocument): string | null {
  const b = flat.boards.find(hasCompoundCut);
  return b ? COMPOUND_TEXT[entry](b.name) : null;
}

/**
 * THE joinery refusal (AI-tapers spec §4.2; AI-angles spec §3; splayed legs spec §8): a leaning part first
 * (`leaningRefusal`, in `entry`'s words), then a part with a round tenon (`tenonRefusal`, likewise), then a part with a
 * rectangular tenon or a mortise (`rectJointRefusal`, likewise), then a part with a miter slot (`splineRefusal`, likewise), then a part with a key kerf (`keyRefusal`, likewise), then a part with a compound end cut (`compoundRefusal`, likewise), then every taper or other angle cut running into a joint, one sentence per part,
 * else null. `runJoinery`, the dialog and a joined Refine all call it, so they refuse in the same words. Holes, curves,
 * profiles and bands no longer refuse (joinery-features spec §3): `featureAllowed` narrows the sites. Decided before any
 * call or mutation. `doc` is kept for the callers; only `flat` is read.
 */
export function joineryRefusal(entry: JoineryEntry, doc: SloydDocument, flat: FlatDocument = flatDocument(doc), sites: readonly Site[] = findSites(flat)): string | null {
  return leaningRefusal(entry, flat) ?? tenonRefusal(entry, flat) ?? rectJointRefusal(entry, flat) ?? splineRefusal(entry, flat) ?? keyRefusal(entry, flat) ?? faceSlotRefusal(entry, flat) ?? compoundRefusal(entry, flat) ?? jointRefusal(flat, taperConflicts(flat, sites), angleConflicts(flat, sites));
}

/** The angle-at-joint rule on a DESIGN (AI-tapers spec 5.3; AI-angles spec §5.4): every conflict as an `angle-joint` fault, for evaluateDesign and Refine's preexisting set. */
export function jointFaults(flat: FlatDocument, display: Units = flat.units): Violation[] {
  const sites = findSites(flat);
  return jointViolations(flat, taperConflicts(flat, sites), angleConflicts(flat, sites), display);
}
