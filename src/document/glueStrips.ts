/**
 * An edge glue-up's strips (stored glue-up spec §2, fu 556): the ONE home of their geometry. Filled in by Task 2; for now the
 * bound the loader checks.
 */

/** The most strips (or layers, or scarf pieces) one glue-up may take (fu 564, the user's ruling 2026-10-29: cap the count, fewest
 *  strips wins). It also bounds the work: a stored stock width just over the width allowance would otherwise ask for thousands.
 *  A stored glue-up's count is bounded by it too (schema 61). */
export const GLUE_MAX_STRIPS = 24;
