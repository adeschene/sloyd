# Browser verification — loose tenons (fu 674)

Date: 2026-12-01 (written; **every check PENDING**). Branch `loose-tenons`. Run in **the user's own Chrome** on the dev server
(`http://localhost:5199`, MobaXterm tunnel, real GPU), Claude driving through claude-in-chrome, the user watching. Production is
not touched. No paid call is needed (loose tenons has no Generate/Refine path). Per the dev-profile rule: test projects are LEFT in
place; never `localStorage.clear()` on the dev origin. Make each test project with the app's own modules (`storage.createProject`),
then open it from the Project menu so it goes through the loader (inv 29: a load is not a save).

Panel: multi-select two or more parts that meet square; the **Loose tenons** section sits below Biscuit the joints. Fields:
Thickness, Width, Depth, Count (all Auto by default); button **Loose tenon the joints**; note `Loose-tenoned N joints.` plus one
sentence per skip.

| # | Check | Setup | Look at | Expected | Status |
|---|---|---|---|---|---|
| 1 | Door frame, Auto | "Loose door": 2 rails (2 1/2" wide) and 2 stiles, 3/4" stock, butted rail-end to stile-edge. Select all four. | Section's count; press the button. | Count reads `4 butt joints`; note `Loose-tenoned 4 joints.`; one 1/4" thick x 2" wide tenon per joint (rail mortise 1 1/16" deep, stile mortise 1 1/16"). | PENDING |
| 2 | One undo removes every mortise | After 1, press Ctrl+Z once. | Properties of each rail and stile; the section. | Every mortise gone from all four parts in one step; section offers `4 butt joints` again. Redo restores all. | PENDING |
| 3 | Viewport and X-ray | After 1. | Turn X-ray on; zoom to one joint. | Mortise pockets on both parts line up mouth to mouth with no gap or overlap (mouths coincide). No tenon solid is drawn (derived). | PENDING (the line-up is by the user's eye) |
| 4 | Section through a joint | After 1. | Section tool through a rail-and-stile joint, plane across the tenon. | Caps show both mortise pockets (the two halves of one slot) subtracted; no stray fill inside. | PENDING |
| 5 | Design check | After 1. | Design check panel. | Passes: no `meets`, no support fault; the frame is held (a rail held by its two loose tenons). No new issue appears. | PENDING |
| 6 | Cut list `Loose tenons` block | After 1. | Cut list. | A `Loose tenons` block with rows grouped by the rounded blank (material, length, width, thickness); one row for the 4 identical tenons, count 4; no duplicate lines. Parts' own rows show their mortises. | PENDING |
| 7 | Buying and weight | After 1. | Buying; the weight total. | Buying lists a `<material> — 1/4" loose tenons` line; weight total includes the tenons and is not marked partial for them. | PENDING |
| 8 | Properties paired row | After 1. | Select one rail; its Mortises section. | Each paired mortise is a read-only row `for a loose tenon into <partner>` with Remove only; no editable fields. | PENDING |
| 9 | Editing a paired mortise is refused (Review Focus 5) | After 1. | Try every route in the UI to edit a paired mortise (fields, drags, keyboard). | Nothing changes; if a refusal shows it reads `This mortise is half of a loose tenon; remove it and loose tenon the joint again.`; no undo entry added. An UNPAIRED mortise (add a plain one) still edits as before. | PENDING |
| 10 | Remove then re-plan | After 1, Remove one rail mortise in Properties. | Section. | The joint is offered again; the partner stays but is no longer paired; pressing the button re-plans cleanly (the stray partner mortise is named in the note or skipped, never silently doubled). | PENDING |
| 11 | A second press (Review Focus 3) | After 1, with all four still selected, press the button again. | Note; Undo state. | Note `Nothing loose-tenoned.` with each joint skipped `already loose-tenoned; remove its mortises first`; the document unchanged; no new undo entry (Undo goes back to the first press only). | PENDING |
| 12 | Table, plain aprons, flush | "Loose table": four legs, 4 plain 3/4" x 4" aprons, plumb, aprons FLUSH with the legs. Select all. | Press the button; then each leg's mortises. | 8 joints, one 1/4" tenon each; each leg carries two mortises, both kept with shortened leg-side depths; no `meets` fault, none dropped. Design check passes. | PENDING |
| 13 | Two aprons into one leg, centred (Review Focus 2) | Same table, aprons CENTRED on the legs (new project or Remove first). | Press the button; inspect one leg's two mortises in X-ray and a section. | Both joints made; the two leg mortises do not collide (corner rule shortens them); neither silently dropped; leg-side depth 5/8" vs flush 1"; no fault rows in Properties. | PENDING |
| 14 | Carcase and divider | "Loose case": two 3/4" sides, bottom, top, and a 1/2" divider. Select all. | Press the button. | Sides take 2 tenons per joint at 1/4"; the 1/2" divider takes 1/4" (walls exactly 1/8"). Count and widths as the planner's measured table (2 per joint, 2" wide). | PENDING |
| 15 | Glued-up top | "Loose top": 30" top of three boards edge to edge. Select the three. | Press the button. | 4 tenons per seam (Auto count by 8" spacing), 2" wide, none in the cut-list block mixed into the parts' rows. | PENDING |
| 16 | Typed overrides and skips | Door frame; set Thickness 9/16", press. Then Count 6 on a 4" apron (table project). | Note. | Thickness 9/16" on 3/4" stock: the joint is SKIPPED `too thin for a loose tenon` and named; Count 6 on a 4" apron skips `too short for a loose tenon`; the other joints still plan; one undo entry covers the whole press. A bad field shows `Enter a positive measurement, e.g. 3/8 or 10` / `Count is a whole number from 1 to 24.` and plans nothing. | PENDING |
| 17 | Metric project | Door frame in a metric project (63 x 19 mm stock). | Press the button. | 6 mm tenons, 50 mm wide, 25 mm tenon depth; lengths print as bare whole mm; Buying line `<material> — 6 mm loose tenons`. | PENDING |
| 18 | Mirrored instance (Review Focus 1) | A door half built as a Definition, instanced twice, the second mirrored (and one stile turned a quarter turn). Select the parts of both. | Press the button; Design check; X-ray on the mirrored copy. | Mortises on the mirrored copy pair with the same partner joints (mouths coincide; counted in the section's `N butt joints` and the cut list); Design check passes; if the planner refuses across a mirror or an assembly it does so in a sentence before any change (Undo unchanged). | PENDING |
| 19 | Linked rails (Review Focus 4) | Door frame, link the two identical rails (they share a Shape). Select all. | Press the button; check the other rail. | One write per link group: both rails carry identical mortise sets (never a split link, no unlinked twin); or the whole action refuses with `looseLinkedDisagree` / `looseLinkSplit` wording and nothing changes. | PENDING |
| 20 | Leaning part refuses | A leaning leg in the table. | Press the button. | Refuses in the loose-tenon sentence `<name> leans — clear the lean before loose-tenoning its joints.`; nothing changes. | PENDING |
| 21 | Exploded view is read-only | After 1, set Explode above 0. | The button. | The button does nothing (silent no-op); no edit, no undo entry. | PENDING |
| 22 | Plain document identity (G5) | Open an existing project with no mortise pairs (e.g. a rect-tenon/mortise project). | Cut list, Buying, weight, Plans, Design check. | No `Loose tenons` block, no new rows, notes or check lines; everything as before this branch. | PENDING |
| 23 | Undo/redo and reload | After 1 and 12. | Undo, redo, then reload the page and reopen the project. | The loader keeps every mortise and re-pairs them (section reads `0` offered joints); no console errors, no refusal screen. | PENDING |
| 24 | Plans sheet and print | After 1. | Plans view of the frame; print preview. | Mortise lines drawn on the rail ends and stile edges and the key labels them; the Loose tenons block is on the sheet's cut list; nothing overlaps. | PENDING (print by the user's eye) |
| 25 | Console | Throughout. | Console. | No errors or warnings from the app. | PENDING |

**By the user's eye (owed):** checks 3 (mouths line up), 13 (corner mortises in a leg), 24 (Plans print), and the wording of the
draft copy (`src/document/looseTenonText.ts`: the section, notes, skips and refusals) for the copy review.
