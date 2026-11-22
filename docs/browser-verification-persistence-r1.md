# Browser verification — persistence round R1 (fu 871)

2026-11-22, the user's Chrome over the MobaXterm tunnel to the dev server on `localhost:5199`, branch `persistence-r1`
at `6b8f3dcc`. Claude driving claude-in-chrome. Test project: `R1 persistence check`, a duplicate of
`SJC 3-biscuit corner` (left in place, per the dev-profile ruling). Quota was NOT exercised on this profile (jsdom only).

| # | Check | Result |
|---|---|---|
| 1 | Load the page, no edit: the open project's stored bytes and `savedAt` unchanged across a reload, no banner, "Saved locally" | PASS (`SJC 3-biscuit corner`: same length and hash, `savedAt` 3 days old before and after; its menu row still read "3 days ago") |
| 2 | Edit, then leave the page inside the debounce: `+ Add board` and `location.reload()` in the same script (a real `pagehide`) | PASS (4 → 5 parts stored) |
| 3 | Edit, then the page goes hidden inside the debounce (`visibilitychange`) | PASS, by hand (the extension cannot hide a tab): the user clicked `+ Add board` then Ctrl+Tab; a page listener recorded the tab hidden 73 ms after the click with 9 parts already stored (8 → 9). A first try at 1055 ms was inconclusive (past the debounce) and is not counted |
| 4 | One project in two tabs: tab B's boot writes nothing; tab A edits → tab B shows "changed in another tab"; an edit in B (plus a forced `pagehide`) does not overwrite A's version; clicking the project's own row in B loads A's version, clears the banner, "Saved locally" | PASS (stored stayed 7 after B's edit; B showed 7 parts after reopening) |

The original `SJC 3-biscuit corner` was read back afterward: `savedAt` unchanged.
