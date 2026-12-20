// fu 905 round 2, Task 1: loose-tenon is a joint kind the chooser offers at end-into-face sites, parses with no sizes, never
// defaults, is skipped by the box recipes as a butt, and is never ruled out by the box trials.
import { describe, expect, it } from 'vitest';
import { createBoard, createDocument, flatDocument, migrateDocument } from '../../document/document';
import type { Board, FlatDocument, HoleRow, Mortise, SloydDocument } from '../../document/document';
import { designToDocument } from '../../document/generated';
import { axisDimensions, endFacing, fromWorldOffset } from '../../document/geometry';
import { JOINERY_PROMPT, JOINT_SCHEMA, defaultChoice, parseChoices, siteMessage, validChoice } from './choose';
import { featureAllowed } from './featureZones';
import { applyJoints } from './recipes';
import type { JointChoice } from './recipes';
import { findSites } from './sites';
import type { Site } from './sites';

const post = (id: string, name: string, x: number, z = 0) =>
  createBoard({ id, name, posture: 'upright', length: 30, width: 1.5, thickness: 1.5, position: [x - 0.75, 0, z - 0.75] });
const rail = (id: string, name: string, y: number, z = 0) =>
  createBoard({ id, name, posture: 'on-edge', rotation: 0, length: 10.5, width: 3, thickness: 0.75, position: [-5.25, y, z - 0.375] });
const frameDoc = (boards: Board[]): FlatDocument =>
  flatDocument(migrateDocument({ ...createDocument('Frame'), boards }) as SloydDocument);
const frame = () => frameDoc([post('pa', 'Post A', -6), post('pb', 'Post B', 6), rail('ra', 'Rail', 10), rail('lo', 'Lower', 3)]);
const named = (doc: FlatDocument, name: string) => doc.boards.find((b) => b.name === name)!;
const into = (doc: FlatDocument, sites: readonly Site[], enter: string, receive: string) =>
  sites.find((s) => doc.boards[s.enter]!.name === enter && doc.boards[s.receive]!.name === receive)!;
const butt = (s: Site): JointChoice => ({ site: s.id, joint: 'butt' });

describe('allowedFor', () => {
  it('offers loose-tenon at end-into-face only, right before butt', () => {
    const doc = frame();
    const sites = findSites(doc);
    const s = into(doc, sites, 'Rail', 'Post A');
    expect(s.kind).toBe('end-into-face');
    expect(s.allowed).toEqual(['mortise-tenon', 'dado', 'loose-tenon', 'butt']);
    const others = sites.filter((x) => x.kind !== 'end-into-face');
    for (const o of others) expect(o.allowed).not.toContain('loose-tenon');
  });
  it('a face-against-edge and a crossing site do not offer it', () => {
    const t = (name: string, at: [number, number, number], size: [number, number, number]) =>
      ({ name, material: 'oak', at: { x: at[0], y: at[1], z: at[2] }, size: { x: size[0], y: size[1], z: size[2] } });
    const doc = flatDocument(designToDocument({ name: 'T', parts: [
      t('Side', [0, 0, 0], [0.75, 30, 11.25]), t('Back', [0, 0, 11.25], [21.5, 30, 0.25]),
      t('Lower', [0, 5, 30], [20, 0.75, 2]), t('Upper', [9, 5.75, 21], [2, 0.75, 20]),
    ] }).doc);
    const sites = findSites(doc);
    expect(new Set(sites.map((s) => s.kind))).toEqual(new Set(['face-against-edge', 'crossing']));
    for (const s of sites.filter((x) => x.kind !== 'end-into-face')) expect(s.allowed).not.toContain('loose-tenon');
  });
});

describe('the prompt and schema', () => {
  it('the JOINT_SCHEMA enum is the Global Constraints order', () => {
    const items = ((JOINT_SCHEMA.properties as Record<string, { items: { properties: { joint: { enum: string[] } } } }>).joints).items;
    // fu 488 D1 added box-joint before butt; fu 501 D1 dovetail after it; its half-blind round half-blind-dovetail after that.
    expect(items.properties.joint.enum).toEqual(['mortise-tenon', 'dado', 'stopped-dado', 'rabbet', 'half-lap', 'loose-tenon', 'box-joint', 'dovetail', 'half-blind-dovetail', 'butt']);
  });
  it('JOINERY_PROMPT carries both verbatim lines, the joint line between half-lap and butt', () => {
    const joint = '- loose-tenon: a separate tenon glued into a mortise in EACH part; neither part changes length. No sizes: the program sizes it.';
    const rule = 'Choose loose-tenon only where mortise-tenon is not offered, or where the design already uses loose tenons (the message says so).';
    expect(JOINERY_PROMPT).toContain(joint);
    expect(JOINERY_PROMPT).toContain(rule);
    expect(JOINERY_PROMPT.indexOf('- half-lap:')).toBeLessThan(JOINERY_PROMPT.indexOf(joint));
    expect(JOINERY_PROMPT.indexOf(joint)).toBeLessThan(JOINERY_PROMPT.indexOf('- butt:'));
    expect(JOINERY_PROMPT.indexOf('Rules of thumb:')).toBeLessThan(JOINERY_PROMPT.indexOf(rule));
  });
});

describe('siteMessage', () => {
  it('says the design uses loose tenons exactly once when asked, and never otherwise', () => {
    const doc = frame();
    const sites = findSites(doc);
    const line = 'The design already uses loose tenons.';
    const on = siteMessage(doc, sites, true);
    expect(on.split(line)).toHaveLength(2);
    expect(on.indexOf(line)).toBeLessThan(on.indexOf('Parts:'));
    expect(siteMessage(doc, sites)).toBe(siteMessage(doc, sites, false));
    expect(siteMessage(doc, sites)).not.toContain(line);
  });
});

describe('parseChoices, validChoice, defaultChoice', () => {
  it('keeps loose-tenon with its size dropped', () => {
    const doc = frame();
    const sites = findSites(doc);
    const s = into(doc, sites, 'Rail', 'Post A');
    const out = parseChoices({ joints: sites.map((x) => (x === s ? { site: x.id, joint: 'loose-tenon', tenonLength: 1 } : { site: x.id, joint: 'butt' })) }, sites, doc);
    expect(out.choices.find((c) => c.site === s.id)).toEqual({ site: s.id, joint: 'loose-tenon' });
    expect(out.notes).toEqual([]);
  });
  it('validChoice is true where offered and false where allowed lacks it', () => {
    const doc = frame();
    const sites = findSites(doc);
    const s = into(doc, sites, 'Rail', 'Post A');
    const c: JointChoice = { site: s.id, joint: 'loose-tenon' };
    expect(validChoice(c, s, doc)).toBe(true);
    expect(validChoice(c, { ...s, allowed: ['butt'] }, doc)).toBe(false);
  });
  it('parseChoices falls back where it is not offered', () => {
    const doc = frame();
    const sites = findSites(doc);
    const s = into(doc, sites, 'Rail', 'Post A');
    const narrowed = sites.map((x) => (x === s ? { ...x, allowed: ['butt' as const] } : x));
    const out = parseChoices({ joints: [{ site: s.id, joint: 'loose-tenon' }] }, narrowed, doc);
    expect(out.choices.find((c) => c.site === s.id)!.joint).toBe('butt');
    expect(out.notes.join(' ')).toContain('not possible there');
  });
  it('defaultChoice never returns loose-tenon, even where it is the only joint but butt', () => {
    const doc = frame();
    const sites = findSites(doc);
    for (const s of sites) expect(defaultChoice(s, doc, sites).joint).not.toBe('loose-tenon');
    // With mortise-tenon and dado both gone, the default is butt, not the loose kind.
    for (const s of sites) expect(defaultChoice({ ...s, allowed: s.allowed.filter((j) => j === 'loose-tenon' || j === 'butt') }, doc, sites).joint).not.toBe('loose-tenon');
  });
});

describe('applyJoints', () => {
  it('builds a loose-tenon choice exactly as butt and reports nothing for it', () => {
    const doc = frame();
    const sites = findSites(doc);
    const s = into(doc, sites, 'Rail', 'Post A');
    const withLoose = applyJoints(doc, sites, sites.map((x) => (x === s ? { site: x.id, joint: 'loose-tenon' as const } : butt(x))));
    const withButt = applyJoints(doc, sites, sites.map(butt));
    expect(withLoose.doc).toEqual(withButt.doc);
    expect(withLoose.applied.some((a) => a.site === s.id)).toBe(false);
    expect(withLoose.applied).toHaveLength(sites.length - 1);
    expect(withLoose.skipped).toEqual([]);
  });
});

describe('featureAllowed', () => {
  const holeAt = (b: Board, k: number, fromSide: -1 | 1, at: [number, number, number], diameter: number, depth: number, id: string): HoleRow => {
    const dims = axisDimensions(b);
    const [p, q] = [0, 1, 2].filter((a) => a !== k);
    const local = (a: number) => fromWorldOffset(b, a, at[a] - b.position[a]);
    return { id, face: dims[k], from: endFacing(b, k, fromSide), diameter, depth, along: dims[p], alongFrom: 'min', station: local(p), count: 1, pitch: 0, acrossFrom: 'min', inset: local(q) };
  };
  it('featureAllowed keeps loose-tenon where a hole in the receiver costs mortise-tenon, and never rules it out', () => {
    const doc = frame();
    const pa = named(doc, 'Post A');
    // A hole into Post A's +X face at the rail's height: the rail's tenon zone.
    const holed: FlatDocument = { ...doc, boards: doc.boards.map((b) => (b === pa ? { ...b, holes: [holeAt(b, 0, 1, [-6, 11.5, 0], 0.375, 0.75, 'h1')] } : b)) };
    const sites = findSites(holed);
    const s = into(holed, sites, 'Rail', 'Post A');
    expect(s.allowed).toContain('loose-tenon');
    const out = featureAllowed(holed, sites);
    const mine = out.sites.find((x) => x.id === s.id)!;
    expect(mine.allowed).not.toContain('mortise-tenon');
    expect(mine.allowed).toContain('loose-tenon');
    expect(out.ruledOut.some((r) => r.site === s.id && r.kind === 'mortise-tenon')).toBe(true);
    expect(out.ruledOut.some((r) => (r.kind as string) === 'loose-tenon')).toBe(false);
  });
  it('a left-alone entering part (mortised) keeps loose-tenon and loses every grow or move kind', () => {
    const doc = frame();
    const m: Mortise = { id: 'm1', face: 'thickness', from: 'max', along: 'length', alongFrom: 'min', station: 4, acrossFrom: 'min', inset: 0.75, long: 1, short: 0.25, depth: 0.25 };
    const railB = named(doc, 'Rail');
    const mortised: FlatDocument = { ...doc, boards: doc.boards.map((b) => (b === railB ? { ...b, mortises: [m] } : b)) };
    const sites = findSites(mortised);
    const out = featureAllowed(mortised, sites);
    for (const s of sites.filter((x) => mortised.boards[x.enter]!.name === 'Rail')) {
      const mine = out.sites.find((x) => x.id === s.id)!;
      expect(mine.allowed).toEqual(['loose-tenon', 'butt']);
    }
    expect(out.ruledOut.every((r) => r.leftAlone === true && (r.kind as string) !== 'loose-tenon')).toBe(true);
  });
});
