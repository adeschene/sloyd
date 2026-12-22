import { useMemo } from 'react';
import type { RefObject } from 'react';
import { useThree } from '@react-three/fiber';

/**
 * Where a drei `Html` label is put on the page: the canvas's own parent, from the first commit on. Left to itself `Html` uses that
 * parent until R3F connects its events, then the events' element: it unmounts the label's React root and makes another on the same
 * element, and after a page load the first placed dimension showed no value (measured with fu 618; a fixed parent cures it).
 */
export function useLabelPortal(): RefObject<HTMLElement> {
  const gl = useThree((s) => s.gl);
  return useMemo(() => ({ current: gl.domElement.parentElement! }), [gl]);
}
