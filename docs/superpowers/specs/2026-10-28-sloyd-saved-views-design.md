

## Amended 2026-12-09 — the selection and X-ray (fu 540, schema 50)

The §1 non-goal is lifted. `SavedView` gains `selection?: string[]` and `xray?: boolean`, a PAIR written by Save and Update (Update's
no-op comparison includes them) and absent on a view saved before 50. Going to a view writes the selection through `selectionPatch` after
the hide (ids naming no item dropped first) and turns X-ray on only over a surviving selection, off otherwise; a view without the pair
leaves both alone. Views stay parts-only. `rekeyViews` re-keys the selection as it does `hidden`. Design:
`2026-12-09-sloyd-followups-525-534-535-540-design.md` §4.
