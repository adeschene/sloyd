# Browser verification — follow-ups branch `followups-2026-12-09l` (fu 550)

**Status: RUN 2026-12-09, 4/4 PASS; MERGED `6e4fe938`, DEPLOYED 2026-12-09.** Run on the dev server (`localhost:5199`, branch `followups-2026-12-09l`) in the
user's own Chrome over the MobaXterm tunnel, Claude driving claude-in-chrome. No paid run. One new project, `fu 550 check: rounded
top with an All round roundover (2026-12-09)`: a 30 × 18 × 3/4 Top with four 2" rounded corners, grouped as `Assembly 1` (the
Overall size section shows for an assembly), a 1/4" roundover added through the Profiles panel (a scripted one was dropped by the
loader, so the first pass of rows 1–3 exercised the curves alone and was re-run with the profile); LEFT in place, its profile left
Stopped by row 4.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 (grow) | Run All round; Width (X) 30 → 36 at the middle. | Preview `30" → 36": grows Top · moves 0 · 0 stay`; the top 36" long, the corners round, the roundover continuous. | PASS. |
| 2 (shrink) | Depth (Z) 18 → 14 at the middle. | 14" deep, the same corners, the roundover continuous. | PASS. |
| 3 (collapse) | Depth 14 → 4, line 2" from the back (the whole straight run between the arcs). | Full-round ends, the roundover running round them, nothing broken. | PASS. |
| 4 (refusal) | Undo to 30 × 18; Run → Stopped; Width 30 → 36. | `Top has curves and a Stopped profile, so it can't be stretched — move the line off it.`; Stretch disabled. | PASS. |

The new sentence APPROVED by the user 2026-12-09; nothing owed.
