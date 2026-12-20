# Add apron `Through` (fu 755) — design

Status: DEPLOYED 2026-12-20 (merge `d8532458`, `index-CJvd0ptC.js`; browser 5/5 PASS; full suite and mutations: fu 755's Status line); built on branch `apron-through-755` (the user: "Go with 755, use your best judgement"; every decision below is
Claude's call, recorded for the user's review). No schema change: every field written already exists (schema 38's `Mortise.through`,
`RectTenon.wedges` and kin).

## Intent

Add apron's `Mortise and tenon` joint makes BLIND mortises only (through-tenons spec §6.3: "No `Through` choice on Add apron").
A through tenon (and a wedged one) is the textbook joint for a bench, a trestle or a frame where the joint is a feature, and Sloyd
already stores, draws, judges and keeps one (inv 67; Fit the apron again keeps a hand-made through mortise and its kerfs, TT-R1).
Only the planner's own option was missing.

## Approaches

1. **A `Through` checkbox on the tenon branch (picked).** The planner sizes each tenon to its leg; one more checkbox for kerfs.
2. A `Through` choice in a Joint select of its own. More UI for the same plan; a through tenon is still a mortise and tenon.
3. Leave Add blind and tell people to edit by hand. Today's state: four edits per apron (two tenons, two mortises), the problem.

## Decisions (Claude's calls)

- **D1 — the option.** Under `Joint: Mortise and tenon`, a `Through` checkbox, default off. Off: the plan is byte for byte today's
  (pinned: `through: false` and `wedged` without `through` plan exactly as absent).
- **D2 — the length.** Through, each end's tenon runs its leg's WHOLE depth along the tenon's axis: the through mortise Add plans
  there (`mortiseFor`, `through: true`), measured by THE depth reader (`mortiseDepth`). Flush with the far face, end by end (a 2" leg
  and a 1-1/2" leg give a 2" and a 1-1/2" tenon). The `Tenon length` field is hidden (its refusal dropped with it) and a typed length
  is not read. No proud allowance: a project's proud allowance is a cut-list matter for corner joints (inv 72); proud through tenons are
  left to a hand edit.
- **D3 — wedges.** With `Through` on, a `Wedged` checkbox (default off): two kerfs per tenon at the hand section's defaults (kerf
  1/16", 2 mm metric; depth 3/4 of the tenon's length rounded down), now ONE home, `wedgeDefaults` in `aprons.ts` (the Tenons section
  imports it). Count, depth and width are edited afterwards in the Tenons section, as any wedged tenon.
- **D4 — leaning legs refuse.** A leg whose through mortise would tilt or twist (a raked or splayed leg) refuses:
  `<leg> leans, so a through tenon can't come out flush — use a blind tenon there.` A square tip cannot lie flush on a face it meets at an
  angle. Blind tenons on such legs are unchanged.
- **D5 — haunched and through together** is allowed: the haunch pocket stays blind (through-tenons spec §4.3), `haunchDepth` the haunch
  length plus the clearance, as a blind plan's.
- **D6 — the readout** says `through tenons … at each end`, then `, wedged` when both are; a hand-edited apron with one end of either
  says `, one end through` / `, one end wedged`. A blind apron's readout is unchanged (`FoundTenonApron` gained `through` and `wedged`).
- **D7 — two through aprons at one leg and one height** meet inside the leg; the second refuses with the existing sentence
  (`… mortise would meet another mortise — choose a different height, or a smaller tenon.`). Lower, it plans. Measured; no new rule.
- **D8 — linked legs** refuse an offset tenon exactly as a blind one does (`apronLinkedOutsides`); Fit the apron again keeps a through
  apron through (and its kerfs) after a leg moves, through the existing `keep.depths: 'through'` path.
- **D9 — legs that share one Shape** (Generate links a table's four legs as one) put both ends' through mortises in the same stored
  part, from opposite faces: one hole, which `seatedInMortise` does not seat (a tenon is seated only entering at the mouth face). They
  refuse in their own words: `<leg> is linked to the other end's leg, so their through mortises would be one hole cut from both faces —
  unlink the legs, or use blind tenons.` Judged on the final lists, only between this Add's own new mortises; every other meet (another
  mortise, a hole) keeps today's words. Found by the advisor's probe after the first build; the real fix (a through mortise entered from
  either face) widens an inv 67 recogniser: fu 1131, ask first. Cost: Through does not work on a Generated table's linked legs until then.

## Not changed

Generate, Refine and joinery: a mortised leg is kept whole by Refine and left alone by joinery already (`keptWhole`, inv 41). The flare
(fu 750), fox wedging (753) and through round tenons (754) stay open.

## Verification

`src/document/apronThrough.test.ts` (16), two panel tests in `src/panels/Apron.test.tsx`; mutation-tested; a browser check on the dev
server (`docs/browser-verification-apron-through.md`): no paid run (Add apron calls no model).
