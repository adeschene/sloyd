# Browser verification: apron tenons (fu 673)

**Status: OWED — not yet run.** Written 2026-11-02 with the records (Task 11), branch `apron-tenons` at the records commit. Run it
against the dev server on `localhost:5199`, in the user's own Chrome over the MobaXterm tunnel, driven through claude-in-chrome with the
user watching. Setup steps and state reads may go through the app's own module instances (`/src/store/store.ts?t=…`, as loaded by the
page); the apron actions themselves are clicked in the panel. No paid call is needed. Test projects are LEFT in the dev profile (the
user's 2026-10-17 ruling); never clear the profile.

The expected values below are the ones the unit tests pin on the square stool fixture (`apronTenonsFixture.ts`, `squareStoolDocument`
with four tenoned aprons at the defaults). Where the build differs from the plan's brief, the expected result is the BUILT one, and the
Amended (build) id says why.

**Test project "Apron tenons check".** The splayed-legs chunk 1 stool file (schema 22), as the aprons check used it. Setup: all four
legs Lean `Set` → square to the sides (`setLean(ids, { square: true })`), then Level the ends on Front right and Front left. The result
is compound end miters and 17-1/8" legs. Front right shares its Shape with Back left, and Front left with Back right, so an edit to one
leg reaches its mate.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Select Front right and Front left. In the `Apron` section, set `Joint` (the select labelled `Apron joint`) to `Mortise and tenon`. | The dowel fields are replaced by `Tenon 1/4"`, `Offset 1/8"` and `Tenon length 1/2"`; Top 16", Width 3", Thickness 3/4" as for dowels (AT-SD1: 1/2", not the spec's 9/16"). `Add apron` adds `Apron`, selected, on-edge, its stored length 1" longer than the dowelled apron's (two 1/2" tenons). The readout reads `Between Front left and Front right, top at 16" · tenons 1/4" × 2-1/4" × 1/2" at each end, offset 1/8" toward the front`. The link notes name Back left and Back right (`… got this mortise too, through its link.`). With X-ray on (R), each tenon shows past its shoulder inside the leg, and each leg shows a mortise mouth on its face. The design check is clean. | |
| 2 | Add the back pair (Back left, Back right), then both side pairs (Front right + Back right, Front left + Back left), each at the defaults. | The back apron REUSES the mortises its link gave Back left and Back right: no new mortise, no link note. All four aprons are added; each leg Shape holds 2 mortises; `mortiseJoints` finds 8 joints; the check is clean. In the cut list, each apron shows two lines `Tenon 1/4" × 2-1/4", 1/2" long — length includes it; shoulders at the end-cut angle` (the ends are compound miters). Each leg shows `Mortise 1/4" × 2-1/4" × 9/16" deep in the … face (… side), centred … from the … end and … in from the … side` with `chopped …° off square …` words and `, turned …°` (the twist). | |
| 3 | Section through a front leg at the apron's height (a horizontal section plane at about 14-1/2"). | The leg's cap has the mortise subtracted (an oblique rectangle cut out of it), and the tenon's section sits inside it. Nothing else on the cap changes. | |
| 4 | Open the Plans sheet. | The key carries the tenon lines on the aprons and the mortise lines on the legs (the cut-list text). The views draw the mortises' hidden lines (walls and bottom dashed; a clean mortise's mouth only where it is visible), the tenons' edges, and the balloons. | |
| 5 | Setup: select Front right; in Properties' `Lean` section type `Rake` 10 (it was 8) and press Enter; do the same on Front left. Through the links (Front right ↔ Back left, Front left ↔ Back right) all four legs now rake 10°, as in the aprons check's step 5. Then select Front right and press `Level the ends` in the Lean section, and again on Front left. (a) On this stool (1/2" tenons), after that setup, press `Fit the apron again` on the front apron. (b) A second project from the same stool file (the same square-set and level setup as above), the four aprons added with `Tenon length` typed 7/16" in the Apron section before each `Add apron`; then the same setup (Rake 10 on both front legs, Level the ends on both), then Fit again on the front apron, then on a side apron. | (a) The front apron reads `No longer fits Front left and Front right — Fit the apron again.` Fit REFUSES with `Front left's mortise would meet another mortise — choose a different height, or a smaller tenon.` (`role="alert"`), and nothing changes: Fit does no length search (AT-R11; Add's own default at rake 10 is 7/16"). The brief's "Fit again, clean" holds only for (b). (b) Fit re-fits the front and back aprons in ONE undo entry, then the side pair: 8 joints, every apron seated, the check clean; every id (parts, cuts, tenons, mortises) kept; the tenons unchanged. A second Fit on any apron adds no undo entry. | |
| 6 | Undo and redo across Add and Fit (on 5(b)'s project). | Undoing the Fit restores the pre-fit document exactly (JSON equal); redo restores the fitted one exactly. Undoing an Add removes the apron and the mortises it made (a leg with none left has no `mortises` key); redo puts them back. | |
| 7 | Setup, in a new project: press `+ Add board` four times. For each part, in Properties set `Posture` to `Upright`, `Length` 29", `Width` 1-3/4", `Thickness` 1-3/4", and `Position` X/Y/Z to (0, 0, 0), (28-1/4, 0, 0), (0, 0, 18-1/4) and (28-1/4, 0, 18-1/4) (a 30" × 20" footprint), naming them Post A–D. Then select each adjacent pair (A+B, C+D, A+C, B+D), set `Joint` to `Mortise and tenon` and press `Add apron` at the defaults. | Every mortise is square to its post: its line has no `chopped` or `turned` words, and nothing about tilt is stored. Each tenon line has no `; shoulders at the end-cut angle` (the ends are square). 8 joints; the check is clean (G4). | |
| 8 | Setup: a new project from the same stool file with the setup above and NO aprons (a copy of the four-apron stool would refuse: the pair already has an apron), then in the toolbar's `Units` switch press `mm`. Select the front pair with `Mortise and tenon`. | The fields read Width 75 mm, Thickness 19 mm, `Tenon 6 mm`, `Offset 3 mm`, and a `Tenon length` on the whole-mm grid. After Add, the readout is in mm and each mortise's depth is the tenon length + 2 mm (the cut list). | |
| 9 | On the four-apron stool (check 2), select Front left. In Properties, under `Mortises · 2`, press `Remove` on the front apron's mortise. Then undo. | ONE undo entry. The mortise goes from Front left AND from its mate Back right (one Shape), so the check reports `overlap` for Apron/Front left and for Apron (1)/Back right, and NOT `unsupported`: each apron's other seated tenon still holds it (one seated tenon is a joint; AT-SD4 corrects the brief's "`unsupported` shows"). With both of the front apron's mortises removed, the stool still reads overlaps only: the apron stays grounded through a part it touches, and an overlapping part is never also reported hanging. Undo restores the document exactly. | |

**By eye (the user, on real hardware; software GL hides shader behaviour, fu 26a):**
- The mortise mouths on a raked leg: each mouth's rim lies on the leg's face, and the opening reads as an opening.
- Each apron's shoulders sit flush on its leg's sloped face (no gap, no wood through the face), at the end-cut angle.
- Task 3: the shoulder face's shading, and the grain on a mitred shoulder (its UV plan is taken by the nearest normal).
- Task 4: the mortise walls' and bottom's shading (flat, explicit normals) and their grain/UVs; the mouth rim lines in the viewport,
  including on a leaning leg; the section cap's look across a mortise; the part diagram's mouth outline (`cutlist-diagram-hole`); the
  snap markers at a mouth's four corners and its centre, and at a tenon's corners and its shoulder's outer corners (no marker in the
  air beside a tenon).

**Also run:** `npm run build` exits 0 (the usual chunk-size warning only), and the console shows 0 errors over the session and after a
reload.

**Not covered in the browser:** linked aprons whose shared tenon faces opposite ways (`apronLinkedTenons`, unit tests); the stale finder
on a moved apron (unit and store tests); a printed Plans sheet.
