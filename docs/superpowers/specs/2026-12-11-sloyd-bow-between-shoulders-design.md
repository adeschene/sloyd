# Sloyd — a Bow or Rounded corner between the shoulders (fu 417)

Date: 2026-12-11. Status: APPROVED by the user 2026-12-11 ("Approved, go ahead"), with Claude's calls as listed. SHIPPED: merged `f1d36891`, DEPLOYED 2026-12-11 (`index-xq4kBcK3.js`); browser check `docs/browser-verification-bow-between-shoulders.md`.

## Intent

A bowed rail that joinery tenons (or stop-dadoes) at the end its Bow is measured from stops reading as a Bow. Joinery grows
the end; `rebaseCurves` shifts the curve's numbers so its waste stays on the same wood; `start` is no longer `[0, 0]`, and
`bowFields` / `cornerFields` return null. The person then sees "Curve cut" with Remove only on the Curves row, "Curve: 1 arc
and 3 lines" in the Plans key, and a bench line without its preset words. At the far end the Bow keeps its kind but spans
short of the grown edge, and a Rise edit refits it ACROSS the tenon (wrong wood). Geometry, the joint gate and unjoin are
correct (fu 417). The fix is in how the curve is READ and how an edit WRITES it. (Builder check: "the far end keeps its
kind" holds only for a Bow measured from MIN. A mirrored Bow, measured from MAX, reads as "Curve cut" whichever end is
joined: its far end breaks the whole-edge test, `curves.ts` ~777, and its near end the `start` test, ~771.)

The user's ruling (2026-12-11): **a Bow on a joined rail runs between the shoulders** (B), and **a curve whose ends do not
land on the shoulders is read literally, at its stored offset** (A, the fallback). Shoulders are read **off the part
itself** (approach 1 below).

## Goals

1. A Bow whose run is exactly shoulder to shoulder (or shoulder to a plain end) reads as a Bow everywhere a person reads it
   — the Curves row (Kind, Through, Side, Rise), the bench line, the Plans key, refusal and hole-fault words — and says it
   runs between the shoulders.
2. Every Bow edit and the Bow preset write it over the part's RUN (shoulder to shoulder, or to the edge's end where an end
   has no shoulder). A Rise edit never stretches a Bow across a tenon.
3. A Rounded corner whose corner sits on a shoulder reads as a Rounded corner "at the shoulder"; the corner writers (preset,
   the Corner select) place it at the run's end.
4. A Bow or corner at an offset that matches no shoulder (a dadoed end, a stretched part, a hand edit) reads literally: a
   Bow (or Rounded corner) with its start stated, and an edit KEEPS its stored start and span.
5. A document with no offset curve and no end shoulder is byte for byte as before, in every output.

## Non-goals

- **No schema change, nothing stored.** A shoulder is derived every time; no field marks a curve as "between the shoulders".
- **Dadoed ends** (the shoulder is the receiver's face, not on the rail): fallback A only. Reading shoulders from the whole
  project was approach 2, declined.
- **The model-facing forms are unchanged**: Generate's and Refine's design form (`curveWorld.ts`), `curveDesignFaults.ts`
  and Refine's curve carry (`generated.ts` `restoreCurves`) produce byte-identical output. A curve with an offset start has
  no design form today (`worldOf` returns null for it) and still has none.
- No change to `rebaseCurves`, joinery, unjoin, stretch, or `resizeEnd` geometry. A plain resize still leaves a Bow short of
  the new edge with today's note (only now the refit runs to the run, not across a tenon).
- No new joint or check behaviour; fu 415's gate is untouched.

## Anti-goals (a failure even if it works)

- A read that changes wood: a Bow written over the run must be the same waste the stored curve was, to the last bit, when the
  curve already spans the run (a refit at the same rise is a no-op write, not a 1-ulp drift that creates an undo entry).
- A Rise edit that moves a fallback (offset) curve.
- Any change to a model-facing string or design form.

## Approaches (decided)

1. **Shoulders off the part itself (CHOSEN).** One new home reads each end's shoulder from the part's own features: the
   rectangular waste cuts joinery's tenon (or a stopped dado's notch) leaves at the end, a stored rect tenon, a round tenon.
   Readers stay per part. Cost: a plain dado leaves nothing on the rail, so a dadoed Bow falls back to A.
2. Shoulders from the whole project (the end entering another part). Covers dados, but every person-facing curve reader would
   need the document and world positions, and two identical rails could print differently. Declined.
3. A stored marker written by joinery. A schema bump storing a derived fact that goes stale on unjoin or a hand edit. Declined.

## Design

### D1. `document/shoulders.ts` — THE shoulder home (new)

`endShoulder(b, d, end): number | null` — the local coordinate along dimension `d` (measured from `d`'s MIN, as stored
geometry is) of the shoulder at `end`, or null. Sources, all part-local:

- (a) **A tenon-shaped end, cut back on the curve's edge.** The shoulder is asked for ONE edge: `endShoulder(b, d, end,
  edge)`, where `edge` is the face the curve sits on (`{ dim, side }`, the in-face dimension that is not `d`). Take the
  part's stock-removing rectangular cuts (`cutsThatRemoveStock`) whose region along `d` reaches that end face, spans less than
  the whole of `d`, and reaches the `edge` face. There must be at least one, and ALL of them must share one inner bound `s`
  along `d` (D6 tolerance). The stock left in the end slab past `s` must also be ONE rectangle (a tenon) or nothing. Then `s`
  is the shoulder. Anything else gives nothing: cuts that disagree, a remainder in pieces, or no cut on the curve's edge.
  What this admits and refuses (Claude's call, builder check Q2):
  - Admitted: joinery's mortise-tenon, whose shoulder wastes cut both width edges, and a hand-cut tenon of the same shape.
  - Admitted: a stopped dado's notch, but only when the notch is on the curve's edge.
  - Refused: box-joint sockets, because the remainder is in pieces.
  - Refused: a full-length rabbet or groove along a long edge, because it does not cut the curve's edge back at the end.
  - Refused: a notch on the opposite edge, for the same reason.
  - Refused: a half-lap that leaves the curve's edge whole.
- (b) **A stored rect tenon at that end** (`rectTenonAt`; length ends only; FAULTED OR NOT, because the tenon's length
  declares the shoulder, and a whole-edge Bow is exactly what faults it: `tenonFaults` `meets-feature`): its shoulder (the shoulder plane's position on a
  square end; on an end with an angle cut, the builder takes the plane's foot on the edge the curve sits on, or null if that
  is not well defined — the builder's call, recorded).
- (c) **A round tenon at that end** (`tenonAt`, `shoulderAt` in `roundTenons.ts`; length ends only; faulted or not, as (b)).

If two sources both give a shoulder at one end and they disagree, the end has none (null). A part with none of these has no
shoulder anywhere (fast path: no cuts, no tenons → null without work, so the byte-for-byte goal costs nothing).

`runOf(b, d, edge): [lo, hi]` — `[endShoulder(b, d, 'min', edge) ?? 0, endShoulder(b, d, 'max', edge) ?? b[d]]`, and
`hasShoulder` when either end gave one. These two are the only exports most callers need.

Layer: `document`; imports cuts, rect tenons, round tenons; nothing imports it from below. Add it to `docs/module-map.md`'s
ONE-homes table.

### D2. The Bow reader (`bowFields`) widens

Today: start `[0, 0]`, any span from MIN; from MAX only at the whole edge. New: the same four-segment shape **at any start
offset along `along`** (the across coordinate stays 0), from either end. `BowFields` gains:

- `start?: number` — the offset from the stored end, present only when non-zero (so every existing read is identical);
- `run?: 'shoulders'` — present when the Bow's extent, mapped to MIN-measured coordinates, equals `runOf(b, along)` (D6
  tolerance) AND `hasShoulder`. A whole-edge Bow on a part with no shoulder has neither field (today's Bow).

**From MAX** (Claude's call, builder check: the draft contradicted itself). A MAX-measured Bow is read at ANY start, like a
MIN-measured one: the whole edge, the run, or literal. `from: 'max'` no longer implies the whole edge. The builder audits
every reader of `from` (today it is only ever written back, never chosen: `curves.ts` ~747). A MAX-measured literal Bow's
words name the max end. Both ends of a MAX-measured Bow are tested joined.

Three cases a person sees:

| Case | Condition | Reads as |
|---|---|---|
| Whole edge | no `start`, span = edge, no shoulder | today's Bow |
| Between the shoulders | `run: 'shoulders'` | Bow, "between the shoulders" |
| Across the shoulders | no `start` (start 0), a shoulder exists, extent ≠ run | Bow, with a note that it runs past the shoulders |
| Literal (fallback A) | a non-zero `start`, extent ≠ run | Bow, with its start and span stated |

Today's "start 0, span short of the edge" (a resize) on a part with no shoulder stays as today: a Bow with the "Spans … —
change the Rise to refit it" note.

**Across the shoulders** (Claude's call, builder check Q1): a start-0 Bow on a part with a shoulder. Today's preset writes
exactly this when a Bow is added after joinery (`bowAt`, `span: b[along]`), so saved projects hold it. Today every edit of a
start-0 Bow already refits it (P2), so the same rule applies, with the run as the new target. Its next edit moves it onto the
run, and the row says so beforehand. Only a NON-ZERO start that misses the run is literal and keeps its place. Goal 2 holds:
no edit ever writes a Bow across a tenon.

### D3. The corner reader (`cornerFields`) widens

Same idea: the three-segment quarter circle at a start offset along u or v (one of them; the corner point stays on the
edge). `cornerFields` now needs the board (callers have it). `CornerFields` gains `start?` (`{ dim, at }`, present only when
non-zero) and `atShoulder?: true` when `at` equals that end's `endShoulder` (D6). The builder checks the waste on the end side
of the corner point is wood the shoulder's waste already removed (fu 415's gate makes it so for joinery); if not, the corner
reads literally.

### D4. Writers

- `bowCurve` takes the optional `start` and writes it (the numbers measured from the stored end). With no `start` it is byte
  for byte today's writer.
- **The run rule** (replaces P2's "write at the edge length" for every Bow WRITE): a Bow edit (Rise, Through, Side) or the
  Bow preset or a kind change to Bow writes over `runOf(b, along)`. On a part with no shoulder that is the whole edge: today's
  behaviour exactly.
- **Fallback A keeps its place**: an edit to a literal Bow (a non-zero start that misses the run) keeps its stored `start` and span; only the edited field
  changes. The row says so (D5).
- A Bow already over the run, re-written at the same rise, must come back as the same stored numbers (anti-goal 1). The
  builder writes the run's ends as the stored ends when they are within D6 of them.
- Corners: the Rounded corner preset, Rounded corners (all four), the Corner select and a kind change to corner place the
  corner at the run's end on the `along` dimension (the shoulder when there is one); a literal corner's Radius edit keeps its
  start.
- `curvePlacement` / `curveAs` carry the run through, so a kind change from Arch to Bow on a tenoned rail lands between the
  shoulders.

### D5. What the person reads (wording: a proposal, for the user's copy review)

- **Curves row**: label `Bow` / `Rounded corner` in all three cases. Between the shoulders: a note `Runs between the
  shoulders.` Literal: a note `Starts <start> from the <along> <from> <end> — not on a shoulder; edits keep its place.`
  Today's short-Bow note keeps its text but its refit now targets the run.
- **Bench line** (`curveText.ts`): between the shoulders `Bow <edge> <rise> between the shoulders (radius <r>)`; literal
  `Bow <edge> <rise> from <a> to <b> from the <along> <from> <end> (radius <r>)`; corner at a shoulder `Round the corner of
  <edge> at the <along> <from> shoulder to a <r> radius`; literal corner `… <start> from the <along> <from> <end> …`.
- **Plans key** (`featureKeys.ts`): unchanged form `Bow <rise> over <span>`, `Rounded corner, <r> radius` — it now reads.
  The four-corner collapse (`curveText.ts` ~231) counts a shouldered corner only with its three siblings in the same case.
- **Refusals and hole faults** (`curveRefusal.ts`, `holeFaults.ts` via `deriveCurveKind`): say "the bow" / "the rounded
  corner" for these curves.

### D6. Tolerance

Shoulder agreement and "lands on the shoulder" compare at `1e-9` (the bench line's own test today), unless the builder
measures that joinery's stored numbers differ by more (cuts are built through `pocketFor` from world boxes; `rebaseCurves`
adds the amount). Measure on imperial and metric rails before choosing; record the measurement.

### D6a. Unjoin and the joined gate (builder check Q3)

A Bow written over the run on a joined rail must survive unjoin and rejoin to the last bit. Unjoin reads the amount back from
cut boxes (`unjoin.ts` ~156–183), and the joined gate compares curves exactly (`sameCurves`, ~448, ~503). The writer therefore
takes the shoulder's numbers so that `start − amount` is exactly 0 after unjoin: the unjoined rail's Bow reads as a
whole-edge Bow, and the gate passes. The builder measures this on imperial and metric rails, tenoned at either end and at
both. If the shoulder from the cuts and the amount unjoin reads are not bitwise equal, the builder fixes the WRITER, which
stores the start that round-trips. Unjoin and the gate do not change. A test runs `gateUnjoin` on a joined rail whose Bow was
edited after joining.

### D7. Model-facing paths stay identical

`curveWorld.ts` `worldOf`, `curveDesignFaults.ts` `placeOf` and `generated.ts` `restoreCurves` (which tests
`deriveCurveKind(o, original) !== 'bow'`) must produce exactly today's output. The builder audits every caller of
`bowFields`, `cornerFields`, `deriveCurveKind`, `curveKindChoice` and `curvePlacement` (list at the time of writing:
`curveWorld.ts`, `curveDesignFaults.ts`, `curveText.ts`, `featureKeys.ts`, `generated.ts`, `holeFaults.ts`,
`panels/Curves.tsx`, `panels/curveRefusal.ts`) and, where a caller is model-facing, gives it today's reading (e.g. treat a
result with `start` as null), with a test that pins it.

## Tests (minimum)

- `shoulders.ts`: joinery tenon at min, max, both ends (imperial and metric); stopped-dado notch; a plain dado (null); a rect
  tenon; a round tenon; disagreeing cuts (null); disagreeing sources (null); no features (null, fast path).
- Shoulders refused: box-joint sockets; a back rabbet along a long edge; a notch on the opposite edge; a plain dado.
- Readers: a bowed rail joined at its min end, its max end, both — each reads `run: 'shoulders'`; a MAX-measured one joined
  at each end and both; a Bow added after joinery (across the shoulders); a stretched or hand-offset Bow reads literally; a Rounded corner next to a tenon reads `atShoulder`.
- Writers: Rise edit on a run Bow keeps it on the run (and the far-end case no longer crosses the tenon); a same-rise rewrite
  writes identical numbers; a literal Bow's Rise edit keeps start and span; preset Bow and corner on a tenoned part land on
  the run.
- Unjoin: `gateUnjoin` passes on a joined rail whose Bow was edited after joining (D6a), imperial and metric.
- Byte for byte: every existing curve fixture reads and writes identically; model-facing outputs (D7) identical on fixtures
  with offset curves.
- Mutation: break the run test (e.g. drop `hasShoulder`) and the agreement rule, and see tests fail.

## Records to update when it ships

`docs/invariants.md` (inv 53: `shoulders.ts` the ONE shoulder home; a Bow or Rounded corner reads between the shoulders only
when it lands on them exactly, else literally; every Bow write takes the run; nothing about a shoulder is stored) and its
condensed form in `CLAUDE.md`; `docs/module-map.md`; fu 417's status; any follow-ups found.

## Claude's calls (from the builder check), for the user to check

1. The shoulder rule is edge-aware and tenon-shaped (D1(a)). Box joints, long-edge rabbets, notches on the opposite edge and
   half-laps are not shoulders.
2. Stored rect and round tenons declare a shoulder even when faulted (D1(b), (c)).
3. A start-0 Bow running across a shoulder (one added after joinery, or saved that way) moves onto the run at its next edit,
   as today's refit rule already moves a start-0 Bow. Only a non-zero start that misses the run keeps its place (D2).
4. A MAX-measured Bow is read at any position, as a MIN-measured one is (D2).
5. Unjoin and the gate are untouched. The writer stores the start that round-trips (D6a).

## Left to the builder

D1(b)'s angled-end case; D6's tolerance (measured); the mechanism for D7; exact wording until the user's copy review; the
browser check on the dev server (a bowed rail with Add joinery tenons at one and both ends, Rise edits, the Plans key, a
dadoed rail's fallback, a rounded corner beside a tenon).
