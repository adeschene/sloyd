# Browser verification — the leg-copies refusal's own words (fu 1123)

Dev server `localhost:5199` (branch `leg-copies-1123`, `6ae12966`), the user's Chrome over the tunnel, Claude driving
claude-in-chrome, 2026-12-18. A NEW project, `fu 1123 check: leg copies`: the test stool (`stoolDocument()`, four leaning legs,
two linked pairs: Front right + Back left, Front left + Back right) written to JSON and fed to the app's own `⬆ Import…` (the page's
file input given the file in place of the native picker). LEFT on dev; nothing else touched, nothing cleared. Controls used through
the page (the Parts list, Properties' X, the seat's Bore leg sockets and its checkbox); read from the page's text.

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Back left typed to X = -25" (out from under the seat; its own move runs no follow, fu 1120 (c)), the seat selected, "Tenon the legs" ticked (the default), Bore leg sockets pressed | the alert: "Back left is a copy of Front right but stands under no seat, so it can't take the same tenon — move it back under, or unlink it or make it unique first. To bore the sockets alone, clear "Tenon the legs"." | pass |
| 2 | "Tenon the legs" cleared, Bore leg sockets pressed again | no alert; three sockets bored (the three legs under the seat) | pass (3 rows, no message) |

Case (ii) (every copy under a seat, tenons differ) and the plural are covered by `legSockets.test.ts` and `store.test.ts`, not
driven here. The seat-copies refusal (`socketsDisagree`) is unchanged (`store.test.ts`, the two-stools seat test).
