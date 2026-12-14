# Sloyd — the design form learns `point` (fu 1078)

**Date:** 2026-12-14. **Follow-up:** 1078 (fu 334's residue). **Status:** approved 2026-12-14 ("Design and wording approved, build it yourself"); built as below, amended by §12.
**The user:** "go ahead with teaching the design format point" (route B over keeping pointed parts whole).

## 1. Problem (measured)

Refine sends holes through the design form (`WorldHoleRow`), which has no `point`. `restoreHoles` gives a row its point back
only when the returned row drills exactly the stored holes (`sameHoles`). Measured with a throwaway Refine test: an echoed
row, and a row on a part the model made taller, keep the point; the same row with one more pin (count 4 → 5) comes back as
a new row WITHOUT `point`, and nothing says so. Generate can never author a pointed hole.

## 2. The form

The `holes` item gains one field, `point` (boolean), required like every other field, `additionalProperties: false`
unchanged. No new item shape and no new `$def` (fu 322: a field on an existing shape is the cheap kind; a new shape is
what the grammar pays for). `WorldHoleRow.point` is optional in TypeScript, as other model-required fields are
(`parseDesign`'s `isHole` checks it is a boolean); both wire writers (`toWireDesign`'s `wirePart`, the parse-side copy)
carry it.

## 3. Encoding (Refine → model)

`worldHoles` writes the STORED field: `point: r.point === true`, whether or not `pointHonoured` uses it (a through,
cam-paired or end-cut-entering row may store a kept-but-unused point, fu 1083). The form mirrors the document, so an
echoed row round-trips exactly.

## 4. Conversion (model → document)

`holeRowsFor` stores `point: true` when the model sends `point: true`, on any row, and no `point` key otherwise (a flat
row never carries `point: false`, inv 50 / types.ts). Where the point is used stays `pointHonoured`'s alone: a pointed
through, cam-paired or end-cut-entering row is kept and drawn flat, with fu 1083's note in Properties, exactly as if a
person had stored it. No new decider.

## 5. The exact-row map

`sameHoles` (holeWorld.ts) also compares the point (`(a.point === true) === (c.point === true)`), so a model that flips a
row's point is a real change: the row is re-derived with the model's choice, not restored to the original. (Today it
cannot differ: the form never carried a point.)

## 6. What the model and the person are told

`holeDesignFaults`' `too-deep` phrase is `is deeper than the part`. For a fault whose tip alone breaks through
(`HoleFault.point`), it becomes:

- `has a point that runs through the part` (to the model, `message`, and to a person, `shown`).

New words: this phrase, and the prompt lines in §7. Copy review with this spec's approval.

## 7. The prompt (Holes block)

One line after the `"through"` sentence:

- `"point": true gives a blind hole the cone a twist bit leaves below its depth (about 0.3 times the diameter deeper at the centre); false is a flat bottom. Use false unless the request asks for twist-bit or pointed holes, and when refining keep each hole's "point" as it was.`

The shelf-pin example gains `"point": false`.

## 8. The schema's live check (fu 322)

`DESIGN_SCHEMA` changes, so before merge: one compile probe of Refine's form (a custom solid, a custom sheet, a custom
band type) and one of the upper bound (6 custom materials, 4 custom band types), `max_tokens` 16, in the user's Chrome on
the dev server, results and request ids appended to fu 322. `design-schema-builtin.json` re-captured (only `point`
added) and `document.v28.test.ts`' sha256 pin moved. Fallback if refused: none planned; stop and report.

## 9. Not changed

No document schema bump (the stored `HoleRow` is unchanged; only the model's form grows). Tilted rows stay kept whole
(Refine never describes them), so 1079 is unaffected. Heads stay kept whole. The generation history stays opaque (inv 37):
earlier turns are never re-parsed.

## 10. Tests

- Round trip: a pointed row echoed → stored row identical (id kept); the same row with count + 1 → a new row WITH
  `point: true` (the measured case, red before).
- A flipped point (model sends false on a pointed row) → no point; (true on a flat row) → `point: true`.
- `holeRowsFor`: `point: true` stored as `true`, `false` stores no key (`'point' in row` false); a through row keeps it.
- `worldHoles` writes the stored field, through rows included.
- `parseDesign` refuses a hole without a boolean `point`.
- `holeDesignFaults`: a pointed row whose tip alone breaks through reads `has a point that runs through the part`; a flat
  too-deep row is unchanged.
- The schema pin and fixture.

## 11. Browser and paid checks

On the dev server in the user's Chrome: the two compile probes (§8), then at most two paid Refine runs on a dev project
with a pointed shelf-pin row ("add two more pins to each row"; "make the shelf-pin holes flat-bottomed"), checking the
point is carried and flipped. Within the 10 paid runs approved per feature.

## 12. Amended (build)

The paid run 2 (flatten the shelf pins) came back right but Refine's change list was empty: `designDiff`'s `holeLines`
had no point term. Added, in the Bottom select's words (NOT in the approved wording; owed to the user):
`hole row on the <face> face now pointed` / `now flat-bottomed` (a blind row only; a through row's point changes
nothing), an added pointed row's `, pointed` after its `Ø`, and a moved row whose point also flipped is an addition and
a removal, not a move (`look` carries the point).

**§5 replaced (the user's ruling, 2026-12-14: "Switch to your recommended matching; wording approved").** As built first,
the point-aware `sameHoles` gave a flipped row a fresh id, which dropped hardware linked to it (a link keeps only a row
that came back as it was) and its stored order. Now `sameHoles` is blind to the point, and `restoreHoles` restores the
matched original with the MODEL's point (`withPoint`): a point-only change keeps the row's id, links and order, and the
model's choice still wins. §12's change-list words approved as drafted.
