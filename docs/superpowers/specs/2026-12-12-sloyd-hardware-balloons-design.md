# Sloyd — keyed Plans balloons for hardware (fu 667) — design

2026-12-12. Status: the user chose fu 667 from the ask-first set and said "Just dive in" (no brainstorm questions): every call
below is **Claude's**, recorded for the user's review. Short design; no schema change (rollback free). BUILT 2026-12-12 on `followups-2026-12-12` and DEPLOYED 2026-12-12 (`a538faa5`, `index-Civt1AW5.js`) on the user's "Yes, merge and deploy" (copy fu 1038 approved as drafted); browser check `docs/browser-verification-followups-2026-12-12.md`.

## Intent

The Plans sheet's Hardware table (fu 406) says what to buy and which holder takes it (`Door: 2 × 2`), but nothing on a drawing
points at it: a reader at the bench has to find "Door" on the exploded view through the cut list's numbers. This round keys the
table's rows to the drawing, the way the cut list's rows are keyed by the exploded view's numbered balloons.

## Goals / non-goals / anti-goals

- **Goal.** Each hardware type held by a DRAWN holder gets a key (`H1`, `H2`, …), printed in a new first column of the Hardware
  table and in ONE balloon on the exploded view, with a leader to each placement that holds it.
- **Non-goals (residue):** tags on the trios (callouts spec R2: the trios carry lettered feature tags, the exploded view balloons
  only); a hardware letter beside a hole row's existing tag; per-hole leaders; the derived Biscuit/Domino/Dowel/Cam lines (their
  joints are already lettered on the trios) and project hardware (nothing drawn to point at); balloons in the viewport or Save image.
- **Anti-goals:**
  - a sheet with no keyed hardware is byte for byte as before: same exploded SVG, same notes, same table (no Key column);
  - any drawn line changes (`drawingIdentity` stays green): balloons are annotation;
  - a key computed in a panel: the table and the figure read ONE derivation and cannot disagree;
  - a part balloon pushed out of its column by a hardware balloon (parts keep priority);
  - the explode slider re-deriving holders on every tick (fu 263): holders memoise on the document.

## Design (all Claude's calls)

1. **Keys** (`hardware.ts`, the ONE hardware home, inv 55; nothing recounted). `hardwareKeys(doc)` reads `hardwareTotals(doc)` in
   its order and keeps the types with at least one drawn placement; they are keyed `H1…Hn` in that order (consecutive over keyed
   types only). A type held only by the project or only through a derived joint line gets no key; its table row's Key cell is
   empty and its "Used by" already says where it is (`Project`, `Biscuit joints`).
2. **Placements.** A placement is one world occurrence of a holder, as world part ids:
   - a PART holding the type (its resolved `hardware`, so a Shape's users and every definition copy count; a link counts only while
     its row is on the part, as `hardwareTotals`): one placement of one id, per world part;
   - an ASSEMBLY whose definition holds it: one placement per placed copy (instance path), its ids every world part under that path
     (a drawer pull lands on the drawer). An assembly with no parts has no placement.
   Memoised per document object.
3. **Anchors.** Each placement anchors as a cut-list row does (`anchorsFor`'s rule over the placement's ids: the part with the most
   visible line, the midpoint of its longest visible segment). A placement with no visible line gets no leader. A key with NO
   visible placement is listed in the existing note: `Not visible in this view: 7, H2.` (keys after numbers). A key's column side
   is its FIRST visible placement's side.
4. **Layout** (`layoutBalloons`). One radius for every balloon on the figure, measured over the numbers AND keys (inv 19: the
   measured string is the drawn string, `H1`, ASCII). Per column, part balloons are kept first (exactly today's choice), keys fill
   the room left; the kept set is packed together in anchor order. A key that does not fit joins `Not ballooned (no room): …`.
5. **Drawing.** A key balloon is a rounded SQUARE (not a circle, so `H1` never reads as a part number) of side `2r`, its label
   centred like a number's, one leader per visible placement from the same elbow, each ending in the leader dot. Print colours as
   the part balloon's ring. The glyph's look is for the user's eye at the browser check.
6. **Table.** When any type is keyed, the table gains a first column `Key` (the cell `H1`, or empty).

## Tests (pinned, each mutated)

Placements over a definition copied twice, a nested definition, a Shape's two users, a mirrored instance, a dangling link; keys
skip project-only types (derived-only types share that path: a counted type is never typed on a part, so it has no placement; not
tested separately, review note); a hardware-free document's exploded SVG and table identical to before; parts keep
priority over keys in a full column; the note lists hidden keys after numbers; the table's Key column only when keyed.

## Copy (review owed before merge: fu 1038)

`Key` (table header); `H1`… (the key); the existing notes with keys appended.

## Residue

fu 1037: hardware keys on the trios (a letter beside a linked hole row's tag), and a leader per hidden placement.
