export type Points = number[][];

/** The line `k` of the way (0 to 1) from one run of points to another of the same length. */
export const blend = (from: Points, to: Points, k: number): string =>
  to.map(([x, y], i) => `${i ? 'L' : 'M'}${from[i][0] + (x - from[i][0]) * k},${from[i][1] + (y - from[i][1]) * k}`).join(' ');
