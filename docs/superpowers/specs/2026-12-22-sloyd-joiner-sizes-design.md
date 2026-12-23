# Auto and the shop's small biscuits (fu 860)

**Shipped:** merged in `ae3ccde6` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

Auto chose among #20, #10 and #0 and never H9 or FF, since each needs a cutter or joiner of its own and Auto could not know the shop has it (face-frame biscuits
spec C3). A 1-1/2" face-frame rail was skipped with a hint to pick FF by hand, every time.

- **D1. Two ticks beside Size, on Auto only:** `Auto may also use ☐ H9 ☐ FF`, in Biscuit the miters and Biscuit the joints. There, not in a settings dialog,
  because that is where the question comes up.
- **D2. The shop's, not the project's:** kept by the browser (`sloyd.joiner.v1`), never in the document, undo or an export. Both sections share one state.
- **D3. Last, by size:** #20, #10, #0, then H9, then FF. Auto takes a small one only where no standard size fits. None ticked is Auto exactly as before.
- **D4. The hint stays** for a size not ticked that fits. A skipped joint's reason names the smallest size Auto tried.
- **D5. The note names a small size** even when it is the only one used: `Biscuited 1 joint with FF biscuits.` A plan with two sizes always named both (C3's
  worry: two machines nobody notices they need).
- **D6. Biscuit again** keeps each joint's size on Auto, as before.
- **Not here:** a shop with only a small joiner (unticking the standard sizes); Domino sizes.
- Nothing is stored in a project; no schema change.
