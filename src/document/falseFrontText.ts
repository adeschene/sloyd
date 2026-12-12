/** Add false front's words (fu 641). No string here carries a length, so this module takes no `units` edge. */

export const FF_OVERLAP_INVALID = 'Overlaps must be lengths of zero or more.';
export const FF_THICKNESS_INVALID = 'Thickness must be more than zero.';
export const FF_TOO_SMALL = 'The front is too small for four screws. Untick Screw it on to add the false front alone.';
/** fu 1052e (Claude's call, delegated by the user): the bottom overlap stops at the floor; a box front already below it refuses. */
export const FF_BELOW_FLOOR = 'The drawer front is below the floor, so its false front would be too. Raise the drawer first.';
export const ffOverlaps = (part: string) => `The false front would overlap ${part}.`;
export const ffShared = (front: string) =>
  `${front} shares its holes with other parts, so screw holes would go in all of them. Untick Screw it on to add the false front alone.`;
export const ffMirrored = (front: string) => `A false front can't be added to a part inside a mirrored copy yet: ${front}.`;
export const ffScrewFault = (front: string, words: string) =>
  `${front} can't take the screws: ${words}. Untick Screw it on to add the false front alone.`;
