# Browser verification — Add apron `Through` (fu 755)

Run 2026-12-20 on the dev server (localhost:5199, the user's Chrome over the tunnel, Claude driving claude-in-chrome), branch
`apron-through-755` at `24c1758c`. Dev project **`fu 755 check: bench legs`** (left in place): two plumb 1-3/4" × 1-3/4" × 17"
legs, 30" apart (min corners at x = 0 and x = 30). No paid run (Add apron calls no model). Shipped in merge `d8532458` (`index-CJvd0ptC.js`, DEPLOYED 2026-12-20); D9 (linked legs as one Shape) came after this check and is pinned by tests only (`apronThrough.test.ts`).

| # | Step | Expected | Result |
|---|---|---|---|
| 1 | Select both legs; Apron `Joint: Mortise and tenon`; tick `Through` | `Through` beside `Haunched`; on, the `Tenon length` field goes and `Wedged` appears | PASS (screenshot) |
| 2 | Tick `Wedged`; `Add apron` | Apron 31-3/4" (legs' outsides); each tenon 1/4" × 2-1/4" × 1-3/4" (the leg's depth), 2 kerfs 1-5/16" deep, 1/16" wide; each leg one THROUGH mortise with no fault; the design check empty | PASS (the stored project read back: `Left leg`/`Right leg` mortises `[through, []]`, `Apron` length 31.75, check `[]`) |
| 3 | The Apron readout | `Between Left leg and Right leg, top at 17" · through tenons 1/4" × 2-1/4" × 1-3/4" at each end, wedged, offset 1/8" toward the back` | PASS |
| 4 | The viewport, zoomed on the right leg's far face | The tenon's end and its two kerfs show flush in the far face | PASS (by eye, Claude; the user's eye owed with the copy review) |
| 5 | Cut list | Each leg: `Mortise 1/4" × 2-1/4", through, …`; each tenon `… 1-3/4" long … 2 wedge kerfs 1-5/16" deep, 1/16" kerf — make 2 wedges per tenon`; a `Wedges` row of 4 | PASS |
