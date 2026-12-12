# Sloyd — mortise-and-tenon joints named on Plans (fu 714)

Date 2026-12-12. No schema change. Extends the joint callouts round (`2026-10-31-sloyd-joint-callouts-design.md`, "the joint
callouts spec", and its Amended 2026-11-29 JC-1–JC-5: a box-joint corner's two part ends key as ONE instance), the slot joint
callouts round (`2026-11-13-sloyd-slot-joint-callouts-design.md`) and the loose tenon callouts round
(`2026-12-01-sloyd-loose-tenon-callouts-design.md`). Every rule there holds unless this document says otherwise.

The user picked fu 714 and handed the how to Claude ("use your best judgement, dive in", 2026-12-12). Every decision below is
**Claude's call**, listed in §8 for review.

## 1. Intent

A cut rectangular tenon (inv 67) seated in a mortise (`mortiseJointsOf`, `seatedInMortise`) is ONE joint at the bench, but the
Plans key prints its halves as two unrelated features on two parts, each with its own letter:

- the tenoned part (a rail): `Tenon 1/4" × 2-1/4", 1" long — length includes it[, 2 wedge kerfs …][, with a 3/8" haunch …][, flush]`;
- the mortised part (a leg): `Mortise 1/4" × 2-1/4" × 1-1/8" deep in the width face (min side), centred …[, with a … haunch slot …]`.

Nothing says "mortise and tenon", and nothing ties the leg's mortise to the rail's tenon but matching the sizes by eye. Splined,
keyed and biscuited miters, loose tenons and box joints already name their joint; a box-joint corner's two ends share one tag.

## 2. Goals, non-goals, anti-goals

**Goals**
- G1. On Plans, a SEATED pair keys as one joint: ONE key line, printed identically for both halves, so the two halves share a
  letter; and ONE instance (one tag, counted once in `(N×)`), by the box-joint corner machinery (JC-1–JC-5, `instancesOf`).
- G2. The line carries every bench number either half needs (§4): the section, the tenon's length and its extras (haunch,
  wedge kerfs, the through relation, shoulders at an end-cut angle), and the mortise's depth or `through` and its extras (the
  haunch slot, chopping tilt, turn).
- G3. A document with no seated pair, and every unseated or faulted tenon or mortise, keys byte for byte as before (line, tags,
  letters, layout).

**Non-goals**
- The cut list, Properties, part diagrams, Buying, the viewport: unchanged. Plans KEY words and tag grouping only.
- Drawn lines: unchanged (`drawingIdentity` stays green; tags already exist on both halves, `<part>:tenon:<id>` and
  `<part>:mortise:<id>`, and no new tag kind is added).
- Round tenons (inv 58) in a hole socket: the socket is a hole row (joint callouts spec §2) and stays one.
- Loose tenons, Dominos: their own path, untouched (inv 71 already excludes a mortise that seats a cut tenon).
- An enlarged joint detail or dimensioned joint drawing on the sheet.

**Anti-goals** (failures even if it works)
- A second recogniser or any proximity test: pairs come ONLY from `mortiseJointsOf` (inv 67), as `planRelations` reads them.
- A faulted tenon or mortise taking joint words (`mortiseJoints` already requires both unfaulted; the key re-checks, as slots do).
- One instance spanning two world joints (a Shape's linked users merged into one tag).
- A loose-tenon or Domino mortise taking M&T words, or a mortise claimed by both paths.
- Losing any number the bench needs today (the through relation, the wedge kerfs, the haunch, the stepped slot, a round edge).

## 3. Approaches and the lookup

**Approaches.**
- (A, chosen) ONE joint line, identical on both halves, merged into one instance by the existing `corner` key (`PartFeature.corner`,
  `instancesOf`). Ties the halves by letter and by tag, the way a box-joint corner already is, with no new layout mechanism.
- (B) Keep two lines but name the joint and the partner (`Mortise … for Rail's tenon`). Rejected: part names are unique only
  among siblings (inv 8), a definition's copies can meet differently named partners, and two letters still split one joint.
- (C) A joint detail drawing. Rejected for now: feature-sized on its own, and the key line already holds the numbers.

### 3.1 The lookup: per trio, over the parts it draws (builder check 1, 2)

Box-joint corners are recognised per TRIO over the trio's own drawn parts (`fingerCorners(parts)` in `PlanTrio`, keyed by world part
id), never per stored part: a Shape's linked users are separate stored parts that would otherwise share one key, so an apron table's
eight rail-to-leg joints would merge into ONE instance. M&T joints follow that precedent exactly.

`trioMortiseTenons(parts: readonly Board[], bandTypes?: readonly BandType[]): Map<string, TrioMortiseTenon>` in `mortiseJoints.ts`:
one call of `mortiseJointsOf(parts, bandTypes)` (THE recogniser) over the trio's parts, the SAME `parts` array `drawView` and
`partFeatures` already read (world parts for the piece trio, the definition's parts in its own frame for an assembly trio). Keys
`${partId}|tenon:${tenonId}` and `${partId}|mortise:${mortiseId}`, both halves mapping to ONE shared object:

```ts
interface TrioMortiseTenon {
  /** The instance key, one per WORLD joint in this trio: `mt:${tenonPartId}|${tenonId}|${mortisePartId}|${mortiseId}`. */
  joint: string;
  tenonBoard: Board; tenon: RectTenon;      // the trio's own parts, as today's key reads them
  mortiseBoard: Board; mortise: Mortise;
  relation: ThroughRelation | null;          // this pair's through relation over the same parts (null: blind)
}
```

`PlanTrio` memoises it on `parts` and `bandTypes`, as it memoises `fingerCorners`, and passes each keyed part a lookup
`(kind, id) => TrioMortiseTenon | undefined` that answers ONLY when BOTH halves' parts are in the trio's `keyed` set (builder
check 3): a half whose partner is keyed in another trio (a leg keyed in its assembly figure, a rail in the piece trio) keeps
today's plain line there, since no shared tag or letter can join them. There is no stored mapping and so no every-copy rule: each
drawn joint is judged as drawn. Mirrored and turned copies are just world parts, as for box corners.

## 4. The words (a draft, to a copy review)

`mortiseTenonKeyText(j: PlanMortiseTenon, units: Units): string` in `rectTenonText.ts`, beside `rectTenonText` and `mortiseText`,
composed from their own clauses (inv 19: one home for each clause's words):

```
Mortise and tenon <T> × <W>: tenon <L> long — length includes it<tenon extras>; mortise <D> deep<mortise extras>
```

- `<T> × <W>`: the tenon's thickness × width (the shared section).
- **round edges**: `Round-edged mortise and tenon …` when the tenon's `ends` is `round` (its mortise is round-ended to seat it).
- `<tenon extras>`, in today's order: the wedge kerf clause, the haunch clause, `; shoulders at the end-cut angle`, then the
  through relation `, flush` / `, proud <by>` / `, <by> short of the far face` — the same words `rectTenonText` and
  `throughRelationText` print today, factored so both callers share them.
- `mortise <D> deep`, or `mortise through` for a through mortise.
- `<mortise extras>`: the chopping tilt (`tiltText`, `chopped`), the turn, and the stepped slot (`stepWords`), as `mortiseText` prints
  them. NO position words (`in the … face, centred …`): the tag points at the joint and the part diagrams carry the position, as
  the loose-tenon round ruled for a joined mortise.
- Haunch and step edge words read off the TRIO's parts with today's `vertical` default (as today's key: `rectTenonText(b, t, units)`
  and `mortiseText(m, units, b)` with `b` the trio's part); both halves compute the line from the ONE shared `TrioMortiseTenon`,
  so the strings are equal by construction (builder check 2).

Examples (imperial):
- `Mortise and tenon 1/4" × 2-1/4": tenon 1" long — length includes it; mortise 1-1/8" deep`
- `Mortise and tenon 1/4" × 2-1/4": tenon 1-1/2" long — length includes it, with a 3/8" haunch to the top edge; mortise 1-5/8" deep, with a 3/8" haunch slot at the top end, 1/2" deep`
- `Mortise and tenon 3/8" × 2": tenon 2" long — length includes it, 2 wedge kerfs 1-1/2" deep, 1/16" kerf — make 2 wedges per tenon, flush; mortise through`

## 5. The key (featureKeys.ts, planKeys.ts)

- `partFeatures` takes an optional `mortiseTenonOf(kind: 'tenon' | 'mortise', id)` lookup for THIS part. Absent: today's keys exactly.
- A rect tenon the lookup joins, and not faulted (`rectTenonFaults` empty; re-checked here), keys `mortiseTenonKeyText(j)` with
  `corner: j.joint`, its tag and true axis unchanged. Otherwise today's line (with `relationOf` as today).
- A mortise the lookup joins, and not faulted (`mortiseFaults` with the document's band types empty), keys the same text with
  `corner: j.joint`, its own tag, its true axis unchanged, and SKIPS the slot `walk` (so the loose path never sees it). Otherwise
  today's walk, byte for byte.
- `instancesOf` already merges features of one `corner` and one text into one instance (one tag from the two parts' combined box,
  JC-3; one count). A trio holding only one half (a definition's figure without the partner) keys the line on that half alone.
- `PlanTrio` builds the lookup itself (§3.1); `PlansSheet` changes nothing. The `mt:` prefix keeps M&T keys apart from box-joint
  corner keys. `(N×)` counts JOINTS: one per world joint, like box corners count corners.

## 6. Tests to pin

- Byte-for-byte: a joint-free piece, a piece with an UNSEATED tenon and a stray mortise, a faulted tenon in a mortise: same lines,
  letters and tags as before the change (existing `PlansSheet`/`featureKeys` snapshots stay green).
- A rail-and-leg seat: ONE key line, one letter, both parts' tags carry it, count `(1×)`; four legs and four rails (an apron
  table): one line, `(4×)` if all the joints read alike, else split by text.
- Haunched/stepped, through flush/proud/short, wedged, round-edged, raked (tilted) mortise: the clauses appear as §4 says.
- Linked parts (a Shape's four leg users, four rail users): four instances, one letter, `(4×)` per distinct line; never one merged
  instance (builder check 1).
- A half whose partner is not keyed in the same trio: its plain line, unchanged.
- A loose-tenon pair in the same piece keeps its `Loose tenon, …` line; a mortise is never in both.
- Metric reads in mm.

## 7. Records

Follow-up 714 closes on deploy. A copy-review follow-up for §4's words, owed to the user. `docs/module-map.md` (`featureKeys.ts`,
`mortiseJoints.ts`, `rectTenonText.ts`, `PlansSheet.tsx`); inv 67's full and condensed text gain one sentence naming the Plans
joint key as a reader of `mortiseJointsOf`. A browser check on the dev server (`docs/browser-verification-mortise-tenon-callouts.md`).

## 8. Claude's calls (for review)

1. One shared line (A) over two partner-naming lines (B): ties the halves by letter and tag, reuses JC-1–JC-5.
2. The line carries BOTH halves' numbers (tenon length and mortise depth both; a blind mortise is usually deeper than the tenon
   is long, and the leg's number must not be lost).
3. No position words on the joined line (the loose-tenon precedent); the drawing and part diagrams show where.
4. Joints recognised per trio over the drawn parts (box corners' precedent), not per stored part: no every-copy rule, and a half
   whose partner is keyed in another trio keeps its plain line (builder check 1–3).
5. Plans key only; no cut list, Properties or viewport change; no schema change, so rollback is free.
6. Words are a draft; a copy-review follow-up is opened for them.
7. Coincident joints keep a tag each: a joined feature carries `corner`, so `planKeys` never distance-merges it
   (src/panels/planKeys.ts ~169), as box-joint corners (JC-1): tags match the (N×) count. Two identical frames side by side
   print a tag per joint, pushed clear where they coincide in a view. To the user's eye at the browser check. **The user ruled 2026-12-12: keep one tag per joint.**

## Amended (build)

- The joined tenon's relation is read from the trio's own parts (§3.1, as built).
- `pairOf` is shared by `throughRelations` and `trioMortiseTenons`.
- Copy review fu 1056 (2026-12-12, Claude's call by the user's leave): §4's through relation leaves the tenon extras and becomes the
  line's LAST clause, `; tenon flush with the far face` / `; tenon <by> proud of the far face` / `; tenon <by> short of the far face`,
  so it reads as the tenon's end, never as the shoulders' (`; shoulders at the end-cut angle, flush`) or the chopping's. The rest of §4
  stands as drafted.
