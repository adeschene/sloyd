import { formatLength, type Units } from '../units/length';

/** Frame and panel's words (fu 1223, frame and panel spec): the section, its note and its refusals. */
export const PF_HEADING = 'Frame and panel';
export const pfButton = (panels: number) => (panels === 1 ? 'Frame the panel' : 'Frame the panels');
export const PF_FIELD_PANEL = 'Panel thickness';
export const PF_FIELD_GROOVE = 'Groove depth';
/** How the panels are held (rabbeted frames spec, fu 1226 (c)): every word that names the cut takes it. */
export type PanelHeld = 'grooves' | 'rabbets';
const one = (held: PanelHeld) => (held === 'grooves' ? 'groove' : 'rabbet');
export const PF_FIELD_HELD = 'Panel held in';
export const PF_HELD: Record<PanelHeld, string> = { grooves: 'Grooves', rabbets: 'Rabbets' };
/** The strips behind each panel in rabbets (glazing stops spec, fu 1232 (a)). */
export type PanelStops = 'mitered' | 'square' | 'none';
/** How a grooved frame's parts are joined (stub frames spec ST1, fu 1226 (b)). */
export type PanelJoints = 'mortise' | 'stub';
export const PF_FIELD_JOINTS = 'Joints';
export const PF_JOINTS: Record<PanelJoints, string> = { mortise: 'Mortise and tenon', stub: 'Stub tenons in the grooves' };
/** What the panels are like (raised panels spec RP3, fu 1240). */
export type PanelShape = 'flat' | 'raised';
export const PF_FIELD_SHAPE = 'Panels';
export const PF_SHAPES: Record<PanelShape, string> = { flat: 'Flat', raised: 'Raised' };
export const PF_FIELD_WIDTH = 'Groove width';
export const PF_FIELD_BEVEL = 'Bevel width';
export const PF_FIELD_RAISE_OTHER = 'Raise the other face';
export const PF_FIELD_STOPS = 'Stops';
export const PF_STOPS: Record<PanelStops, string> = { mitered: 'Mitered', square: 'Square', none: 'None' };
export const PF_FIELD_RABBET = 'Rabbet depth';
export const PF_FIELD_LIP = 'Lip';
export const PF_FIELD_OTHER = 'Rabbet the other face';
export const PF_FIELD_TENON = 'Tenon length';
export const PF_FIELD_MATERIAL = 'Panel material';
export const PF_FIELD_ROOM = 'Room for the panel';
export const PF_PARSE_LENGTH = 'Type a length, or leave it blank for Auto.';

const some = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const pfCount = (rails: number, muntins: number, openings: number, mitered: boolean) =>
  mitered ? `Mitered frame, ${some(openings, 'opening')}` : `2 stiles, ${some(rails, 'rail')}, ${muntins === 0 ? '' : `${some(muntins, 'muntin')}, `}${some(openings, 'opening')}`;
/** `muntins` the muntins' own tenons (muntins spec N9), null without any; the same length is said once. No tenons in a mitered frame. */
export function pfMade(panels: number, tenons: number, tenon: number, muntins: { tenons: number; length: number } | null, held: PanelHeld, groove: number, stops: number, stub: boolean, raised: { bevel: number; edge: number } | null, units: Units): string {
  const own = muntins !== null && formatLength(muntins.length, units) !== formatLength(tenon, units);
  const made = tenons === 0 ? '' : `${tenons + (own || muntins === null ? 0 : muntins.tenons)} ${stub ? 'stub ' : ''}tenons ${formatLength(tenon, units)} long${
    own ? ` and ${muntins.tenons} in the muntins ${formatLength(muntins.length, units)} long` : ''}, `;
  return `Framed ${some(panels, 'panel')}: ${made}${held} ${formatLength(groove, units)} deep${stops === 0 ? '' : `, ${some(stops, 'stop')}`}${
    raised === null ? '' : `, bevels ${formatLength(raised.bevel, units)} wide leaving ${formatLength(raised.edge, units)} at the edge`}.`;
}

export const pfSizes = (held: PanelHeld) => `Panel thickness, ${one(held)} depth and tenon length must be more than zero.`;
export const pfRoom = (held: PanelHeld) => `The room for the panel must be zero or more, and less than the ${held} are deep.`;
export const pfLip = (need: number, units: Units) => `The lip must be at least ${formatLength(need, units)} thick.`;
export const pfBehindLip = (part: string) => `${part} is too thin for the panel to lie behind that lip — try a thinner lip or panel, or line the parts up.`;
export const pfStopRoom = (part: string, need: number, units: Units) => `${part} leaves less than ${formatLength(need, units)} behind the panel for its stops — try a thinner lip or panel, or no stops.`;
export const PF_CONTAINERS = 'These parts are in different assemblies, so the panel would belong to none of them — put them in one assembly first.';
export const pfMirrored = (part: string) => `A panel can't be added inside a mirrored copy yet: ${part}.`;
export const pfThin = (part: string, need: number, held: PanelHeld, raised: boolean, units: Units) =>
  `${part} would keep less than ${formatLength(need, units)} of wood beside its ${held === 'grooves' ? `groove — try ${raised ? 'narrower grooves' : 'a thinner panel'}, or line` : 'joints — use thicker parts, or line'} the parts up.`;
/** Raised panels spec RP3, RP4. */
export const PF_RAISED_GLASS = 'Glass can\'t be raised — pick a wood for the panels, or make them flat.';
export const PF_RAISED_THIN = 'A raised panel must be thicker than its grooves are wide.';
export const pfBevelSteep = (least: number, edge: number, units: Units) => `The bevels must be at least ${formatLength(least, units)} wide, or the panel's edge would be under ${formatLength(edge, units)} thick.`;
export const pfBevelRoom = (need: number, units: Units) => `The bevels would leave less than ${formatLength(need, units)} of flat panel between them — try a narrower bevel, a thinner panel or shallower grooves.`;
export const pfTenonShort = 'The tenons must be longer than the grooves are deep.';
export const pfStile = (part: string, held: PanelHeld) =>
  (held === 'grooves' ? `${part} is too narrow for a tenon longer than the groove is deep — try shallower grooves.` : `${part} is too narrow for a tenon that holds — type a shorter one, or make it wider.`);
export const pfBack = (part: string, need: number, held: PanelHeld, units: Units) => `${part} is too narrow: its ${one(held)} would leave less than ${formatLength(need, units)} of wood behind it.`;
export const pfRail = (part: string, need: number, held: PanelHeld, units: Units) =>
  `${part} is too narrow: beside its ${held}, its tenons would be under ${formatLength(need, units)} wide.`;
export const pfMeets = (part: string, held: PanelHeld) => `The ${one(held)} would run into another feature on ${part} — move or remove that feature first.`;
export const pfOverlaps = (a: string, b: string) => `${a} would run into ${b} — move or delete ${b} first.`;
/** Two of the frame's own parts, or its other placement's (an assembly placed twice). */
export const pfOverlapsOwn = (a: string, b: string) => `${a} would run into ${b} once the frame is made — move them apart first.`;
export const pfNotSeated = (part: string, into: string) => `${part}'s tenon would not seat in ${into} — check that the parts are square to each other.`;
/** Muntins spec N7: the rail has no room for a tenon that holds. */
export const pfMuntinRoom = (rail: string, held: PanelHeld) => `${rail} is too narrow for the muntins' tenons — try shallower ${held}, or a wider rail.`;
export const pfMortiseMeets = (stile: string) => `A mortise would run into another mortise or a hole in ${stile} — try shorter tenons, or move it.`;
/** F10: linked parts the frame needs cut differently, or a linked part outside it. */
export const pfLinked = (parts: readonly string[]) => `${parts.join(' and ')} are linked, but the frame cuts them differently — unlink them first.`;
export const pfLinkedOutside = (part: string, other: string) => `${part} is linked to ${other}, which is not in this frame and would be cut too — unlink ${part} first.`;
