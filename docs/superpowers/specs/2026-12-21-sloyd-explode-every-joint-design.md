# Sloyd — explode along every joint (fu 1142 (a), and the housings it did not name)

Date: 2026-12-21. Status: BUILT on branch `explode-every-joint-1142`, MERGED and DEPLOYED 2026-12-21 in `f7b453a5` (`index-CALHJBzC.js`, CSS `index-D6NoN8X2.css` unchanged). Claude's pick under "choose a feature-sized task or a
set of related follow-ups to work on, use your best judgement when it comes to questions, and build it"; every ruling below
(X1–X8) is Claude's call, recorded with its reason. Extends `2026-12-20-sloyd-explode-along-joints-design.md` (E1–E7).

## 1. The problem, measured

`explodeOffsets(doc, 1, 'joints')` against `'centre'`, on master `50b45143`:

- A bookcase and the workbench fixture joined by Add joinery (dados, rabbets, mortises and tenons, all stored as rectangular
  CUTS): **identical in both modes**, every part. The button does nothing for anything Add joinery makes. No follow-up said so.
- A splined frame, a keyed box, a biscuited box, a butt-biscuited and a cam-locked carcase: identical too (fu 1142 (a)).
- A staked stool (four tapered or splayed legs in one seat): the seat moves **27.5"** on a stool 17.5" tall, four reaches for
  one: its legs' four axes differ by a few degrees each, so E4's dedupe (alike to 1e-6) counts all four.

## 2. Rulings

- **X1. Splines, biscuits and keys on a miter** (`splineJoints`, `biscuitJoints`' miter pairs, `keyJoints`): each part moves along
  its OWN miter face's kept normal (`slotFace(...).n`, into its wood), square off the glue line. The sense is exact, no
  centres. In a closed frame a part's two normals add to a straight move of √2 reaches: every glue line then opens by exactly
  one reach, as a dovetailed corner's does. Kept, not normalised.
- **X2. Face biscuits** (`biscuitJoints`' face pairs): the slot face's inward normal (`faceSlotFace(...).n`), each part its own.
- **X3. Cam-and-bolt** (`camJointEnds`, the same recogniser `camJoints` reads, returning the joint): the world axis the locked
  end runs along. The sense is the end's own `side`.
- **X4. Pins are nothing to add.** A drawbore, round or box-joint pin is a bore through a joint already recognised, never a part.
- **X5. Housings** (`housings.ts`, new, THE recogniser; read by the explode only): a dado, groove, rabbet, lap, cut mortise and
  tenon, or finger corner that no named recogniser claims, told from the WOOD, never from a cut's words (a tenon's shoulder cuts
  face the wrong way). Two square-standing parts are housed when their solids' (`worldSolids`) bounding boxes
  interpenetrate past `TOUCH` on all three axes, no two solids do, and some two solids touch. The ways OUT are the six world
  directions along which one part's solids, swept, never meet the other's.
  - An axis open BOTH ways is the joint's run (a through dado's length) and is dropped while another way out remains.
  - With several left, a way counts when it is SHORT (clear within `SHORT` 4 × the shortest way's travel) or leads AWAY (the
    parts' centres apart, along it, by at least `AWAY` 0.5 of what would clear their boxes). A shelf in stopped dados is open at
    the back, but that is a foot of travel against a quarter inch, and its centre is level with the sides'. *Amended 2026-12-21
    (final review):* AWAY alone was the first rule; a panel in a frame's rabbets passes it only up to a third of the frame's
    thickness (1/4" in 3/4" exactly on it), so 3/8" and 1/2" panels stayed put. Measured, fixed, pinned at five sizes.
- **X6. Which way out a part takes.** Named joints and housings with one way out speak first. A housing one of those
  directions already serves adds nothing. The rest look for ONE direction open in all of them (a case back in four
  rabbets: straight off the back; a rabbeted top: up); with none, each gives its own best, so a drawer bottom in grooves stays.
- **X7. Near-alike pulls count once.** After the sum S, no joint opens by more than one reach along its own direction: S is
  divided by the largest S·v over the part's directions v when that is above 1. Square pulls (a corner leg) and a frame's
  two miters are untouched; a staked seat moves one reach.
- **X8. No new control, no schema change.** Same button, same checkbox, same words. View state only; rollback free.

## 3. Alternatives not taken

- *Take each cut's `face` as the direction.* Cheap, and wrong for a tenon's cheeks and shoulders and for a rabbet.
- *Read joinery's own record of what it joined.* Nothing is recorded (inv 41), and hand-made dados would be left out.

## 4. Non-goals (residue)

A leaning part's housings; a miter with nothing in it (glued only) and plain butt joints; a housing whose solids overlap (a
fault already reported); a cut-out or curve that houses a part (`worldSolids` reads rectangular cuts only); 1142 (b), (c).
