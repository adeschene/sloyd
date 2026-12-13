import type { Board, CutFrom, Mortise } from './types';
import type { Hole } from './holes';
import { builtRectTenons, tenonPinFaults, tenonPinHoles } from './rectTenons';
import { mortisePinFaults, mortisePinHoles, mortisesOf, withMortises } from './mortises';

/**
 * A part's drawbore pin bores (drawbore pins spec D5, fu 711): DERIVED holes, appended ONLY to `partGeometry(b).holes` (bodies.ts),
 * never to `boardHoles` or `board.holes`, so every drawing reader (the mesh, the caps, the snaps, the drawings) draws a cylinder and
 * no fault reader ever sees one. Each comes from its feature's ONE home (`tenonPinHoles`, `mortisePinHoles`) and is drawn only when the
 * pin's own decider is clean (`tenonPinFaults`, `mortisePinFaults`) and, for a tenon, the tenon BUILDS (`builtRectTenons`: a faulted
 * tenon has no pin). Rows are `pin:<feature id>`, never a stored row's; a PAIR (two pins spec T3, fu 1063) is two instances of its
 * row, index 0 and 1, both drawn or neither (one decider judges the pair). Tenons first (canonical order), then mortises (stored order).
 */
export function pinHoles(b: Board): Hole[] {
  const out: Hole[] = [];
  if (b.rectTenons) {
    for (const t of builtRectTenons(b)) {
      if (t.pinDiameter === undefined || tenonPinFaults(b, t).length > 0) continue;
      out.push(...tenonPinHoles(b, t));
    }
  }
  for (const m of mortisesOf(b)) {
    if (m.pinDiameter === undefined || mortisePinFaults(b, m).length > 0) continue;
    out.push(...mortisePinHoles(b, m));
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
 * first, then the side and depth (`defaultPinPlace`, stopped pin spec S6, fu 1058).
 */
export function defaultPinOffset(b: Board, m: Mortise, spec: { diameter: number; at: number; from: CutFrom }): number {
  const judge = (offset: number) => {
    const { pinDiameter: _d, pinAt: _a, pinFrom: _f, pinOffset: _o, pinDepth: _p, ...rest } = m;
    const c: Mortise = { ...rest, pinDiameter: spec.diameter, pinAt: spec.at, pinFrom: spec.from, ...(offset !== 0 ? { pinOffset: offset } : {}) };
    return mortisePinFaults(withMortises(b, mortisesOf(b).map((x) => (x.id === m.id ? c : x))), c);
  };
  if (!judge(0).includes('meets')) return 0;
  return [m.long / 4, -m.long / 4].find((o) => judge(o).length === 0) ?? 0;
}
