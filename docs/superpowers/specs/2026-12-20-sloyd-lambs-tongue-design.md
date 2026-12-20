# Sloyd — lamb's tongue stops for stopped chamfers (design)

Date: 2026-12-20. Follow-up 1134 (a) (ramp stops' residue: "a lamb's tongue, the curved hand-cut stop; feature-sized").
Status: DEPLOYED 2026-12-20 (merge `7138e138`, `index-jvcJhjgs.js`, SCHEMA 80); BUILT on branch `lambs-tongue-1134` (browser 5/6 PASS, row 5 unit-pinned: `docs/browser-verification-lambs-tongue.md`; 15/15 mutants red). Claude's pick under the user's "choose a feature-sized task or a set of
related follow-ups to work on, use your best judgement when it comes to questions, and build it". **Every ruling below is
*Claude's call*, recorded with its reason for the user's review** (memory: delegates decisions; record them). NOT merged, NOT
deployed at writing; merged and deployed on the user's "Yes, merge and deploy".

## 1. Purpose

A stopped chamfer ends in the router's run-out (a cone) or, since fu 893, in a flat hand-cut RAMP. The traditional hand-cut stop
is the LAMB'S TONGUE: the chamfer flows into an ogee that returns to the square arris, tangent to the chamfer where it starts
and tangent to the arris where it ends. It is the stop on chamfered legs, posts and beams in period work. Sloyd cannot draw,
cut-list or plan it.

## 2. Rulings

- **T1 — A third stop kind, stored as `runout: 'tongue'` on the chamfer's `ProfileCut`** (*Claude's call*: the ramp's key and
  every rule of it — chamfer only, a run with a station end, both stopped ends alike, symmetric under a mirror, part of
  `PROFILE_FIELDS`). Reason: a lamb's tongue is the ramp with a curved section scale; one key keeps one select, one loader
  rule and one normaliser (`keptRunout`).
- **T2 — The shape.** Beyond each station by x in [0, L], the waste is the chamfer section scaled toward the arris by
  g(x/L), **g(u) = (1 + cos πu) / 2** (*Claude's call*): g(0) = 1 and g'(0) = 0 (tangent to the chamfer at the station),
  g(1) = 0 and g'(1) = 0 (tangent to the arris), an S between: the ogee of a lamb's tongue seen square to the chamfer. The
  ramp is g(u) = 1 − u. Every line of the surface stays parallel to the chamfer face (a chisel and gouge cut, square across the
  chamfer). **L = 3 × the chamfer's larger leg**, derived, never stored (*Claude's call*: a tongue is longer than a ramp, 3/4"
  for a 1/4" chamfer, the usual proportion; a typed length is residue, as the ramp's, fu 1134 (c)).
- **T3 — Convex bodies (inv 48).** The waste is cut into n SLABS along x; in slab i the scale runs LINEARLY from g(x_i) to
  g(x_{i+1}), so each piece is the ramp's own construction on [x_i, x_{i+1}] — the section's planes with an affine scale and two
  slab planes — a convex polytope (the last slab a tetrahedron at the arris). n is the fewest uniform slabs whose chord sagitta
  of the scaled surface, k0·π²/(16 n²) (k0 the arris's distance from the chamfer face), is within CURVE_TOLERANCE, at least 4,
  at most CURVE_SEGMENTS_MAX. The inscribed chords remove a little less than the true curve where g is concave and a little more
  where it is convex, within CURVE_TOLERANCE, as chords do on every arc.
- **T4 — It is drawn as ONE smooth surface (inv 16).** The slabs' faces on the chamfer's section edge carry that edge's
  `profileEdge` name and the end's `runout` tag (the ramp's carry none), so a2's smooth-pair rule (one outline edge, one run-out)
  joins them to each other and to the band's chamfer face at the station (tangent there): no line between facets, none at the
  station; the tongue's outline on the side and broad faces (a crease against an untagged face) is drawn. Their normals are the
  true surface's (`runoutNormals().lineNormals` branches on the tongue: the gradient of ns·s + nt·t + k0·g(x/L)), so it shades
  as one surface. The slab planes are untagged (interior).
- **T5 — The view carries it: `CurveSpan.tongue: true` beside `ramp` (= L)**, set only by `profileSpan`. Every reader that
  treats a ramp (the reach, the oracle, the air tester, the run-out allowance, the identity key) reads a tongue as a ramp of
  length L; only the shape-specific code (the pieces, the oracle's scale, the normals, the words) asks `tongue`.
  `curveValues` appends `,tongue` after `,ramp:L`, so geometry keys and cut-list rows split on it. The oracle
  (`profileWasteContains`) reads the TRUE g; the air tester reads the tongue's waste as its air (the ramp's rule).
- **T6 — Straight sides only.** As the ramp (fu 893 D3): a tongue on a swept run is an authoring fault, **`tongue-swept`** (its
  own kind for its own words; decided where `ramp-swept` is, never in a straight judgement or phase 1), a stored one is kept and
  noted and builds the router's run-out.
- **T7 — Schema 80** (*Claude's call*, measured on master): a v79 build's loader DROPS the whole chamfer for any `runout` other
  than 'ramp' (`document.ts` validateProfiles): a project with a tongue would reopen in a 79 build with the chamfer gone and
  the next autosave would erase it. So an 80 file must be refused by a 79 build. The 79→80 step changes nothing.
  **And the 80 loader REFUSES an unknown `runout` string** (content-keyed, as an unknown profile kind: `refuseProfile`), so a
  later stop kind needs no bump: a string other than 'ramp' or 'tongue' refuses the project; a non-string `runout`, a known one
  on a kind other than chamfer, or on a run with no station end, is malformed and the profile is DROPPED (fu 893 D7's rule).
- **T8 — Words** (*Claude's call*, owed to a copy review): the Stops select gains `Lamb's tongue` (Routed | Ramp | Lamb's
  tongue); the stop words read `(stopped, lamb's tongue)`; the Plans key `, stopped, lamb's tongue`; the fault
  `has lamb's tongue stops, which need a straight edge`, its refusal `A lamb's tongue needs a straight edge — use Routed stops on
  a shaped edge.` and the Curves row's `… has lamb's tongue stops, which need a straight edge — set its Stops to Routed first.`.
- **T9 — Generate and Refine:** no `DESIGN_SCHEMA` change (fu 322); as the ramp (fu 893 D9).

## 3. Verification

- Unit: the oracle from the definition (waste iff (s, t)/g(x/L) is in the triangle); the pieces sampled against it away from the
  surface by more than CURVE_TOLERANCE; tangency (the surface at x = 0 is the chamfer's, at L the arris); the slab count; reach
  and allowance; the normals (unit, perpendicular to the true surface, continuous at slab joins); edges: no line on a slab join
  or at the station, the outline drawn on both faces; loader keep, drop and refusal; schema 80 refusal by the version gate;
  store normalisation; mirror; identity split (`,tongue`); words; the panel's Stops select.
- Mutations: g (linear back), L (2×), the slab count's floor, the edge tag (dropped → facet lines), the normal branch, the
  unknown-string refusal, the 'tongue' key in the loader.
- Browser (the user's Chrome, dev server): a stopped chamfer on a leg switched Routed → Lamb's tongue: no facet lines,
  smooth shading, the outline on both faces; Plans and the part diagram words; the cut list; a curved side's refusal. The look
  is owed to the user's eye.

## Build notes

- `npm run build` green; full suite 848 files, 22460 passed + 3 todo, with one failure fixed after the run: `exports.test.ts` (the new
  `stopScale`/`tongueSlabs` exports had no production importer: both are module-private, the test derives the slab count from
  T3's definition); that file and `lambsTongue.test.ts` then green. The schema bump moved 49 test files' version pins (79 → 80,
  the newer-version refusals 80 → 81).
- Mutations: 15 of the code, all red (scale, L, slab count and floor, edge tags, normal branch and sign, slope sign, the upper
  slab plane, the loader's accept and refusal, the span flag, the key, the fault kind, the panel option, the words).

## 4. Residue

A typed tongue length; a different stop at each end; tongues on swept runs; a tongue on a roundover (not convex per slab: its
waste is not); Generate/Refine authoring a tongue.
