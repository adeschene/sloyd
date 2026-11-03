# Browser verification: hand-placed mortise and tenon (fu 712, 735)

**Status: NOT YET RUN** (branch `hand-tenons` at the records commit; merged, not deployed). Written 2026-11-03 with the records (Task 8).
Run it against the dev server on `localhost:5199`, in the user's own Chrome over the MobaXterm tunnel, driven through claude-in-chrome with
the user watching. Setup steps and state reads may go through the app's own module instances (`/src/store/store.ts?t=…`, as loaded by the
page); the actions themselves are clicked in the panel. No paid call is needed. Test projects are LEFT in the dev profile (the user's
2026-10-17 ruling); never clear the profile. Exact words below are the build's (`rectTenonText.ts`); where the page differs, record what it
says and flag it for the copy review (fu 737).

**Test project "Hand tenons check".** A new project, schema 37. Setup: press `+ Add board` four times; set each to `Posture` `Upright` (stiles)
or `On edge`/`Flat` as needed (rails), sizes as below, and name them `Left stile`, `Right stile`, `Top rail`, `Bottom rail`. Stiles 36" × 2" ×
1-1/2", 24" apart (inner faces); rails 20" × 4" × 3/4" cut square, lying between the stiles at the top and bottom (the rails' ends touch the
stiles' inner faces). Link `Right stile` to `Left stile` with Link, then mirror it (the pair reads as a mirror-linked stile pair).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | The door frame by hand. Select `Top rail`; in Properties' `Tenons` section press `Add tenon` at its left end, then its right end; the same on `Bottom rail` (four tenons). Note the rail's length before and after. | Each Add grows the rail by the tenon length (shown in `Length`), the SHOULDER staying exactly on the stile's face (the tenon reads `Shoulder … from the …` unchanged); the readout shows the shoulders. One undo entry per Add. The check may now report `overlap` between rail ends and stiles until the mortises are cut. || |
| 2 | On each of the four tenons press `Mortise to fit`. Do the mirror-linked stile pair in either order. | The readout beside the button states what it will do before the click (`Cuts a … mortise in …`), and the button is enabled. After the click the mortise lands in the stile (and in its linked mate); the second tenon into the mirror-linked stile reads `already has its mortise` (button disabled, no second mortise). All four tenons seated; `mortiseJoints` finds 4 joints; the design check is CLEAN (no `overlap`, no `unsupported`). || |
| 3 | Open the cut list. | Four tenon lines on the rails and four mortise lines on the stiles (each mortise on the stile and its mate counts once per part, as the Shape is shared), square (no `chopped` or `turned` words). || |
| 4 | Add mortise by hand: select `Left stile`, `Mortises` section, `Add mortise` at the defaults (1" × 1/4" × 1-1/16"). Edit `Mortise station`, then `Mortise depth`; press Enter after each. Try a station that runs the mortise off the end. | The mortise appears at the centre until a station is typed; the edit moves it exactly (the typed number, no rounding); the off-end value is REFUSED with a sentence and nothing changes (no undo entry). || |
| 5 | An apron's mortise keeps its tilt: use the splayed-legs stool setup of `browser-verification-apron-tenons.md` (square-set, levelled, four mortise-and-tenon aprons). Select Front right; in `Mortises` edit the front apron's mortise `Mortise station`. | The mortise's `chopped …°` and `turned …°` words are unchanged after the edit, and its line in X-ray stays on the leg's tilt; the apron stays seated (4 or 8 joints as before), the check clean. || |
| 6 | Fu 735: on a leg with an apron's mortise (check 5's stool, or check 2's stile), add an Arch (Curves, `+ Add curve`) or a Roundover profile whose waste reaches the mortise. | The edit is REFUSED naming the mortise (the `mortiseRefusal` sentence), nothing added, no undo entry. The same curve clear of the mortise adds. A hole refusal is unchanged. || |
| 7 | Tenon edits: with a tenon selected, edit its `Tenon length` up and down, then edit `Tenon width` only. | The part grows and shrinks with the shoulder fixed, one undo entry each. The width edit leaves the length and BOTH offsets exactly as stored (no max-flag flip; try it in `mm` too). A shrink on a tenon with a kept `clear` fault is refused with its sentence. A tenon on a LEANING part is refused. || |
| 8 | Exploded: set the explode slider above 0. | The Tenons and Mortises sections are locked (disabled fieldset): Add tenon, Add mortise, Mortise to fit, Remove and every field. Sliding back to 0 unlocks them. || |
| 9 | Undo and redo after EACH action of checks 1, 2, 4 and 7. | Undo restores the document exactly (JSON equal to the stored pre-state), including the part's length, the mortises (and the mate's) and their ids; redo restores the later state exactly. A Mortise to fit is ONE undo entry. || |

**By eye (the user, on real hardware; software GL hides shader behaviour, fu 26a):**
- The grown rail: the tenon past its shoulder (X-ray, `R`), the shoulder flush on the stile's face with no gap or wood through the face.
- The Mortise to fit readout and the Tenons / Mortises section layout: field order, the feature-prefixed labels, the refusal wording (fu 737).

**Also run:** `npm run build` exits 0 (the usual chunk-size warning only), and the console shows 0 errors over the session and after a
reload. The Plans sheet draws the four tenons and four mortises of check 2 (key lines and dashed hidden lines), by eye.
