# A plugged counterbore drawn plugged (fu 1085) — design

**Date:** 2026-12-15. **Follow-up:** 1085 (fu 573 decision D). **Status:** Claude recommended 1085 as the next round; the user
picked it, agreed the split below ("That split matches"), then "use your best judgement and dive in". Every finer call is
Claude's, marked. **No schema change** (everything derives from the stored `plug` / `exitPlug` / `plugMaterial`); rollback free.
No new words (no copy review).

## Why

A plugged counterbore (fu 573, 1087) is drawn OPEN everywhere, though the finished piece shows a flush plug. The views do two
jobs: the viewport, X-ray, section and Plans show the FINISHED piece; the cut list's part diagram is the shop drawing of one
part, read while drilling (the plug goes in after assembly).

## Goals, non-goals, anti-goals

- **Goal (the user's split):** in the finished views a plugged end is drawn filled flush: the face shows a circle (the plug's
  edge) filled with wood, the counterbore's walls and step are gone, the bore behind it stays (hidden in Plans, a void in X-ray
  and section). The part diagram keeps the open counterbore (its line already says `, plugged`).
- **Non-goals (recorded in the residue follow-up):** a section cap in the plug's own colour (the cap stays the part's one flat
  colour); the plug's end grain or face-grain direction drawn differently from the face it sits in (*amended 2026-12-16, fu 1100 (b):
  on an END-grain face the plug now shows long grain, `crossGrainPlan`*); plugs on faulted rows
  (below); pegs, dowels or wedges drawn in their holes (the same question for them, ask first).
- **Anti-goals:** changing `holePieces`, `Hole`, any fault, bolt length, hardware count, joinery, weight or the cut list; any
  document without a plugged row drawing differently (byte for byte the same meshes, caps, lines and snaps); a fault hidden
  under a plug.

## Approaches

1. **One opt-in filter that finished-view readers call (CHOSEN).** A document-level decider says which ends of a Hole are
   plugged; the finished-view readers drop those pieces and close the bore where the plug ends. `holePieces` and every
   fault/hardware/joinery reader are untouched.
2. **Drop the plug inside `holePieces` (or strip `head` from the Hole).** Rejected: `holePieces` also feeds `exit-blind`,
   `pieceRole`, bolt length and joinery, so faults and counts would change; a headless Hole starting inside the wood would draw
   a mouth rim inside the part.
3. **Keep the void and draw a plug solid in it** (the loose-tenon halves channel, `ConvexGeometry`, flat colour). Rejected as
   the primary path: flat colour (no grain, no "grain matched"), no section cap (the halves channel makes none, so a section
   would show the empty counterbore), and Plans would still draw the counterbore's lines.

## The design

1. **The decider (one home, `src/document/holeFaults.ts` (build: moved from plugs.ts to avoid an import cycle)):** `pluggedEnds(board, h, checks?)` returns
   `{ head: boolean; exit: boolean }`. It finds the row by `h.row` (the lookup `drawsVoid` uses; a drawbore pin's `pin:<id>`
   and a mate's `''` never match), and says `head` when the row has `plug === true` and `head === 'counterbore'`, `exit` when
   `exitPlug === true` and `exitHead === 'counterbore'`, and BOTH false unless `holeInStock(board, h, checks)` (**Claude's
   call:** a faulted hole keeps today's open drawing, so a plug never hides a fault; this also keeps clear of fu 1091/1092's
   faulted-row cases). A companion `openPieces(board, h, checks?)` is `holePieces(h)` less the plugged pieces (role `'head'`,
   role `'exit'`). Both import nothing from `viewport`.
2. **Viewport solid (`grainTiling.ts`):**
   - The face stays cut at the head ring (its triangulation unchanged), and a flush DISC fills the ring on the face, from the
     same ring vertices (no T-junctions). **Claude's call.**
   - Unpicked wood: the disc goes in the face's own grain group with the face's UVs ("grain matched": seamless but for the
     rim line). Picked `plugMaterial`: the disc goes in its own material group, as bands do (`bandedMesh`'s groups past 6),
     textured with that wood's grain family, `catalog.color` read in JSX as bands read it.
   - `holeMesh`'s headed branch skips a plugged end's wall and step annulus and closes the bore at the step with a disc
     facing INTO the bore (the plug's underside). The same for a plugged exit.
3. **Rims (`cutHoleRims` → BoardMesh's lines):** a plugged end keeps its MOUTH ring (the plug's edge, a drawn feature, inv 16)
   and drops its step ring (no edge there now); the bore's ring at the step stays (the bore's top edge, hidden by the wood in a
   solid view as every clean hole's rim is).
4. **X-ray voids (`holeVoid`):** a plugged end's piece is dropped and the bore piece gains a CAP at that end (a disc at the
   step); the bore piece stays convex, so the winding rule holds. Exit plugged: the bore's far cap is a disc.
5. **Section (`section.ts`'s `boredPieces`, flat and leaning paths):** the subtraction uses `openPieces`, so the cap is solid
   wood over a plug; the bore below still cuts it.
6. **Plans (`holeDrawing.ts`'s `headedLines`):** a plugged end draws its mouth ring (visible, the plug's edge) and no head wall
   or step ring; the bore's rings and walls are drawn as today (hidden, so dashed where hidden lines are drawn, absent under
   `visibleOnly`). A plugged end never takes the `into` / `seenIntoHead` exemption.
7. **Snaps (`snapPoints.ts`):** a plugged end offers no FLOOR snap (it lies inside the plug); the mouth centre and a through
   hole's far-face centre stay (the plug's centre). Section snaps follow the caps (`capSnaps.ts`). A held point on a removed
   floor snap goes through `dropHeldIfGone` when the plug is switched on (inv 24).
8. **Untouched:** the part diagram (`diagram.ts` reads `honouredHoles`, never `holePieces`), faults, the cut list, weight,
   hardware, joinery, Generate and Refine.
9. **Invariant 50 grows one sentence (full, condensed, CLAUDE.md line):** a plugged counterbore is drawn FILLED in the finished
   views through ONE decider, `pluggedEnds` (`openPieces`); the part diagram stays open; a faulted hole stays open.

## Verification

- Unit tests (mutated): `pluggedEnds`/`openPieces` (each flag, each head kind, a synthetic row, a faulted hole); `holeVoid`
  (pieces and the new cap); `sectionCaps` (solid over the plug, the bore still cut); `headedLines` (mouth ring only, the `into`
  case off); snaps (floor snap gone, mouth centre kept, a held point dropped); a no-plug document byte for byte unchanged.
- The viewport has no unit tests by design: a browser check on dev in the user's Chrome (`docs/browser-verification-plug-drawn.md`):
  the flush disc, a picked contrasting wood, X-ray, a section through the plug, Plans' views, the exit plug, a faulted row
  staying open. The look is the user's eye.

## Left to the builder

The disc's exact emission (shared ring vertices; the group index for a picked wood), where `checks` is threaded, and the test
fixtures.
