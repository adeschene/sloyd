import type { FlatDocument, SloydDocument } from './types';
import { flatDocument, storedGroup, type Container } from './tree';
import { biscuitJoints, splineJoints } from './splines';
import { keyJoints } from './keyedMiters';
import { miterSlotsOf } from './miterSlots';
import { biscuitSlotsOf } from './biscuitSlots';
import { miterKeysOf } from './miterKeys';
import { mortisesOf } from './mortises';
import { dominoOf, hasLooseCandidates, looseTenonJoints } from './looseTenons';
import { dowelPairings } from './dowelJoints';

/*
 * The Plans sheet's SLOT JOINT lookup (slot joint callouts spec §3): which STORED miter slots, face biscuit slots and key kerfs the
 * ONE recognisers pair (`splineJoints`, `biscuitJoints` miter and face, `keyJoints`; invs 68–70), and which of a part's slots form
 * ONE joint. A reader of the recognisers, never a second one: nothing here tests proximity or shape, and nothing re-pairs.
 *
 * `planRelations`' shape (`mortiseJoints.ts`): computed once per document over its world parts, mapped back to the stored slot
 * through `storedGroup` (slots and kerfs are SHARED, inv 45, so a shaped part keys on its Shape), and a stored slot is joined only
 * when EVERY world copy of it is, in the same joint.
 *
 * Loose tenons (fu 904, loose tenon callouts spec §4.1): a pair of mortises `looseTenonJoints` (inv 71, THE recogniser) returns is
 * read the same way, kind `loose-tenon`, family `mortise` (mortise ids are their own per-board scope, inv 33), each part's
 * mortises grouped by `face:from`. Still a reader: nothing here pairs a mortise.
 *
 * Dominos (fu 899, Dominos spec §7): a loose joint's pairs are split by `dominoOf` (THE decision, both halves marked alike and
 * confirmed): its Domino pairs are kind `domino` (family `mortise`), the rest `loose-tenon`, so a Domino-free document sends the
 * same ids to the same one call as before. A part's key never reads its own mortise's mark to decide the kind.
 *
 * Dowels (fu 678, dowel hardware spec §4): every pairing `dowelPairings` returns (one or more pairs, the pairing Hardware counts) is
 * read the same way, kind `dowel`, family `hole` (hole ids are their own per-part scope, inv 33), each part's rows grouped by
 * `face:from`. A dowel-free document adds no entry.
 */

export type SlotJointKind = 'spline' | 'miter-biscuit' | 'face-biscuit' | 'key' | 'loose-tenon' | 'domino' | 'dowel';
/** One part's side of one joint: the STORED slot ids (this part's) that pair together at one place, in the FIRST world copy's
 *  order (`flatDocument`'s); a mirrored copy may list face slots in another order than stored, so read it as a set. */
export interface SlotJoint { kind: SlotJointKind; slots: readonly string[] }
/** Which id scope a slot id is in: `slot` for miter slots and face biscuit slots (ONE scope per part, inv 33), `key` for kerfs,
 *  `mortise` for a loose tenon's (or a Domino's) mortises, `hole` for a dowel's hole rows (fu 678). */
export type SlotFamily = 'slot' | 'key' | 'mortise' | 'hole';

const familyKey = (at: string, family: SlotFamily, id: string) => `${at}|${family}:${id}`;

/**
 * Per world copy: each paired slot's joint, keyed `familyKey(board index, family, slot id)`. A joint is ONE recogniser entry's
 * slots on one side, split by the slot's own PLACE (its `end` for a miter slot or kerf, its `face` and `from` for a face slot) and
 * listed in that world board's order (a mirrored copy's face slots are re-sorted, `mirrorBiscuitSlots`). The partner is not part
 * of the key (builder check 1): a rail meeting one Shape's two users at its two ends still has two joints.
 */
function copyJoints(flat: FlatDocument): Map<string, SlotJoint> {
  const out = new Map<string, SlotJoint>();
  const side = (k: number, ids: readonly string[], kind: SlotJointKind) => {
    const b = flat.boards[k]!;
    const want = new Set(ids);
    const mortise = kind === 'loose-tenon' || kind === 'domino';
    const family: SlotFamily = kind === 'key' ? 'key' : mortise ? 'mortise' : kind === 'dowel' ? 'hole' : 'slot';
    const placed: { id: string; place: string }[] = kind === 'key' ? miterKeysOf(b).map((x) => ({ id: x.id, place: x.end }))
      : kind === 'dowel' ? b.holes.map((x) => ({ id: x.id, place: `${x.face}:${x.from}` }))
      : mortise ? mortisesOf(b).map((x) => ({ id: x.id, place: `${x.face}:${x.from}` }))
      : kind === 'face-biscuit' ? biscuitSlotsOf(b).map((x) => ({ id: x.id, place: `${x.face}:${x.from}` }))
        : miterSlotsOf(b).map((x) => ({ id: x.id, place: x.end }));
    const groups = new Map<string, string[]>();
    for (const x of placed) if (want.has(x.id)) groups.set(x.place, [...(groups.get(x.place) ?? []), x.id]);
    for (const slots of groups.values()) {
      const joint: SlotJoint = { kind, slots };
      // Each slot pairs at most once (the recognisers' first match wins); the first entry is kept should one ever repeat.
      for (const id of slots) if (!out.has(familyKey(String(k), family, id))) out.set(familyKey(String(k), family, id), joint);
    }
  };
  for (const j of splineJoints(flat)) {
    side(j.a, j.pairs.map((p) => p.sa), 'spline');
    side(j.b, j.pairs.map((p) => p.sb), 'spline');
  }
  for (const j of biscuitJoints(flat)) {
    // A biscuit joint's pairs are all of ONE kind (miter or face), so its first pair names it.
    const kind: SlotJointKind = j.pairs[0]!.kind === 'miter' ? 'miter-biscuit' : 'face-biscuit';
    side(j.a, j.pairs.map((p) => p.sa), kind);
    side(j.b, j.pairs.map((p) => p.sb), kind);
  }
  for (const j of keyJoints(flat)) {
    side(j.a, j.pairs.map((p) => p.ka), 'key');
    side(j.b, j.pairs.map((p) => p.kb), 'key');
  }
  if (hasLooseCandidates(flat)) {
    for (const j of looseTenonJoints(flat)) {
      const sizes = j.pairs.map((_, k) => dominoOf(flat, j, k));
      const shop = j.pairs.filter((_, k) => sizes[k] === null);
      const dominos = j.pairs.filter((_, k) => sizes[k] !== null);
      if (shop.length > 0) {
        side(j.a, shop.map((p) => p.ma), 'loose-tenon');
        side(j.b, shop.map((p) => p.mb), 'loose-tenon');
      }
      if (dominos.length > 0) {
        side(j.a, dominos.map((p) => p.ma), 'domino');
        side(j.b, dominos.map((p) => p.mb), 'domino');
      }
    }
  }
  for (const j of dowelPairings(flat)) {
    side(j.a, j.pairs.map((p) => p.rowA), 'dowel');
    side(j.b, j.pairs.map((p) => p.rowB), 'dowel');
  }
  return out;
}

/** Two copies' joints agree: one kind, one slot SET. Compared as sorted copies, never index by index: a copy lists its slots in its
 *  WORLD order, and a mirrored copy's face slots re-sort canonically under `mirrorBiscuitSlots` (a flipped `acrossFrom` or
 *  `alongFrom` at one face changes the order), so equal sets can arrive in different orders (final review item 1). */
const sameJoint = (a: SlotJoint, b: SlotJoint) => {
  if (a.kind !== b.kind || a.slots.length !== b.slots.length) return false;
  const [x, y] = [[...a.slots].sort(), [...b.slots].sort()];
  return x.every((s, i) => s === y[i]);
};

const groupCache = new WeakMap<SloydDocument, Map<string, SlotJoint | null>>();

/** Per STORED slot (`familyKey(storedGroup, family, id)`): the one joint all its world copies share, else null. An unpaired copy,
 *  or one in a different joint (another kind, another slot set), makes it null (`groupRelations`' rule). */
function groupJoints(doc: SloydDocument): Map<string, SlotJoint | null> {
  const hit = groupCache.get(doc);
  if (hit) return hit;
  const flat = flatDocument(doc);
  const per = copyJoints(flat);
  const out = new Map<string, SlotJoint | null>();
  flat.boards.forEach((b, k) => {
    const g = storedGroup(doc, doc, '', b.id);
    if (g === null) return;
    const ids: [SlotFamily, string][] = [
      ...miterSlotsOf(b).map((s): [SlotFamily, string] => ['slot', s.id]),
      ...biscuitSlotsOf(b).map((s): [SlotFamily, string] => ['slot', s.id]),
      ...miterKeysOf(b).map((x): [SlotFamily, string] => ['key', x.id]),
      ...mortisesOf(b).map((m): [SlotFamily, string] => ['mortise', m.id]),
      ...b.holes.map((r): [SlotFamily, string] => ['hole', r.id]),
    ];
    for (const [family, id] of ids) {
      const key = familyKey(g, family, id);
      const j = per.get(familyKey(String(k), family, id)) ?? null;
      if (!out.has(key)) out.set(key, j);
      else {
        const prev = out.get(key)!;
        if (prev === null || j === null || !sameJoint(prev, j)) out.set(key, null);
      }
    }
  });
  groupCache.set(doc, out);
  return out;
}

/**
 * The Plans key's slot joint lookup for the trio of `container` (null: the whole piece; else a definition, its id): for a part id
 * in that trio's frame, a slot id and its FAMILY (`slot` for a miter or face biscuit slot, `key` for a kerf: kerf ids are their own
 * scope, inv 33), the joint that slot is in, computed from the WHOLE document's world parts and mapped back to the stored slot the
 * key line describes. undefined unless every world copy of that stored slot is paired, in the same joint.
 */
export function planSlotJoints(doc: SloydDocument, container: (Container & { id: string }) | null):
  (partId: string, slotId: string, family: SlotFamily) => SlotJoint | undefined {
  const groups = groupJoints(doc);
  return (partId, slotId, family) => {
    const g = storedGroup(doc, container ?? doc, container?.id ?? '', partId);
    return g === null ? undefined : groups.get(familyKey(g, family, slotId)) ?? undefined;
  };
}
