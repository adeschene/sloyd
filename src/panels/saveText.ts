// The words for an open project whose latest save failed and is being retried (fu 871 copy review, items A–D, approved
// by the user 2026-11-22). One home, so the switch, import and duplicate refusals name the same cause the same way.

/** The open project's name as the refusals print it; an emptied name box reads as the loader would store it. */
const shown = (name: string) => name.trim() || 'Untitled';

const notSavedYet = (name: string) => `your latest changes to “${shown(name)}” aren't saved yet`;

/** A: Open refused, shown on the row the user clicked. */
export const switchRefused = (name: string) =>
  `Couldn't switch — ${notSavedYet(name)}. Delete a project you don't need to make room, then try again.`;

/** B: Import refused, shown on FileMenu's error line. */
export const importRefused = (name: string) =>
  `Couldn't import — ${notSavedYet(name)}. Delete a project you don't need to make room, then import again.`;

/** C: Duplicate refused, shown on the row. */
export const duplicateRefused = (name: string) => `Couldn't duplicate — ${notSavedYet(name)}.`;
