import type { FlatDocument } from '../../document/document';
import { catalogOf } from '../../document/materials';
import { TOUCH } from '../../document/designCheck';
import type { Violation } from '../../document/designCheck';
import { SNAP_INCHES, axisDimensions } from '../../document/geometry';
import { boxOf } from './pocket';
import { tenonSection } from './recipes';
import type { JointChoice } from './recipes';
import { rangesOf, siteLabel, stopLabel } from './sites';
import { GATE_TOLERANCE } from './unjoin';
import { KEPT_SIZE_KINDS } from './featureZones';
import type { JointKind, Site, StopEnd } from './sites';

const JOINTS: JointKind[] = ['mortise-tenon', 'dado', 'stopped-dado', 'rabbet', 'half-lap', 'loose-tenon', 'box-joint', 'dovetail', 'half-blind-dovetail', 'butt'];
const n = (v: number) => `${+v.toFixed(4)}`;
const snap = (v: number) => Math.round(v / SNAP_INCHES) * SNAP_INCHES;
const clamp = (v: number, [lo, hi]: [number, number]) => Math.min(hi, Math.max(lo, v));
const AXES = ['X', 'Y', 'Z'] as const;

export const JOINERY_PROMPT = `You choose woodworking joints for a design in Sloyd, a woodworking planner.

You are given the design's parts and a numbered list of SITES — places where two parts meet. For EVERY site, choose one joint from that site's allowed list, with its sizes. The program builds the joints exactly; you supply judgment only.

Joints:
- mortise-tenon: the entering part grows a tenon (a third of its thickness, with shoulders) into a stopped mortise in the receiving part. Size: tenonLength, how far the tenon reaches in. About 2/3 of the receiving part's depth is typical; leave at least 1/4in of wood behind it.
- dado: the entering part's whole end is housed in a trench in the receiving part. Size: depth, about 1/3 of the receiving part's depth along the joint (its thickness, for a panel).
- stopped-dado: a dado that stops short of one edge so it does not show there; the entering part is notched to match. Sizes: depth, stopAt (one of the site's named ends, e.g. "+Z"), inset (how far short it stops).
- rabbet: a thin panel (a back or bottom) sits in a rabbet along the receiving part's edge. Size: depth, how far the rabbet reaches into the receiving part's thickness — half its thickness is typical. The panel moves into the rabbet; parts butting it are shortened to make room.
- half-lap: two crossing parts of equal thickness are each cut halfway so they lie in one plane. No sizes.
- loose-tenon: a separate tenon glued into a mortise in EACH part; neither part changes length. No sizes: the program sizes it.
- box-joint: interlocking square fingers cut in both parts at a corner where their ends meet; the entering part grows to the receiving part's outside face. No sizes: the program sizes it.
- dovetail: through dovetails at a corner where two parts' ends meet: angled tails in one part, pins in the other, end grain showing on both outside faces. No sizes: the program sizes it.
- half-blind-dovetail: dovetails whose pin part keeps a solid lap at its outside face, so the joint does not show on that face; the site names the part that keeps the lap. No sizes: the program sizes it.
- butt: leave the site as it is. Choose it where a joint adds nothing.

Rules of thumb: rails and aprons into legs take mortise and tenon; shelves and dividers into case sides take dados, stopped at the edge that shows (usually the front); backs take rabbets; crossing stretchers take half-laps. Two tenons entering one leg from adjacent faces at the same height will collide unless both are short. A top resting on legs or aprons is fastened, not housed — choose butt unless it is a workbench with tenons. Choose loose-tenon only where mortise-tenon is not offered, or where the design already uses loose tenons (the message says so). Drawer, box and chest corners take dovetails where dovetail is offered, or box joints where only box-joint is. A drawer's front corners take half-blind dovetails where half-blind-dovetail is offered with the lap in the front.

Answer for every site, using its number. All sizes are decimal inches.`;

export const JOINT_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    joints: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          site: { type: 'integer' },
          joint: { type: 'string', enum: JOINTS },
          tenonLength: { type: 'number' },
          depth: { type: 'number' },
          stopAt: { type: 'string' },
          inset: { type: 'number' },
        },
        required: ['site', 'joint'],
        additionalProperties: false,
      },
    },
  },
  required: ['joints'],
  additionalProperties: false,
};

const SIDE = (s: Site) => `${s.side === 1 ? '+' : '-'}${AXES[s.axis]}`;

export function siteMessage(doc: FlatDocument, sites: Site[], usesLoose = false): string {
  const catalog = catalogOf(doc);
  const parts = doc.boards.map((b) => {
    const x = boxOf(b);
    return `- ${b.name} (${catalog.get(b.material)?.builtIn === false ? catalog.label(b.material) : b.material}): ${n(x.max[0] - x.min[0])} x ${n(x.max[1] - x.min[1])} x ${n(x.max[2] - x.min[2])} in, ` +
      `x ${n(x.min[0])}–${n(x.max[0])}, y ${n(x.min[1])}–${n(x.max[1])}, z ${n(x.min[2])}–${n(x.max[2])}`;
  });
  const lines = sites.map((s) => {
    const r = rangesOf(s, doc);
    const opts = s.allowed.map((j) => {
      switch (j) {
        case 'mortise-tenon': return `mortise-tenon (tenonLength ${n(r.tenonLength[0])}–${n(r.tenonLength[1])})`;
        case 'dado': return `dado (depth ${n(r.dadoDepth[0])}–${n(r.dadoDepth[1])})`;
        case 'stopped-dado': return `stopped-dado (depth ${n(r.dadoDepth[0])}–${n(r.dadoDepth[1])}; stopAt ${s.stopEnds.map((e) => `${stopLabel(e)} with inset ${n(r.inset(e)[0])}–${n(r.inset(e)[1])}`).join(' or ')})`;
        case 'rabbet': return `rabbet (depth ${n(r.rabbetDepth[0])}–${n(r.rabbetDepth[1])})`;
        case 'half-blind-dovetail': return `half-blind-dovetail (lap in ${doc.boards[s.lapIn!]!.name})`;
        default: return j;
      }
    });
    return `${s.id}. ${siteLabel(s, doc).replace(': ', ' — ')}, meeting on ${AXES[s.axis]} (${doc.boards[s.enter].name}'s ${SIDE(s)} face). Allowed: ${opts.join(', ')}.`;
  });
  return `${usesLoose ? 'The design already uses loose tenons.\n\n' : ''}Parts:\n${parts.join('\n')}\n\nSites:\n${lines.join('\n')}`;
}

/** Depth of the receiving part along the site's axis. */
function receiveDepth(s: Site, doc: FlatDocument): number {
  const rb = boxOf(doc.boards[s.receive]);
  return rb.max[s.axis] - rb.min[s.axis];
}

const down = (v: number) => Math.floor(v / SNAP_INCHES + 1e-9) * SNAP_INCHES;
/** The floor of joinery's own default tenons (fu 188); also the floor `validChoice` keeps a recorded tenon to. */
export const DEFAULT_MIN_TENON = 0.25;
const postLike = (w: number, t: number) => w <= 2 * t;

/**
 * The default JOINT for a site, before any size (spec §5.3). The cap in
 * defaultTenon asks this of OTHER sites, so it never asks for a size and
 * never recurses.
 */
function defaultJoint(s: Site, doc: FlatDocument): JointKind {
  const E = doc.boards[s.enter];
  const R = doc.boards[s.receive];
  const has = (j: JointKind) => s.allowed.includes(j);
  if (s.kind === 'end-into-face') {
    // A leg ending under a top (final review I2): a top is fastened, not
    // glued into housings, or it cracks with seasonal movement.
    if (postLike(E.width, E.thickness) && !postLike(R.width, R.thickness)) return 'butt';
    // Spec §5.3 (as corrected): legs and posts take tenons, panels take dados.
    const wide = E.width > 6 * E.thickness;
    if (postLike(R.width, R.thickness) && !wide && has('mortise-tenon')) return 'mortise-tenon';
    return has('dado') ? 'dado' : 'butt';
  }
  if (s.kind === 'face-against-edge') return has('rabbet') ? 'rabbet' : 'butt';
  // A crossing whose half-lap a feature ruled out is a butt (joinery-holes spec §3.5: never a ruled-out kind).
  return has('half-lap') ? 'half-lap' : 'butt';
}

/** A site's tenon cross-section in world space, on E's thickness and width axes (as mortiseTenon builds it). */
function tenonSpan(s: Site, doc: FlatDocument, axis: number): [number, number] | null {
  const E = doc.boards[s.enter];
  const eb = boxOf(E);
  const dims = axisDimensions(E);
  const { cheek, shoulder } = tenonSection(E.thickness, E.width);
  if (dims[axis] === 'thickness') return [eb.min[axis] + cheek, eb.max[axis] - cheek];
  if (dims[axis] === 'width') return [eb.min[axis] + shoulder, eb.max[axis] - shoulder];
  return null;
}

/**
 * The ONE home of the tenon default: min(1-1/4, 2/3 of the receiving part),
 * CAPPED (final review I1) to stop 1/16in short of every other default tenon
 * entering the same part from a different axis at an overlapping span — an
 * ordinary table with set-in aprons — and, from the OPPOSITE face on the same
 * axis at an overlapping cross-section (fu 190), to stop 1/32in short of the
 * part's centre; then clamped. The cap rounds DOWN to 1/16, so rounding can
 * never eat the clearance. A cap under the model's 1/2in range floor no longer
 * loses to it (fu 188): the default's floor drops to 1/4in, and a cap under
 * 1/4in returns null, which `defaultChoice` makes a butt. So default tenons
 * never meet. The model's range is unchanged.
 */
function defaultTenon(s: Site, doc: FlatDocument, sites: Site[]): number | null {
  const L = Math.min(1.25, snap((2 / 3) * receiveDepth(s, doc)));
  let cap = Infinity;
  const eb = boxOf(doc.boards[s.enter]);
  const k = s.axis;
  for (const o of sites) {
    if (o.id === s.id || o.receive !== s.receive || o.kind !== 'end-into-face') continue;
    if (o.axis === k) {
      // Opposite face, same axis (fu 190): both tenons would pass the post's
      // centre, so each stops 1/32in short of it. A same-side site is not a
      // collision (both start on one face and the check owns that).
      if (o.side !== -s.side || defaultJoint(o, doc) !== 'mortise-tenon') continue;
      const shared = [0, 1, 2].filter((a) => a !== k).every((a) => {
        const m = tenonSpan(s, doc, a);
        const t = tenonSpan(o, doc, a);
        return !!m && !!t && Math.min(m[1], t[1]) - Math.max(m[0], t[0]) > 1e-9;
      });
      if (shared) cap = Math.min(cap, down(receiveDepth(s, doc) / 2 - SNAP_INCHES / 2));
      continue;
    }
    if (defaultJoint(o, doc) !== 'mortise-tenon') continue;
    const p = 3 - k - o.axis;
    const mine = tenonSpan(s, doc, p);
    const theirs = tenonSpan(o, doc, p);
    const footprint = tenonSpan(o, doc, k);
    if (!mine || !theirs || !footprint) continue;
    if (Math.min(mine[1], theirs[1]) - Math.max(mine[0], theirs[0]) <= 1e-9) continue;
    // E's touching face sits on R's surface; the tenon runs away from E.
    const face = s.side === 1 ? eb.max[k] : eb.min[k];
    const room = s.side === 1 ? footprint[0] - face : face - footprint[1];
    if (room < -1e-9) continue;
    cap = Math.min(cap, down(room - SNAP_INCHES));
  }
  const range = rangesOf(s, doc).tenonLength;
  // A cap under the range's floor (a thin post) used to lose to the clamp, and
  // the tenons met (fu 188). For the DEFAULTS the floor drops to 1/4in; under
  // that the site is a butt. The model's range is unchanged; parseChoices clamps a model answer to it.
  if (cap < range[0]) {
    if (cap < DEFAULT_MIN_TENON - 1e-9) return null;
    return clamp(Math.min(L, cap), [DEFAULT_MIN_TENON, range[1]]);
  }
  return clamp(Math.min(L, cap), range);
}

function defaultDado(s: Site, doc: FlatDocument): number {
  return clamp(Math.max(0.125, snap(receiveDepth(s, doc) / 3)), rangesOf(s, doc).dadoDepth);
}

function defaultRabbet(s: Site, doc: FlatDocument): number {
  return clamp(snap(doc.boards[s.receive].thickness / 2), rangesOf(s, doc).rabbetDepth);
}

export function defaultChoice(s: Site, doc: FlatDocument, sites: Site[]): JointChoice {
  const joint = defaultJoint(s, doc);
  switch (joint) {
    case 'mortise-tenon': {
      // Another site's cap asks defaultJoint, which stays mortise-tenon even
      // when this site ends up butt: conservative (it only shortens a tenon).
      const tenonLength = defaultTenon(s, doc, sites);
      return tenonLength === null ? { site: s.id, joint: 'butt' } : { site: s.id, joint, tenonLength };
    }
    case 'dado': return { site: s.id, joint, depth: defaultDado(s, doc) };
    case 'rabbet': return { site: s.id, joint, depth: defaultRabbet(s, doc) };
    default: return { site: s.id, joint };
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Validate the model's answer against each site (spec §5.2). Every substitution
 * — a missing site, a disallowed joint, a missing or out-of-range size, a bad
 * stopAt — falls back per site and leaves a NOTE for the person.
 */
export function parseChoices(json: unknown, sites: Site[], doc: FlatDocument): { choices: JointChoice[]; notes: string[] } {
  const given = new Map<number, Record<string, unknown>>();
  if (isObj(json) && Array.isArray(json.joints)) {
    for (const j of json.joints) if (isObj(j) && typeof j.site === 'number') given.set(j.site, j);
  }
  const notes: string[] = [];
  const choices = sites.map((s): JointChoice => {
    const label = `Site ${s.id} (${siteLabel(s, doc)})`;
    const g = given.get(s.id);
    const fallback = defaultChoice(s, doc, sites);
    if (!g) { if (given.size > 0) notes.push(`${label}: no answer; used ${fallback.joint}.`); return fallback; }
    const joint = g.joint as JointKind;
    if (typeof g.joint !== 'string') { notes.push(`${label}: no joint given; used ${fallback.joint}.`); return fallback; }
    if (!s.allowed.includes(joint)) { notes.push(`${label}: ${g.joint} is not possible there; used ${fallback.joint}.`); return fallback; }
    const r = rangesOf(s, doc);
    const size = (key: 'tenonLength' | 'depth' | 'inset', rng: [number, number], dflt: number) => {
      const v = g[key];
      if (typeof v !== 'number' || !Number.isFinite(v)) { notes.push(`${label}: no ${key}; used ${n(dflt)}.`); return dflt; }
      const out = clamp(snap(v), rng);
      if (out !== v) notes.push(`${label}: ${key} ${n(v)} became ${n(out)}.`);
      return out;
    };
    switch (joint) {
      case 'mortise-tenon': {
        // No length where even the default's 1/4in floor will not fit (fu 188):
        // the range floor would collide for certain and spend a repair round,
        // so the site takes the default CHOICE, a butt, with a note.
        const dflt = defaultTenon(s, doc, sites);
        if (dflt === null && (typeof g.tenonLength !== 'number' || !Number.isFinite(g.tenonLength))) {
          notes.push(`${label}: no tenonLength, and no default tenon fits; used ${fallback.joint}.`);
          return fallback;
        }
        return { site: s.id, joint, tenonLength: size('tenonLength', r.tenonLength, dflt ?? r.tenonLength[0]) };
      }
      case 'dado': return { site: s.id, joint, depth: size('depth', r.dadoDepth, defaultDado(s, doc)) };
      case 'stopped-dado': {
        let at: StopEnd | undefined = s.stopEnds.find((e) => stopLabel(e) === g.stopAt);
        if (!at) {
          at = s.stopEnds[0];
          notes.push(typeof g.stopAt === 'string'
            ? `${label}: stopAt ${g.stopAt} is not one of ${s.stopEnds.map(stopLabel).join(', ')}; used ${stopLabel(at)}.`
            : `${label}: no stopAt given; used ${stopLabel(at)}.`);
        }
        const insetRange = r.inset(at);
        return { site: s.id, joint, depth: size('depth', r.dadoDepth, defaultDado(s, doc)), stopAt: at, inset: size('inset', insetRange, clamp(0.75, insetRange)) };
      }
      case 'rabbet': return { site: s.id, joint, depth: size('depth', r.rabbetDepth, defaultRabbet(s, doc)) };
      default: return { site: s.id, joint };
    }
  });
  return { choices, notes };
}

/**
 * Is a choice valid for a site as it stands — the kind allowed, every size
 * inside rangesOf (a tenon's floor lowered to DEFAULT_MIN_TENON), a stopped dado's end one of the site's stop ends? The same
 * sources parseChoices validates against, but STRICT: parseChoices clamps a
 * model's answer; a KEPT joint must reproduce its geometry exactly, so an
 * out-of-range one is re-chosen instead (refine-joined spec §4). Bounds hold
 * within GATE_TOLERANCE. An empty range (lo > hi, where nothing fits) admits no value.
 */
/**
 * A KEPT stopped dado's stop end that the site no longer offers (fu 986): Refine's recorded joints only, never the model's
 * answers or a fresh choice (`validChoice` and `findSites` are unchanged). A corner planner that lengthened the receiver past
 * the entering part leaves the recorded stop end no longer flush, so `findSites` offers no stop there, and the kept joint was
 * re-chosen (changing a kept part). Returns the site with that stop end (and the kind) added when the entering part's edge
 * at that end lies INSIDE the receiver's span on the stop axis (the groove still stops in the wood), the part is at least
 * 1/2" along it (as `findSites` asks) and a plain dado is still allowed there (so no feature ruled the groove out); else null.
 * The caller judges it against features too (`runOutClear`).
 */
export function keptStopSite(c: JointChoice, s: Site, doc: FlatDocument): Site | null {
  const at = c.joint === 'stopped-dado' ? c.stopAt : undefined;
  if (!at || !s.allowed.includes('dado') || at.axis === s.axis) return null;
  if (s.stopEnds.some((e) => e.axis === at.axis && e.end === at.end)) return null;
  const e = boxOf(doc.boards[s.enter]!);
  const r = boxOf(doc.boards[s.receive]!);
  const p = at.axis;
  if (e.max[p] - e.min[p] < 0.5 - 1e-9) return null;
  const inside = at.end === 'min' ? e.min[p] > r.min[p] + TOUCH && e.min[p] < r.max[p] : e.max[p] < r.max[p] - TOUCH && e.max[p] > r.min[p];
  if (!inside) return null;
  return { ...s, allowed: s.allowed.includes('stopped-dado') ? s.allowed : [...s.allowed, 'stopped-dado'], stopEnds: [...s.stopEnds, at] };
}

/**
 * A kept choice's site re-admitted (fu 421): when the feature narrowing (`featureAllowed`) took the choice's kind, or its
 * stopped dado's end, off site `s` that the un-narrowed site `found` offered, `s` with them back (kind appended, end appended);
 * null otherwise, and for any kind outside `KEPT_SIZE_KINDS`. Run's `fixed` check then keeps the choice only when it clears
 * every feature at its own size (`keptClear`). The caller never passes a site joined already (loose or face-biscuited).
 */
export function keptFeatureSite(c: JointChoice, s: Site, found: Site): Site | null {
  if (!KEPT_SIZE_KINDS.includes(c.joint) || !found.allowed.includes(c.joint)) return null;
  const at = c.joint === 'stopped-dado' ? c.stopAt : undefined;
  if (c.joint === 'stopped-dado' && !at) return null;
  const has = (x: Site) => !at || x.stopEnds.some((e) => e.axis === at.axis && e.end === at.end);
  if (!has(found)) return null;
  if (s.allowed.includes(c.joint) && has(s)) return null;
  return {
    ...s,
    allowed: s.allowed.includes(c.joint) ? s.allowed : [...s.allowed, c.joint],
    stopEnds: at && !has(s) ? [...s.stopEnds, at] : s.stopEnds,
  };
}

export function validChoice(c: JointChoice, s: Site, doc: FlatDocument): boolean {
  if (!s.allowed.includes(c.joint)) return false;
  const r = rangesOf(s, doc);
  // Bounds within the gate's tolerance (refine-joined spec §4): a recorded size is read back from
  // world coordinates, so one at a range end can come back off in the last bit (a metric dado at its
  // maximum read back as 0.3125000000000018). A real difference is 1/16in. Missing or non-finite is never valid.
  const within = (v: number | undefined, [lo, hi]: [number, number]) =>
    typeof v === 'number' && Number.isFinite(v) && v >= lo - GATE_TOLERANCE && v <= hi + GATE_TOLERANCE;
  switch (c.joint) {
    // Joinery's own defaults go down to DEFAULT_MIN_TENON under the model's floor (fu 188), so a
    // kept default is valid there too (refine-joined spec §4). The upper bound is the range's.
    case 'mortise-tenon': return within(c.tenonLength, [Math.min(r.tenonLength[0], DEFAULT_MIN_TENON), r.tenonLength[1]]);
    case 'dado': return within(c.depth, r.dadoDepth);
    case 'stopped-dado': {
      const at = c.stopAt && s.stopEnds.find((e) => e.axis === c.stopAt!.axis && e.end === c.stopAt!.end);
      return !!at && within(c.depth, r.dadoDepth) && within(c.inset, r.inset(at));
    }
    case 'rabbet': return within(c.depth, r.rabbetDepth);
    default: return true;
  }
}

/** The repair turn: the problems the joints introduced, then (fu 905 r2 D4) one line per chosen loose tenon the build left butt
 *  (`skippedLoose`, site ids with the planner's reason), so the retry can choose another joint there. A skip is never a problem: it
 *  is not counted, and with none the message is as before, byte for byte. A chosen box joint the build left butt (fu 488 D4,
 *  `skippedBox`) is a line after them, the same way, then a chosen dovetail (fu 501 D4, `skippedDovetail`) and half-blind dovetail
 *  (`skippedHalfBlind`). */
export function jointsRepairMessage(v: Violation[], skippedLoose: readonly { site: number; reason: string }[] = [], skippedBox: readonly { site: number; reason: string }[] = [], skippedDovetail: readonly { site: number; reason: string }[] = [], skippedHalfBlind: readonly { site: number; reason: string }[] = []): string {
  const loose = skippedLoose.map((s) => `\nSite ${s.site}: the loose tenon could not be made (${s.reason}); choose another joint.`).join('');
  const box = skippedBox.map((s) => `\nSite ${s.site}: the box joint could not be made (${s.reason}); choose another joint.`).join('');
  const dovetail = skippedDovetail.map((s) => `\nSite ${s.site}: the dovetail could not be made (${s.reason}); choose another joint.`).join('');
  const halfBlind = skippedHalfBlind.map((s) => `\nSite ${s.site}: the half-blind dovetail could not be made (${s.reason}); choose another joint.`).join('');
  return `The joints you chose cause ${v.length} new problem${v.length === 1 ? '' : 's'}:\n${v.map((x) => `- ${x.message}`).join('\n')}${loose}${box}${dovetail}${halfBlind}\n\nReturn the whole joint list again, changed to avoid them (for example, shorter tenons where two meet).`;
}

export function jointsUnusableMessage(reason: 'truncated' | 'unparseable'): string {
  return reason === 'truncated'
    ? 'Your response was cut off. Return the whole joint list again, more compactly.'
    : 'Your response was not a usable joint list. Return it again, matching the schema.';
}
