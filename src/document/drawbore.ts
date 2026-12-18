import type { Board, CutFrom, Mortise } from './types';
import type { Hole } from './holes';
import type { Units } from '../units/length';
import { snapToGrid } from './geometry';
import { builtRectTenons, tenonPinFaults, tenonPinHoles } from './rectTenons';
import { mortisePinFaults, mortisePinHoles, mortisesOf, roundEnded, withMortises } from './mortises';
import { builtTenons, hasRoundPin, roundPinFaults, roundPinHole } from './roundTenons';
import { socketPinFaults, socketPinHole } from './socketPins';
import { hasSocketPin } from './holes';

/**
 * A part's drawbore pin bores (drawbore pins spec D5, fu 711): DERIVED holes, appended ONLY to `partGeometry(b).holes` (bodies.ts),
 * never to `boardHoles` or `board.holes`, so every drawing reader (the mesh, the caps, the snaps, the drawings) draws a cylinder and
 * no fault reader ever sees one. Each comes from its feature's ONE home (`tenonPinHoles`, `mortisePinHoles`) and is drawn only when the
 * pin's own decider is clean (`tenonPinFaults`, `mortisePinFaults`) and, for a tenon, the tenon BUILDS (`builtRectTenons`: a faulted
 * tenon has no pin). Rows are `pin:<feature id>`, never a stored row's; a PAIR (two pins spec T3, fu 1063) is two instances of its
 * row, index 0 and 1, both drawn or neither (one decider judges the pair). Tenons first (canonical order), then mortises (stored order).
 * Round pins (fu 1099 (d), round pins spec R6): a pinned ROUND tenon's bore (`roundPinHole`, clean by `roundPinFaults`, on a BUILT
 * tenon) after the rect tenons', and a socket row's (`socketPinHole`, clean by `socketPinFaults`) last, rows `pin:<tenon id>` and
 * `pin:<row id>`. Hole rows, mortises and tenons are SEPARATE `takeId` scopes (`document.ts`), so ids the app mints never
 * collide (`nextId`) but a loaded file's may: `withCrossings` pairs a pin only with a cavity it actually crosses (fu 1122's review).
 */
export function pinHoles(b: Board): Hole[] {
  const out: Hole[] = [];
  if (b.rectTenons) {
    for (const t of builtRectTenons(b)) {
      if (t.pinDiameter === undefined || tenonPinFaults(b, t).length > 0) continue;
      out.push(...tenonPinHoles(b, t));
    }
  }
  if (b.tenons?.some(hasRoundPin)) {
    for (const t of builtTenons(b)) {
      if (!hasRoundPin(t) || roundPinFaults(b, t).length > 0) continue;
      const h = roundPinHole(b, t);
      if (h) out.push(h);
    }
  }
  for (const m of mortisesOf(b)) {
    if (m.pinDiameter === undefined || mortisePinFaults(b, m).length > 0) continue;
    out.push(...mortisePinHoles(b, m));
  }
  for (const r of b.holes) {
    if (!hasSocketPin(r) || socketPinFaults(b, r).length > 0) continue;
    const h = socketPinHole(b, r);
    if (h) out.push(h);
  }
  return out;
}

/**
 * The panel's default `pinOffset` for mortise `m` of part `b` when a joint is pinned from None (drawbore pins spec D7 as amended
 * by D11): 0 (centred on the long span), unless that pin's bore would MEET (`mortisePinFaults`' `meets`) another of `b`'s pins, a
 * mortise or a hole, as the second pin of a corner leg does the first; then `+long/4`, then `−long/4` (exact: the bench marks a
 * quarter of the mortise), the first whose pin is wholly clean (no `mortisePinFaults` at all, so the bound on the flat run holds
 * too); none clean keeps 0 (the store then refuses with its words). `spec` is the pin as the panel will send it; the candidate is
 * judged on `b` with `m` replaced, every other feature as stored, and bored RIGHT THROUGH (no `pinDepth`): the offset is decided
 * first, then the side and depth (`defaultPinPlace`, stopped pin spec S6, fu 1058). One pin only: a pair's is `defaultPairOffset`.
 */
export function defaultPinOffset(b: Board, m: Mortise, spec: { diameter: number; at: number; from: CutFrom }): number {
  const judge = (offset: number) => candidateFaults(b, m, spec, offset);
  if (!judge(0).includes('meets')) return 0;
  return [m.long / 4, -m.long / 4].find((o) => judge(o).length === 0) ?? 0;
}

/**
 * The panel's default `pinOffset` for a PAIR (two pins spec T7, fu 1063: `defaultPinOffset` extended to a pair), `spec.spacing` apart:
 * the candidates are `k · flat/16` for k = 0, +1, −1, +2, −2, +3, −3, +4, −4 (`flat` the mortise's flat run, `long` or a round-ended
 * one's `long − short`), each rounded to the document's grid (`snapToGrid`: 1/16", or 1 mm; Claude's call beyond the spec's exact
 * sixteenths, so the Along the mortise field and the bench line show the number stored), the first whose pair is wholly clean (no
 * `mortisePinFaults` at all) AND leaves ROOM (fu 1065, Claude's call): every OTHER mortise of `b` that has no pin yet and could take
 * a pair of these pins on its own (`roomForPair` on `b` as stored) can still take one beside this pair (`roomForPair` on `b` with
 * this pair written), so a corner leg's first pair leans off centre exactly when a centred one would leave the other joint none
 * (the bench's habit: lay out both pairs before boring). No clean candidate leaves room: the first wholly clean, as before; none
 * clean keeps 0 (the store then refuses with its words: move the other pair along its mortise). Judged as `defaultPinOffset`
 * judges, right through, every other feature as stored.
 */
export function defaultPairOffset(b: Board, m: Mortise, spec: { diameter: number; at: number; from: CutFrom; spacing: number }, units: Units): number {
  const clean = pairCandidates(m, units).filter((o) => candidateFaults(b, m, spec, o).length === 0);
  // fu 1065: the other unpinned mortises a pair of these pins could go in at all, each judged with its own default spacing.
  const others = mortisesOf(b).filter((x) => x.id !== m.id && x.pinDiameter === undefined && roomForPair(b, x, spec, units));
  if (others.length === 0) return clean[0] ?? 0;
  const roomy = clean.find((o) => {
    const written = withMortises(b, mortisesOf(b).map((x) => (x.id === m.id ? pinnedAt(m, spec, o) : x)));
    return others.every((x) => roomForPair(written, x, spec, units));
  });
  return roomy ?? clean[0] ?? 0;
}

/** A pair's candidate offsets in mortise `m` (two pins spec T7): `k · flat/16` for `PAIR_STEPS`, each on the document's grid. */
const pairCandidates = (m: Mortise, units: Units): number[] =>
  PAIR_STEPS.map((k) => snapToGrid(k * pinFlat(m) / 16, units) + 0); // `+ 0`: a rounded −0 reads 0.

/** Whether unpinned mortise `n` of `b` could take a PAIR of `spec`'s pins (its own `defaultPinSpacing`) at one of its own candidates,
 *  wholly clean, every other feature of `b` as given (fu 1065: the room a first pair's default leaves). */
function roomForPair(b: Board, n: Mortise, spec: { diameter: number; at: number; from: CutFrom }, units: Units): boolean {
  const s = { ...spec, spacing: defaultPinSpacing(n, units) };
  return pairCandidates(n, units).some((o) => candidateFaults(b, n, s, o).length === 0);
}

/** The pin faults of mortise `m` of `b` pinned by `spec` at `offset` (a pair when `spec.spacing`), every other feature as stored,
 *  right through: the two defaults' ONE judge. */
function candidateFaults(b: Board, m: Mortise, spec: { diameter: number; at: number; from: CutFrom; spacing?: number }, offset: number) {
  const c = pinnedAt(m, spec, offset);
  return mortisePinFaults(withMortises(b, mortisesOf(b).map((x) => (x.id === m.id ? c : x))), c);
}

/** Mortise `m` pinned by `spec` at `offset`, right through (its own pin keys replaced): the defaults' candidate. */
function pinnedAt(m: Mortise, spec: { diameter: number; at: number; from: CutFrom; spacing?: number }, offset: number): Mortise {
  const { pinDiameter: _d, pinAt: _a, pinFrom: _f, pinOffset: _o, pinDepth: _p, pinSpacing: _s, pinStagger: _g, ...rest } = m;
  return { ...rest, pinDiameter: spec.diameter, pinAt: spec.at, pinFrom: spec.from, ...(offset !== 0 ? { pinOffset: offset } : {}),
    ...(spec.spacing !== undefined ? { pinSpacing: spec.spacing } : {}) };
}

/** The pair's candidate offsets, in sixteenths of the flat run (two pins spec T7): centred, then outward alternating, + first. */
const PAIR_STEPS = [0, 1, -1, 2, -2, 3, -3, 4, -4];

/** A mortise's flat run along its long span (where the tenon's cheeks are flat): `long`, or a round-ended one's `long − short`
 *  (`roundEnded`: a Domino's too; `mortisePinFaults`' `too-wide` / `off-centre` bound). */
const pinFlat = (m: Mortise): number => (roundEnded(m) ? m.long - m.short : m.long);

/**
 * The panel's default `pinSpacing` when a pin becomes a PAIR (two pins spec T7, fu 1063): half the mortise's flat run, rounded to the
 * document's grid (`snapToGrid`: 1/16", or 1 mm; the fu 711 metric defaults' rule). The offset is decided after it, by
 * `defaultPairOffset` with the spacing.
 */
export function defaultPinSpacing(m: Mortise, units: Units): number {
  return snapToGrid(pinFlat(m) / 2, units);
}
