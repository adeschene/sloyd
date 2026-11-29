/**
 * THE shared float tolerance (cleanup round, fu 889): what 20 modules each declared privately as `const EPS = 1e-9`. A leaf
 * module: it imports nothing. Far below any length a woodworker reads, far above float drift through a few transforms.
 * A module whose tolerance carries its own reasoning (a spec's "judged at 1e-9", the cut list's flush rule) keeps its own
 * documented constant; `units/` keeps its own (that layer imports nothing). The design checks' world tolerances are
 * `checkTolerances.ts`' (`TOUCH`), a different quantity.
 */
export const EPS = 1e-9;
