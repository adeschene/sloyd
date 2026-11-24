# Browser verification — code review R13, field contracts in panels (fu 884)

2026-11-24, the dev server (`localhost:5199`) in the user's Chrome over the tunnel, Claude driving; branch `fields-r13`.

Project left in place (dev rule): **R13 fields** (one part, Side 24" × 6" × 3/4"; switched to metric by check 5).

| # | Check | Result |
|---|---|---|
| 1 | Properties Length: typed `20000` and Enter (past the 10,000" limit). The banner says the change was not made, and the FIELD shows the stored `24"` (it once kept `20000`) | PASS |
| 2 | Focus on the Grain runs select (opened, then Escape to close the list), Ctrl+Z: the app's undo ran (the part's last edit undone, one entry moved to redo) | PASS |
| 3 | Exploded (0.5), the cut list's Saw kerf field is inside a disabled fieldset and shows the stored `1/8"` | PASS |
| 4 | Not exploded: kerf focused, `1/4` typed, Escape: the field reverts to `1/8"`, the stored kerf is unchanged and the cut list stays OPEN; a second Escape (focus on the page) closes it | PASS |
| 5 | A metric project: Materials & prices opened from the cut list, Save with nothing touched: no field invalid, Save enabled; the browser's price settings and material library are byte-identical afterwards (only the project index's save time for this project moved, from the units switch's autosave); no undo entry | PASS |

Note on driving: two real-mouse triple-clicks on the kerf field did not focus it (the keys went to `<body>`, and Escape there closed the
sheet, which is correct); check 4 focused the field from script and then sent real key presses.
