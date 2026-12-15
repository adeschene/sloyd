# Browser verification — a bolt type declares its length (fu 1093)

Branch `bolt-length-1093` (SCHEMA 66), the dev server (`localhost:5199`) in the user's Chrome over the MobaXterm tunnel,
Claude driving claude-in-chrome. No paid calls. Test projects are LEFT in place on dev; never clear the dev profile; the
user's hardware library is read, and changed only by check 7, which puts it back. Overlays closed only by their own scoped close button. A project saved at
66 is refused by any production build until this round ships: the check uses NEW projects only.
Run 2026-12-15 at `41377c53` (the dev server restarted after the VPS reboot) in the user's Chrome: 8/8 PASS. Projects left on dev:
`fu 1093 bolt length` (thickness 2", the short note showing), `fu 1090 bolt check copy`.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | New project `fu 1093 bolt length`, one part 1-1/2" thick, Add hole > `Bolt and nut` | the row's Takes links `5/16" × 1" hex bolts`, nuts, washers; no bolt note || PASS: the row links `5/16" × 1" hex bolts`, `5/16" nuts`, `5/16" washers`; no note |
| 2 | Thickness to 2" | under Takes: `This 1" bolt is now too short to take the washer and nut.` and a button `Use 1-1/2" bolts` || PASS: the note in those words; the button reads `Use 1-1/2" bolts`, accessible name `Use 1-1/2" bolts on this row` |
| 3 | Click `Use 1-1/2" bolts` | the row links `5/16" × 1-1/2" hex bolts` (new type), the nut and washer kept, the 1" type kept in Hardware; the note gone || PASS: the row links `5/16" × 1-1/2" hex bolts` with the nut and washer; the 1" type kept (offered under Add hardware); the note gone |
| 4 | Undo once | back to the 1" link and the note; the 1-1/2" type gone || PASS: one undo: the 1" link and the note back; no 1-1/2" type left |
| 5 | Thickness back to 1-1/2" (note gone), then to 1-1/4" | `This 1" bolt now stands out past the far counterbore.` and `Use 3/4" bolts` || PASS: no note at 1-1/2"; at 1-1/4" `This 1" bolt now stands out past the far counterbore.` and `Use 3/4" bolts` |
| 6 | Thickness 1-1/2", units to mm (Settings) | no note || PASS: units mm (mm pressed), thickness 1-1/2": no note |
| 7 | Materials & prices: price the 1" bolt type (0.30), Save; thickness to 2". Then, if the save wrote the bolt to Your library (an edited project row does, fu 1094 check 2), Delete it there and Save | the note still shows (the declaration survived the save); the library back as it was (`Hinge` 4.5, `Pull` 0.75) || PASS: the save wrote the bolt to Your library at 0.3 WITH its `bolt` declaration; at 2" the note still shows; the library entry was then deleted from the copy project of check 8 (Materials & prices, Your library, Delete, Save): the library is `Hinge` 4.5, `Pull` 0.75 again |
| 8 | Duplicate an older project with a Bolt and nut row (`fu 1090 bolt check`), and in the COPY change the bolted part's thickness past the window | no note (an undeclared type is never judged); the original is untouched || PASS (project `fu 1090 bolt check copy`): at 2" thick the undeclared 1" bolt shows no note; the original untouched |

## fu 1095 (the note in the bolt's own system), branch `bolt-residue-1095-1096`

Run 2026-12-15 at `bd131500` in the user's Chrome: 2/2 PASS. Project left on dev: `fu 1095 M8 note`. fu 1096 (a minted name beside a
skipped library entry) is pinned by unit tests only: reaching it needs a library entry renamed against its declaration, and the
library is the user's.

| # | Check | Expected | Result |
|---|---|---|---|
| 9 | New project `fu 1095 M8 note` in mm, a 38 mm part, Add hole > `Bolt and nut`; then units to in, thickness 2" | the row links `M8 × 25 mm hex bolts`; at 2" the note reads `This 25 mm bolt is now too short to take the washer and nut.` and the button `Use 40 mm bolts` (not inches) | PASS: exactly those words; accessible name `Use 40 mm bolts on this row` |
| 10 | Click `Use 40 mm bolts` | the row links `M8 × 40 mm hex bolts`, matching the button; the note gone | PASS |
