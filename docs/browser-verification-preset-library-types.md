# Browser verification — preset-made hardware types take the library's version (fu 1094)

Branch `library-price-1094` (no schema change), the dev server (`localhost:5199`) in the user's Chrome over the MobaXterm
tunnel, Claude driving claude-in-chrome. No paid calls. Test projects are LEFT in place on dev; never clear the dev profile;
the user's hardware library is read, and changed only by a check that says so (and put back). Overlays closed only by their
own scoped close button. Run 2026-12-15 at 2fc692fe in the user's Chrome: 4/4 PASS. Projects left on dev: `fu 1094 library hinge`, `fu 1094 library bolt`.

## Setup

The library holds `Hinge` (pack 1, 4.5) from earlier use. Check 2 adds `5/16" nuts` (0.25) to the library through
Materials & prices from the fu 1090 check project (`Add to library`), and check 4 removes it again.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | New project, a 1-1/2" part, Add hole > `Hinge cup` (picker `New Hinge type`) | the project's `Hinge` is the library's (pack 1, 4.5); Materials & prices shows no `Not in your library` on it; the row links it | PASS (project `fu 1094 library hinge`): the project `Hinge` is the library entry (its id, pack 1, 4.5); the row links it; Materials & prices shows neither `Not in your library` nor `Differs` |
| 2 | In project `fu 1090 bolt check`, Materials & prices: `Add to library` on `5/16" nuts` (0.25), Save | the library holds `5/16" nuts` at 0.25 | PASS, already in place: `5/16" nuts` at 0.25 was in the library, written by the fu 1090 check 8 price edit (an edited project row auto-writes to the library); its id was that check's project type id |
| 3 | New project, a 1-1/2" part, Add hole > `Bolt and nut` | `5/16" nuts` arrives at 0.25 (the library's id: no `Not in your library`); the bolt and washer at no price | PASS (project `fu 1094 library bolt`): `5/16" nuts` arrived at 0.25 under the library id (no `Not in your library`); the bolt and washer at no price, each `Not in your library`; the Hinge cup picker still read `New Hinge type` |
| 4 | Undo once in that project; then delete `5/16" nuts` from the library (Materials & prices, Your library, Delete, Save) | undo removes the rows, links and all three types; the library is back to its earlier state | PASS: one undo left 0 types, 0 links, 0 rows; `5/16" nuts` deleted from the library (Delete, Save): the library is back to `Hinge` 4.5 and `Pull` 0.75 |
