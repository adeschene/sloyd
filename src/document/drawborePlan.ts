import type { Board, CutFrom, Mortise, RectTenon, SloydDocument } from './types';
import type { Units } from '../units/length';
import { defaultPinPlace, pinMouthCover, stoppedPinDepth, type PinPlace } from './pinPlace';
import { displayNames, mapWorld, storageKey, worldParts } from './document';
import { hasTenonPin, rectTenonsOf, sameRectTenon, tenonPinFaults, withRectTenons } from './rectTenons';
import { hasMortisePin, mortisePinFaults, mortisesOf, sameMortise, withMortises } from './mortises';
import { mortiseJointsOf, mortisePinOffsetFor, tenonPinOffsetFor, type MortiseJoint } from './mortiseJoints';
import { DRAWBORE_NOT_SEATED, DRAWBORE_TWO_PLACES, drawboreRefused, mortisePinFaultText, tenonPinFaultText } from './rectTenonText';

/*
 * ---- Drawbore pins: the store's decision, pure (drawbore pins spec D6, D11; moved here from store.ts for the stopped pin, fu 1058,
 * so the panel's default can judge the WHOLE closure through the very decision the store runs) ----
 */

/** A drawbore's authored numbers (drawbore pins spec D6, D11): the pin's diameter, its centre `at` in from the mortise's mouth, the
 *  `draw` (the tenon's bore that much nearer its shoulder), the side of the mortised part's across dimension it is bored from, and
 *  the mortise pin's `offset` along its long span (the TARGET mortise's `pinOffset`, in its own frame: away from its `alongFrom`
 *  end; 0 is centred and writes no key). The tenon's offset is never given: it is computed (`tenonPinOffsetFor`). `depth` (stopped pin
 *  spec S7, fu 1058) is a STOPPED pin's depth, every closure member's mortise storing it as `pinDepth` from its own `pinFrom` face
 *  (D6's "same side name" rule); absent, right through (no key). */
export type DrawboreSpec = { diameter: number; at: number; draw: number; from: CutFrom; offset: number; depth?: number };

/** Who OWNS a world part's stored features (inv 45): its Shape when it uses one, else its stored part (`storageKey`, every
 *  placement of one definition's part), else itself. Prefixed, so a Shape id never collides with a storage key. */
const featureOwner = (doc: SloydDocument, b: Board): string =>
  (b.shape !== undefined ? `shape:${b.shape}` : `part:${storageKey(doc, b.id) ?? b.id}`);

/** `t` without its drawbore pin keys (a clear, and the base of a re-pin: a stale `pinOffset` never survives one). */
const unpinTenon = (t: RectTenon): RectTenon => {
  const { pinDiameter: _d, pinAt: _a, pinOffset: _o, ...rest } = t;
  return rest;
};
/** `m` without its drawbore pin keys. */
const unpinMortise = (m: Mortise): Mortise => {
  const { pinDiameter: _d, pinAt: _a, pinFrom: _f, pinOffset: _o, pinDepth: _p, ...rest } = m;
  return rest;
};

/** A drawbore's CLOSURE (drawbore pins spec D6; factored out for the stopped pin's default, fu 1058, S6): the world parts, the
 *  member joints (the target first, then in the order they join), and the owner and feature keys `drawborePlan` writes by. */
interface DrawboreClosure {
  world: Board[];
  members: MortiseJoint[];
  owner: (i: number) => string;
  tKey: (j: MortiseJoint) => string;
  mKey: (j: MortiseJoint) => string;
}

/**
 * THE closure walk (drawbore pins spec D6), the ONE copy (`drawborePlan` and the panel's default, `defaultDrawborePlace`, both read
 * it): from the seated joint of tenon `tenonId` of world part `tenonPartId`, every seated joint whose tenon or mortise is the SAME
 * STORED FEATURE as a member's (`featureOwner` + feature id; never proximity), added until nothing new joins. Null for a stale
 * part or tenon id; `DRAWBORE_NOT_SEATED` for a tenon seated in no mortise. Pure.
 */
function drawboreClosure(doc: SloydDocument, tenonPartId: string, tenonId: string): DrawboreClosure | string | null {
  const world = worldParts(doc);
  const part = world.find((b) => b.id === tenonPartId);
  if (!part || !rectTenonsOf(part).some((t) => t.id === tenonId)) return null;
  const joints = mortiseJointsOf(world, doc.bandTypes);
  const target = joints.find((j) => world[j.tenonPart]!.id === tenonPartId && j.tenon === tenonId);
  if (!target) return DRAWBORE_NOT_SEATED;
  const owner = (i: number) => featureOwner(doc, world[i]!);
  const tKey = (j: MortiseJoint) => `${owner(j.tenonPart)}\u0000t\u0000${j.tenon}`;
  const mKey = (j: MortiseJoint) => `${owner(j.mortisePart)}\u0000m\u0000${j.mortise}`;
  const members: MortiseJoint[] = [target];
  const keys = new Set([tKey(target), mKey(target)]);
  for (let grew = true; grew;) {
    grew = false;
    for (const j of joints) {
      if (members.includes(j) || (!keys.has(tKey(j)) && !keys.has(mKey(j)))) continue;
      members.push(j);
      keys.add(tKey(j));
      keys.add(mKey(j));
      grew = true;
    }
  }
  return { world, members, owner, tKey, mKey };
}

/**
 * `setDrawbore`'s decision (drawbore pins spec D4, D6, D11) on `doc`: the next document (the SAME one for a no-op), the refusal, or
 * null for a stale part or tenon id. Pure.
 * - The target: the seated joint of tenon `tenonId` of world part `tenonPartId` (`mortiseJointsOf` on the world parts).
 * - The CLOSURE: `drawboreClosure`, the ONE walk.
 * - ONE writer per owner (a mirrored user written beside its mate would lower `pinFrom` to the other side and the two writes
 *   would disagree): the first world part met in closure order, the target's mortised part first, then its tenon part. Every
 *   member's tenon and mortise is written on its owner's writer; every other user carries it through the lowering.
 * - `from` (Claude's call): the target's mortise takes it as seen on the target's own world part; a member's mortise with
 *   ANOTHER owner takes the same side name on ITS writer's world part (there is no shared world side between two different
 *   mortises' across dimensions; each is bored right through, so the side changes only where the bore is entered).
 * - The offsets (D11; Claude's call for members), decided per stored feature in closure order, the target first: a mortise not
 *   yet decided takes `spec.offset` in its own frame, unless its member's TENON is already decided (shared with an earlier
 *   member), when it is back-projected onto that tenon's bore (`mortisePinOffsetFor`); a tenon not yet decided is COMPUTED from
 *   its member's mortise (`tenonPinOffsetFor`), so its bore's axis is the mortise's. Both are mirror-invariant numbers, so any
 *   user's world view decides them. A drift below 1e-9 reads 0, and 0 writes no key.
 * - Refused when any pinned feature of any world part gains a pin fault it did not have (a written Shape's every user is
 *   judged, a seated user or not), naming the first such part; then when a member's two bores still do not share an axis (a
 *   stored tenon whose two joints want it in two places, `DRAWBORE_TWO_PLACES`), naming its tenon part.
 */
export function drawborePlan(doc: SloydDocument, tenonPartId: string, tenonId: string, spec: DrawboreSpec | null): SloydDocument | string | null {
  const c = drawboreClosure(doc, tenonPartId, tenonId);
  if (c === null || typeof c === 'string') return c;
  const { world, members, owner, tKey, mKey } = c;
  // The offsets (D11), per stored feature, in closure order (the target first).
  const offsets = new Map<string, number>();
  const halvesOf = (j: MortiseJoint, s: DrawboreSpec) => {
    const a = world[j.tenonPart]!, b = world[j.mortisePart]!;
    const t = rectTenonsOf(a).find((x) => x.id === j.tenon)!, m = mortisesOf(b).find((x) => x.id === j.mortise)!;
    const to = offsets.get(tKey(j)) ?? 0, mo = offsets.get(mKey(j)) ?? 0;
    return {
      a, b,
      t: { ...unpinTenon(t), pinDiameter: s.diameter, pinAt: s.at - s.draw, ...(to !== 0 ? { pinOffset: to } : {}) },
      m: { ...unpinMortise(m), pinDiameter: s.diameter, pinAt: s.at, pinFrom: s.from, ...(mo !== 0 ? { pinOffset: mo } : {}), ...(s.depth !== undefined ? { pinDepth: s.depth } : {}) },
    };
  };
  if (spec !== null) {
    for (const j of members) {
      if (!offsets.has(mKey(j))) {
        if (offsets.has(tKey(j))) {
          const h = halvesOf(j, spec);
          offsets.set(mKey(j), mortisePinOffsetFor(h.a, h.t, h.b, h.m) ?? spec.offset);
        } else offsets.set(mKey(j), spec.offset);
      }
      if (!offsets.has(tKey(j))) {
        const h = halvesOf(j, spec);
        offsets.set(tKey(j), tenonPinOffsetFor(h.a, h.t, h.b, h.m) ?? 0);
      }
    }
  }
  const writerOf = new Map<string, number>();
  const writer = (i: number) => { const o = owner(i); if (!writerOf.has(o)) writerOf.set(o, i); return writerOf.get(o)!; };
  const writes = new Map<number, { tenons: Map<string, number>; mortises: Map<string, number> }>();
  const at = (i: number) => { let w = writes.get(i); if (!w) writes.set(i, w = { tenons: new Map(), mortises: new Map() }); return w; };
  for (const j of members) {
    at(writer(j.mortisePart)).mortises.set(j.mortise, offsets.get(mKey(j)) ?? 0);
    at(writer(j.tenonPart)).tenons.set(j.tenon, offsets.get(tKey(j)) ?? 0);
  }
  const pinTenon = (t: RectTenon, off: number): RectTenon => {
    if (spec === null) return hasTenonPin(t) || t.pinOffset !== undefined ? unpinTenon(t) : t;
    const next: RectTenon = { ...unpinTenon(t), pinDiameter: spec.diameter, pinAt: spec.at - spec.draw, ...(off !== 0 ? { pinOffset: off } : {}) };
    return sameRectTenon(t, next) ? t : next;
  };
  const pinMortise = (m: Mortise, off: number): Mortise => {
    if (spec === null) return hasMortisePin(m) || m.pinOffset !== undefined || m.pinDepth !== undefined ? unpinMortise(m) : m;
    const next: Mortise = { ...unpinMortise(m), pinDiameter: spec.diameter, pinAt: spec.at, pinFrom: spec.from, ...(off !== 0 ? { pinOffset: off } : {}),
      ...(spec.depth !== undefined ? { pinDepth: spec.depth } : {}) };
    return sameMortise(m, next) ? m : next;
  };
  const next = mapWorld(doc, (w) => w.map((b, i) => {
    const ws = writes.get(i);
    if (!ws) return b;
    const ts = rectTenonsOf(b).map((t) => (ws.tenons.has(t.id) ? pinTenon(t, ws.tenons.get(t.id)!) : t));
    const ms = mortisesOf(b).map((m) => (ws.mortises.has(m.id) ? pinMortise(m, ws.mortises.get(m.id)!) : m));
    const tDone = ts.every((t, k) => t === rectTenonsOf(b)[k]);
    const mDone = ms.every((m, k) => m === mortisesOf(b)[k]);
    if (tDone && mDone) return b;
    const withT = tDone ? b : withRectTenons(b, ts);
    return mDone ? withT : withMortises(withT, ms);
  }));
  if (next === doc) return doc;
  // A pin fault the write ADDS (spec D4), on every world part: a Shape's or a definition's every user is judged.
  const names = displayNames(doc);
  const before = new Map(world.map((b) => [b.id, b]));
  const after = worldParts(next);
  for (const a of after) {
    const b0 = before.get(a.id)!;
    for (const t of rectTenonsOf(a)) {
      if (!hasTenonPin(t)) continue;
      const t0 = rectTenonsOf(b0).find((x) => x.id === t.id);
      const had = new Set(t0 ? tenonPinFaults(b0, t0) : []);
      const gained = tenonPinFaults(a, t).find((f) => !had.has(f));
      if (gained) return drawboreRefused(names.get(a.id) ?? a.name, tenonPinFaultText(gained));
    }
    for (const m of mortisesOf(a)) {
      if (!hasMortisePin(m)) continue;
      const m0 = mortisesOf(b0).find((x) => x.id === m.id);
      const had = new Set(m0 ? mortisePinFaults(b0, m0) : []);
      const gained = mortisePinFaults(a, m).find((f) => !had.has(f));
      if (gained) return drawboreRefused(names.get(a.id) ?? a.name, mortisePinFaultText(gained));
    }
  }
  // D11: every member's two bores share an axis (a stored tenon two joints want in two places cannot; never written half-aligned).
  if (spec !== null) {
    const byId = new Map(after.map((b) => [b.id, b]));
    for (const j of members) {
      const a = byId.get(world[j.tenonPart]!.id)!, b = byId.get(world[j.mortisePart]!.id)!;
      const t = rectTenonsOf(a).find((x) => x.id === j.tenon)!, m = mortisesOf(b).find((x) => x.id === j.mortise)!;
      const want = tenonPinOffsetFor(a, t, b, m);
      if (want !== null && Math.abs(want - (t.pinOffset ?? 0)) > 1e-6) return drawboreRefused(names.get(a.id) ?? a.name, DRAWBORE_TWO_PLACES);
    }
  }
  return next;
}


/**
 * The panel's default side and depth for a pin set from None on the WHOLE closure (stopped pin spec S6 as amended by the owner's
 * ruling, fu 1058): S7 writes ONE `pinDepth` and one side NAME to every member, so the default is judged on every member, through
 * `drawborePlan` itself (the decision the store runs, so the default is never refused for its side or depth), on `drawboreClosure`'s
 * members (the ONE walk). `spec` is the pin as the panel will send it, `offset` included (decided first, `defaultPinOffset`).
 * - Side: the first of `min`, `max` whose ENTRY is uncovered on every member (each member's world mortise as the plan writes it,
 *   `pinMouthCover`, its own tenon part excluded); none such, the target's rule (`defaultPinPlace`).
 * - Depth: right through, unless a far mouth is covered on ANY member; then the LARGEST `stoppedPinDepth` any member needs (each its
 *   own far wall + diameter + 1/16", grid up), and right through if the plan refuses it (a member it would break out of, or fault
 *   otherwise).
 * A side whose through pin the plan refuses counts as covered. Stale ids or an unseated tenon: `min`, through.
 */
export function defaultDrawborePlace(doc: SloydDocument, tenonPartId: string, tenonId: string,
  spec: { diameter: number; at: number; draw: number; offset: number }, units: Units): PinPlace {
  const c = drawboreClosure(doc, tenonPartId, tenonId);
  if (c === null || typeof c === 'string') return { from: 'min' };
  const judge = (from: CutFrom) => {
    const next = drawborePlan(doc, tenonPartId, tenonId, { ...spec, from });
    if (next === null || typeof next === 'string') return null;
    const world = worldParts(next);
    const members = c.members.map((j) => {
      const b = world[j.mortisePart]!;
      const m = mortisesOf(b).find((x) => x.id === j.mortise)!;
      return { b, m, cover: pinMouthCover(world, b, m, world[j.tenonPart]!.id) };
    });
    return { members, entry: members.some((x) => x.cover.entry !== null), exit: members.some((x) => x.cover.exit !== null) };
  };
  const sides = { min: judge('min'), max: judge('max') };
  const clear = (['min', 'max'] as const).find((s) => sides[s] !== null && !sides[s]!.entry);
  const tb = c.world[c.members[0]!.mortisePart]!;
  const tm = mortisesOf(tb).find((x) => x.id === c.members[0]!.mortise)!;
  const from: CutFrom = clear ?? defaultPinPlace(c.world, tb, tm, spec, units, c.world[c.members[0]!.tenonPart]!.id).from;
  const judged = sides[from];
  if (judged === null || !judged.exit) return { from };
  const depth = Math.max(...judged.members.map((x) => stoppedPinDepth(x.b, x.m, units)));
  const stopped = drawborePlan(doc, tenonPartId, tenonId, { ...spec, from, depth });
  return stopped === null || typeof stopped === 'string' ? { from } : { from, depth };
}
