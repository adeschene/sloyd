import type { Drawing, P2, Seg2, View } from '../document/drawing';
import type { PartFeature } from '../document/featureKeys';
import { labelHeight, labelWidth } from './diagramLabels';
import { toSvg, type Placement } from './planLayout';
import { dot } from '../document/vec';

/**
 * The trio's feature keys (feature callouts spec §4): per feature one view (§2.3), letters by identical key line in
 * reading order (§4.2), one tag per instance on a drawn line (§4.3; inv 16), merged and pushed clear (§4.4). Pure; SVG
 * units throughout, so collisions are judged as drawn. A box-joint corner's two part ends are ONE instance (joint callouts spec,
 * Amended 2026-11-29, JC-1–JC-5: `instancesOf`), so the count `(N×)` counts corners there (decision 2 (a)).
 */
export const KEY_LEADER = 14;
export const KEY_PAD = 3;
export const KEY_PUSHES = 8;

export interface KeyView { view: View; d: Drawing; at: Placement }
export interface KeyTag { letter: string; anchor: P2; centre: P2 }
export interface KeyLine { letter: string; text: string; count: number; shown: string }
export interface KeyPlan { radius: number; tags: KeyTag[]; lines: KeyLine[]; notShown: string[]; unkeyed: string[] }

export const letterOf = (i: number): string => (i < 26 ? String.fromCharCode(65 + i) : letterOf(Math.floor(i / 26) - 1) + letterOf(i % 26));

/** Ties go Front, then Side, then Plan (§2.3); `views` arrive Plan, Front, Side. */
const TIE = [1, 2, 0];

function isTrue(f: PartFeature, toward: readonly number[]): boolean {
  if (f.trueAxis) return Math.abs(dot(f.trueAxis, toward)) >= 1 - 1e-9;
  if (f.trueNormal) return Math.abs(dot(f.trueNormal, toward)) <= 1e-9;
  return false;
}
const owns = (f: PartFeature) => (s: Seg2) => s.feature !== undefined && f.tags.includes(s.feature);

export function chooseView(f: PartFeature, views: readonly KeyView[]): { i: number; hidden: boolean } | null {
  return chooseOver([f], views);
}

/** A box-joint corner's view (joint callouts spec, Amended 2026-11-29, JC-2): `chooseView`'s steps for one feature whose drawn
 *  segments are both parts' and which is true wherever EITHER part's is. */
const chooseCornerView = (fs: readonly PartFeature[], views: readonly KeyView[]) => chooseOver(fs, views);

function chooseOver(fs: readonly PartFeature[], views: readonly KeyView[]): { i: number; hidden: boolean } | null {
  const has = (i: number, hidden: boolean) => fs.some((f) => (hidden ? views[i]!.d.hidden : views[i]!.d.visible).some(owns(f)));
  const tru = (i: number) => fs.some((f) => isTrue(f, views[i]!.view.toward));
  const steps: [(i: number) => boolean, boolean][] = [
    [(i) => tru(i) && has(i, false), false],
    [(i) => has(i, false), false],
    [(i) => tru(i) && has(i, true), true],
    [(i) => has(i, true), true],                // ruling P2
  ];
  for (const [ok, hidden] of steps) {
    const i = TIE.find(ok);
    if (i !== undefined) return { i, hidden };
  }
  return null;
}

const dist = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

type Box = [number, number, number, number];
const boxMemo = new WeakMap<Drawing, Map<string, Box>>();
const centreMemo = new WeakMap<Drawing, Map<string, P2>>();
const centreOfBox = (b: Box): P2 => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
/** Each part's projected bounding box (`[minX, minY, maxX, maxY]`) in one view: one loop over the segments, memoised per
 *  drawing (final review #1: spreading a densely drilled part's endpoints into Math.min/max overflowed the stack at ~130k
 *  arguments, and re-scanning every segment per feature cost ~120 ms a trio). */
function boxesOf(d: Drawing): Map<string, Box> {
  const hit = boxMemo.get(d);
  if (hit) return hit;
  const box = new Map<string, Box>();
  for (const s of [d.visible, d.hidden]) for (const g of s) {
    const b = box.get(g.part) ?? [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of [g.a, g.b]) {
      if (p[0] < b[0]) b[0] = p[0];
      if (p[1] < b[1]) b[1] = p[1];
      if (p[0] > b[2]) b[2] = p[0];
      if (p[1] > b[3]) b[3] = p[1];
    }
    box.set(g.part, b);
  }
  boxMemo.set(d, box);
  return box;
}
/** Each part's projected bounding-box centre in one view, derived from `boxesOf`. */
function centresOf(d: Drawing): Map<string, P2> {
  const hit = centreMemo.get(d);
  if (hit) return hit;
  const out = new Map<string, P2>([...boxesOf(d)].map(([part, b]) => [part, centreOfBox(b)]));
  centreMemo.set(d, out);
  return out;
}

/**
 * The trio's features as INSTANCES (joint callouts spec, Amended 2026-11-29, JC-1): a box feature carrying a corner key keys
 * with every other feature of the SAME corner AND the same key line as ONE instance (a corner's two part ends, one tag);
 * every other feature, and a cornered one left alone, is an instance by itself. First-seen order, so a sheet with no paired
 * corner keys exactly as before (JC-5).
 */
function instancesOf(features: readonly PartFeature[]): PartFeature[][] {
  const out: PartFeature[][] = [];
  const byCorner = new Map<string, PartFeature[]>();
  for (const f of features) {
    if (f.corner === undefined) { out.push([f]); continue; }
    const at = `${f.corner}|${f.text}`;
    const hit = byCorner.get(at);
    if (hit) { hit.push(f); continue; }
    const g = [f];
    byCorner.set(at, g);
    out.push(g);
  }
  return out;
}

function unionCentre(d: Drawing, fs: readonly PartFeature[]): P2 {
  const boxes = boxesOf(d);
  const u: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const f of fs) {
    const b = boxes.get(f.part);
    if (!b) continue;
    u[0] = Math.min(u[0], b[0]); u[1] = Math.min(u[1], b[1]); u[2] = Math.max(u[2], b[2]); u[3] = Math.max(u[3], b[3]);
  }
  return centreOfBox(u);
}

export function planKeys(features: readonly PartFeature[], views: readonly KeyView[], scale: number, size: { width: number; height: number }): KeyPlan {
  interface Inst { text: string; vi: number; anchor: P2; dir: P2; corner: boolean }
  const insts: Inst[] = [];
  const notShown: string[] = [];
  for (const fs of instancesOf(features)) {
    const f = fs[0]!;
    const c = fs.length === 1 ? chooseView(f, views) : chooseCornerView(fs, views);
    if (!c) { if (!notShown.includes(f.text)) notShown.push(f.text); continue; }
    const v = views[c.i]!;
    const map = toSvg(v.d, v.at, scale);
    const drawn = c.hidden ? v.d.hidden : v.d.visible;
    const own = fs.length === 1 ? drawn.filter(owns(f)) : drawn.filter((s) => fs.some((x) => owns(x)(s)));
    // A corner (JC-3): from the centre of the two parts' COMBINED projected box, so the tag sits outside the corner.
    const centre = fs.length === 1 ? centresOf(v.d).get(f.part)! : unionCentre(v.d, fs);
    let best = own[0]!.a;
    for (const s of own) for (const p of [s.a, s.b]) if (dist(p, centre) > dist(best, centre) + 1e-12) best = p;
    const A = map(best);
    const C = map(centre);
    const l = dist(A, C);
    insts.push({ text: f.text, vi: c.i, anchor: A, dir: l > 1e-9 ? [(A[0] - C[0]) / l, (A[1] - C[1]) / l] : [0, -1], corner: fs.length > 1 });
  }
  insts.sort((x, y) => x.vi - y.vi || x.anchor[1] - y.anchor[1] || x.anchor[0] - y.anchor[0]);

  const lines: KeyLine[] = [];
  const lineOf = new Map<string, KeyLine>();
  for (const i of insts) {
    let line = lineOf.get(i.text);
    if (!line) { line = { letter: letterOf(lines.length), text: i.text, count: 0, shown: '' }; lines.push(line); lineOf.set(i.text, line); }
    line.count += 1;
  }
  for (const l of lines) l.shown = l.count > 1 ? `${l.text} (${l.count}×)` : l.text;

  const r = Math.max(labelHeight(), ...lines.map((l) => labelWidth(l.letter))) / 2 + KEY_PAD;
  const clamp = (p: P2): P2 => [Math.min(Math.max(p[0], r), size.width - r), Math.min(Math.max(p[1], r), size.height - r)];
  const at = (i: Inst, k: number) => clamp([i.anchor[0] + i.dir[0] * (KEY_LEADER + r + k * r), i.anchor[1] + i.dir[1] * (KEY_LEADER + r + k * r)]);
  const tags: KeyTag[] = [];
  const unkeyed: string[] = [];
  const ordered = [...insts].sort((x, y) => lines.indexOf(lineOf.get(x.text)!) - lines.indexOf(lineOf.get(y.text)!));
  for (const i of ordered) {
    const letter = lineOf.get(i.text)!.letter;
    let centre = at(i, 0);
    // Merge (§4.4), never for a box-joint corner: it is merged by corner, never by distance (JC-1), so two corners of one
    // letter drawn at one point (a stacked drawer's far and near corners in Front) keep a tag each, pushed clear below (the
    // R12 guard merges one only once its pushes run out).
    if (!i.corner && tags.some((t) => t.letter === letter && dist(t.centre, centre) < 2 * r)) continue;
    let k = 0;
    while (tags.some((t) => dist(t.centre, centre) < 2 * r - 1e-9) && k < KEY_PUSHES) centre = at(i, ++k);
    if (tags.some((t) => dist(t.centre, centre) < 2 * r - 1e-9)) {
      // R12 guard: a corner whose pushes ran out merges into a drawn tag of its OWN letter within 2r of its unpushed place
      // (draws nothing more), so a letter that has a tag there is never also listed as not keyed. Only after the pushes fail.
      const home = at(i, 0);
      if (i.corner && tags.some((t) => t.letter === letter && dist(t.centre, home) < 2 * r)) continue;
      if (!unkeyed.includes(letter)) unkeyed.push(letter);
      continue;
    }
    tags.push({ letter, anchor: i.anchor, centre });
  }
  return { radius: lines.length > 0 ? r : 0, tags, lines, notShown, unkeyed };
}
