# Browser verification — follow-ups branch `followups-2026-12-09o` (fu 1002, 429, 433, 413, 1001 (a), 596)

**Status: RUN 2026-12-09, 3/3 PASS; MERGED `1ff81a0b`, DEPLOYED 2026-12-09.** Dev server (`localhost:5199`, branch `followups-2026-12-09o`) in the user's own Chrome over the
MobaXterm tunnel, Claude driving claude-in-chrome. One new project, `fu 596/1001a/1002 check: assembly + guides, a raised levelled
leg, a mirrored linked pair (2026-12-09)` (Rail A and B grouped into Assembly 1; two guide points; a 16" leg, Splay 12° square-set,
levelled to a seat of 16 then raised 1/2"; Left and Right on one Shape, Right mirrored), made with
`storage.createProject(…, { activate: false })`, opened by `setActiveProject` and a reload; LEFT in place. Store reads went through
the app's OWN module instance: after the reload the page had loaded `/src/store/store.ts?t=…` (an HMR stamp, found in
`performance.getEntriesByType('resource')`); a bare `import('/src/store/store.ts')` returned a second, empty store. No paid run: fu 429, 433 and 413 are Refine/joinery conversions, covered by unit
tests (`carryConvert.test.ts`, `bandWorld.test.ts`, `designDiff.test.ts`, `refine.test.ts`, `unjoin.test.ts`); fu 1002 is latent
(`store.mateFeatures.test.ts`). This check covers what the UI reaches: fu 596, fu 1001 (a)'s button path, and what fu 1002's change
to `updateBoards` could break (a multi-selection edit of a mirrored linked pair). New projects are LEFT in place.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 (fu 596) | A project with an assembly and two guides: select both guides, then open the assembly (double-click it). | The open path is the assembly; NO guide is selected; no part is selected. Close: the assembly is selected. | PASS. In the UI the double-click's first click already selects the assembly (which drops the guides through the selection pair), then the open leaves nothing selected; so the handler itself, `openPart('id_…/p1')`, was also run with g1 and g2 selected: open path the assembly, guides `[]`, parts `[]`. Close: the assembly selected. |
| 2 (fu 1001 (a)) | A levelled leg (a stool's leg) moved up 1/2" (off the floor, so no follow), then Splay 12° → 20°, Level the ends; Splay 20° → 12°, Level the ends; three cycles. | After each Level the leg's top (its level up face) is at the seat height it had before, to 1e-9 (read from the store); the foot is on the floor. | PASS. Raised: top 16.5. Six presses through the panel (Splay field, Enter, Level the ends; 20, 12, 20, 12, 20, 12): top within 1.8e-14 of 16.5 every time, foot at 0 (≤ 3.6e-15), length 18-3/16 at 20° and 17-1/4 at 12°. The residue (fu 1003 (a)) shows mostly ALONG the leg: at each angle the pivot sinks about 0.0048" a cycle (12°: 16.6786 → 16.6738 → 16.6690; 20°: 16.8009 → 16.7961 → 16.7913), the top cut getting shallower; the X min corner moved about 0.001" a cycle. |
| 3 (fu 1002's path) | A mirrored linked pair (one Shape, one user mirrored): select BOTH, Material → Oak; then Width → a new value. | No error; one undo entry each; both read Oak and the new width; still one Shape, the mirror kept. | PASS. Left and Right selected in the parts list (Shift). Material → Oak: one undo entry, Shape `s1` oak. Width 6 → 5, Enter: one more entry, `s1` width 5; both world parts oak and 5 wide; each part still holds only id/name/position/rotation/shape (Right also `mirrored: true`), positions unchanged; no alert, no console error. |
