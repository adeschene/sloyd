import type { Board, CutFrom, Mortise, RectTenon, SloydDocument } from './types';
import type { Units } from '../units/length';
import { defaultPinPlace, pinMouthCover, stoppedPinDepth, type PinPlace } from './pinPlace';
import { displayNames, mapWorld, storageKey, worldParts } from './document';
import { hasTenonPin, rectTenonsOf, sameRectTenon, tenonPinFaults, withRectTenons } from './rectTenons';
import { hasMortisePin, mortisePinFaults, mortisesOf, sameMortise, withMortises } from './mortises';
import { drawbore, mortiseJointsOf, mortisePinOffsetFor, pinAtShoulder, pinSense, tenonPinOffsetFor, type MortiseJoint } from './mortiseJoints';
import { catalogOf } from './materials';
import { materialKind } from './types';
import { DRAWBORE_NOT_SEATED, DRAWBORE_TWO_PLACES, PEG_WOOD_NOT_SOLID, drawboreRefused, mortisePinFaultText, tenonPinFaultText } from './rectTenonText';

/*
 * ---- Drawbore pins: the store's decision, pure (drawbore pins spec D6, D11; moved here from store.ts for the stopped pin, fu 1058,
 * so the panel's default can judge the WHOLE closure through the very decision the store runs) ----
 */

/** A drawbore's authored numbers (drawbore pins spec D6, D11): the pin's diameter, its centre `at` in from the mortise's mouth, the
 *  `draw` (the tenon's bore that much nearer its shoulder), the side of the mortised part's across dimension it is bored from, and
 *  the mortise pin's `offset` along its long span (the TARGET mortise's `pinOffset`, in its own frame: away from its `alongFrom`
 *  end; 0 is centred and writes no key). The tenon's offset is never given: it is computed (`tenonPinOffsetFor`). `depth` (stopped pin
 *  spec S7, fu 1058) is a STOPPED pin's depth, every closure member's mortise storing it as `pinDepth` from its own `pinFrom` face
 *  (D6's "same side name" rule); absent, right through (no key). `spacing` (two pins spec T6, fu 1063) makes it a PAIR, every closure
 *  member's both halves storing it as `pinSpacing` (the offsets are the pair's centre, unchanged); absent, one pin (no key). `stagger`
 *  (pin stagger spec G6, fu 1064) STAGGERS a pair: the TARGET mortise's `pinStagger`, in its own frame (its `+` bore that much farther
 *  in); every other half's is decided by `drawborePlan` (σ, `pinSense`); absent or 0, in line (no key); ignored without `spacing`. `pegMaterial` (fu 1067, spec P3) is the PEG WOOD: a solid material id, written onto every member
 *  mortise as its `pegMaterial`; absent, the pegs are the mortised part's own wood (no key; a re-pin without it strips a stored one). */
export type DrawboreSpec = { diameter: number; at: number; draw: number; from: CutFrom; offset: number; depth?: number; spacing?: number; stagger?: number; pegMaterial?: string };

/** Who OWNS a world part's stored features (inv 45): its Shape when it uses one, else its stored part (`storageKey`, every
 *  placement of one definition's part), else itself. Prefixed, so a Shape id never collides with a storage key. */
export const featureOwner = (doc: SloydDocument, b: Board): string =>
  (b.shape !== undefined ? `shape:${b.shape}` : `part:${storageKey(doc, b.id) ?? b.id}`);

/** `t` without its drawbore pin keys (a clear, and the base of a re-pin: a stale `pinOffset`, `pinSpacing` or `pinStagger` never
 *  survives one). */
const unpinTenon = (t: RectTenon): RectTenon => {
  const { pinDiameter: _d, pinAt: _a, pinOffset: _o, pinSpacing: _s, pinStagger: _g, ...rest } = t;
  return rest;
};
/** `m` without its drawbore pin keys. */
const unpinMortise = (m: Mortise): Mortise => {
  const { pinDiameter: _d, pinAt: _a, pinFrom: _f, pinOffset: _o, pinDepth: _p, pinSpacing: _s, pinStagger: _g, pegMaterial: _w, ...rest } = m;
  return rest;
};
/** A spec's pair spacing as the stored key (two pins spec T6): absent writes none; and a half's decided stagger `g` (pin stagger spec
 *  G1, G6, fu 1064): only beside a spacing, and 0 (or −0) writes none. */
const spacingKey = (s: DrawboreSpec, g = 0): { pinSpacing?: number; pinStagger?: number } =>
  (s.spacing !== undefined ? { pinSpacing: s.spacing, ...(g !== 0 ? { pinStagger: g } : {}) } : {});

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
 * - The PLACE along the axis (fu 1131): `spec.at` is from the TARGET tenon's shoulder; each mortise stores it from its own mouth and
 *   each tenon from its own shoulder, `draw` nearer (`pinAtShoulder`: a tenon entering a through mortise at its exit reads the depth less
 *   it), decided in the same order. A tenon two joints want bored at two places along itself refuses (`DRAWBORE_TWO_PLACES`).
 * - A PAIR (`spec.spacing`, two pins spec T6, fu 1063): every member's tenon and mortise store the same `pinSpacing` (the offsets
 *   above are the pair's centre, unchanged: a symmetric pair needs no frame rule); a spec without one writes none (no stale key).
 * - Its STAGGER (pin stagger spec G6, fu 1064), decided per stored feature in the SAME order and by the same rule as the offsets:
 *   a mortise not yet decided takes `spec.stagger` in its own frame (absent = 0), unless its member's tenon is already decided, when
 *   it takes that tenon's times σ (`pinSense`, ±1, its own inverse); a tenon not yet decided takes its member's mortise's times σ.
 *   Each half stores its own (0 writes no key); a spec without a spacing writes none.
 * - The PEG WOOD (fu 1067, spec P3): `spec.pegMaterial` is written onto every member mortise (absent writes no key, so a re-pin without
 *   it strips a stored pick); an unknown or non-solid id is refused first with `PEG_WOOD_NOT_SOLID`.
 * - Refused when any pinned feature of any world part gains a pin fault it did not have (a written Shape's every user is
 *   judged, a seated user or not), naming the first such part; then when a member's two bores still do not share an axis, or its
 *   two halves' staggers are not the same bores (the tenon's ≠ σ × the mortise's, to 1e-9; G6) (a stored feature whose joints want
 *   it in two places, `DRAWBORE_TWO_PLACES`), naming its tenon part.
 */
export function drawborePlan(doc: SloydDocument, tenonPartId: string, tenonId: string, spec: DrawboreSpec | null): SloydDocument | string | null {
  // The peg wood (fu 1067, P3): a pick is a known SOLID wood, refused before anything is walked.
  if (spec?.pegMaterial !== undefined && (!catalogOf(doc).ids.includes(spec.pegMaterial) || materialKind(spec.pegMaterial) !== 'solid')) return PEG_WOOD_NOT_SOLID;
  const c = drawboreClosure(doc, tenonPartId, tenonId);
  if (c === null || typeof c === 'string') return c;
  const { world, members, owner, tKey, mKey } = c;
  // The offsets (D11), per stored feature, in closure order (the target first).
  const offsets = new Map<string, number>();
  // The staggers (G6), per stored feature, decided beside the offsets (0 = in line).
  const staggers = new Map<string, number>();
  // The pin's place along the axis (fu 1131, E5), decided beside them: a mortise's `pinAt` from its own mouth, and a tenon's place of
  // the MORTISE's bore from its shoulder (its own bore is `draw` nearer). `spec.at` is from the TARGET tenon's shoulder.
  const places = new Map<string, number>();
  const halvesOf = (j: MortiseJoint, s: DrawboreSpec) => {
    const a = world[j.tenonPart]!, b = world[j.mortisePart]!;
    const t = rectTenonsOf(a).find((x) => x.id === j.tenon)!, m = mortisesOf(b).find((x) => x.id === j.mortise)!;
    const to = offsets.get(tKey(j)) ?? 0, mo = offsets.get(mKey(j)) ?? 0;
    return {
      a, b,
      t: { ...unpinTenon(t), pinDiameter: s.diameter, pinAt: (places.get(tKey(j)) ?? s.at) - s.draw, ...(to !== 0 ? { pinOffset: to } : {}), ...spacingKey(s, staggers.get(tKey(j))) },
      m: { ...unpinMortise(m), pinDiameter: s.diameter, pinAt: places.get(mKey(j)) ?? s.at, pinFrom: s.from, ...(mo !== 0 ? { pinOffset: mo } : {}), ...(s.depth !== undefined ? { pinDepth: s.depth } : {}),
        ...spacingKey(s, staggers.get(mKey(j))) },
    };
  };
  if (spec !== null) {
    for (const j of members) {
      if (!offsets.has(mKey(j))) {
        const p = halvesOf(j, spec);
        places.set(mKey(j), pinAtShoulder(p.a, p.t, p.b, p.m, places.get(tKey(j)) ?? spec.at));
        if (offsets.has(tKey(j))) {
          const h = halvesOf(j, spec);
          offsets.set(mKey(j), mortisePinOffsetFor(h.a, h.t, h.b, h.m) ?? spec.offset);
          staggers.set(mKey(j), pinSense(h.a, h.t, h.b, h.m) * staggers.get(tKey(j))!);
        } else {
          offsets.set(mKey(j), spec.offset);
          staggers.set(mKey(j), spec.stagger ?? 0);
        }
      }
      if (!offsets.has(tKey(j))) {
        const h = halvesOf(j, spec);
        places.set(tKey(j), pinAtShoulder(h.a, h.t, h.b, h.m, places.get(mKey(j))!));
        offsets.set(tKey(j), tenonPinOffsetFor(h.a, h.t, h.b, h.m) ?? 0);
        staggers.set(tKey(j), pinSense(h.a, h.t, h.b, h.m) * staggers.get(mKey(j))!);
      }
    }
  }
  const writerOf = new Map<string, number>();
  const writer = (i: number) => { const o = owner(i); if (!writerOf.has(o)) writerOf.set(o, i); return writerOf.get(o)!; };
  type Place = { off: number; g: number; at: number };
  const writes = new Map<number, { tenons: Map<string, Place>; mortises: Map<string, Place> }>();
  const at = (i: number) => { let w = writes.get(i); if (!w) writes.set(i, w = { tenons: new Map(), mortises: new Map() }); return w; };
  for (const j of members) {
    at(writer(j.mortisePart)).mortises.set(j.mortise, { off: offsets.get(mKey(j)) ?? 0, g: staggers.get(mKey(j)) ?? 0, at: places.get(mKey(j)) ?? 0 });
    at(writer(j.tenonPart)).tenons.set(j.tenon, { off: offsets.get(tKey(j)) ?? 0, g: staggers.get(tKey(j)) ?? 0, at: places.get(tKey(j)) ?? 0 });
  }
  const pinTenon = (t: RectTenon, { off, g, at: place }: Place): RectTenon => {
    if (spec === null) return hasTenonPin(t) || t.pinOffset !== undefined || t.pinSpacing !== undefined || t.pinStagger !== undefined ? unpinTenon(t) : t;
    const next: RectTenon = { ...unpinTenon(t), pinDiameter: spec.diameter, pinAt: place - spec.draw, ...(off !== 0 ? { pinOffset: off } : {}), ...spacingKey(spec, g) };
    return sameRectTenon(t, next) ? t : next;
  };
  const pinMortise = (m: Mortise, { off, g, at: place }: Place): Mortise => {
    if (spec === null) {
      return hasMortisePin(m) || m.pinOffset !== undefined || m.pinDepth !== undefined || m.pinSpacing !== undefined || m.pinStagger !== undefined || m.pegMaterial !== undefined ? unpinMortise(m) : m;
    }
    const next: Mortise = { ...unpinMortise(m), pinDiameter: spec.diameter, pinAt: place, pinFrom: spec.from, ...(off !== 0 ? { pinOffset: off } : {}),
      ...(spec.depth !== undefined ? { pinDepth: spec.depth } : {}), ...spacingKey(spec, g),
      ...(spec.pegMaterial !== undefined ? { pegMaterial: spec.pegMaterial } : {}) };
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
      if (gained) return drawboreRefused(names.get(a.id) ?? a.name, tenonPinFaultText(gained, t.pinSpacing !== undefined));
    }
    for (const m of mortisesOf(a)) {
      if (!hasMortisePin(m)) continue;
      const m0 = mortisesOf(b0).find((x) => x.id === m.id);
      const had = new Set(m0 ? mortisePinFaults(b0, m0) : []);
      const gained = mortisePinFaults(a, m).find((f) => !had.has(f));
      if (gained) return drawboreRefused(names.get(a.id) ?? a.name, mortisePinFaultText(gained, m.pinSpacing !== undefined));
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
      // fu 1131: a tenon one joint seats at a mouth and another at an exit has its bore wanted in two places along itself, unless the pin
      // stands at half the depth.
      if (Math.abs(pinAtShoulder(a, t, b, m, m.pinAt as number) - (t.pinAt as number) - spec.draw) > 1e-6) return drawboreRefused(names.get(a.id) ?? a.name, DRAWBORE_TWO_PLACES);
      // G6: the two halves' staggers are the same bores (a stored feature two joints want staggered two ways cannot be). Defensive,
      // unreached by any fixture: the decisions above make every member agree unless a CYCLE of shared features meets two σ whose
      // product is −1, i.e. one stored tenon and one stored mortise seated twice with the world sense between them reversed, which
      // needs a mirror along a tenon's width or a mortise's long span; the planners seat on-edge aprons in upright legs, where a
      // mirror (turn-0 X) runs along neither, so every σ there is −1 (store.pinStagger.test.ts' pinSense test).
      if (Math.abs((t.pinStagger ?? 0) - pinSense(a, t, b, m) * (m.pinStagger ?? 0)) > 1e-9) return drawboreRefused(names.get(a.id) ?? a.name, DRAWBORE_TWO_PLACES);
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
  spec: { diameter: number; at: number; draw: number; offset: number; spacing?: number }, units: Units): PinPlace {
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
  const ta = c.world[c.members[0]!.tenonPart]!;
  const tt = rectTenonsOf(ta).find((x) => x.id === c.members[0]!.tenon)!;
  const from: CutFrom = clear ?? defaultPinPlace(c.world, tb, tm, { ...spec, at: pinAtShoulder(ta, tt, tb, tm, spec.at) }, units, ta.id).from;
  const judged = sides[from];
  if (judged === null || !judged.exit) return { from };
  const depth = Math.max(...judged.members.map((x) => stoppedPinDepth(x.b, x.m, units)));
  const stopped = drawborePlan(doc, tenonPartId, tenonId, { ...spec, from, depth });
  return stopped === null || typeof stopped === 'string' ? { from } : { from, depth };
}

/** A seated joint's identity across two documents (fu 1062): its two halves' WORLD part ids and feature ids. */
const jointId = (world: readonly Board[], j: MortiseJoint) =>
  `${world[j.tenonPart]!.id}\u0000${j.tenon}\u0000${world[j.mortisePart]!.id}\u0000${j.mortise}`;

/** Two pin numbers agree to `tol` (both absent agrees). A re-written closure may move a number by ulps: an offset re-decided, a
 *  tenon's `pinAt` re-written as `at − (at − pinAt)`; that is the same bore. */
const samePinNumber = (x: number | undefined, y: number | undefined, tol: number) =>
  (x === undefined || y === undefined ? x === y : Math.abs(x - y) <= tol);

/** Every pin `after` already carries is in `next` unchanged (fu 1062's guard): each diameter and each `pinSpacing` (two pins spec T6,
 *  fu 1063: absent = one pin, so a carry that would drop or add a pair's spacing is refused), a mortise's `pinAt`, `pinFrom`,
 *  `pinDepth`, `pinStagger` and `pegMaterial` (fu 1067: a carry that would re-wood another closure's pegs is refused) exactly, but its `pinAt` to 1e-9 (fu 1131: read through an exit and back) (the plan writes the spec's own numbers there, or σ times a decided tenon's); a tenon's
 *  `pinAt`, its `pinStagger` (pin stagger spec G6, fu 1064; absent = 0) and each `pinOffset` (absent = 0) to 1e-9. */
function keepsEveryPin(after: SloydDocument, next: SloydDocument): boolean {
  const now = new Map(worldParts(next).map((b) => [b.id, b]));
  for (const b of worldParts(after)) {
    const n = now.get(b.id);
    if (!n) return false;
    for (const t of rectTenonsOf(b)) {
      if (!hasTenonPin(t)) continue;
      const u = rectTenonsOf(n).find((x) => x.id === t.id);
      if (!u || u.pinDiameter !== t.pinDiameter || u.pinSpacing !== t.pinSpacing || !samePinNumber(u.pinAt, t.pinAt, 1e-9) || !samePinNumber(u.pinOffset ?? 0, t.pinOffset ?? 0, 1e-9)
        || !samePinNumber(u.pinStagger ?? 0, t.pinStagger ?? 0, 1e-9)) return false;
    }
    for (const m of mortisesOf(b)) {
      if (!hasMortisePin(m)) continue;
      const u = mortisesOf(n).find((x) => x.id === m.id);
      if (!u || u.pinDiameter !== m.pinDiameter || u.pinSpacing !== m.pinSpacing || u.pinStagger !== m.pinStagger || u.pegMaterial !== m.pegMaterial || !samePinNumber(u.pinAt, m.pinAt, 1e-9) || u.pinFrom !== m.pinFrom || u.pinDepth !== m.pinDepth
        || !samePinNumber(u.pinOffset ?? 0, m.pinOffset ?? 0, 1e-9)) return false;
    }
  }
  return true;
}

/**
 * The pin a NEW joint takes from the drawbore it shares storage with (fu 1062; drawbore pins spec D6), pure: `after` is a planner's
 * result on `before` (the store runs this inside the planner's ONE edit, so the pin and the joint are one undo entry). For each
 * seated joint of `after` that reads `half` and was NOT a seated joint of `before` (by its two halves' world ids and feature ids),
 * in `mortiseJointsOf` order on the document as carried so far (a PRE-EXISTING half joint is never a target; one in the same closure
 * as a new joint is pinned with it, as a member, exactly as the user's own pin of any member would pin it):
 * - the SOURCE: the first member of its closure (`drawboreClosure`, the ONE walk: a stored tenon or mortise shared, never
 *   proximity) that reads `drawbored`. None (every member half or misaligned: a half has no draw to copy): left as it is.
 * - the copy: `drawborePlan` targeting the SOURCE, with the source's own spec read off its world halves (diameter, `at` = its
 *   mortise's `pinAt`, `draw` = mortise `pinAt` − tenon `pinAt`, `from`, `offset` = mortise `pinOffset` ?? 0, `depth` = `pinDepth`,
 *   `spacing` = `pinSpacing`: two pins spec T6, fu 1063, a pair carries as a pair; `stagger` = `pinStagger`, pin stagger spec G6,
 *   fu 1064: the source MORTISE's, in its own frame, the spec's frame; `pegMaterial` = the source mortise's pick, fu 1067).
 *   That is exactly the spec `drawborePlan` writes onto its target's world halves (the target's mortised part is its owner's
 *   writer), so the source's frame needs no conversion; the plan re-writes the WHOLE closure, now with the new joint, each member
 *   in its own frame by the plan's own D6/D11 rules (a mirrored user, another storage, a back-projected offset). Targeting the new
 *   joint instead would re-decide the offsets from the new mortise outward and could move the source's.
 * - accepted only when the plan does not refuse, keeps every pin `after` already carries (`keepsEveryPin`: a new joint bridging two
 *   closures pinned alike-but-differently never re-writes the other), and leaves the new joint `drawbored`. Otherwise that joint
 *   stays half (its note stays); the action is never refused for it.
 * Returns `after` itself when nothing is carried.
 */
export function carryDrawbore(before: SloydDocument, after: SloydDocument): SloydDocument {
  const world0 = worldParts(after);
  const halfOf = (w: readonly Board[], j: MortiseJoint) => {
    const a = w[j.tenonPart]!, b = w[j.mortisePart]!;
    return drawbore(a, rectTenonsOf(a).find((t) => t.id === j.tenon)!, b, mortisesOf(b).find((m) => m.id === j.mortise)!);
  };
  const fresh = mortiseJointsOf(world0, after.bandTypes).filter((j) => halfOf(world0, j)?.state === 'half');
  if (fresh.length === 0) return after;
  const w0 = worldParts(before);
  const old = new Set(mortiseJointsOf(w0, before.bandTypes).map((j) => jointId(w0, j)));
  const targets = fresh.filter((j) => !old.has(jointId(world0, j))).map((j) => ({ id: jointId(world0, j), tenonPartId: world0[j.tenonPart]!.id, tenonId: j.tenon }));
  let doc = after;
  for (const target of targets) {
    const c = drawboreClosure(doc, target.tenonPartId, target.tenonId);
    if (c === null || typeof c === 'string') continue;
    const self = c.members[0]!;
    if (jointId(c.world, self) !== target.id || halfOf(c.world, self)?.state !== 'half') continue; // carried already, or reseated
    const source = c.members.find((j) => halfOf(c.world, j)?.state === 'drawbored');
    if (!source) continue;
    const a = c.world[source.tenonPart]!, b = c.world[source.mortisePart]!;
    const t = rectTenonsOf(a).find((x) => x.id === source.tenon)!, m = mortisesOf(b).find((x) => x.id === source.mortise)!;
    const at = pinAtShoulder(a, t, b, m, m.pinAt!);
    const spec: DrawboreSpec = { diameter: m.pinDiameter!, at, draw: at - t.pinAt!, from: m.pinFrom!, offset: m.pinOffset ?? 0,
      ...(m.pinDepth !== undefined ? { depth: m.pinDepth } : {}), ...(m.pinSpacing !== undefined ? { spacing: m.pinSpacing } : {}),
      ...(m.pinStagger !== undefined ? { stagger: m.pinStagger } : {}), ...(m.pegMaterial !== undefined ? { pegMaterial: m.pegMaterial } : {}) };
    const next = drawborePlan(doc, a.id, t.id, spec);
    if (next === null || typeof next === 'string' || next === doc || !keepsEveryPin(doc, next)) continue;
    const w = worldParts(next);
    const now = mortiseJointsOf(w, next.bandTypes).find((j) => jointId(w, j) === target.id);
    // Defensive, unreachable through today's planners: the numbers come from a drawbored source (diameter, 0 < draw <= 1/8"), the
    // plan refuses any ADDED pin fault (the new half had no pin) and any member off the shared axis (D11), and every planner seats
    // width <-> long (Add apron reuses only an agreeing mortise, Mortise to fit fits the tenon), so the bores are parallel.
    if (!now || halfOf(w, now)?.state !== 'drawbored') continue;
    doc = next;
  }
  return doc;
}
