# Sloyd: a loose apron between legs in an assembly placed more than once (fu 931, definition copies)

Date: 2026-12-07. Size: a small change to Add apron's loose branch (`aprons.ts` `loosePlan`). No schema change. Invs 46, 66, 71.
The user picked fu 931's open residue on 2026-12-07 and approved the short design ("go ahead, use your best judgement"); the calls
below are Claude's, measured first.

## Intent

Add apron's `Loose tenon` joint refuses a leg whose part is placed more than once through a definition (`apronLooseLinked`: "… is in an
assembly placed more than once … make that copy unique first"). Dowel and tenon aprons already plan there: the apron goes INTO the
assembly, so every copy gets the apron and its joints. Loose aprons should do the same.

## What is reachable

`legRefusal` (the stretchers' helper, run before the copy check) already refuses two legs in different containers
(`APRON_CONTAINERS`) and a leg reached through a mirrored instance (`apronMirrored`), for every apron kind. So the copy refusal's only
remaining case is BOTH legs inside one non-mirrored placement of an assembly that is also placed elsewhere (plain, turned or mirrored).

## Measured (a spike, the refusal lifted on a scratch tree)

The fixture: the plain four-leg table as a definition placed twice (`i1` at the origin, `i2` at x 60), the second placement turned
0/90/180/270, plain or mirrored, the legs unlinked or one Shape; all four aprons added one at a time.

- Through `i1`: every layout plans all four aprons. 16 recognised joints (8 per copy), fault-free, no stray mortise.
- Through `i2` (a placement off the origin), even unturned and unlinked: refused, `The apron's end wouldn't sit flat against …`.
  CAUSE, a PRE-EXISTING bug (production too): `loosePlan` inserts the apron, built at its WORLD position, into the legs' container with
  `insertItems`, which reads the position as LOCAL. A loose apron between legs of an assembly placed ONCE anywhere but the origin
  refuses the same way (measured; dowel aprons plan, since their trial never inserts the apron). The linked branch's union write
  (`real`) inserts the same way.
- With the refusal lifted, the planner's world includes the OTHER copies' new apron, which `before` never saw: the note builder and the
  union's fault loop dereferenced it (`TypeError`). They must skip a part that is new.
- Fit through a mirrored placement's apron refuses `apronMirrored`, exactly as a dowel apron's Fit does (the shared `legRefusal`): kept.
- Loose tenon again over both copies: 16 joints, 0 skipped; it re-plans exactly as it does on the same table without copies (new
  ids, depths evened): not a copy effect. (Measured with every placement passed, a selection the UI cannot make: fu 967 (a).)

## Design (Claude's calls)

1. **The copy refusal goes** for loose aprons. `legRefusal` stays first, so legs in two containers and legs through a mirror refuse as
   today. A leg that is also a Shape user takes the linked branch as today (measured: plans).
2. **The apron is inserted at its WORLD placement** (insert, then set the world board through `mapWorld`, as the store's `addApron`
   and `applyApronPlan` write it), in the trial and in the linked branch's union write. This fixes the off-origin refusal for a
   single placement too.
3. **A part new in the trial** (another copy's apron) is skipped by the note builder and the union's fault loop: its mortises are the
   apron's own, stored once.
4. Notes: the other copies' legs get `apronMortiseLinkNote` lines, whose doc already names "a definition's other placement" (as the
   dowel branch's link note does).
5. **Dominos on copied legs take the FACE RULE** (final review I1): the planner never staggers a Domino on a part whose storage another
   shares, so copied legs join `offsetFaces` and `noStagger` with Shape users (fu 936). Without it, Dominos 5 × 30 on unlinked copies
   joined the first pair of aprons and refused the second (8 of 16 joints, in either add order); with it, 16, fault-free, no stray.
6. `apronLooseLinked` loses its last caller and goes (with its copy-review pin); `exports.test.ts` would flag it otherwise.

## Approaches

- **Lift the refusal, fix the insert (picked).** The apron lives in the definition like a dowel apron; THE planner is unchanged.
- **Plan each copy separately (rejected):** a second layout (inv 71 forbids it).
- **Make the copy unique automatically (rejected):** silently splits the user's assembly.

## Verification

- `apronLoose.test.ts`: the placed-twice table plans all four aprons through either placement (16 joints, fault-free, no stray), with
  the second placement turned 90/180 and mirrored, linked and not; a single placement off the origin plans (the bug's pin; fails on
  master); Fit through the plain placement keeps everything; legs in a mirrored placement still refuse.
- Mutations: restoring the refusal, or the local insert, turns the new pins red.
- The full suite, `npm run build`, and a browser check on the dev server through the store's `addApron`.

## Final review (2026-12-07)

No Critical. I1 (fixed, Design 5): Dominos on unlinked copies refused the second pair of aprons; pinned in both add orders, the pins red
without the fix. Minors and gaps recorded in fu 967 (Again unreachable inside a copied assembly, pre-existing; the note does not name
the apron's own copies; 8 × 40 Dominos on 1-1/2" copied legs; a Shape spanning the definition and the root, not measured). Checked clean
by the reviewer: the SELECTED placement turned (64 layouts), nested assemblies (24 joints), mirrors refusing as intended,
`insertAtWorld` through turned and nested chains, the store's `addApron` against the fixture, Fit after a leg moves, and the
`before.has` skip hiding no fault.
