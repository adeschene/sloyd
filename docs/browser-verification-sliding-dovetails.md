# Browser verification: sliding dovetails (fu 500)

2026-12-22, dev server, the user's Chrome (real GPU), Claude driving. Dev project `Sliding dovetails (500)` (left in place): two sides 24" × 10", two shelves between
them, four joints stopped 1/2" short of the front.

1. The section with all four parts selected: `4 ends meet a face`, 14°, Auto depth; Socket `Stopped at the front` shows `Stopped short by` 1/2"; the button cuts all four
   (`4 sliding dovetails cut.`) and the section turns to `Remove sliding dovetails`. PASS
2. Assembled, the front shows no joint; exploded along joints, both shelves slide out of the back, the sockets open there. PASS
3. A front section at 5" shows the flared tail seated in the side. PASS
4. Plans: exploded figure with the tails; one key, A, on four joints, `Sliding dovetail tail 1/2" thick at the shoulder and 5/8" at the tip, 9-1/2" wide, 1/4" long, sides 14°`. PASS
5. Cut list: two socket lines a side with their stops, the shelves one row at 20-1/2"; the shelf's diagram first drew the tail square (no edge view): FIXED (it opens the
   `Width face` view, the slope drawn), checked again. PASS
6. Properties: socket and tail rows read-only with their words. PASS
7. Remove takes all four (shelves back to 20", no cuts), undo brings them back. PASS
8. Each row's own Remove (the socket's ✕, the tail's button) takes the whole joint, the row naming the other part first (`Remove takes the whole joint: Shelf changes
   too.`); undo brings it back. (Before the pre-merge review each took its own half and left the other.) PASS
9. A reload keeps the joints. Console: no errors. PASS

The socket choice and Remove were clicked by script, the cut button by a real mouse click.
