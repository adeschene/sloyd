# Biscuits and loose tenons end to end (fu 849)

Date: 2026-12-22. Status: BUILT on `end-to-end-biscuits-849`. No schema change. Claude's design (the autonomous backlog run).

## 1. The gap

Two parts butted end to end (a rail or a stile spliced, a long part made of two) are offered neither Biscuit the joints nor Loose tenon the joints:
`buttJoints`, the one finder both use, skips the contact silently.

## 2. The change

- (S1) A fifth class, `end-end`, in `buttJoints`. Offered when EITHER part's whole end lies in the contact (within `TOUCH`); that part is A, as
  A is the end part everywhere else. Two ends that only overlap are not offered, as an end that hangs off a face is not.
- (S2) It counts as a `butt` joint and takes the end spacing (6", 150 mm). Every skip, refusal, recogniser, Again and Remove is the existing one.
- (S3) Biscuit stations are rounded from the NEARER edge (`symmetricRound`, as loose tenons' are; a lone middle biscuit is exact), for this class
  only. Rounded from one edge, two like parts with one turned about came out 1/32" apart, so linked ones were refused and one fence setting would not do for both.
  Two linked parts facing the SAME way still refuse: each needs its slots at a different end.
- (S4) Loose tenons, Dominos and the joinery's readers take the class with no change of their own: `aprons.ts` keeps only the apron's own
  contacts, `alreadyJoined.ts` and `looseBuild.ts` only a named site's.
- (S5) The two "no joint" sentences: `an end or an edge against a face, an edge or an end`.

## 3. Not here

Broad face to broad face (lamination) stays out: the planner lays one line of biscuits down the contact's long side, which holds a wide face
nowhere but its middle. It would need a grid of its own.
