# Browser verification — plugged counterbores drawn (fu 1085)

Branch `plug-drawn-1085` (no schema change; 70), the dev server (`localhost:5199`) in the user's Chrome over the MobaXterm
tunnel, Claude driving claude-in-chrome. Store and document modules read through the page's own module URLs. No paid calls. Test
project LEFT in place on dev; the dev profile was not cleared. Run 2026-12-16 on `ec5b3949`: ALL 7 PASS by Claude; the look of the
plug faces is for the user's eye.

## Setup

A new project `fu 1085 plugs drawn check`:
- **Shelf**: 24 × 5-1/2 × 3/4, Maple. Two `Counterbored screw` rows (plugged by the preset) of 3 at 2" pitch: at 4" (plug wood
  Same as the part) and at 16" (plug wood Walnut).
- **Bolted rail**: 24 × 5-1/2 × 1-1/2, Oak. One `Bolt and nut` row with `plug` and `exitPlug` (moved to 18" during the check).
- **Faulted**: 24 × 5-1/2 × 1-1/2, Cherry. One plugged counterbored row at 23-15/16" (breaks out of the end) and one clean
  plugged row at 21-1/2".
- **Bolt block**: 3 × 3 × 1-1/2, Oak. One `Bolt and nut` row, centred, plugged at both ends.

`pluggedEnds` read in the page: Shelf's 6 holes `{head: true, exit: false}`; Bolted rail `{head: true, exit: true}`; Faulted's
breaking-out hole `{head: false, exit: false}` (fault `breaks-out`).

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Shelf, same-wood plugs, perspective | a flush disc in the part's grain, only the rim circle drawn; no hole | PASS. Three faint rim circles on a continuous maple face |
| 2 | Shelf, Walnut plugs | flush discs in walnut | PASS. Three dark walnut discs, flush |
| 3 | Bolt block selected, X-ray, Front | the bore only, capped where each plug sits; no counterbore voids | PASS. One bore-wide void, short of both faces. Contrast: both plugs removed showed the two 7/8" counterbore voids as well; undone |
| 4 | Section, front axis at 11-1/2" (through the hole centre) | a solid cap over both plugs, the bore cut between them | PASS. The cap is solid wood top and bottom; only the half-bore shows, 5/8" long (1-1/2" − 3/8" − 1/2"). The cap is the part's flat colour (fu 1100 (a)) |
| 5 | Plans (front, side, plan; hidden lines drawn) | plug edge visible, bore hidden (dashed); no counterbore walls or steps | PASS, read from `drawView` in the page. Plan view of the Bolt block: visible = the 7/16" radius plug ring only; hidden = the bore's rings (r 11/64") and the far plug's ring. Unplugged: the bore ring turns visible and the counterbore lines return. Front: hidden = bore walls from 1/2" to 1-1/8" and the plug mouths at the faces; no counterbore walls. Shelf: visible = the 3/16" plug ring only, bore rings hidden |
| 6 | A plugged far side (Bolted rail, Bolt block) | the exit counterbore filled the same way | PASS. Rows 3–5 cover it: no exit void in X-ray, solid at the bottom of the section, the far ring hidden in Plans |
| 7 | Faulted: a plugged row that breaks out, beside a clean plugged row | the faulted one draws OPEN; the clean one plugged | PASS. Iso: the clean row is a rim circle; the faulted one shows its open counterbore and the bore breaking out of the end. Plans draw it the same plugged or not |

Notes: the plan drawings are small at the dialog's size, so row 5 was judged from the drawing data rather than pixels (an
enlarged screenshot showed the plug ring and a fainter inner ring, consistent with dashed hidden lines). The Plans SVG was enlarged
by an inline style for that screenshot and reset before the dialog was closed with its own `Close plans` button.

Test project `fu 1085 plugs drawn check` left in place on dev (Bolted rail's row now at 18"). The plug faces passed by the user's eye
("plugs look good", 2026-12-16). Merged `acb10e18` and deployed on the user's word.
