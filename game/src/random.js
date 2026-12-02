// A small seeded generator so the grid, the rivals and the coins are the
// same for the same seed — and the staged screenshots always stage the
// same race.

export function makeRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A value in [low, high) from the given generator. */
export function range(rng, low, high) {
  return low + rng() * (high - low);
}
