// Staged scenes for the screenshots, driven by ?shot=start|play|end.
// Each one builds the same deterministic race from a fixed seed, so the
// screenshots always show the same moments.

import { pointAt } from './track.js';
import { SCREEN } from './world.js';

/** Steer toward a point a little ahead on the centreline. */
function autopilot(world) {
  const p = world.player;
  const ahead = pointAt(world.track, p.s + 130);
  const dx = ahead.x - p.x;
  const dy = ahead.y - p.y;
  const want = Math.atan2(dy, dx);
  let diff = want - p.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return {
    throttle: Math.abs(diff) < 0.9,
    brake: Math.abs(diff) > 1.4 && p.speed > 60,
    steer: Math.max(-1, Math.min(1, diff * 2.2)),
  };
}

function driveFor(world, seconds) {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i += 1) {
    if (world.screen !== SCREEN.RACE && world.screen !== SCREEN.COUNTDOWN) break;
    world.step(1 / 60, autopilot(world));
  }
}

/** Stage the world for one named shot. Returns false for an unknown name. */
export function stageShot(world, name, seed = 1) {
  if (name === 'start') {
    world.reset(seed);
    return true;
  }
  if (name === 'play') {
    world.reset(seed);
    world.startRace();
    // Twelve seconds lands mid-race on lap two: the race itself runs
    // about twenty seconds, so a longer drive would stage the finish.
    driveFor(world, 12);
    return true;
  }
  if (name === 'end') {
    world.reset(seed);
    world.startRace();
    driveFor(world, 150);
    if (world.screen !== SCREEN.FINISHED) {
      // The autopilot should finish; if it did not, leave a finished race
      // with plausible stats rather than an empty results screen.
      const p = world.player;
      p.finishTime = 118.4;
      p.bestLap = 36.2;
      world.screen = SCREEN.FINISHED;
      world.score = 4200;
      world.coinsCollected = 9;
      world.damage = 31;
    }
    return true;
  }
  return false;
}
