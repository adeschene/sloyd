# Sloyd — an honest count: joints a linked union completes (fu 942 M3)

Date 2026-12-02. Small change, no schema. Option A picked by the user 2026-12-02.

**Why.** Loose tenon the joints over linked legs (fu 938) writes the Shape's union to every user, selected or not. A union mortise can
land exactly on an UNSELECTED part's unpaired mortise and complete a joint nobody asked for. Measured on all three linked arrangements:
the front rail and front legs selected, the back rail carrying two unpaired end mortises → "Loose-tenoned 2 joints." while
`looseTenonJoints` finds 4. The joints are sound; the note is wrong.

**Goal.** The note says what happened: `Loose-tenoned 2 joints, and 2 more through the linked legs: Back left – Back rail, Back right
– Back rail.` (the recogniser's order, as built). Non-goals: skipping or refusing them (options B, C, declined); any change to what is written. Anti-goal: a joint counted
twice, or one that existed before the action counted as new.

**Approaches.** A (chosen): count and report. B: skip the planned joint whose union mortise completes another (blocks a sound joint).
C: refuse the whole action as before fu 938.

**Design.**
- `LoosePlan.extra?: [string, string][]`: after step 10, every pair `looseTenonJoints` recognises on the written document that is neither
  a live planned joint nor a pair recognised BEFORE the action (`storedPairs`), as its two world parts' names (flat names), in the
  recogniser's order. Absent when none (every existing plan byte for byte, no key).
- `looseTenonedNote(joints, skipped, doubled, extra?)`: with extras, the head gains `, and N more through the linked legs: A – B, …`
  (`1 more`) before its full stop; the skip lines unchanged. Copy draft; a copy review is owed (record it).
- The store returns the note as today; `joints` stays the planned count (the panel's undo and "nothing written" logic unchanged).

**Tests.** The three arrangements: `extra` names both back joints, the note reads as above; a plan with no extras has no `extra` key;
a pair stored before the action is never extra (the same table with the back rail already joined). Mutate: drop the `storedPairs`
filter (the pre-joined test fails); drop the live filter (every plan reports extras).

**Left to the builder.** Where the names come from (flat names, as `skipped` uses part names).
