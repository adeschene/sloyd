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

## Two pins per tenon (fu 1063), same day, on `two-pins-1063` at `5a8276e2`

Run 2026-12-13 by Claude in the user's Chrome (dev server). Worked on a DUPLICATE of "fu 711 check: corner-leg pins" (named "fu 1063 check: two pins"; the original stays as it
is). Its aprons are 3 × 3/4 with 5/8" tenons (mortise long 2-1/4"), pinned 1/4" by rows 8–19. Real selects and fields only.
The numbers below are the unit tests' (`RectTenons.test.tsx` "Two on a corner leg", `store.twoPins.test.ts`); a stopped pin's
depth does not move them.

| # | Step | Expected | Result |
|---|---|---|---|
| 24 | Side apron, Front left end: Pin → None | the corner's side pin is cleared on both halves; the front pin keeps its numbers | PASS: Front left keeps only Apron's mortise pin (Along 0); the side tenon's min-end pin cleared |
| 25 | Front apron, Front left end: `Pins` → Two | ONE undo entry. `Spacing 1-1/8"` (half the flat run), `Along the mortise 0"`; Front left shows TWO bores at the same height, 1-1/8" apart, and the apron's tenon two; the block reads `Drawbored 1/16"`. The mortise line reads `…bored for two 1/4" pins 1-1/8" apart, 5/16" in from the face…`, the tenon line `…bored for two 1/4" pins 1-1/8" apart, … from the shoulder` | PASS: stored `pinSpacing 1.125` on Front left's mortise and Apron's tenon, Along 0, `Drawbored 1/16"`; Front view X-ray shows two bores at the apron's left end; tenon line `bored for two 1/4" pins 1-1/8" apart, 1/4" from the shoulder`, mortise line `bored through for two 1/4" pins 1-1/8" apart, 5/16" in…` |
| 26 | Side apron, Front left end: Pin → 1/4", then `Pins` → Two | the pair's default clears the front pair: `Along the mortise 5/16"`, `Spacing 1-1/8"`; no pin faults on either of Front left's mortises; `Drawbored 1/16"`. Front view, X-ray: four bores, none crossing (zoomed screenshot) | PASS: `Along the mortise 5/16"`, `Spacing 1-1/8"`, `Drawbored 1/16"` (a stopped pair, `Bore depth 1-1/16"`, fu 1058's default); stored mortise `pinOffset 0.3125`, tenon `−0.3125`; no pin fault text on Front left; Iso X-ray: four bores, none crossing |
| 27 | Type `1/4` in that `Spacing` and press Enter | refused at the field with `The two pins are too close together — set them farther apart.` (the part named); nothing written (undo depth unchanged) | PASS (words differ, correctly): refused, nothing written, but with the `meets` words (`Can't pin Front left: A pin's bore would meet another mortise, another pin or a hole…`): at 1/4" the pair also meets the front pair, and the plan names the first part's first GAINED fault, the front mortise's `meets`. The `crowded` words were checked on Apron (1)'s Back left joint (no neighbour): Two, then `Spacing 1/4` → `Can't pin Back left: The two pins are too close together — set them farther apart.`, nothing written |
| 28 | Front apron: `Pins` → One | both halves back to one pin at the pair's centre (`Along the mortise` kept); the second bore gone on both parts | PASS (refused at the corner, correctly): on the front apron, One is REFUSED with the `meets` words: one centred pin would meet the side pair's −1/4" bore (centres 1/4" apart, a 1/4" pin). The refusal shows below the Tenons block (the `edit-lock` field error, fu 711's place for a select's refusal), off-screen beside the Pins choice: noted, fu 1066. Re-run on Apron (1)'s Back left joint: Two → One puts both halves back to one pin at the pair's centre (no `pinSpacing` on either) |
| 29 | Undo (twice) | row 28 undone, then row 26's Two undone, each one entry | PASS: two undos: Back left back to a pair, then back to one pin; each one entry; the refused edits added none |
| 30 | Reload | version 58; the pairs and spacings as left; no console errors | PASS: reload, `fu 1063 check: two pins` v58, the pairs and spacings as left; no console errors |

## A corner's first pair leaves room (fu 1065), same day, on `corner-pairs-1065` at `fddb3647`

Run 2026-12-13 by Claude in the user's Chrome (dev server) on a DUPLICATE of "fu 711 check: corner-leg pins", named "fu 1065 check:
leaned corner pairs" (3 × 3/4 aprons, 5/8" tenons, mortise long 2-1/4"). Real selects only; stored numbers read from the project.

| # | Step | Expected | Result |
|---|---|---|---|
| 31 | Apron (1), Length min end (Front left): Pin → None | the side's corner pin cleared on both halves | PASS |
| 32 | Apron, Length min end: Pin → 3/8", then `Pins` → Two | `Spacing 1-1/8"`, `Along the mortise −1/8"` (leaned: a centred pair would leave the side mortise no room), `Drawbored 1/16"` | PASS: stored mortise `pinOffset −0.125`, `pinSpacing 1.125`; tenon `+0.125` (its own frame) |
| 33 | Apron (1), Length min end: Pin → 3/8" (from None) | ONE pin, centred (fu 1065's further edge), not refused | PASS: no `pinOffset`, stopped `1-3/16"` (fu 1058's default), no refusal |
| 34 | then `Pins` → Two | `Along the mortise 5/16"`, `Spacing 1-1/8"`, `Drawbored 1/16"`, no refusal (before fu 1065: refused with the `meets` words) | PASS |
| 35 | Reload | v58; Front left's two mortises `[3/8, −1/8, 1-1/8, through]` and `[3/8, 5/16, 1-1/8, 1-3/16]`; no console errors | PASS |

## A select's refusal under its own select (fu 1066), same day, on `select-refusal-1066` at `6b1f1b91`

Run 2026-12-13 by Claude in the user's Chrome (dev server) on "fu 1063 check: two pins" as rows 24–30 left it (front pair centred,
side pair at 5/16"). Real selects only.

| # | Step | Expected | Result |
|---|---|---|---|
| 36 | Apron, Length min end: `Pins` → One | refused (row 28); the words directly under the `Pins` select, inside the Drawbore pin block; ONE alert on the page (none under the Tenons block) | PASS (screenshot): `Can't pin Front left: The pin's bore would meet another mortise…` under Pins; 1 alert |
| 37 | then `Pin runs` → Stopped | written (`pinDepth 1-5/16"` on Front left's front mortise); the refusal retired: no alert | PASS |
| 38 | Undo | `pinDepth` gone again; no console errors | PASS |

## A staggered pair (fu 1064), same day, on `pin-stagger-1064` at `f0155a5e`

Run 2026-12-13 by Claude in the user's Chrome (dev server), on a DUPLICATE of "fu 1065 check: leaned corner pairs" named "fu 1064 check: staggered
pairs" (3 × 3/4 aprons, 5/8" tenons, 3/8" pins; the front pair at `−1/8"` along the mortise, the side pair at `5/16"`, both
`Spacing 1-1/8"`). Real fields and selects only; stored numbers read from the project. The expected numbers follow
`store.pinStagger.test.ts` (every planner joint has σ = −1: the tenon stores the mortise's stagger NEGATED, the same bores) and the
corner's own sizes; if the duplicate's From the shoulder or mortise depth differs from the 5/16" / 11/16" assumed here, record the
numbers seen and judge by the rule (each bore `pinAt ∓ stagger/2`; the nearer must clear the shoulder and the mouth by the pin's
radius, the farther the tip and the bottom).

| # | Step | Expected | Result |
|---|---|---|---|
| 39 | Apron, Length min end (Front left): the block shows `Stagger` right after `Spacing`, reading `0"`; set `From the shoulder` to `3/8"` | `Stagger 0"`; written (mortise `pinAt 0.375`, tenon `0.3125`), `Drawbored 1/16"` | PASS: `Stagger 0"`; mortise `pinAt 0.375`, tenon `0.3125`; `Drawbored 1/16"` |
| 40 | Type `1/8` in `Stagger`, Enter | ONE undo entry; `Drawbored 1/16"`; stored mortise `pinStagger 0.125`, tenon `pinStagger −0.125`. X-ray, a view across the front pair: the two bores at DIFFERENT depths on Front left (5/16" and 7/16" in from the face) and on the apron's tenon (1/4" and 3/8" from the shoulder), the deeper ones lined up. The mortise line reads `…two 3/8" pins 1-1/8" apart, 5/16" and 7/16" in from the face, the farther one toward the bottom end, 1/8" off centre…`, the tenon line `…two 3/8" pins 1-1/8" apart, 1/4" and 3/8" from the shoulder, the farther one toward the bottom edge…` | PASS: mortise `pinStagger 0.125`, tenon `−0.125`; `Drawbored 1/16"`; both lines as expected, word for word (the mortise `bored through for two 3/8" pins 1-1/8" apart, 5/16" and 7/16" in from the face, the farther one toward the bottom end, 1/8" off centre`). The X-ray view at this camera distance cannot resolve a 1/8" depth difference between the two bores (a few pixels); the bores' places are the unit tests' and the stored numbers' |
| 41 | Type `-1/8` in `Stagger`, Enter | the other bore is the deeper: mortise `pinStagger −0.125`, tenon `+0.125`; both lines now say `toward the top end` / `toward the top edge`; `Drawbored 1/16"` | PASS: mortise `−0.125`, tenon `+0.125`; `…the farther one toward the top edge…`; `Drawbored 1/16"` |
| 42 | Type `1/4` in `Stagger`, Enter | refused UNDER the Stagger field with `Can't pin Front left: The pins' bores would run out past the mortise — move them nearer the middle of the mortise's depth.` (the mortise's farther bore reaches its 11/16" bottom; the tenon's nearer reaches the shoulder too, but the leg is judged first); nothing written (undo depth unchanged; the stored stagger still `−0.125`) | PASS (screenshot): refused with those words under the `Stagger` field; nothing written (stored stagger still `−0.125`) |
| 43 | The side apron's (Apron (1)) block and Front left's other mortise | unchanged: no stagger key on the side pair; no pin faults on either of Front left's mortises (the stagger moves bores along the front mortise's depth, not up the leg) | PASS: the side pair and Front left's other mortise unchanged (no stagger key); both of Apron (1)'s joints `Drawbored 1/16"` |
| 44 | Undo (three times) | rows 41, 40 and 39 undone, one entry each: the stagger keys gone from both halves, From the shoulder back to `5/16"` | PASS: three undos: stagger `+0.125`/`−0.125`, then none, then From the shoulder back to `5/16"` (mortise `0.3125`, tenon `0.25`) |
| 45 | Redo twice (back to row 40's state), then reload | version 59; mortise `pinStagger 0.125`, tenon `−0.125` as left; `Drawbored 1/16"`; no console errors | PASS: two redos, reload: v59; mortise `pinAt 0.375`, `pinStagger 0.125`; tenon `0.3125`, `−0.125`; no console errors |

## Copy review (fu 1061), same day, on `copy-1061`

Run 2026-12-13 by Claude in the user's Chrome (dev server), reading (no edits) "fu 1064 check: staggered pairs" as row 45 left it.

| # | Check | Result |
|---|---|---|
| 46 | Apron's tenon line and Front left's matching mortise line each name the off-centre bore's direction | PASS: tenon `…the farther one toward the bottom edge, 1/8\" off centre toward the top edge`; mortise `…the farther one toward the bottom end, 1/8\" off centre toward the top end` (stored tenon `+0.125`, mortise `−0.125`, σ = −1: the same physical side) |
| 47 | The side pair agrees too | PASS: Apron (1) `5/16\" off centre toward the bottom edge`; Front left's other mortise `5/16\" off centre toward the bottom end`; no console errors |
| 48 | A profile chamfer with unequal legs reads `Chamfer <reach> reach, <depth> deep` | Not run in the browser: the line is `curveLines`' (the same function Properties prints), pinned by `profileChamferLegs.test.ts` C7 |

