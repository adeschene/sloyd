import type { SocketFault } from './slidingJoints';
import { formatLength, type Units } from '../units/length';

/**
 * The words for sliding dovetails (fu 500, sliding dovetails spec S5, S6): THE one home (inv 19) of the section, its refusals and notes, and
 * the bench words the cut list and Properties share. New copy, to the copy-review follow-up.
 */

/** A stored slope as its angle: `14°`. */
const slopeAngle = (slope: number): string => `${Number(((Math.atan(slope) * 180) / Math.PI).toFixed(1))}°`;

export const SLIDING_HEADING = 'Sliding dovetails';
export const SLIDING_BUTTON = 'Sliding dovetail the joints';
export const SLIDING_REMOVE_BUTTON = 'Remove sliding dovetails';
export const SLIDING_FIELD_ANGLE = 'Angle';
export const SLIDING_FIELD_DEPTH = 'Depth';
export const SLIDING_FIELD_STOP = 'Socket';
export const SLIDING_FIELD_STOP_BY = 'Stopped short by';
export const SLIDING_THROUGH = 'Right through';
export const SLIDING_PARSE_LENGTH = 'Type a length more than zero.';
/** The Socket select's two stopped choices by the run's world axis; joints running different ways share one pair of words. */
const SIDE_WORDS = [['left', 'right'], ['bottom', 'top'], ['back', 'front']] as const;
export const slidingStopOption = (axes: ReadonlySet<number>, sign: 1 | -1): string =>
  `Stopped at the ${[...axes].sort((a, b) => a - b).map((k) => SIDE_WORDS[k]![sign === 1 ? 1 : 0]).join(' or ')}`;

export const slidingJointsCount = (n: number) => `${n} ${n === 1 ? 'end meets a face' : 'ends meet a face'}`;
export const SLIDING_NO_JOINT = "Select two or more parts where an end meets another part's face.";
export const SLIDING_NONE_TO_REMOVE = 'No sliding dovetails join the selected parts.';
export const slidingMade = (n: number) => `${n} sliding ${n === 1 ? 'dovetail' : 'dovetails'} cut.`;
export const slidingRemoved = (n: number) => `${n} sliding ${n === 1 ? 'dovetail' : 'dovetails'} removed.`;

export const slidingEndTaken = (part: string) => `${part} already has a tenon on that end — remove it first.`;
export const slidingTooThin = (part: string, need: number, units: Units) =>
  `${part} is too thin for a tail this deep at this angle: its neck would be under ${formatLength(need, units)}. Try a shallower socket or a smaller angle.`;
export const slidingTooDeep = (part: string) => `The socket would go right through ${part} — make it shallower.`;
export const slidingStopTooFar = (part: string) => `The stop leaves ${part} no tail — make it shorter.`;
export const slidingZone = (part: string) => `The socket would run into another joint on ${part}.`;
export function socketFaultText(f: SocketFault, part: string): string {
  switch (f) {
    case 'size': return `The socket would break out of ${part} — move the joint in from its edge, or make the socket shallower.`;
    case 'closed': return `The socket in ${part} is stopped at both ends, so nothing can slide into it.`;
    case 'meets': return `The socket would run into another feature on ${part} — move or remove that feature first.`;
  }
}
/** A linked copy would be left with half a joint (spec S5). */
export const slidingLinked = (part: string) =>
  `${part} is linked, and would be left with half a sliding dovetail — select the parts it meets too, or unlink it first.`;

/** Why joinery leaves a part with half a sliding dovetail alone (`leftAloneReason`; spec S7). */
export const slidingLeftAlone = (part: string) => `${part} has a sliding dovetail, so joinery leaves its size and place alone`;

/** Refine's refusal when reading a joined project's other joints back would resize a part under its socket (spec S7). */
export const slidingThroughJoints = (part: string) => `Refine can't yet keep a sliding dovetail on a part whose size other joints changed: ${part}.`;

/** The bench words of a socket's walls, after its depth. */
export const undercutWords = (undercut: number) => `sides undercut ${slopeAngle(undercut)}`;
/** A tail's bench words: `Sliding dovetail tail 1/2" at the shoulder, 5/8" at the tip, …`. */
export const tailWords = (neck: number, tip: number, width: number, length: number, flare: number, units: Units): string => {
  const f = (n: number) => formatLength(n, units);
  return `Sliding dovetail tail ${f(neck)} thick at the shoulder and ${f(tip)} at the tip, ${f(width)} wide, ${f(length)} long, sides ${slopeAngle(flare)} — length includes it`;
};
/** The two halves are planned together, so neither is edited alone (spec S6). */
export const SLIDING_HALF_LOCKED = 'This is half of a sliding dovetail. To change it, remove the joint and cut it again.';
/** What a row's Remove reaches besides its own part (spec S6; as a dovetail's row, fu 504). */
export const slidingRemoveReach = (others: readonly string[]) => `Remove takes the whole joint: ${others.join(', ')} ${others.length === 1 ? 'changes' : 'change'} too.`;
export const TAIL_NO_MORTISE = 'A sliding dovetail slides into a socket, not a mortise.';
