import type { Board, HardwareType, HardwareUse, HoleRow, SloydDocument } from './types';
import type { V3 } from './angleCuts';
import { createBoard, flatDocument } from './document';
import { addedOverlaps } from './designCheck';
import { axisFrame } from './geometry';
import { canonicalHardware } from './hardwareModel';
import { holeFaults } from './holeFaults';
import { holeFaultText } from './holeText';
import { defaultCountersunkScrew } from './holes';
import { nextId } from './ids';
import { leans } from './lean';
import { uniqueName } from './names';
import { TOUCH } from './checkTolerances';
import { containerAt, instancesOn, joinPath, lastSegment, parentPath, worldParts } from './tree';
import { insertItems } from './treeOps';
import { mapWorld } from './treeEdit';
import { partBounds } from './worldBounds';
import { isMetric } from '../units/length';
import { FF_BELOW_FLOOR, FF_OVERLAP_INVALID, FF_THICKNESS_INVALID, FF_TOO_SMALL, ffMirrored, ffOverlaps, ffScrewFault, ffShared } from './falseFrontText';

/**
 * Add false front (fu 641, spec `2026-12-12-sloyd-false-front-design.md`): the ONE planner. A false front is an ordinary part
 * laid broad face to broad face on a drawer box front's OUTSIDE face, sized to the BOX outline (across: the front and the parts at
 * its ends; up and down: the front) plus the overlaps; its screws are ordinary hole rows on the front linked to a `Screw` type (inv 55:
 * a link per hole, never a stored product).
 */

/** Add false front's fields: `sides` past each side, `ends` past the top and the bottom, the new part's `thickness` (inches). */
export interface FalseFrontOptions { sides: number; ends: number; thickness: number; screws: boolean }

/** A front Add false front can face: its world thickness axis (x or z), the outward sign, and the box outline. */
interface FalseFrontFace { id: string; axis: 0 | 2; outside: 1 | -1; box: { min: V3; max: V3 } }

/** The add: the new part at its WORLD placement, for `container`; the front's FULL new holes and hardware (null unscrewed);
 *  a new `Screw` type when the project has none. */
interface FalseFrontPlan {
  part: Board; container: string | null;
  holes: HoleRow[] | null; hardware: HardwareUse[] | null; newType: HardwareType | null;
}

/** The screw layout (spec "The screws"): rows 1-1/4" in from the bottom and the top, holes 1-1/2" in from each end. */
const SCREW_END = 1.5;
const SCREW_EDGE = 1.25;
const SCREW_PACK = 100;

const meets = (a: { min: V3; max: V3 }, b: { min: V3; max: V3 }) => [0, 1, 2].every((i) => a.min[i]! <= b.max[i]! + TOUCH && b.min[i]! <= a.max[i]! + TOUCH);

/** The section's gate (spec "When the section shows"): null hides it. */
export function falseFrontFace(doc: SloydDocument, id: string): FalseFrontFace | null {
  const world = worldParts(doc);
  const f = world.find((b) => b.id === id);
  if (!f || leans(f)) return null; // a turn is always a quarter turn (`Rotation`), so the part is square to the axes
  const frame = axisFrame(f);
  const axis = frame.findIndex((a) => a.dim === 'thickness');
  if (axis !== 0 && axis !== 2) return null;
  const fb = partBounds(f);
  const mid = (fb.min[axis]! + fb.max[axis]!) / 2;
  const touching = world.filter((b) => b.id !== id).map(partBounds).filter((b) => meets(b, fb));
  if (touching.length === 0) return null;
  const sides = new Set(touching.map((b) => Math.sign((b.min[axis]! + b.max[axis]!) / 2 - mid)));
  if (sides.size !== 1 || sides.has(0)) return null;
  const outside = (sides.has(1) ? -1 : 1) as 1 | -1;
  // The BOX's sides (review C1): parts AT the front's ends, narrower than half its width. A cabinet bottom, a drawer bottom or a
  // rail spans it and never counts; with none, there is no box (a panel on a panel, such as a false front itself, shows nothing).
  const h = axis === 2 ? 0 : 2;
  const span = (b: { min: V3; max: V3 }) => b.max[h]! - b.min[h]!;
  const ends = touching.filter((b) => span(b) < span(fb) / 2 && (b.min[h]! <= fb.min[h]! + TOUCH || b.max[h]! >= fb.max[h]! - TOUCH));
  if (ends.length === 0) return null;
  // The outline: across, the front and its sides; up and down, and through, the front's own.
  const box = { min: [...fb.min] as V3, max: [...fb.max] as V3 };
  box.min[h] = Math.min(fb.min[h]!, ...ends.map((b) => b.min[h]!));
  box.max[h] = Math.max(fb.max[h]!, ...ends.map((b) => b.max[h]!));
  return { id, axis: axis as 0 | 2, outside, box };
}

/** The project's plain `Screw` type: named exactly so, carrying no marker. */
function screwType(doc: SloydDocument): HardwareType | undefined {
  return doc.hardwareTypes.find((t) => t.name === 'Screw' && t.dowel === undefined && t.biscuit === undefined && t.domino === undefined && t.cam === undefined);
}

/** World y below which a false front is under the floor: float noise only (a bottom overlap that meets the floor exactly plans). */
const FLOOR_EPS = 1e-9;

/** The add, or the refusal (spec "Refusals"): options, a mirrored container, the screws, then an overlap. */
export function falseFrontPlan(doc: SloydDocument, id: string, o: FalseFrontOptions): FalseFrontPlan | string {
  if (![o.sides, o.ends].every((v) => Number.isFinite(v) && v >= 0)) return FF_OVERLAP_INVALID;
  if (!(Number.isFinite(o.thickness) && o.thickness > 0)) return FF_THICKNESS_INVALID;
  const face = falseFrontFace(doc, id);
  if (!face) throw new Error(`falseFrontPlan: ${id} is not a false-front face`);
  const f = worldParts(doc).find((b) => b.id === id)!;
  const container = parentPath(id);
  if (container !== null && (instancesOn(doc, container) ?? []).some((i) => i.mirrored === true)) return ffMirrored(f.name);

  const { axis, outside, box } = face;
  const h = axis === 2 ? 0 : 2;
  const fb = partBounds(f);
  const faceAt = outside === -1 ? fb.min[axis]! : fb.max[axis]!;
  const length = box.max[h]! - box.min[h]! + 2 * o.sides;
  const width = box.max[1]! - box.min[1]! + 2 * o.ends;
  const position = [0, 0, 0] as [number, number, number];
  position[h] = box.min[h]! - o.sides;
  position[1] = box.min[1]! - o.ends;
  position[axis] = outside === -1 ? faceAt - o.thickness : faceAt;
  const home = containerAt(doc, container)!;
  const full = createBoard({
    name: uniqueName('False front', [...home.boards, ...home.instances]),
    posture: 'on-edge', rotation: axis === 2 ? 0 : 90, length, width, thickness: o.thickness, position,
    grain: 'length', material: f.material,
  });

  let holes: HoleRow[] | null = null;
  let hardware: HardwareUse[] | null = null;
  let newType: HardwareType | null = null;
  if (o.screws) {
    if (f.shape !== undefined) return ffShared(f.name);
    const frame = axisFrame(f);
    const along = frame[h]!.dim;
    const across = frame[1]!.dim;
    if (f[along] <= 2 * SCREW_END || f[across] <= 2 * SCREW_EDGE) return FF_TOO_SMALL;
    // The INSIDE face is toward -outside in world; local max is world + unless the axis is reversed.
    const from = (-outside === 1) !== frame[axis]!.reversed ? 'max' : 'min';
    const sunk = defaultCountersunkScrew(f, isMetric(doc.units));
    const row = (acrossFrom: 'min' | 'max'): HoleRow => ({
      id: nextId(), face: 'thickness', from, diameter: sunk.diameter, depth: 'through',
      along, alongFrom: 'min', station: SCREW_END, count: 2, pitch: f[along] - 2 * SCREW_END, acrossFrom, inset: SCREW_EDGE,
      head: 'countersink', headDiameter: sunk.headDiameter!, headAngle: sunk.headAngle!,
    });
    const rows = [row('min'), row('max')];
    holes = [...f.holes, ...rows];
    const withRows = { ...f, holes };
    for (const r of rows) {
      const fault = holeFaults(withRows, r)[0];
      if (fault) return ffScrewFault(f.name, holeFaultText(fault, r));
    }
    const existing = screwType(doc);
    const type = existing ?? { id: nextId(), name: uniqueName('Screw', doc.hardwareTypes), packSize: SCREW_PACK, pricePerPack: null };
    if (!existing) newType = type;
    hardware = canonicalHardware([...f.hardware, ...rows.map((r) => ({ type: type.id, count: 1, row: r.id }))]);
  }

  // A trial with the part at its WORLD place (fu 931: `insertItems` reads a position as LOCAL), and every placement's copy
  // (review I2): in an assembly placed more than once, each placement gets the part.
  const at = joinPath(container, full.id);
  const place = (b: Board) => {
    const trial = mapWorld(insertItems(doc, container, { boards: [b] }), (w) => w.map((x) => (x.id === at ? { ...b, id: at } : x)));
    return { trial, copies: worldParts(trial).filter((x) => lastSegment(x.id) === b.id) };
  };
  // The floor (fu 1052e, Claude's call): the bottom overlap stops at the floor, trimmed by the LOWEST placement (one shared
  // part). A placement turns only about the vertical, so a world rise is a local one. A box front already below the floor refuses.
  const first = place(full);
  const trim = Math.max(0, ...first.copies.map((b) => -partBounds(b).min[1]!));
  if (trim > o.ends + FLOOR_EPS) return FF_BELOW_FLOOR;
  const part = trim > FLOOR_EPS
    ? { ...full, width: full.width - trim, position: [full.position[0], full.position[1] + trim, full.position[2]] as V3 }
    : full;
  const { trial, copies } = part === full ? first : place(part);
  const flat = flatDocument(trial);
  for (const copy of copies) {
    const hit = addedOverlaps(flat, copy.id)[0];
    if (hit) return ffOverlaps(hit[1]);
  }
  return { part, container, holes, hardware, newType };
}
