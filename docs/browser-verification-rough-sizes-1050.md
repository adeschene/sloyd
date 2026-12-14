# Browser verification — fu 1050 (a)–(c), the Rough sizes table

2026-12-14, the dev server (`localhost:5199`, branch `rough-sizes-1050` at `369f006d`), in the user's own Chrome, Claude driving.

1. **(a) + (c) near-duplicate, refusal in its section — PASS.** Materials & prices, Rough size 3 typed `1.001` / `3/4`: the
   Rough sizes section shows `Rough sizes 1 and 3 are bought at the same thickness.` under its rows; rows 1 and 3's Bought fields are
   `aria-invalid`, row 3's Planed is not; no line in the dialog's shared refusal element; Save disabled. Cancelled (nothing saved).
2. **(b) a damaged stored table alone — PASS.** With the user's word, `sloyd.shop.v1` was copied byte for byte to a temporary key
   (3202 chars, no table), then re-stored with `surfacing: [{1, 0.8}, {1.001, 0.8}]` and the page reloaded. The section shows
   `Your saved rough sizes could not be read; showing the standard sizes. Saving will replace them.`; the prices notice is absent; the
   standard seven rows show; Save enabled. Closed with Escape (nothing saved).
3. **Restore — PASS.** `sloyd.shop.v1` written back from the copy and compared equal (3202 chars, no table), the temporary key removed;
   after a reload Materials & prices shows no notice at all.
