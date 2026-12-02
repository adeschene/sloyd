# Browser verification — the Apron section's Loose tenon joint (fu 674)

Spec `docs/superpowers/specs/2026-12-02-sloyd-apron-loose-tenon-design.md` (§9). The user's own Chrome over the MobaXterm tunnel, dev
server `localhost:5199` (serving the `apron-loose-tenon` working tree), Claude driving claude-in-chrome. Setup (the two projects, the
selections, the leg move) went through the app's own store (imported by the `?t=…` URL the page loaded); every Add, joint pick and Fit
was clicked in the panel. No paid runs. Test projects LEFT in place on the dev profile: `Loose apron table` (four plumb legs, three loose
aprons: front shop-made, back Domino 5 × 30, left side round-ended; Front right moved 1/2" and the front apron fitted) and `Loose apron
linked legs` (four legs linked as one Shape, no apron).

Run 2026-12-02 on branch `apron-loose-tenon` (`bdf5e1c2`): **6 PASS; row 7 owed to the user (by eye)**. No console errors.

The copy review (fu 930) later reworded strings rows 3 and 6 quote: the round readout now says `round-edged loose tenons …`, and the
linked-legs alert `Front left shares its mortises with another part (a link or a copy), so a loose-tenoned apron would cut the same
mortise in each — unlink it or make it unique first.`

| # | Check | Expected | Result |
|---|---|---|---|
| 1 | Front left + Front right, Joint `Loose tenon`, Add apron (shop-made) | The apron placed, one mortise in each end face and each leg, two loose joints, one undo entry, the readout | PASS: the Joint select offers `Loose tenon`; the grid shows Top 28", Width 3", Thickness 3/4", Tenon `Shop-made`, Tenon material `Same as the part`, Mortise ends `Square`. Add → `Apron`, 27", mortises 1/4 × 2 × 1-1/16 deep in both end faces and in each leg; `looseTenonJoints` 2; one undo entry; the readout `Between Front left and Front right, top at 28" · loose tenons 1/4" × 2" × 2" at each end` |
| 2 | Back left + Back right, Tenon `Domino 5 × 30` | Every mortise marked; the Hardware line counts it; one type | PASS: Mortise ends shows `Round`, disabled; `Apron (1)`'s mortises `domino: 5x30`; one hardware type `Dominos 5 × 30`; the cut list's Hardware `Dominos 5 × 30 · 2 · Domino joints: 2`; readout `… · Domino 5 × 30 at each end` |
| 3 | Front left + Back left, Mortise ends `Round` (a second apron at a corner leg) | Round mortises; the new leg mortise shortened to clear the first (Ruling T1-a) | PASS: `Apron (2)`'s mortises `ends: round`; Front left's mortises: the front apron's `width max`, 1-1/16" deep (unchanged), and the new `thickness min`, 9/16" (1/2" + 1/16") round; readout `… · round-ended loose tenons 1/4" × 2" × 1-1/2" at each end` |
| 4 | Move Front right 1/2" out, Fit the apron again | The stale note; Fit lengthens the apron, the leg mortise moved in place (id kept), paired again; one undo entry | PASS: the panel `No longer fits Front left and Front right — Fit the apron again.`; Fit → `Apron` 27-1/2"; Front right's mortise id `…_t` kept (station 26-1/2", inset 3/4": a move along the run changes neither); `looseTenonJoints` 6; one undo entry |
| 5 | Undo | One step removes an Add | PASS: undo × 3 (Fit, the move, the side apron's Add): the third removes `Apron (2)` and its mortise in Front left; redo × 3 restores all |
| 6 | Linked legs (one Shape), Add apron with Loose tenon | The apron's refusal; nothing written | PASS: the alert `Front left is linked to another part, and a loose-tenoned apron would need the same mortise in each — unlink it first.`; 4 parts, no undo entry |
| 7 | By eye: the joints in X-ray and close up; the round-ended side apron | — | OWED to the user (`Loose apron table`, X-ray on, `Apron` selected) |

Seen, not new to this round: a loose-tenoned apron's Tenons section shows the Add-tenon draft notes `The tenon would run into a mortise —
move it or remove it first` for both ends (the existing Add tenon section judges the apron's own end mortises, as for a hand-made loose
apron).
