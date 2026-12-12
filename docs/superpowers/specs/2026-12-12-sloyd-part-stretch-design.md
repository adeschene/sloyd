# Sloyd — a stretch line for a single part (fu 545) — design

Date 2026-12-12. Follow-up 545 (parametric-resize spec S1). The user picked it ("just dive in"): every call below is Claude's.
No schema change; rollback free.

## Intent

A long part with features along it (an apron with a mortise cheek, a rail with holes, a stretcher with a notch) is resized
today through its Length/Width fields, which grow it at its max end and keep features measured from the min end (inv 64's
`resizeEnd` rebase). Growing it **at a station** — everything past a line moving `+δ`, as the Overall size section does for an
assembly — is only reachable by selecting two or more items. This round shows the same section for one part.

## What exists (measured before writing)

- `stretchPlan(doc, [partId], k, size, line)` already plans a lone part: on the apron table the Top widened 48 → 54 at x 24
  grows the Top alone (`grows=[Top]`, δ 6); a short apron on X refuses with `thicker` ("… would get thicker — the line runs
  through its thickness; move the line."). The store's `stretchItems` takes any non-empty selection.
- The only gate is `StretchSection`'s `extent` memo: `selectedIds.length === 1 && instanceAt(...) === null` → no section.

## Approaches

1. **Reuse the Overall size section for one part (chosen).** Same component, same planner, same preview, guide plane, undo
   and refusals; nothing new to keep in step (inv 64: `stretchPlan` the ONE decider).
2. A "Stretch at" field beside the part's own Length/Width fields, in part terms (from the min end). Rejected: a second
   panel and a second unit of meaning (part ends, which a turn swaps) for one action; the world terms the section already
   uses ("from the left/bottom/back") read the same for a part as for an assembly.
3. A mode on the existing size fields (typing a size arms a line). Rejected: changes what every part's size field does
   (inv 5's commit-on-blur) for the rarer case.

## Design (Claude's calls)

- **C1. Shown for one part** in the single-part panel, inside `EditLock` (inv 47), just after the Size/Position block.
- **C2. Heading `Stretch`** for one part (the part panel already has `Size`; "Overall size" beside it reads as a duplicate).
  An assembly and 2+ items keep `Overall size`.
- **C3. The thickness axis has no field for one part.** The world axis carrying the part's thickness
  (`axisDimensions(b)[k] === 'thickness'`) always refuses (`thicker`), so it is not offered; the two others show. For 2+
  items and an assembly all three stay (a thickness there may be another part's length).
- **C4. Everything else is the section as it is**: the fields show the part's world extent (`itemExtents`, leaned box
  included), the line defaults to the middle, the preview reads `previewText` (`48" → 54": grows Top`), refusals are
  `stretchPart`'s own (lean, compound, tenons, mortises, cuts across the line, …), copies and links refuse through the
  planner's post-conditions, one undo entry.

## Non-goals

A viewport drag handle (fu 548), two axes at once (fu 549), anything new in `stretchPart`.

## Tests

- Panel: one part shows `Stretch` with two fields (the Top: Width (X) 48", Depth (Z) 24"; no Height (Y)); arming X 54" at
  the default middle previews `48" → 54": grows Top`; Stretch applies (Top length 54, one undo restores 48). A part turned
  so its thickness lies on X offers Y and Z. 2+ items still offer three fields under `Overall size`.
- Mutate: drop the thickness filter → the two-field test is red; restore the one-part gate → the shown test is red.

## Verification

Dev server in the user's Chrome: select the apron table's Front apron, stretch it 6" at a station, read the store back,
undo. Production: bundle hash, CSP, `localStorage` cleared.
