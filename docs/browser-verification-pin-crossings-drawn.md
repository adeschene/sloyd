# Browser verification — pin crossings drawn (fu 1122 D6)

Dev server `localhost:5199` (branch `pin-crossings-drawn-d6`, `7e672290`), Chrome driven by claude-in-chrome, 2026-12-18. The
dev profile's open project, "fu 1120 check: stale turn pins" (the staked stool: a seat with tilted sockets, old and new, and their
pins). No localStorage cleared; nothing edited. The sheets are small at page scale, so each figure was magnified in the page
(its SVG enlarged with a style change, restored afterward). Rows 3–4 used a second existing project; no project was created.

| Row | What | Result |
|---|---|---|
| 1 | Plans, the seat's plan view (hidden lines on), magnified 4×, two sockets zoomed | PASS (coarse): each pin's dashed pair runs in from the seat's edge, stops at its socket's wall and resumes past it (a stopped pin's short far piece and bottom); no pin line across a socket. The loops project onto the socket's own circle in plan. |
| 2 | Cut list, the seat's "Length face — min side" diagram, magnified | PASS (coarse): each pin's band stops at the slanted socket band it crosses and resumes past it; no pin band runs through a socket. |
| 3 | A drawbore mortise, Plans: the existing dev project "fu 1105 check: diagram pins" (Leg pinned, Leg corner pair; opened, not edited), page reloaded first at `a9c559e6` (it was open while the review fix and its mutations touched `diagram.ts`); the views magnified, the single pin and the pair zoomed | PASS (coarse): each pin's pair stops at the mortise's cheek lines and resumes past them; seen square to the pin, the loops lie edge-on on the cheeks (R2); no pin line across the mortise. |
| 4 | The same, Cut list: Leg corner pair's "Width face — min side" diagram, magnified | PASS (coarse): both pins' bands stop at the mortise rectangle and resume past it. |

Owed: the look is the user's eye (rows 1–2 at print scale).
