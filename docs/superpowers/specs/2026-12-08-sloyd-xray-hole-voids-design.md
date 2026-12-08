# Sloyd — X-ray hole voids (fu 830) — design

**Status:** short design, 2026-12-08. Approach A and the scope (holes only) are the user's picks; the calls marked *Claude's call*
are for the user to check while reading.

## Intent

In X-ray, the selected part's holes read as rim lines drawn through its wood (SM-R16: the selected part's feature lines draw on
top, no depth test). The user, at the dowelled-miters check: "I don't love the x-ray hole lines and would prefer to just see the
holes themselves". Asked what a hole the camera cannot see directly (a dowel bore in a miter face turned away) should look like:
**"the holes as faint voids I can see through the wood."**

So: in X-ray, a selected part's hidden bores show as faint, shaded voids seen through its own wood; a bore the camera can see
into is the real opening it already is (the part's mesh has its holes cut, inv 50).

## Goals

- In X-ray, for the SELECTED (unfaded) part only, each hole is drawn as a faint void wherever the part's own wood is in front
  of it: a blind bore's hidden length and bottom, a bore in a face turned away, a dowel bore in a miter face.
- A bore seen straight into looks exactly as today (no tint over a real opening).
- Every hole the part stores: square and tilted rows, counterbore and countersink heads (the stepped or coned void), bores
  entering through an end cut's face (dowelled miters, aprons), through bores.
- The hole rim lines leave X-ray's on-top set: they draw as ordinary depth-tested lines, as the part's body edges do.

## Non-goals

- Mortises, miter slots, key kerfs, biscuit slots and loose tenon halves: unchanged, their lines stay on top (SM-R16). The same
  treatment could reach them later (a follow-up, not this round).
- Outside X-ray, a faded part, an unselected part, Plans drawings, the cut list: unchanged, byte for byte.
- No document change, no schema, no store state: view only (invs 43, 47).

## Anti-goals

- A tinted film over a hole you can already see (approach B's look).
- Washing out the selected part's wood or showing its far edges (approach C's look).
- A visible frame-rate cost while dragging a drilled part in X-ray.

## Approaches

- **A (picked): ghost bores, occluded parts only.** Each hole's void as a faint lit solid, drawn only where the depth buffer
  already holds something NEARER (the part's wood): `depthFunc` greater, no depth write, after the selected part's opaque mesh
  and before the faded parts. A hole facing the camera shows its real opening; the stretch hidden in the wood shows faint.
- B: the same solids drawn with no depth test. Simpler, but tints a visible hole: the doubled look the user wants gone.
- C: the selected part semi-transparent in X-ray. Against X-ray's idea (the selection solid, the rest faded); washes out the
  grain and shows every far edge.

## Design

- **Geometry (document side, inv 50: `holes.ts` is the ONE place holes become geometry).** A hole's void outline comes from the
  existing hole helpers, never re-derived: per convex piece (`holePieces`: a head and its bore), the mouth ring and the far ring,
  as the rims are built (`holeRims` / `cutHoleRims`: an entering bore's mouth slid onto the cut face; a tilted bore's bottom
  square to the bit; a cam bolt bore as its rims read it). One exported reader beside `cutHoleRims` (`holeFaults.ts`), e.g.
  `holeVoidRings(board, h)` → ring pairs, so the rims and the voids cannot disagree.
- **Mesh (viewport).** BoardMesh builds, only while `xray && selected && !faded`, one geometry per part from those ring pairs
  (side quads plus the two caps per piece), memoised on what the rims already key on (inv 15: `boardUVSignature`'s hole rows,
  never a hand-written field list). Board-local, inside the part's group, so explode, lean, mirror and the section plane follow
  (the material takes `clippingPlanes`, inv 51).
- **The depth rule.** Material: `depthFunc: THREE.GreaterDepth`, `depthWrite: false`, `transparent`, `renderOrder` after the
  selected part's mesh and before `FADED_RENDER_ORDER`, so the depth buffer holds only opaque wood when it draws. *Claude's call:*
  the solid is SHRUNK a hair inside the bore (radius and caps pulled in by a small fixed epsilon) so, looking into a visible
  bore, every ghost surface lies in front of the real wall or bottom and fails the test: no z-fighting, no tint.
- **The look.** *Claude's call, tuned by the user's eye (memory: visual changes are judged by eye):* `side: BackSide` (the
  void's inside far wall, lit, so it reads as a hole rather than a flat disc), a neutral dark tone, opacity about 0.35. The
  values are a starting point; the browser check shows them to the user.
- **The rims.** BoardMesh's `featureLines` split one step further: hole rims go to a depth-tested line set in X-ray (the
  edges' material), the other features keep SM-R16's on-top set. Outside X-ray the materials are exactly as today.

## Constraints

- Inv 16 (a line sits on a feature actually drawn), 43/47 (view only), 50 (hole geometry's one home; rebuild perf guards are
  minimums, lowered only), 51 (the section clips), 15 (memo keys), 26a (read before the viewport: no r3f unit tests; verify in a
  real browser, on the user's hardware).
- A hole that breaks out of the stock (a KEPT fault): its void may run into air; the depth rule draws nothing where no wood is in
  front, so the air part is invisible by construction.

## Left to the builder

- The epsilon's value (small against the smallest bore, e.g. 1e-3"), the exact renderOrder constant, the cap triangulation.
- Whether the doc-side reader returns rings or ready triangles (rings preferred: the viewport triangulates).
- A perf measurement: X-ray drag frame on a drilled cabinet side (42 shelf-pin holes) before and after; record it.

## Browser check (owed, dev server, the user's Chrome)

1. A dowelled miter (the dev profile's dowelled-miters project, or a fresh one), X-ray, one mitered part selected, its miter
   face turned away: the dowel bores show as faint voids through the wood; no rim lines on top.
2. The same part turned so a bore faces the camera: the opening looks as before, no tint.
3. A counterbored screw row and a blind shelf-pin row: the stepped void and the bottoms read; a section plane clips the voids.
4. Leave X-ray / select another part: no voids; the lines as before.
5. By the user's eye: the tone and opacity.
