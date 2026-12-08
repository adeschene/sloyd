# Browser verification — follow-ups branch `followups-2026-12-08` (fu 744, 910)

**Status: OWED.** First attempt 2026-12-08: the dev server answered on the VPS (`curl localhost:5199` 200, branch
`followups-2026-12-08`), but the user's Chrome showed an error page at `localhost:5199` (the MobaXterm tunnel down). Not moved
to headless. Run on the dev server in the user's own Chrome, Claude driving claude-in-chrome. No paid run. Do not clear the dev
profile; leave any test project in place.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 (fu 744) | A plain rail 20" × 3" × 3/4"; Properties → Add tenon; type Width `4`. | The size refusal shows and Add is disabled; NO `Shoulders …` line beside it. Clear the width back to `2-1/2"`: the shoulders line returns (`1/4"` each width side, `1/4"` each thickness side). | |
| 2 (fu 910) | A loose-tenoned carcase or door frame (Loose tenon the joints at Auto); give one part another material. Select a mortised part. | The loose tenon wood still draws in the viewport (X-ray shows it in each joined mortise); the Mortises rows read as paired (read-only, `for a loose tenon into …`); the selection's `Weight` line equals the UNCACHED weight: in the page, import `/src/document/weight.ts`, `/src/document/tree.ts` and the store from the dev server's own module URLs, and compare `weightSentence(selectionWeight(flatDocument(doc), ids), …)` (no joints passed, so `jointFills` recognises them itself) with the displayed text. | |
| 3 (fu 910) | Drag the selected part away from its partner with the gizmo (one undo entry), then undo. | While apart: its mortise rows unlock (editable), the tenon wood is gone. After undo: paired again, wood drawn. No console errors. | |

fu 443, 911 and 975 need no browser check (generation conversion, tests and a measurement).
