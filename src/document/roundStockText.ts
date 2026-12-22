import { formatLength, type Units } from '../units/length';

/** The round stock copy (fu 477, round stock spec R2), the ONE home. */
export const TURN_ROUND = 'Turn it round';
export const SQUARE_AGAIN = 'Square it again';
export const ROUND_DIAMETER = 'Diameter';
export const roundLine = (d: number, units: Units) => `Round, ${formatLength(d, units)} diameter`;
/** Turning, squaring or sizing it would break something else on the part. */
export const ROUND_MEETS_HOLE = 'A hole would run into the rounding — move it or remove it first.';
export const ROUND_MEETS_MORTISE = 'A mortise would run into the rounding — move it or remove it first.';
export const ROUND_MEETS_PROFILE = 'The rounding would run into another profile or a corner — remove it first.';
export const ROUND_NOT_POSITIVE = 'The diameter must be more than zero.';
/** Add stretcher's section select. */
export const RUNG_SHAPE = 'Rung';
export const RUNG_SHAPE_OPTIONS = { square: 'Square', round: 'Round' } as const;
