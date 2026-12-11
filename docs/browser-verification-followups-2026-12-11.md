# Browser verification — follow-ups 2026-12-11 (fu 780, 781)

Dev server `localhost:5199`, the user's Chrome over the MobaXterm tunnel, Claude driving claude-in-chrome, branch
`followups-2026-12-11`, CURRENT_VERSION 54 (no schema change). NEW test projects, left in place (never clear the dev profile).
PLANNED, NOT RUN YET.

| # | Feature | What to do | Pass when |
|---|---|---|---|
| 1 | fu 781, a slot | A splined frame (Spline the miters on two mitered rails), one rail banded on its outside edge with a thin custom tape; in Materials & prices make the tape thick enough to reach the slot, Save | Save refused, the row shows `<Rail>: the thicker edging would run into its spline slot — keep the edging thinner or move the slot first.`; the document and undo stack unchanged |
| 2 | fu 781, short of it | The same, a thickness that stops short of the slot | Saves; no `— check:` on the slot |
| 3 | fu 781, a mortise | A banded part with a hand mortise near the banded edge; thicken the band type across it | Refused, naming `mortise 1` |
| 4 | fu 781, a kept fault | A slot the stored tape already reaches (a `— check:` note on it); thicken the tape further | Saves (the fault was already there) |
| 5 | fu 780 | A frame rail with a spline slot; add a curve (or a stopped profile) whose waste ends EXACTLY on the slot's box | The slot reads `— check:` (meets) in Properties and on the cut list; the joint no longer counts as splined |

Console errors: to read.
