# Sloyd — stopped chamfers (design)

Date: 2026-11-30. Follow-up 275 (stopped angle cuts: a stopped chamfer, a two-stage taper). Status: the user chose fu 275
from the open feature-sized set, then said "just dive in" (no brainstorm questions): **every ruling below marked
*Claude's call* is Claude's, recorded with its reason for the user's review** (memory: delegates decisions; record them).
No schema change. **Shipped:** plan `docs/superpowers/plans/2026-11-30-sloyd-stopped-chamfers.md`; MERGED and DEPLOYED 2026-11-30 as
`454c5667` on the user's "merge and deploy", after the calls were listed at handoff; the copy review (fu 897, A–G, the user's "use
your suggestions") DEPLOYED as `007fadf7`; browser check 9/9 and the by-eye check PASSED (`docs/browser-verification-stopped-chamfers.md`).
C7's words were superseded by that review (fu 897).

## 1. Purpose

The angle-cuts round (2026-10-12, §1 "Half-space, no stops") made a chamfer an `AngleCut`: one unbounded plane, so it runs
the whole length of its edge. A chamfer that stops short of a leg's mortises, or of a table top's breadboard ends, cannot
be made. Fu 275 also names a two-stage taper.

## 2. Rulings

- **C1 — A stopped chamfer is an edge PROFILE of a new kind, `chamfer`** (*Claude's call*). The profile machinery
  (profile runs spec, chunks a1–c2) already has stopped runs, the router's run-out, following an outline, All round,
  faults, drawings, Plans callouts, Generate/Refine authoring, mirrors and links. Teaching every `AngleCut` reader about
  stops (bodies stay convex, inv 48; touched regions, cut words, joinery refusals, `deepestCorner`, Generate's `angles`)
  would touch far more for the same bench result. Rejected: a stop range on `AngleCut`.
- **C2 — The run-out is the router's** (the user's ruling R5/R9 in the profile runs spec, applied unchanged): a 45°
  chamfer bit with a 1/2" bearing, revolved, leaves a conical run-out. A hand-cut stop (a ramp, a lamb's tongue) is a
  follow-up, not this round.
- **C3 — 45° only, one number** (*Claude's call*, "small v1, then widen"): `size` is the chamfer's width on each face (the
  bit's cut, as a 1/4" chamfer). Stored `{ kind: 'chamfer', size, facing: 'face' }`: no `fillet`, no `depth` key (as a
  thumbnail has no `fillet`). Symmetric, so `facing` is always `'face'` and no Facing control shows. An angled bit
  (22.5°, 15°) or unequal legs are a follow-up.
- **C4 — One form per wood: a profile chamfer that runs End to end on a STRAIGHT side is refused, with words pointing at
  Angles** (*Claude's call*; the advisor's flag, and the user's own R3 in the profile runs spec — "one representation of
  one bench feature"). That wood is exactly an Angles chamfer; two forms of it would split cut-list rows (inv 40) and
  refuse to link (`sameShared`, inv 45). The refusal is a profile FAULT decided in `profileFaults` (inv 53's ONE decider),
  kind `chamfer-full`: authoring refuses it as an ADDED fault; one a later edit causes (a stretch or resize cannot turn a
  station into `through`, so in practice only a hand-edited file) is KEPT and noted. *Amended (final review)*: a curve edit that straightens a side under a following End to end chamfer (e.g. deleting an arch) also reaches it, and is REFUSED as an added fault (inv 53); the refusal words in that context are owed to the copy review with the user (fu 897(d)). **`chamfer-full` is an AUTHORING
  fault only: it never changes what builds** — a stored one builds exactly as an End to end straight profile would (the
  same wood as an Angles chamfer), unlike `stop-off`/`runs-off`/`too-tight`, which fall back or build nothing. Because
  the Add menu withholds a kind whose preset faults, **the chamfer preset is a STOPPED run**, seeded as Run → Stopped
  seeds today (`min(3, L/4)` in from each end). **Allowed:** stopped runs (either
  end), All round, and an End to end run that FOLLOWS a shaped side (`isSwept`) — each is wood Angles cannot make.
  **Accepted residue (recorded, fu below):** All round on a plain rectangle is the same wood as four Angles chamfers
  meeting at their corners; it is allowed (refusing it would refuse the common "chamfer all round a top" request through
  the one control that does it in one row).
  - **For the user's review at handoff:** the alternative (b) is to accept both forms and live with the split rows.
- **C5 — Chamfer joins chunk 1's structural recogniser (`profileFields`), LAST in its order** (*Claude's call*, amended
  in planning: the first draft kept it out, but a straight one-side profile reaches the drawings, feature words and
  regions as a chunk-1 VIEW curve read back through `profileFields`, so a chamfer outside the recogniser would draw and
  print as an anonymous curve, and the Profiles panel builds every kind through it). The byte-for-byte risk is a STORED
  `CurveCut` that is exactly the corner triangle: no writer in any build makes one (the Curves presets and `curveAs` write
  Arch, notch, Bow and Rounded corner; Generate's curve kinds are `arch`, `bow`, `corner`; chunk 1's profiles never had a
  chamfer), so only a hand-edited file can hold one. A test runs every curve writer's output through `profileFields` and
  pins that none reads as a chamfer.
- **C6 — Generate and Refine may author it** (*Claude's call*): `PROFILE_KINDS` feeds the design schema's `kind` enum
  (`generated.ts`), so the kind joins the enum deliberately; one enum value, no new shape (fu 322). The wire form's
  `fillet` and `depth` are written 0 and ignored for a chamfer (the prompt's existing "Write 0 for a field the kind
  ignores"). The prompt learns one line: a chamfer that runs the whole length of a straight edge belongs in `angles`
  (C4's fault is fed back to the model otherwise). **One live compile probe is owed before deploy** (fu 322; a paid run,
  within the 10-per-feature approval).
- **C7 — Words** (*Claude's call*, owed to a copy review): the panel label `Chamfer`; mid-sentence `chamfer`; the cut
  list / Plans text `Chamfer 1/4"` with the run's existing stop words (as `Roundover 1/4"` reads today). The collision with
  Angles' `Chamfer` wording is intended (it is the same bench word); the C4 refusal reads e.g. "A chamfer the whole length
  of a straight edge is an Angles chamfer: add it under Angles, or stop it short of an end".
- **C8 — The two-stage taper half of fu 275 is closed as already expressible**, pinned by a test, not built: a taper may
  start partway (`start`), and two tapers on one face build as the intersection of their half-spaces, so gentle-then-steep
  toward the narrow end (the usual leg) works today. **Residue:** steep-then-gentle is concave and would break inv 48's
  convex bodies — recorded, not built.

## 3. What changes

- `types.ts`: `ProfileKind` gains `'chamfer'`.
- `profiles.ts`: `PROFILE_KINDS`, the words, `canonical` (a triangle: `line(s, 0), line(0, s), line(0, 0)`), `BASE`
  (1/4"), `extents` (`[s, s]`), `profileAsymmetric` (false). the recogniser's `ORDER`, last (C5). `profileFaults`: the
  `chamfer-full` fault (C4).
- Every ternary chain that defaults on kind (`kind === 'thumbnail' ? … : …`, `kind === 'bead' ? …`) names chamfer
  explicitly: the loader (`document.ts`, which today would demand a finite `fillet`), `profileWorld.ts`,
  `profileDesignFaults.ts`, `designDiff.ts`, `curveText.ts`, `curveRefusal.ts`, `Profiles.tsx`. The `Record<ProfileKind,…>`
  tables fail `tsc` until listed (`ruledOutText.ts`, `holeText.ts`, `Profiles.tsx`).
- `generate/prompt.ts`: the chamfer line (C6).
- No change to `AngleCut`, its readers or the Angles panel.

## 4. Verification

- Unit: the loader keeps a chamfer profile and refuses nothing new; no curve writer's output reads as a chamfer, and a chamfer's
  view curve does (C5); `chamfer-full` fires End to end on a straight side and not stopped, All round or
  swept (mutated both ways); words; Generate's converter accepts a stopped chamfer, faults a straight full-length one;
  the two-tapers-on-one-face test (C8); the perf guards unchanged (inv 50: lowered only).
- Browser (the user's Chrome, dev server): a stopped chamfer on a leg's corner between two stations, the conical run-out
  drawn with edge lines stopping at it (inv 16), All round on a top, a chamfer following an arched apron; Plans and cut-list
  words; the C4 refusal's words; a paid Refine round trip keeping a stopped chamfer (and the compile probe, C6).
- `npm run build` and `npm test` green.

## 5. Follow-ups this round leaves

An angled chamfer bit or unequal legs; a hand-cut stop (ramp, lamb's tongue); converting an Angles chamfer to a stopped
one in place ("Stop it"; built as fu 894, spec `2026-12-13-sloyd-stop-chamfer-design.md`); All round on a plain rectangle duplicating four Angles chamfers (C4's residue); the concave
two-stage taper (C8's residue).
