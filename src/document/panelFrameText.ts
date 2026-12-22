import { formatLength, type Units } from '../units/length';

/** Frame and panel's words (fu 1223, frame and panel spec): the section, its note and its refusals. */
export const PF_HEADING = 'Frame and panel';
export const pfButton = (panels: number) => (panels === 1 ? 'Frame the panel' : 'Frame the panels');
export const PF_FIELD_PANEL = 'Panel thickness';
export const PF_FIELD_GROOVE = 'Groove depth';
export const PF_FIELD_TENON = 'Tenon length';
export const PF_FIELD_ROOM = 'Room for the panel';
export const PF_PARSE_LENGTH = 'Type a length, or leave it blank for Auto.';

const some = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const pfCount = (rails: number) => `2 stiles, ${some(rails, 'rail')}, ${some(rails - 1, 'opening')}`;
export const pfMade = (panels: number, tenons: number, tenon: number, groove: number, units: Units) =>
  `Framed ${some(panels, 'panel')}: ${tenons} tenons ${formatLength(tenon, units)} long, grooves ${formatLength(groove, units)} deep.`;

export const PF_SIZES = 'Panel thickness, groove depth and tenon length must be more than zero.';
export const PF_ROOM = 'The room for the panel must be zero or more, and less than the grooves are deep.';
export const PF_CONTAINERS = 'These parts are in different assemblies, so the panel would belong to none of them — put them in one assembly first.';
export const pfMirrored = (part: string) => `A panel can't be added inside a mirrored copy yet: ${part}.`;
export const pfThin = (part: string, need: number, units: Units) =>
  `${part} would keep less than ${formatLength(need, units)} of wood beside its groove — try a thinner panel, or line the parts up.`;
export const pfTenonShort = 'The tenons must be longer than the grooves are deep.';
export const pfStile = (part: string) => `${part} is too narrow for a tenon longer than the groove is deep — try shallower grooves.`;
export const pfRail = (part: string, need: number, units: Units) =>
  `${part} is too narrow: beside its grooves, its tenons would be under ${formatLength(need, units)} wide.`;
export const pfMeets = (part: string) => `The groove would run into another feature on ${part} — move or remove that feature first.`;
export const pfOverlaps = (a: string, b: string) => `${a} would run into ${b} — move or delete ${b} first.`;
/** Two of the frame's own parts, or its other placement's (an assembly placed twice). */
export const pfOverlapsOwn = (a: string, b: string) => `${a} would run into ${b} once the frame is made — move them apart first.`;
export const pfNotSeated = (rail: string) => `${rail}'s tenons would not seat in the stiles — check that the parts are square to each other.`;
export const pfMortiseMeets = (stile: string) => `A mortise would run into another mortise or a hole in ${stile} — try shorter tenons, or move it.`;
/** F10: linked parts the frame needs cut differently, or a linked part outside it. */
export const pfLinked = (parts: readonly string[]) => `${parts.join(' and ')} are linked, but the frame cuts them differently — unlink them first.`;
export const pfLinkedOutside = (part: string, other: string) => `${part} is linked to ${other}, which is not in this frame and would be cut too — unlink ${part} first.`;
