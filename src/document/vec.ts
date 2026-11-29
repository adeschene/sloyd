/**
 * THE 3-vector helpers (cleanup round, fu 889): one home for what 20-odd files each defined privately. A leaf module: it
 * imports nothing. Each body is the exact expression the private copies used, operation order included, so a file that
 * moved onto these computes the same bits it did (floating-point results depend only on that order; nothing here
 * normalises `-0`). `hulls.ts`' `unit` and `at` add `+ 0` to normalise `-0` and stay there, by design.
 */
type V3 = [number, number, number];

export const dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
export const sub = (a: readonly number[], b: readonly number[]): V3 => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
export const add = (a: readonly number[], b: readonly number[]): V3 => [a[0]! + b[0]!, a[1]! + b[1]!, a[2]! + b[2]!];
export const cross = (a: readonly number[], b: readonly number[]): V3 =>
  [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
export const scale = (a: readonly number[], k: number): V3 => [a[0]! * k, a[1]! * k, a[2]! * k];
export const len = (a: readonly number[]) => Math.hypot(a[0]!, a[1]!, a[2]!);
