# Sloyd — pin crossings (fu 1122) — plan

Status: BUILT and DEPLOYED 2026-12-18 (merge `0b3a5ab6`, `index-DtDgRcAV.js`); the review's shared `socketWindows` layout came after this plan (fu 1122's Status, inv 50).

Design: `2026-12-18-sloyd-pin-crossings-design.md` (APPROVED, Q1 (b): round sockets and mortise pins in the viewport). Branch
`pin-crossings-1122`. TDD; every justified test mutated and seen red. Full suite in a detached worktree before merge.

## Shape

The crossing rides the holes and mortise shapes as the cam pair's `mate` does (`withMates`, `camBolt.ts`): computed ONCE in
`partGeometry` (`bodies.ts`, before `deepFreeze`), read by every drawer, no drawer re-solving it.

- `Hole.crossing?: { entry: readonly V3[]; exit: readonly V3[] }` on a socket's or mortise's PIN hole: two loops index-aligned
  with `holeRing(pin, 0)` (vertex k on generator k), entry the first met from the pin's mouth.
- `Hole.windows?: readonly (readonly V3[])[]` on the SOCKET hole: the same loop arrays (by reference).
- `MortiseShape.windows?: readonly (readonly V3[])[]` on a pinned mortise: every loop of its pins (a pair: four).
- Absent keys everywhere else: no other hole or shape changes, byte for byte.

## Tasks

1. **`document/pinCrossings.ts`: `withCrossings(holes, mortises)`** (pure; imports `holes.ts` and types only).
   - Pairs each `pin:<id>` hole with the socket hole whose `row` is `<id>` (index 0) or the mortise shape whose `id` is `<id>`;
     a tenon's pin finds neither and is left alone.
   - Socket: per generator k, `p = ring[k]`, `u` the pin's unit bit; solve `|w|² − (w·b̂)² = radiusAlong(s)²`, `w = p + t·u − c`,
     `s = w·b̂` (b̂ the socket's unit bit, c its mouth centre; a reamed one's cone by `radiusAlong`): a quadratic in t.
   - Mortise: the two long walls' planes (through mouth corners 0,1 and bottom 0; 2,3 and bottom 2): `t = −(n·p + d)/(n·u)`.
   - Valid only if every generator has two roots with `0 < t_in < t_out < pin length` (the pin's depth, or reach when through),
     every loop point strictly inside its cavity's wall span (socket: `0 < s` and short of the far end, by `HOLE_EPS` margin;
     mortise: inside the wall's rectangle, margin `HOLE_EPS`). Anything else: NO crossing (the pin is drawn as today).
   - Tests (`pinCrossings.test.ts`): each loop point on both surfaces within 1e-9 (the pin's cylinder, the cavity's wall);
     index alignment; square, tilted (the staked stool's bit) and reamed sockets; stopped and through pins; a plain, a
     round-ended, a stepped, a paired and a staggered mortise pin; a tenon pin and an unpinned part untouched (`toBe` the same
     arrays); a fallback case (forced invalid: a pin made longer than the cavity's far side is impossible for a clean pin, so
     test the guard on a hand-built Hole).
   - Wire into `partGeometry` after `pinHoles`, before `deepFreeze`.
2. **`holeMesh`: the pin's wall over wood.** A hole with `crossing`: `band(top, entry)`, `band(exit, far)`, the bottom disc
   when blind; nothing between the loops.
3. **`holeMesh`: the socket's windows.** A hole with `windows`: a new `windowWall` (camWall's method, widened): unrolled
   coordinates (angle about the unit bit from the window's own centre direction, times the radius; s along the bit), one window
   region per loop (one column past the loop each side), regions disjoint (else the wall whole: the watertight test catches it),
   the top and far rows bowed by a sag below the loop's clearance, earcut with the loop as the hole, the count check, winding
   from the unrolled plane (`wound`), faulted socket's triangles clipped by its plan (as camWall's). Cone normals for a reamed
   socket.
4. **`mortisesMesh`: the cheek windows.** A shape with `windows`: each wall poly (a stepped side's two quads merged back into
   its L, `steppedWalls`' flag) holding a loop (coplanar and inside) is triangulated in its plane with its loops as holes
   (earcut; count check; else whole), triangles wound along the wall's normal; clipped by the body planes when not clean.
5. **Rims and X-ray.** `cutHoleRims`: a crossing pin's two loops added as rims (closed). `holeVoid`: a crossing pin is two
   pieces, mouth→entry (mouth capped, entry open) and exit→far (far capped as today's plain bore, exit open).
6. **Mesh tests** (`pinCrossingMesh.test.ts`): (a) the measurement as the regression (sampled: pin wall in the cavity's air → 0,
   cavity wall inside the pin's bore → 0), socket and mortise; (b) watertight (`mortiseWatertight`'s criterion) for every Task 1
   case drawn, stopped and through; (c) byte identity of `holesMesh`/`mortisesMesh` for a part with an unpinned socket and an
   unpinned mortise (hash before = after, from master's numbers); (d) `holeVoids` piece counts and open ends. Mutations: skip
   the trim (2), skip the window (3, 4), cap the loops (5), drop the merge (4, stepped), each red.
7. **Records and checks.** inv 50 (full, condensed, CLAUDE.md line), `docs/module-map.md`, fu 1122 Status, `holesPerf` green,
   `npm run build`, full suite (worktree), browser rows on dev (design's list for (b)): the empty leftover socket, a seated
   staked stool in section, X-ray, a drawbore apron's mortise in section.
