import type { Board, Shape, ShapedBoard, SloydDocument, StoredBoard } from './types';
import { SHARED_KEYS } from './links';
import { copyAngleCut } from './angleCuts';
import { copyCurve } from './curves';
import { copyProfile } from './profiles';
import { copyBand } from './bandModel';
import { copyHardwareUse } from './hardwareModel';
import { copyHoleRow } from './holes';
import { copyTenon, hasTenons } from './roundTenons';
import { copyDovetail, hasDovetails } from './dovetailModel';
import { copyRectTenon, hasRectTenons } from './rectTenons';
import { copyMortise, hasMortises } from './mortises';
import { copyMiterSlot, hasMiterSlots } from './miterSlots';
import { copyMiterKey, hasMiterKeys } from './miterKeys';
import { copyBiscuitSlot, hasBiscuitSlots } from './biscuitSlots';
import { mirrorFeatures } from './frames';
import type { SharedField } from './links';

/** A stored part that uses a Shape. A plain part always has `length`; a shaped one never does. */
export function isShaped(b: StoredBoard): b is ShapedBoard {
  return !('length' in b);
}

export function shapeMap(doc: Pick<SloydDocument, 'shapes'>): Map<string, Shape> {
  return new Map(doc.shapes.map((s) => [s.id, s]));
}

/**
 * THE place a shape is read into a part (components spec §2.1). A plain part
 * comes back as the same object; a shaped part as a full Board carrying
 * `shape`, its cuts copied so no two parts hold one Cut object. Null when the
 * shape is missing (the load repair drops such a part).
 */
export function resolveBoard(shapes: ReadonlyMap<string, Shape>, b: StoredBoard): Board | null {
  if (!isShaped(b)) return b;
  const s = shapes.get(b.shape);
  if (!s) return null;
  // The shared part from THE table (invariant 45's LINK_FIELDS), never a hand
  // list: a future shared field reaches every user without an edit here. An
  // optional field the shape lacks stays absent rather than `undefined`.
  // The own fields are the stored part's own, so the literal stays checked by tsc.
  const shared: Record<string, unknown> = {};
  for (const k of SHARED_KEYS) {
    if (!(k in s)) continue;
    // An optional list stored empty or undefined is no list (round tenons spec §3.1): never `[]` or `undefined` on a user.
    if (k === 'tenons' && !hasTenons(s)) continue;
    if (k === 'dovetails' && !hasDovetails(s)) continue;
    if (k === 'rectTenons' && !hasRectTenons(s)) continue;
    if (k === 'mortises' && !hasMortises(s)) continue;
    if (k === 'miterSlots' && !hasMiterSlots(s)) continue;
    if (k === 'miterKeys' && !hasMiterKeys(s)) continue;
    if (k === 'biscuitSlots' && !hasBiscuitSlots(s)) continue;
    shared[k] = k === 'cuts' ? s.cuts.map((c) => ({ ...c })) : k === 'angleCuts' ? s.angleCuts.map(copyAngleCut) : k === 'holes' ? s.holes.map(copyHoleRow) : k === 'curves' ? s.curves.map(copyCurve) : k === 'profiles' ? s.profiles.map(copyProfile) : k === 'bands' ? s.bands.map(copyBand) : k === 'hardware' ? s.hardware.map(copyHardwareUse) : k === 'lean' ? { ...s.lean! } : k === 'tenons' ? s.tenons!.map(copyTenon) : k === 'dovetails' ? s.dovetails!.map(copyDovetail) : k === 'rectTenons' ? s.rectTenons!.map(copyRectTenon) : k === 'mortises' ? s.mortises!.map(copyMortise) : k === 'miterSlots' ? s.miterSlots!.map(copyMiterSlot) : k === 'miterKeys' ? s.miterKeys!.map(copyMiterKey) : k === 'biscuitSlots' ? s.biscuitSlots!.map(copyBiscuitSlot) : s[k];
  }
  const { shape, mirrored, ...own } = b;
  const base: Board = { ...own, ...(shared as Pick<Board, SharedField>), shape };
  // A mirrored user (fu 432, spec §3) is the Shape reflected along mirrorDim, then its own turn and position.
  return mirrored ? { ...mirrorFeatures(base), mirrored: true } : base;
}

/** Stored users per shape id (a part placed by several copies counts once). */
export function shapeUsers(doc: Pick<SloydDocument, 'boards' | 'definitions'>): Map<string, number> {
  const n = new Map<string, number>();
  for (const b of [...doc.boards, ...doc.definitions.flatMap((d) => d.boards)]) {
    if (isShaped(b)) n.set(b.shape, (n.get(b.shape) ?? 0) + 1);
  }
  return n;
}

export function pruneShapes(doc: SloydDocument): SloydDocument {
  const used = shapeUsers(doc);
  const kept = doc.shapes.filter((s) => used.has(s.id));
  return kept.length === doc.shapes.length ? doc : { ...doc, shapes: kept };
}

/** A resolved part as a stored plain part: no `shape` key, and no `mirrored` (a plain part's features are already in its
 *  own hand; spec §3). */
export function plainOf(b: Board): Board {
  const { shape: _shape, mirrored: _mirrored, ...rest } = b;
  return rest;
}

/** A shaped part's stored record without its own `mirrored` flag (fu 432): the part as its Shape's unmirrored user. */
export function withoutFlag(b: ShapedBoard): ShapedBoard {
  const { mirrored: _mirrored, ...rest } = b;
  return rest;
}

/** A shape with ONE stored user is not shared: the user becomes plain (cut ids kept). */
export function dissolveShapes(doc: SloydDocument): SloydDocument {
  const used = shapeUsers(doc);
  const lone = new Set([...used].filter(([, n]) => n === 1).map(([id]) => id));
  if (lone.size === 0) return doc;
  const shapes = shapeMap(doc);
  const fix = (bs: StoredBoard[]) => bs.map((b) => (isShaped(b) && lone.has(b.shape) ? plainOf(resolveBoard(shapes, b)!) : b));
  return pruneShapes({ ...doc, boards: fix(doc.boards), definitions: doc.definitions.map((d) => ({ ...d, boards: fix(d.boards) })) });
}
