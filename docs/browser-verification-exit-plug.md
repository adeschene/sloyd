# Browser verification — a plug in the far-side counterbore (fu 1087)

Branch `exit-plug-1087` (schema 68), the dev server (`localhost:5199`) in the user's Chrome over the MobaXterm tunnel, Claude
driving claude-in-chrome. No paid calls. Test projects are LEFT in place on dev; overlays closed only by their own scoped close
button. Run 2026-12-15 on `6c931ed3`: ALL 6 PASS.

## Setup

A new project `fu 1087 far plug check`; `+ Add board`, Thickness 1 1/2, Material Maple; Holes > Add > `Bolt and nut` (7/8" ×
3/8" at the mouth, 7/8" × 1/2" at the far side).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | The row as the preset makes it | `Far side plugged` shown, unticked; `Plugged` unticked; no `Plug wood` select | PASS |
| 2 | Tick `Far side plugged` | ticked; one `Plug wood` select appears; the bench line reads `…, far side 7/8" counterbore × 1/2" deep, plugged …` | PASS |
| 3 | Tick `Plugged` too, pick Walnut | still ONE `Plug wood` select; the autosave holds `plug`, `exitPlug`, `plugMaterial: "walnut"`, version 68 | PASS |
| 4 | Cut list | Plugs: `1 × 7/8" dia × 5/8" long, Walnut …` (far: 1/2 + 1/8) and `1 × 7/8" dia × 1/2" long, Walnut …` (mouth: 3/8 + 1/8) | PASS |
| 5 | Untick `Plugged`; then untick `Counterbore the far side`; then undo | the far plug and the wood stay with the mouth unplugged; removing the far counterbore clears `exitPlug` and the wood (no plug left) and hides the box; undo restores all three | PASS |
| 6 | Reload | `Far side plugged` ticked, `Plugged` unticked, `Plug wood` Walnut | PASS |

Test project `fu 1087 far plug check` left in place on dev. Owed: merge and deploy on the user's word.
