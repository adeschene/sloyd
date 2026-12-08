# Browser verification — X-ray hole voids (fu 830), branch `xray-hole-voids`

**Status: RUN 2026-12-08, 10/10: rows 1–6, 8 and 10 by Claude; rows 7, 9 and 10 passed by the user's eye ("Looks good", then "merge and deploy").** Dev server (`localhost:5199`, branch
`xray-hole-voids`) in the user's own Chrome over the MobaXterm tunnel, Claude driving claude-in-chrome. Store and document modules read
through the page's own `?t=` URLs. Test project LEFT in place: `fu 830 check: X-ray hole voids` (Mitered rail with an entering dowel bore;
Drilled side: 21 shelf pins, 10 through counterbores, 10 countersinks; Breakout: one too-deep row beside a clean one; Cam panel; Screw
block: one blind counterbore, one countersink; Cam block: one cam pair; Joint rail with a dowel bore into a faded Joint leg; one axis
guide). No paid run.

**Incident:** a frame-timing script for row 7 timed out (the tab's `requestAnimationFrame` ran at 1 Hz: Chrome throttling the
window) and kept running in the page, resizing Drilled side and changing the selection for about two minutes; its own undo left the
side at 31-13/16". Restored to 30" by one edit. Nothing else in the project changed (checked: every part present). Lesson: never
await animation frames from a CDP evaluate on the user's tab.

| # | Check | Result |
|---|---|---|
| 1 | Mitered rail selected, X-ray, Front view (the dowel bore inside the wood). | PASS. The bore shows as a faint dark void through the wood; no rim lines on top. From the corner view the bore reads as a tube from its mouth on the miter face. |
| 2 | Drilled side from Top: bores face the camera. X-ray on vs off. | PASS. The zoomed region is identical on and off: no tint on a visible opening. Orbit flicker not checked (the tab's frames were throttled). |
| 3 | Screw block, corner view: counterbore and countersink; Section through the hole centres. | PASS. The visible openings are real (wood-coloured walls); the hidden stepped void, the shanks and the bottoms are faint dark; the step is a ledge, no disc across the bore. Section at 17-1/2": the cut half-bores show real walls, no ghost left on the removed side. |
| 4 | X-ray off; X-ray on with another part selected (block faded); nothing selected. | PASS. No voids in all three. |
| 5 | Breakout: a too-deep row and a clean row, X-ray. | PASS. The too-deep hole has no void and its exit rim draws on top; the clean one shows a short void. |
| 6 | Click inside a visible bore; tape over it. | PASS. With Breakout and Screw block selected (Breakout's ghost drawn), a click inside its bore narrowed the selection to Breakout: the click reached the part. The tape's hover over the bore is its `face-center` point (`[-7, 0.75, 2]`, owner Breakout): holes snap at centres, never rims. A faded part's bore is clickable too. |
| 7 | A drilled part resized in X-ray: no visible slowdown. | PASS by the user's eye. Not measurable from the tab: (1 Hz frames). Unit timings: voids 3.6–5.5 ms against a 21 ms rebuild (42 shelf pins), 7 ms against 34 ms (41 headed holes); a move never rebuilds them (position is not in the memo key). |
| 8 | An axis guide across a hidden bore; a cam pair. | Seen. The guide stays visible, slightly dimmed where it crosses the void (the ghost blends over the opaque line, as the spec expected). The cam's opening is real, the bolt bore a faint void, and the cam's ghost wall shows faintly across the bolt's window (accepted in the spec). |
| 9 | Tone and opacity (`#2b2b2b`, 0.35). | PASS by the user's eye: kept as is. |
| 10 | (Final review, Minor 2) Joint rail selected, its dowel bore buried against the faded Joint leg in front. | PASS by Claude's eye: the bore reads as a void through the rail, its mouth seen through the faded leg. The selected-colour rim on top (SM-R16's old cue) is gone, by design. For the user's eye too. |
