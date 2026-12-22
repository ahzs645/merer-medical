import { ReactNode } from 'react';

/**
 * A measurement, dose or code: always read left to right.
 *
 * In Arabic the page flows the other way and took "15.9 g/dL" apart into
 * "g/dL 15.9", and "36 %" into "% 36".
 */
export function Reading({ children }: { children: ReactNode }) {
  return <bdi dir="ltr">{children}</bdi>;
}
