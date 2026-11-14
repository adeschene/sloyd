# Browser verification — lipped fronts (fu 516)

Date: 2026-11-01. Dev server (`vite --port 5199 --strictPort`, origin `http://localhost:5199`), serving branch `lipped` at
`e103d726`. The run was in **the user's own Chrome** over the MobaXterm tunnel, which renders on a real GPU. Claude drove it
through claude-in-chrome. Nobody was confirmed watching. No paid call was made, and production was not touched.

**Where the test project is:** **"Lipped check"**, made with Project menu → `+ New project` and left in place on `:5199` per
the dev-profile rule. `localStorage` was not cleared. The project reads `version: 34`. The overlay step (5) ran on a computed
document only and wrote nothing.

**How the document was built.** The app's own modules were imported in the page. Vite serves them with an HMR `?t=` stamp,
and a plain `/src/...` import is a separate module instance, so the URLs come from `performance.getEntriesByType('resource')`.
`replaceDocument` was then called on the empty new project.

The drawer is four `On edge` parts, 6" high, butt-cornered:
- Front 12" × 3/4" at z 0.
- Back 12" × 1/2" at z 16-3/4.
- Left side and Right side 17-1/4" × 1/2", Turn 90°, at x 0 and x 12-1/2.

Both dovetail runs went through the panel.

| # | Check | Result |
|---|---|---|
| 1 | Front + sides, Joint `Lipped` (Lip, Lap blank; Lip edges default `Ends and top`): success notes | PASS (verbatim below) |
| 1b | Back + sides `Through` | PASS (`Dovetailed 2 corners: 4 tails, 1:8.`, `Back is now 1" longer.`) |
| 2 | Stored entries, sizes, positions; design check; cut-list lines | PASS |
| 3a | Lip on the ends and top, seen in the viewport | PARTIAL: the lip shows past the side at the far corner in Iso, but the front's face could not be framed by orbiting. **Owed to the user by eye** (fu 644) |
| 3b | Cut list | PASS (Front `13-1/2 × 6-1/4`, the lipped lines, one sides row) |
| 3c | Plans sheet and callout | PASS (`A Lipped half-blind dovetails, 4 tails, 1:6, 1/4" lap, 1/4" lip (4×)`; Front dimensioned 13-1/2 and 6-1/4) |
| 4 | `As they are`, slope 1:6, then `Half-blind`, then Undo | PASS |
| 5 | Overlay: false front 14 × 7 × 3/4 over a half-blind drawer, y 0 and y 1/4 | PASS (`checkDesign` → 0 problems both) |
| 6 | Console | PASS (no errors) |

**No defects found.**

## 1. The runs

**Run 1:** Front, then Shift-click Left side and Right side, with Joint `Lipped`. The notes, verbatim:
- `Dovetailed 2 corners, lipped half-blind: 4 tails, 1:8, 1/4" lap, 1/4" lip on the ends and top.`
- `Tails on Left side, Right side.`
- `Front is now 1-1/2" longer.` That is 1/2" to each side's outside face, plus a 1/4" lip at each end.
- `Left side is now 1/4" shorter.` Its front end now ends on the lap plane.

## 2. Readback

| Part | min corner | extents | entries |
|---|---|---|---|
| Front | (−1/4, 0, 0) | 13-1/2 × 6-1/4 × 3/4 | pins ×2: `lip 1/4`, `lap 1/4`, `lipEdges max` (its world top) |
| Back | (0, 0, 16-3/4) | 13 × 6 × 1/2 | through pins ×2 |
| Left side | (0, 0, 1/4) | 1/2 × 6 × 17 | through tails (back); tails with `lip`/`lap` (front) |
| Right side | (12-1/2, 0, 1/4) | 1/2 × 6 × 17 | likewise |

- The front's ends land exactly 1/4" past the sides' outside faces (x 0 and 13). Its top is 1/4" above the sides', and its
  bottom stays on theirs.
- The sides start at z 1/4, the lap plane.
- `checkDesign` returns `[]`.

The pins line, verbatim: `Lipped half-blind dovetails — 4 tails, 1:8, pins 1/4" at the narrow end, 1/2" deep, at the length min
end; this part has the pins, their narrow ends behind a 1/4" lap on its thickness max face; a 1/4" lip past the joint, rabbeted
1/2" deep on its thickness min face at this end and along its width max edge.`

## 4. Re-running

These ran through the store's `dovetailCorners`, the action the panel calls:
- `keep` at slope 6: no part's position or extent moved, and every lip, lap and edge was kept.
- `half-blind`: the Front came back to exactly 13 × 6 at x 0, with no `lip` or `lipEdges` key left. The sides were unchanged
  (still on the lap plane).
- Undo returned the lipped state exactly.

## 3a. By eye — the user, 2026-11-14 (the Plans session)

On the existing `Lipped check` dev project, in the user's Chrome over the tunnel; nothing edited.
- PASS: the lip on both ends and the top (Front, Iso); a Side section through a front corner (rabbet, sockets behind the shoulder);
  X-ray of the Front; Tape snapping onto the rabbets' corners; the `Lip` field alone in its `field-grid-2` row.
- Plans (Claude's screenshot): the key's `A Lipped half-blind dovetails, 4 tails, 1:6, 1/4" lap, 1/4" lip (4×)` line and the
  J-strip tagging read correct; each corner carries two tags (`A A`, `B B`), fu 638's.
- Found: no snap at the side boards' shoulders (the socket floors): fu 870.
- Not shown: the `All round` bottom lip.

## Owed to the user (fu 644)

- The lip on the ends and top, and the rabbets, by eye from the front and in a Section cut through a corner.
- X-ray of the lipped corner.
- Snapping onto the rabbet's corners.
- A print of the Plans sheet.
