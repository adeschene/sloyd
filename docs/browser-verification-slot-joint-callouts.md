# Browser verification: slot joint callouts (fu 778, 807, 837, 853, 865)

Dev server in the user's Chrome (`localhost:5199`, claude-in-chrome). Test projects are LEFT in place on dev; never clear the profile.
Branch `slot-joint-callouts`, no schema change. **Status: NOT RUN.** Setup through the app's panels; open Plans for each project.
Each check shows the right joint line, one letter per corner, the marks on the slots, and nothing new under `Not shown in these views`.

- [ ] 1. A splined picture frame: `Splined miter, …`, one letter per corner, marks on the slots.
- [ ] 2. A through-splined box: the joint line says through; one letter per corner.
- [ ] 3. A keyed frame: `Keyed miter, …`, marks on the kerfs.
- [ ] 4. A biscuited frame: `Biscuited miter, N #size biscuits`, and no `Biscuit slot` line.
- [ ] 5. A doubled-biscuit glue-up (thick stock, two rows): the line says so (`2 rows of N`).
- [ ] 6. A face frame with butt biscuits: `Biscuit joint, …` for the face slots.
- [ ] 7. An assembly with two copies: the joint line sits under the assembly's own heading, once.
- [ ] 8. A project with a lone unjoined slot (partner's slots deleted): it still reads `Biscuit slot #size`.
- [ ] 9. Print preview of one of them: the key list prints with the joint lines.
- [ ] By eye (the user): whether the marks of a 3-biscuit corner crowd the view (they did before this round too; the round does not change mark placement).
