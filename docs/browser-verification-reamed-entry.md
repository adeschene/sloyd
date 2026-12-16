# Browser verification — a reamed bore entering through its end cut, drawn as its cone (fu 1099 (e))

Branch `reamed-entry-1099e` (no schema change; 70), the dev server (`localhost:5199`) in the user's Chrome over the MobaXterm
tunnel, Claude driving claude-in-chrome; modules read through the page's own URLs. No paid calls. One project created with
`storage.createProject(…, { activate: false })`, then opened from the project menu; LEFT in place; the dev profile was not cleared.
Run 2026-12-16 on `da8ff9db`: ALL 5 PASS by Claude; the look is for the user's eye. (The tunnel had dropped when the previous
round's server stopped; the user reconnected it.)

## Setup

`fu 1099e reamed entry check`: three 20 × 3 × 3/4 Pine parts on edge, 6" apart, each with a 12° frame miter at the length max end
and one 3/8" blind bore 2" deep from the miter end at the centre station: **A** reamed 6°, square; **B** reamed 6°, `tiltAlong`
0.1; **C** straight (the control).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Section (front, at 3/8", through A's axis), orthographic Front, A framed | the cone's two walls start ON the miter face and converge to the bottom | PASS |
| 2 | Plans lines in the page (`holeDrawingSegments`, along the thickness) | every line end on the cone (A, B) and none in the waste | PASS: worst off-cone 3.6e-16, none past the miter |
| 3 | Cut-list side band in the page (`buildDiagrams`) | A narrows 0.341" at the miter → 0.165" at the bottom; B its tilted cone; C a straight 3/8" | PASS |
| 4 | The cut list on screen, A's thickness-face diagram | a dashed band narrowing from the miter inward (was a straight band) | PASS |
| 5 | The Plans sheet on screen | drawn, no error; A's and B's key reads "reamed 6° taper (3/16" at the bottom)" | PASS |

Not judged on screen (too small at any framing the app offers): the viewport rim on the miter face and the X-ray void's mouth.
Both are pinned in tests: every rim vertex on the cut face is a mesh vertex (`holeCutMesh.test.ts`), and the void's mouth is on the
cone and the cut plane (`reamedEntry.test.ts`). The user's eye (project `fu 1099e reamed entry check`): PASSED 2026-12-16 ("Looks right; merge and deploy"). Nothing
owed.
