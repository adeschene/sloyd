# Browser verification — the unused-point note names its reason (fu 1083)

2026-12-14, dev server (`localhost:5199`, the user's Chrome over the MobaXterm tunnel, Claude driving claude-in-chrome; the tab
was in the background, so read through the DOM, not screenshots). Branch `point-note-1083`. A new project, **`fu 1083 check:
point notes`**, left in place (dev rule); parts built through the store's own edit actions (`addBoard`, `updateBoard`,
`addHoleRows`, `addAngleCuts`; every call returned no refusal).

| Part | Row | Expected note (Properties, Holes) | Result |
|---|---|---|---|
| Pin through | 1/4" pin, Through, `point: true` | `The point is kept but not used: only a straight blind hole takes one.`; no Bottom select | pass |
| Cam side | 15 mm cam bore (pointed) paired with an 8 mm bolt bore | `The point is kept but not used: a cam-and-bolt hole keeps a flat bottom.`; no Bottom select | pass |
| Mitered rail | 3/8" blind bore entering the 12° end miter, `point: true` | `The point is kept but not used: a hole entering through an end cut keeps a flat bottom.`; no Bottom select | pass |

Each part showed exactly one point note. Styling unchanged (the same `field-note`).
