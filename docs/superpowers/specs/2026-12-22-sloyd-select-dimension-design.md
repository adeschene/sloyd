# Selecting a placed dimension (fu 618)

**Shipped:** merged in `47a6fcb5` and DEPLOYED (the record: `docs/rounds.md`); any "BUILT" or "DRAFT" below is from before that.

- **S1.** In the Select tool a click on a placed dimension's value or line selects it; its row's text in the Dimensions list does the same. A second click
  lets it go. One at a time. It is view state (`selectedDimension`): no undo entry, not saved.
- **S2.** Parts, guides and a dimension are never selected together: selecting one kind clears the others. A click on nothing clears it.
- **S3.** It looks as it does under the pointer (thicker line, filled value), its row is marked and scrolled into view, the Dimensions footer opens,
  and Properties says `1 dimension selected — Delete removes it.`
- **S4.** Delete or Backspace removes it, one undo entry. Escape lets it go, after the tool and any open assembly.
- **S5.** What is not drawn is not selected (`dimensionShown`): an end's part deleted or hidden, exploded, another project. Hiding or deleting the part drops it.
- **S6. What a click takes,** in order: a value, a guide, a dimension's line (within 5 px, less than a guide's 12: a dimension often runs along a part's
  edge), then the part or nothing. One component decides (`GuidePicker`), since two would both hear every click.
- **Found on the way (fu 1191):** after a page load the first placed dimension showed no value (seen on the dev server, very likely in production). `labelPortal.ts`.
- **Not here:** editing a dimension, more than one, dragging (fu 616), H.
