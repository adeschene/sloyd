# Browser verification: follow-ups 2026-12-10e (fu 719; 794 + 809, 629, 634 unit-tested only)

2026-12-10, on the dev server (`localhost:5199`, serving the branch's source from disk: `refitAt` and `shortened` confirmed in the
served `aprons.ts`) in the user's own Chrome over the MobaXterm tunnel, Claude driving via claude-in-chrome, branch
`followups-2026-12-10e` (`010da3a1`). One NEW project, left in place (dev rule); the document set up through the app's own `?t=` store
(`replaceDocument`, `setLean`, `levelEnds`), the two Fits real clicks in the Apron section, results read from the store and the page.
Schema 52.

## fu 719: "fu 719 check: tenoned stool, re-raked 8° → 10°"

The square stool with its four tenoned aprons at the defaults (1/2" tenons). All four legs re-raked 8° → 10° (keep sign), then Level
the ends on Front right and Front left. Apron selected: the readout says it no longer fits. **Fit the apron again**: no alert; the
note `Fitted with the tenons shortened to 7/16", so the mortises clear.` under the readout, which now reads `… tenons 1/4" × 2-1/4" ×
7/16" at each end …`. Apron and Apron (1) tenons 7/16", Apron (2) and (3) still 1/2". (Before the fix: `Front left's mortise would meet
another mortise …`.) PASS. Apron (2) selected (stale) → **Fit the apron again**: no alert, no note (its 1/2" fit); all four aprons
seated; `checkDesign` clean. PASS. Retiring the note by an undo is pinned in `Apron.test.tsx` (not repeated here).

## Not checked in the browser

fu 794 + 809 (weights), 629 (a placed dimension's axis on a turn) and 634 (linking turns a curved part with profiles or bands) change
document-level results only, each pinned by mutation-tested unit tests; no new UI.
