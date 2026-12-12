# Browser verification: mortise-and-tenon Plans callouts (fu 714)

Date 2026-12-12. Dev server `localhost:5199` (branch `mortise-tenon-callouts` at `cc98558a`), the user's Chrome over the tunnel,
Claude driving claude-in-chrome. Screenshots came back blank (the window off screen, as on 2026-12-12's wedge check), so every check
was read from the DOM: the Plans key's `li` lines and the trio SVGs' tag `text`. Existing dev projects were opened and their Plans
sheet read only; nothing was edited.

| # | Project | Expected | Seen | Result |
|---|---|---|---|---|
| 1 | Apron tenons posts linked (linked posts, 4 rails) | one joint line, one instance per WORLD joint; the posts' unused mortises keep plain lines | `A Mortise and tenon 1/4" × 2-1/4": tenon 5/8" long — length includes it; mortise 11/16" deep (8×)`, eight `A` tags; B–E the unused mortises, plain, `(2×)` each | PASS |
| 2 | Haunched tenons check | haunch and stepped slot clauses on the joint line | `A Mortise and tenon 1/4" × 2-1/4": tenon 5/8" long — length includes it, with a 3/16" haunch to the top edge; mortise 11/16" deep, with a 1/2" haunch slot at the top end, 1/4" deep (8×)` | PASS |
| 3 | Through tenons check 2 copy (wedged through) | kerf clause, relation, `mortise through`; a stray mortise plain | `A Mortise and tenon 5/16" × 2-1/2": tenon 1-3/4" long — length includes it, 2 wedge kerfs 1-5/16" deep, 1/16" kerf — make 2 wedges per tenon, flush; mortise through (2×)`; `B Mortise 1/4" × 1" × 5/8" deep …` plain | PASS |
| 4 | Apron tenons check mm (raked) | metric; shoulders and chopping words | `B Mortise and tenon 6 mm × 57 mm: tenon 12 mm long — length includes it; shoulders at the end-cut angle; mortise 14 mm deep, chopped 11.9° off square on a 4.0° sightline from the length, depth measured along the bit, turned -8.0° (2×)`; unseated mortises C, D plain | PASS |
| 5 | fu 719 tenoned stool copy; LT callouts tenoned stool | two joint sizes, two letters, `(4×)` each | `B … (4×)` and `E … (4×)` in both | PASS |
| 6 | Console | no errors | none | PASS |

**Tag placement (spec §8 call 7):** on project 1 the eight `A` tags sit in two clusters of four (each about 40 px across), one cluster
per pair of legs, since the near and far joints coincide in the view. Each joint keeps its own tag (pushed clear), as box-joint
corners do. Later in the session screenshots worked: in the Front view the eight `A` tags fan out four to a top corner, clear and
readable; Side and Plan carry none. **The user's ruling (2026-12-12): keep one tag per joint.**

**Copy review fu 1056 (2026-12-12, branch `copy-1056`):** on the dev server, Through tenons check 2 copy now reads `A Mortise and tenon
5/16" × 2-1/2": tenon 1-3/4" long — length includes it, 2 wedge kerfs 1-5/16" deep, 1/16" kerf — make 2 wedges per tenon; mortise
through; tenon flush with the far face (2×)`; a blind joint (Apron tenons check mm) is unchanged. PASS.
