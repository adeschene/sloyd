# Browser verification — Loose tenon again over linked parts (fu 941)

2026-12-04, the dev server (`localhost:5199`, this branch) in the user's Chrome (claude-in-chrome), on a DUPLICATE of the dev
profile's `Linked loose table (quarter-turned)` (four linked legs, four loose aprons by Add apron): `Linked loose table
(quarter-turned) copy`, left in place. No paid run.

| # | Check | Result |
|---|---|---|
| 1 | Everything selected (Ctrl+A), Loose tenons Auto, `Loose tenon again` | PASS: `Loose-tenoned 8 joints again.` (master refused with `…are linked, but their joints would give them different mortises — unlink them first.`); the four legs still show their link marks |
| 2 | The four legs + `Apron` only, Width 1", Thickness 1/4", `Loose tenon again` | PASS: `Nothing loose-tenoned again. Skipped Apron – Front left: its mortise in Front right also serves Front right – Apron (3) through the shared part; select that joint too, or make the part unique — its old loose tenons are kept. Skipped Apron – Front right: …` (the drafts, copy review fu 945) |
| 3 | Console | PASS: no error or exception (tracking began after checks 1–2) |
| 4 | After the copy review (fu 945), check 2 again | PASS: `Nothing loose-tenoned again. Skipped Apron – Front left: it shares a mortise with Front right – Apron (3) through linked parts; select that joint too, or unlink Front right — its old loose tenons are kept. …`; no console error |
