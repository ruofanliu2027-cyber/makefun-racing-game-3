// Neon Rush GP — the numbers every other module agrees on: the view, the
// circuit shape, how the cars handle, and the neon palette.

export const VIEW = { width: 960, height: 720 };

/** Laps in a full race. Crossing the line ends lap RACE_LAPS. */
export const RACE_LAPS = 3;

/**
 * The circuit as control points for a closed Catmull-Rom loop, driven
 * clockwise: right along the top straight, down the east side through a
 * kink, back along the bottom with a dip, and up the west side to the
 * start/finish line on the top straight. samples is how many centreline
 * points the loop is baked into.
 */
export const TRACK = {
  control: [
    [180, 210], [380, 128], [600, 132], [768, 198], [798, 330],
    [688, 428], [738, 556], [556, 640], [356, 598], [218, 640],
    [128, 482], [138, 318],
  ],
  samples: 280,
  halfWidth: 44,
};

/** Player car handling, in pixels and seconds. maxSpeed is px/s on the road. */
export const CAR = {
  length: 34,
  width: 18,
  maxSpeed: 305,
  reverseMax: 55,
  accel: 210,
  brake: 340,
  turnRate: 3.5,
  drag: 0.5,
  offroadMax: 95,
};

/** Display conversion: px/s to the km/h the speedometer shows. */
export const KMH = 0.62;

export const PALETTE = {
  sky: '#060913',
  grass: '#0a2c22',
  grassDark: '#071f18',
  road: '#252b46',
  roadEdge: '#e9f6ff',
  kerbA: '#ff2e63',
  kerbB: '#f2f7ff',
  centreDash: '#7fd4ff',
  startLine: '#f2f7ff',
  player: '#17c8f5',
  playerTrim: '#0a5a74',
  rivals: ['#ff2e8f', '#ffb02e', '#7dff3b'],
  rivalTrim: '#38102e',
  coin: '#ffd94d',
  text: '#eaf6ff',
  dim: '#8fa8c8',
  accent: '#17c8f5',
  danger: '#ff2e63',
  panel: 'rgba(7, 11, 28, 0.82)',
};
