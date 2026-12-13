# Browser verification — drawbore pins (fu 711)

Dev server `localhost:5199`, the user's Chrome (claude-in-chrome), 2026-12-13, branch `drawbore-711`. Project "fu 711 check:
drawbore pins" (new, left in place). Three oak legs, 28 × 1-1/2 × 1-1/2, upright and unlinked. A front tenon apron, 3 × 3/4 with
1" tenons, was added through `addApron` at the panel's other defaults. A side apron at 1" tenons was refused, correctly, because
its mortise would meet the front one in the corner leg (the corner case is unit-tested at the default 5/8" tenons).

| # | Step | Expected | Result |
|---|---|---|---|
| 1 | Select the Apron | each seated tenon's row shows a `Drawbore pin` block with `Pin: None` | PASS |
| 2 | Pin → `1/4" (suggested)` on the min-end tenon (the real select) | one undo entry. The tenon stores `pinDiameter 1/4, pinAt 7/16`; the Front left mortise stores `1/4, 1/2, min`; the other joint is untouched (unlinked). The row reads `From the shoulder 1/2"`, `Draw 1/16"`, `Bored from: Thickness face — min side`, `Drawbored 1/16"`. The tenon line gains `bored for a 1/4" pin 7/16" from the shoulder` | PASS (zoomed screenshot) |
| 3 | The derived bores | the apron's `pin:` bore: mouth on the tenon cheek, 1/4" deep, 7/16" from the shoulder. The leg's: from its thickness-min face, right through (1-1/2"), 1/2" in from the mortise mouth | PASS (read from `partGeometry`) |
| 4 | Front view | the pin's mouth draws as a round hole on the leg's front face at the joint | PASS (zoomed screenshot) |
| 5 | X-ray | the tenon shows inside the faded leg with its bore, a hair toward the shoulder from the leg's mouth (the draw) | PASS (zoomed screenshot) |
| 6 | Undo, then Redo (the toolbar) | undo clears both parts; redo restores both | PASS |
| 7 | Reload | the project reopens at version 57 with both pin groups; no console errors or exceptions | PASS |

Not in the browser (unit-tested): the shared-storage closure on a linked table and mirrored users; refusals; carry through
edits and Fit again; the metric defaults.

## Corner leg (D11), same day, after `932fef48`

Project "fu 711 check: corner-leg pins" (new, left in place). The same three legs. A front apron (Front left ↔ Front right) and a
side apron (Front left ↔ Back left) were added through `addApron` at the panel defaults: 3 × 3/4, 5/8" tenons. Pins were set
with the real selects.

| # | Step | Expected | Result |
|---|---|---|---|
| 8 | Front apron, Front left end: Pin → 1/4" | Front left's width-face mortise is pinned at 5/16" from the mouth, centred; drawbored | PASS |
| 9 | Side apron, max end (Back left; the side apron's length runs toward the back): Pin → 1/4" | Back left pinned, centred; drawbored; Front left untouched | PASS |
| 10 | Side apron, min end (Front left, the corner): Pin → 1/4" | the default staggers it. `Along the mortise 9/16"`: the mortise `pinOffset 0.5625`, the tenon's computed `−0.5625`. Front left's two bores sit at heights 26.375 and 25.8125 (the 1/4" bores are 5/16" clear). No pin faults on either mortise; both blocks read `Drawbored 1/16"` | PASS. NOT a finished corner: each through-bore's far mouth still lands 1/16" of its 1/4" under the OTHER apron's shoulder (hand-checked: the front pin's disc spans x −13.9375…−13.6875 on z = 7.5, and the side apron's shoulder covers x −14.625…−13.875). The stagger moves pins up the leg, not across it. Left to fu 1058 (a stopped pin) |
| 11 | Type `0` in that `Along the mortise` and press Enter | refused at the field: "Can't pin Front left: The pin's bore would meet another mortise, another pin or a hole — …". Nothing written (undo depth unchanged); Escape reverts | PASS |
| 12 | Front left selected, Front view, X-ray | the front pin's mouth, and below it the side pin's bore running across the leg, not crossing | PASS (zoomed screenshot) |
| 13 | Undo, Redo; reload | undo clears the corner pin on both parts (the other two joints keep theirs); redo restores it; reload at 57 keeps all three pins with offsets; no console errors | PASS |

## Stopped pins at the corner (fu 1058), same day, after `5ed05ba4`

Project "fu 1058 check: stopped corner pins": a duplicate of the corner project, left in place. Both Front-left corner pins were
cleared through the store; the side apron's Back-left pin was kept, still through. Pins were set with the real selects.

| # | Step | Expected | Result |
|---|---|---|---|
| 14 | Front apron, Front left end: Pin → 1/4" | the default picks the leg's outside face (`max`, z = 9) and stops at 1-1/16" (far wall 3/4" + pin 1/4" + 1/16", grid up), because a through bore's far end would come out under the side apron. Blind bore, 7/16" skin left; no faults; `Drawbored 1/16"` | PASS |
| 15 | Side apron, Front left end: Pin → 1/4" | outside face `min` (x = −15), stopped 1-1/16", staggered `Along the mortise 9/16"`. Both of Front left's pins are clean, with no cover on either mouth; the block shows `Pin runs: Stopped`, `Bore depth 1-1/16"` | PASS |
| 16 | `Pin runs` → Right through | the note `The pin's far end comes out under Apron.` | PASS (zoomed screenshot) |
| 17 | Undo | back to stopped (one entry) | PASS |
| 18 | Front left, Front view, X-ray; the mortise line | both bores drawn. The line reads `…bored for a 1/4" pin 5/16" from the face, stopped 1-1/16" deep from the thickness max side` | PASS (zoomed screenshots) |
| 19 | Reload | version 57, both corner pins stopped with their sides and offsets; no console errors | PASS |

## A pinned shared mortise carried to a new apron (fu 1062), same day, after `b8f0e426`

Project "fu 1062 check: linked legs, add a pinned apron" (new, left in place). Four 28 × 1-1/2 × 1-1/2 legs linked by role
(`linkByRole`, one Shape, as Generate links them). The front apron was added at the defaults through `addApron`.

| # | Step | Expected | Result |
|---|---|---|---|
| 20 | Front apron, Front left end: Pin → 1/4" (the real select) | the leg Shape's mortise is pinned, so all four legs carry it; the front joint is drawbored | PASS |
| 21 | Add the back apron (Back left ↔ Back right) through `addApron`, as the Aprons button does | ONE undo entry. The new apron's tenon in the pinned mortise takes the pin (`pinDiameter 1/4`, `pinAt 3/16`), and its block reads `Drawbored 1/16"`, not "pinned on one side only" | PASS |
| 22 | Undo, then Redo | undo removes the apron and its pin together, the front pin is kept; redo restores both | PASS |
| 23 | Reload | version 57, both aprons pinned; no console errors | PASS |

## Two pins per tenon (fu 1063), PENDING, on `two-pins-1063`

Not yet run. Work on a DUPLICATE of "fu 711 check: corner-leg pins" (named "fu 1063 check: two pins"; the original stays as it
is). Its aprons are 3 × 3/4 with 5/8" tenons (mortise long 2-1/4"), pinned 1/4" by rows 8–19. Real selects and fields only.
The numbers below are the unit tests' (`RectTenons.test.tsx` "Two on a corner leg", `store.twoPins.test.ts`); a stopped pin's
depth does not move them.

| # | Step | Expected | Result |
|---|---|---|---|
| 24 | Side apron, Front left end: Pin → None | the corner's side pin is cleared on both halves; the front pin keeps its numbers | PENDING |
| 25 | Front apron, Front left end: `Pins` → Two | ONE undo entry. `Spacing 1-1/8"` (half the flat run), `Along the mortise 0"`; Front left shows TWO bores at the same height, 1-1/8" apart, and the apron's tenon two; the block reads `Drawbored 1/16"`. The mortise line reads `…bored for two 1/4" pins 1-1/8" apart, 5/16" in from the face…`, the tenon line `…bored for two 1/4" pins 1-1/8" apart, … from the shoulder` | PENDING |
| 26 | Side apron, Front left end: Pin → 1/4", then `Pins` → Two | the pair's default clears the front pair: `Along the mortise 5/16"`, `Spacing 1-1/8"`; no pin faults on either of Front left's mortises; `Drawbored 1/16"`. Front view, X-ray: four bores, none crossing (zoomed screenshot) | PENDING |
| 27 | Type `1/4` in that `Spacing` and press Enter | refused at the field with `The two pins are too close together — set them farther apart.` (the part named); nothing written (undo depth unchanged) | PENDING |
| 28 | Front apron: `Pins` → One | both halves back to one pin at the pair's centre (`Along the mortise` kept); the second bore gone on both parts | PENDING |
| 29 | Undo (twice) | row 28 undone, then row 26's Two undone, each one entry | PENDING |
| 30 | Reload | version 58; the pairs and spacings as left; no console errors | PENDING |
