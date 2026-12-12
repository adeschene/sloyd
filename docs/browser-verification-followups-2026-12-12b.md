# Browser verification — follow-ups 2026-12-12b (fu 1039, 1041, 1042)

2026-12-12, dev server (`localhost:5199`, branch `followups-2026-12-12b` at `df212ab7`), the user's own Chrome over the tunnel, Claude
driving claude-in-chrome; state read from `localStorage`. Test projects `fu 1039 check A: built-in tape` and `fu 1041 check B: edging
wood` are LEFT in place (dev rule), as are the browser-wide entries they wrote: the remembered `Iron-on veneer` ($0.35/ft), `Check 1041
edging` (its library copy hand-pointed at `Check sapele`, 5/16"), `Check tape` (new, unpriced) and the renamed `Check tape old`.

| # | Check | Result |
|---|---|---|
| 1 | (fu 1039) New project A, Materials & prices: the untouched Iron-on veneer row has no library note. Price 0.35 typed → `Not in your library` + Add to library appears; Save → `sloyd.bandTypes.v1` holds `band-iron-on` at 0.35 | PASS |
| 2 | (fu 1039) New project B (through the project menu, after A's Save): its Iron-on veneer reads 0.35, no note | PASS |
| 3 | (fu 1041) B: a solid `Check 1041 edging` on maple, saved (written to the library); the library copy pointed at `Check sapele` (a material-library wood B lacks) and 5/16", page reloaded: B's row reads `Differs from your library` + `Use library version` (was: no button) | PASS |
| 4 | (fu 1041) Use library version → Material reads `Check sapele`, the row reads `Check sapele comes into this project on Save.`; Save → B's materials hold Check sapele and the edging names it at 5/16" | PASS |
| 5 | (fu 1041) Undo (cut list closed: it is modal) → the edging is back on maple 1/4" and the wood is gone, in ONE step; Redo restores both | PASS |
| 6 | (fu 1042) B: a new tape named `Check tape` reads `Your library has another band type called "Check tape"` (the library row reads `Same name as a project band type`); renaming the library row to `Check tape old` in the same dialog clears both notes at once; ONE Save → the library holds `Check tape old` (0.3) and the new `Check tape` | PASS |

No console errors. Seen on the way (not a fault): the materials and hardware libraries' fu 1042 paths are pinned by unit tests only
(the same helper).
