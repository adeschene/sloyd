import type { Board, Rotation, SloydDocument, StoredBoard } from './types';
import { sameShared } from './links';
import { linksToShapes } from './linksToShapes';
import { dissolveShapes, isShaped, pruneShapes, shapeUsers } from './shapes';
import { mirrorFeatures } from './frames';
import { CUT_GEOMETRY_KEYS } from './cuts';
import { sameAngleCut } from './angleCuts';
import { axisDimensions, boardExtents } from './geometry';
import { nextId } from './ids';
import { taperCutsFor, worldTapers } from './taperWorld';
import { angleCutsFor, angleRatiosOf, worldAngles } from './angleWorld';
import { holeRowsFor, sortHoleRows, worldHoles } from './holeWorld';
import { HOLE_KEYS, sameHoleRow } from './holes';
import { EPS } from './tolerance';
import type { HardwareUse, HoleRow } from './types';
import { hasTenons, sameTenon } from './roundTenons';
import { hasDovetails, sameDovetail } from './dovetailModel';
import { hasRectTenons, sameRectTenon } from './rectTenons';
import { hasMortises, sameMortise } from './mortises';
import { canonicalHardware } from './hardwareModel';
import { bandTypeOfKey, bandsFor, worldBands } from './bandWorld';
import { profilesFor, sortProfiles, worldProfiles } from './profileWorld';
import { twoSideRun } from './featureCarry';
import { keepsExactly } from './leanKeep';
import { sameCurve } from './curves';
import { archStations, curvesFor, sortCurves, worldCurves } from './curveWorld';
import { runDim, sameProfile } from './profiles';

const TURNS: readonly Rotation[] = [0, 90, 180, 270];

/**
 * The part re-stored at each OTHER quarter turn that leaves the world part unchanged (turned-links spec §2.2): the same
 * world box (so the same min corner, inv 2), the grain on the same world axis, and its tapers, miters, bevels and chamfers
 * re-stored on the same world faces through taperWorld and angleWorld (inv 44), and its hole rows through worldHoles and
 * holeRowsFor (AI-holes spec §5): canonical, every number kept exactly as the part's world reading gives it (never put on
 * the hole grid), each row taking an id by index from the part's own rows sorted canonically — POSITIONAL only: the turned
 * frame's canonical order can differ from the original's, so an id may land on another row; harmless, because `alignedTo`
 * overwrites every hole id with the representative's before the candidate is used (final review M4). None for a part with
 * rectangular cuts, a two-side profile run or a lean (final review M1) (AI-profiles spec §5: a one-side run or a loop turns, re-stored through
 * worldProfiles and profilesFor with an exact set, ids by index; a two-side run never). Bands (AI-bands spec §5) are re-stored on the same world edges through worldBands
 * and bandsFor (inv 44; bands carry no ids, so alignedTo needs no alignment for them). Curves (AI-curves spec B4, B10) are
 * re-stored through worldCurves and curvesFor with the exact set (every world value) and `known` (`archStations`), so a
 * turn cannot move an arch; ids by index from the part's own curves sorted canonically. None for a part with CARRIED curves
 * (a `worldCurves` null). A curved part with profiles or bands turns too (fu 634, the user's pick 2026-12-10; was B4's "no
 * turn"): each feature is re-stored on its own world form, and the turned part was measured to build the same wood (volume),
 * the same drawn edges and the same solid-edging strips, on a straight and on an arched edge. No candidate at a turn where a
 * cut, hole row, band, profile or curve has no stored form.
 */
export function turnCandidates(b: Board): Board[] {
  // A leaning part has none (final review M1): its lean is stored in the turn-0 frame, so `{ ...b, rotation }` would
  // re-aim the leg; it links by its own form and its mirror only (splayed legs §3.4).
  // A tenoned part has none, through `keepsExactly` (round tenons spec §3.1; plan Task 10): its tenons name ends of the stored length, so a turn
  // that reverses the length in the world (a flat part's 180°) would carry each tenon to the other world end.
  // A result board keeps no record of whether its curves were carried, so this reads the result itself (AI-curves spec
  // B10): carried curves are the ones with no world form. Curves beside a profile or band turn (fu 634; B4 kept them unturned).
  const shownCurves = worldCurves(b);
  if (b.cuts.length > 0 || twoSideRun(b) || keepsExactly(b) || (b.curves.length > 0 && shownCurves === null)) return [];
  const curveExact = new Set(shownCurves!.flatMap((w) => w.values));
  const curveKnown = archStations(b, b.curves);
  const curveIds = sortCurves(b.curves).map((c) => c.id);
  const shown = worldProfiles(b);
  if (shown === null) return [];
  const profileExact = new Set(shown.flatMap((p) => [p.size, p.fillet, p.depth, p.start, p.end]));
  // The part's own stored station distances and their L − at counterparts: a turn re-stores an exact one as itself.
  const known = b.profiles.flatMap((p) => (!('start' in p.run) ? [] : [p.run.start, p.run.end].flatMap((e) =>
    ('at' in e ? [e.at, b[runDim(e.side)] - e.at] : []))));
  const profileIds = sortProfiles(b.profiles).map((p) => p.id);
  const world = worldTapers(b);
  const angles = worldAngles(b);
  if (world === null || angles === null) return [];
  // Re-stored with the part's OWN slopes (exact-angle map), so a turned candidate can equal its representative exactly.
  const exact = angleRatiosOf([b]);
  const holes = worldHoles(b);
  const holeExact = new Set(holes.flatMap((r) => [r.diameter, r.depth, r.pitch, r.offset.x, r.offset.y, r.offset.z]));
  const bandEntries = worldBands(b);
  const bandId = bandTypeOfKey;
  const holeIds = sortHoleRows(b.holes).map((r) => r.id);
  const box = boardExtents(b);
  const grainAxis = axisDimensions(b).indexOf(b.grain);
  return TURNS.filter((r) => r !== b.rotation).flatMap((rotation): Board[] => {
    const t: Board = { ...b, rotation };
    if (boardExtents(t).some((v, i) => v !== box[i]) || axisDimensions(t).indexOf(b.grain) !== grainAxis) return [];
    const made = taperCutsFor(t, world);
    if ('fault' in made) return [];
    const more = angleCutsFor(t, angles, exact);
    if ('fault' in more) return [];
    const rows = holeRowsFor(t, holes, holeExact);
    if ('fault' in rows) return [];
    const edged = bandsFor(t, bandEntries, bandId);
    if ('fault' in edged) return [];
    const made2 = profilesFor(t, shown, profileExact, known);
    if ('fault' in made2) return [];
    const arcs = curvesFor(t, shownCurves!, curveExact, curveKnown);
    if ('fault' in arcs) return [];
    const restored = rows.rows.map((r, i) => ({ id: holeIds[i] ?? nextId(), ...r }));
    // A linked row not found in the candidate refuses the candidate (fu 669): its old id would name another row.
    const hardware = followRows(b, t, restored, holeExact);
    if (hardware === null) return [];
    return [{ ...t, curves: arcs.curves.map((c, i) => ({ id: curveIds[i] ?? nextId(), ...c })), bands: edged.bands, profiles: made2.profiles.map((p, i) => ({ id: profileIds[i] ?? nextId(), ...p })), angleCuts: [...made.cuts, ...more.cuts].map((c, i) => ({ id: b.angleCuts[i]?.id ?? nextId(), ...c })),
      holes: restored, hardware }];
  });
}

/** `uses` with each link's `row` sent through `ids` (old id → new id), canonical; the same array when none is linked. A
 *  link naming no row in `ids` (dangling) keeps its id. */
function relinked(uses: HardwareUse[], ids: ReadonlyMap<string, string>): HardwareUse[] {
  if (!uses.some((u) => u.row !== undefined)) return uses;
  return canonicalHardware(uses.map((u) => (u.row === undefined ? u : { ...u, row: ids.get(u.row) ?? u.row })));
}

/**
 * `b`'s hardware with each link moved onto the candidate's re-stored form of ITS row (hardware-from-holes spec §6, Amended
 * A5): `turnCandidates` gives ids by position, so the id a link names can sit on another row in the candidate. Each
 * original row is re-stored ALONE, exactly as the batch does it (`worldHoles` and `holeRowsFor` convert row by row and
 * only sort at the end), and found among the candidate's rows by `sameHoleRow` (the first unused, so equal rows pair
 * one to one): original row → candidate row, by geometry. The same array when `b` has no link. Null (fu 669) when a LINKED
 * row is not found: the candidate's ids are a permutation of the same ids, so keeping the old id would name another row,
 * and the caller refuses the candidate. Unreachable today (the per-row conversion equals the batch); exported for its test.
 */
export function followRows(b: Board, t: Board, restored: readonly HoleRow[], exact: ReadonlySet<number>): HardwareUse[] | null {
  if (!b.hardware.some((u) => u.row !== undefined)) return b.hardware;
  const used = new Set<number>();
  const ids = new Map<string, string>();
  for (const r of b.holes) {
    const one = holeRowsFor(t, worldHoles({ ...b, holes: [r] }), exact);
    if ('fault' in one) continue;
    const j = restored.findIndex((x, k) => !used.has(k) && sameHoleRow(x, one.rows[0]!));
    if (j < 0) continue;
    used.add(j);
    ids.set(r.id, restored[j]!.id);
  }
  if (b.hardware.some((u) => u.row !== undefined && !ids.has(u.row))) return null;
  return relinked(b.hardware, ids);
}

/**
 * The part as a MIRRORED user would store it (mirrored-links spec §5.1, fu 432; controller Ruling 1): the part itself and
 * each of its turn candidates, its features reflected along `mirrorDim` (flag flips, `mirrorFeatures`) and flagged. A
 * flagged part at turn r' draws R(r')·M·S; with S = M·(t's features) that is R(r')·t, the turn candidate's world, which is
 * `b`'s own world. So a candidate that `alignedTo` a representative makes `b` a mirrored user of its Shape with nothing in
 * the world moved. A part `turnCandidates` refuses (carried curves, curves beside a profile or band, a two-side run) has
 * only its unturned candidate. A part whose rectangular
 * cuts do not come back EXACTLY through two mirrors (`mirrorCut` is size-based) has none: the round trip would move wood.
 */
export function mirrorCandidates(b: Board): Board[] {
  const twice = mirrorFeatures(mirrorFeatures(b));
  if (!b.cuts.every((c, i) => CUT_GEOMETRY_KEYS.every((k) => c[k] === twice.cuts[i]![k]))) return [];
  return [b, ...turnCandidates(b)].map((t): Board => ({ ...mirrorFeatures(t), mirrored: true }));
}

/** `xs` permuted into `ref`'s order when the two match one to one under `same`; else `xs` as it is. */
function permutedLike<T>(ref: readonly T[], xs: T[], same: (a: T, b: T) => boolean): T[] {
  if (ref.length !== xs.length) return xs;
  const left = [...xs];
  const out: T[] = [];
  for (const r of ref) {
    const j = left.findIndex((x) => same(r, x));
    if (j < 0) return xs;
    out.push(left.splice(j, 1)[0]!);
  }
  return out;
}

/**
 * A mirror candidate's feature lists in the representative's ORDER (mirrored-links spec §5.1): a mirror keeps each list's
 * order while reflecting its entries, so rows a canonical sort put first can come second. Order is not geometry; each list
 * is reordered only when it matches the representative's one to one, exactly, so `alignedTo` and `sameShared` judge it
 * as they judge any part.
 */
function inOrderOf(rep: Board, c: Board): Board {
  return { ...c, angleCuts: permutedLike(rep.angleCuts, c.angleCuts, sameAngleCut), holes: permutedLike(rep.holes, c.holes, sameHoleRow),
    curves: permutedLike(rep.curves, c.curves, sameCurve), profiles: permutedLike(rep.profiles, c.profiles, sameProfile) };
}

/** The two stored hole distances a re-store computes in the part's own frame (`L − u`, `ext − w`), so the only ones that can
 *  drift between two parts converted from one world part (fu 877 F1); every other hole number is snapped or kept exact. */
const SETTLED_HOLE_KEYS: ReadonlySet<string> = new Set(['station', 'inset']);

/**
 * `c` with its hole rows re-stored onto the representative's numbers, or null (fu 877 F1). Two parts converted separately
 * from one world part (a Refine echo of a turned twin) can store a distance an ulp apart (`L − u` computed in each part's own
 * frame), so `alignedTo`'s exact comparison would leave them unlinked. A candidate settles only when its rows pair one to one
 * with the representative's, `station` and `inset` within `EPS` and every other field EQUAL (a single bore's pitch aside, fu
 * 338); pairing is by that nearness, not by index, because a mirror keeps a list's order (`inOrderOf` reorders only on an EXACT
 * match). Each row then takes its partner's numbers with its own id, in the representative's order, so each hole centre moves
 * by at most √2·`EPS`; `alignedTo` and `sameShared` still judge the result, unloosened. Probed and not drifting: a
 * thickness-through arch and a stopped roundover (`tmp/fu-877-f1/`); angle cuts are fu 877 F2.
 */
function settledOnto(rep: Board, c: Board): Board | null {
  if (c.holes.length === 0 || c.holes.length !== rep.holes.length) return null;
  const near = (r: HoleRow, q: HoleRow) => HOLE_KEYS.every((k) => {
    const x = r[k];
    const y = q[k];
    if (x === y || (k === 'pitch' && r.count === 1 && q.count === 1)) return true;
    return SETTLED_HOLE_KEYS.has(k) && typeof x === 'number' && typeof y === 'number' && Math.abs(x - y) <= EPS;
  });
  const used = new Set<number>();
  const holes: HoleRow[] = [];
  for (const q of rep.holes) {
    const j = c.holes.findIndex((r, i) => !used.has(i) && near(r, q));
    if (j < 0) return null;
    used.add(j);
    holes.push({ ...q, id: c.holes[j]!.id });
  }
  return { ...c, holes };
}

/**
 * `b` judged against a class representative (spec §2.3, amended; AI-holes spec §5): ids are not geometry, so a part whose
 * angle cuts (sameAngleCut), hole rows (sameHoleRow, HOLE_FIELDS without `id`), profiles, curves (sameCurve, CURVE_FIELDS;
 * AI-curves spec B4), tenons and dovetails equal the representative's, index by index, takes its ids first. Null when
 * `sameShared` still says no. A part with none of them is judged as it is: the same object, so plain linking is unchanged.
 */
export function alignedTo(rep: Board, b: Board): Board | null {
  if (b.angleCuts.length === 0 && b.holes.length === 0 && b.profiles.length === 0 && b.curves.length === 0 && !hasTenons(b) && !hasDovetails(b) && !hasRectTenons(b) && !hasMortises(b)) return sameShared(rep, b) ? b : null;
  if (b.angleCuts.length !== rep.angleCuts.length || !b.angleCuts.every((c, i) => sameAngleCut(c, rep.angleCuts[i]!))) return null;
  if (b.holes.length !== rep.holes.length || !b.holes.every((r, i) => sameHoleRow(r, rep.holes[i]!))) return null;
  if (b.curves.length !== rep.curves.length || !b.curves.every((c, i) => sameCurve(c, rep.curves[i]!))) return null;
  // fu 1150 (b) (opening profiles spec O9): a run round an opening names its curve by id, so it follows the curve's re-key.
  const curveIds = new Map(b.curves.map((c, i) => [c.id, rep.curves[i]!.id]));
  const rekeyed = b.profiles.map((p) => ('around' in p.run ? { ...p, run: { around: curveIds.get(p.run.around) ?? p.run.around } } : p));
  if (rekeyed.length !== rep.profiles.length || !rekeyed.every((p, i) => sameProfile(p, rep.profiles[i]!))) return null;
  // Tenons (round tenons spec §3.1) in canonical order, so index pairing is end pairing.
  const bt = b.tenons ?? [];
  const rt = rep.tenons ?? [];
  if (bt.length !== rt.length || !bt.every((t, i) => sameTenon(t, rt[i]!))) return null;
  // Dovetails (dovetails spec §3.4) likewise: canonical order, so index pairing is (dim, end) pairing.
  const bd = b.dovetails ?? [];
  const rd = rep.dovetails ?? [];
  if (bd.length !== rd.length || !bd.every((d, i) => sameDovetail(d, rd[i]!))) return null;
  // Rectangular tenons and mortises (apron tenons spec §3.1, §3.3) likewise: canonical order for tenons, stored order for mortises.
  const brt = b.rectTenons ?? [];
  const rrt = rep.rectTenons ?? [];
  if (brt.length !== rrt.length || !brt.every((t, i) => sameRectTenon(t, rrt[i]!))) return null;
  const bm = b.mortises ?? [];
  const rm = rep.mortises ?? [];
  if (bm.length !== rm.length || !bm.every((m, i) => sameMortise(m, rm[i]!))) return null;
  // A hardware link follows its row through the same index pairing as the hole ids (Amended A5), re-sorted canonically
  // (links sort by `row`), so twins each linked to their own equal row are judged equal by `sameShared`, unloosened.
  const a: Board = { ...b, hardware: relinked(b.hardware, new Map(b.holes.map((r, i) => [r.id, rep.holes[i]!.id]))), ...(bt.length > 0 ? { tenons: bt.map((t, i) => ({ ...t, id: rt[i]!.id })) } : {}), ...(bd.length > 0 ? { dovetails: bd.map((d, i) => ({ ...d, id: rd[i]!.id })) } : {}), ...(brt.length > 0 ? { rectTenons: brt.map((t, i) => ({ ...t, id: rrt[i]!.id })) } : {}), ...(bm.length > 0 ? { mortises: bm.map((m, i) => ({ ...m, id: rm[i]!.id })) } : {}), profiles: rekeyed.map((p, i) => ({ ...p, id: rep.profiles[i]!.id })),
    curves: b.curves.map((c, i) => ({ ...c, id: rep.curves[i]!.id })), angleCuts: b.angleCuts.map((c, i) => ({ ...c, id: rep.angleCuts[i]!.id })),
    holes: b.holes.map((r, i) => ({ ...r, id: rep.holes[i]!.id })) };
  return sameShared(rep, a) ? a : null;
}

/**
 * Generation's components (generate-assemblies spec §4): parts the model gave
 * the same ROLE whose shared fields are EXACTLY equal (`sameShared`, invariant
 * 18) become users of one Shape. Each role is split into classes of equal
 * parts, labelled `role#k`, and the labels go to `linksToShapes` — the ONE
 * label→shape builder (invariant 45) — so nothing here decides equality but
 * `sameShared`. Users are STORED parts: a part inside a definition counts once
 * however often it is placed, and a one-user shape dissolves.
 *
 * Each part is judged with its angle-cut and hole-row ids aligned to the class representative's (ids are not geometry; its
 * hardware links follow their rows, Amended A5) and, when it
 * does not match as it stands, at each quarter turn that leaves the world part unchanged (turned-links spec, fu 301), and
 * then as each mirror candidate: a hit stores it as a MIRRORED user of the class's Shape (mirrored-links spec §5.1, fu 432).
 *
 * `roles` maps a stored part id to its normalised role. Runs on a migrated
 * document; nothing in it is stored, so the role never reaches the file.
 */
export function linkByRole(doc: SloydDocument, roles: ReadonlyMap<string, string>): SloydDocument {
  if (roles.size === 0) return doc;
  const stored: StoredBoard[] = [...doc.boards, ...doc.definitions.flatMap((x) => x.boards)];
  const classes = new Map<string, Board[]>(); // role → one representative per class
  const labels = new Map<StoredBoard, string>();
  const replaced = new Map<StoredBoard, Board>(); // stored part → the aligned or turned part stored in its place
  for (const b of stored) {
    if (isShaped(b)) continue;
    const role = roles.get(b.id);
    if (!role) continue;
    const reps = classes.get(role) ?? [];
    classes.set(role, reps);
    let k = -1;
    let use: Board = b;
    // Neither depends on the representative: built once per part, on its first miss.
    let turns: Board[] | undefined;
    let mirrors: Board[] | undefined;
    const turnsOf = () => (turns ??= turnCandidates(b));
    const mirrorsOf = () => (mirrors ??= mirrorCandidates(b));
    for (let i = 0; i < reps.length && k < 0; i += 1) {
      // The part itself first, then each candidate in 0/90/180/270 order (spec §2.3), then its mirror candidates
      // (mirrored-links spec §5.1): unmirrored always first, so a symmetric part is never stored mirrored.
      const rep = reps[i]!;
      const hit = alignedTo(rep, b) ?? turnsOf().map((c) => alignedTo(rep, c)).find((x) => x !== null)
        ?? mirrorsOf().map((c) => alignedTo(rep, inOrderOf(rep, c))).find((x) => x !== null)
        // Only when nothing matches exactly: the same candidates, in the same order, settled onto the representative's hole
        // rows (fu 877 F1), so an exact match always wins and an exactly-linking design is unchanged.
        ?? [b, ...turnsOf()].map((c) => settledOnto(rep, c)).map((c) => c && alignedTo(rep, c)).find((x) => x)
        ?? mirrorsOf().map((c) => settledOnto(rep, inOrderOf(rep, c))).map((c) => c && alignedTo(rep, c)).find((x) => x) ?? null;
      if (hit) { k = i; use = hit; }
    }
    if (k < 0) { k = reps.length; reps.push(b); }
    if (use !== b) replaced.set(b, use);
    labels.set(use, `${role}#${k}`);
  }
  const swap = (bs: StoredBoard[]) => bs.map((b) => replaced.get(b) ?? b);
  const next: SloydDocument = replaced.size === 0 ? doc
    : { ...doc, boards: swap(doc.boards), definitions: doc.definitions.map((x) => ({ ...x, boards: swap(x.boards) })) };
  const linked = pruneShapes(linksToShapes(next, labels));
  // A mirror candidate is stored only as a mirrored user of a SHARED Shape (spec §5.1): one left plain by linksToShapes, or
  // the lone user of its Shape, goes back to the ORIGINAL part, so no plain part carries reflected features or the flag.
  // linksToShapes keeps every array's order, so its records pair with `next`'s by index.
  const mirrored = new Map([...replaced].filter(([, c]) => c.mirrored === true).map(([b, c]) => [c as StoredBoard, b]));
  if (mirrored.size === 0) return dissolveShapes(linked);
  const users = shapeUsers(linked);
  const restore = (before: StoredBoard[], after: StoredBoard[]) => after.map((a, i) => {
    const original = mirrored.get(before[i]!);
    return original === undefined || (isShaped(a) && (users.get(a.shape) ?? 0) > 1) ? a : original;
  });
  return dissolveShapes(pruneShapes({ ...linked, boards: restore(next.boards, linked.boards),
    definitions: linked.definitions.map((x, j) => ({ ...x, boards: restore(next.definitions[j]!.boards, x.boards) })) }));
}