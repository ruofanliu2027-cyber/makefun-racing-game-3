// The race itself: player physics, three rival cars on the racing line,
// lap and progress bookkeeping, coins, damage and the screen state
// machine. step() advances everything by dt and returns a bitmask of
// events so the shell can play the right sounds without the world
// knowing about audio.

import { CAR, RACE_LAPS } from './config.js';
import { buildTrack, nearestOnTrack, pointAt } from './track.js';
import { makeRandom, range } from './random.js';

export const SCREEN = {
  TITLE: 'title',
  COUNTDOWN: 'countdown',
  RACE: 'race',
  PAUSED: 'paused',
  FINISHED: 'finished',
  WRECKED: 'wrecked',
};

export const EV = {
  COIN: 1, CRASH: 2, LAP: 4, COUNT: 8, GO: 16, FINISH: 32, WRECK: 64, SCRAPE: 128,
};

// Grid slots from the front: three rivals ahead, the player last of all.
const GRID = [
  { back: 30, side: -15 },
  { back: 54, side: 16 },
  { back: 78, side: -16 },
  { back: 102, side: 15 },
];

/** Wrap an arc-length difference into (-total/2, total/2]. */
function wrapDelta(track, d) {
  const half = track.total / 2;
  while (d > half) d -= track.total;
  while (d <= -half) d += track.total;
  return d;
}

export class World {
  constructor(seed = 1) {
    this.track = buildTrack();
    this.reset(seed);
  }

  reset(seed = 1) {
    const next = makeRandom(seed * 7919 + 13);
    const t = this.track;
    this.screen = SCREEN.TITLE;
    this.time = 0;
    this.raceTime = 0;
    this.countdown = 0;
    this.lastCount = 4;
    this.shake = 0;

    // Player: last on the grid, as the challenger.
    const slot = GRID[GRID.length - 1];
    const gp = pointAt(t, -slot.back);
    this.player = {
      x: gp.x - Math.sin(gp.angle) * slot.side,
      y: gp.y + Math.cos(gp.angle) * slot.side,
      angle: gp.angle,
      speed: 0,
      s: -slot.back,
      raceDist: 0,
      lap: 1,
      lapStart: 0,
      lapTimes: [],
      bestLap: null,
      offroad: false,
      finished: false,
      finishTime: null,
    };
    this.prevS = this.player.s;

    // Rivals start ahead on the grid and then run their own pace.
    this.rivals = GRID.slice(0, GRID.length - 1).map((g, i) => {
      const p = pointAt(t, -g.back);
      return {
        s: -g.back,
        raceDist: 0,
        side: g.side,
        baseSpeed: range(next, 175, 205) - i * 5,
        phase: range(next, 0, Math.PI * 2),
        x: p.x - Math.sin(p.angle) * g.side,
        y: p.y + Math.cos(p.angle) * g.side,
        angle: p.angle,
        speed: 0,
        hurt: 0,
        finished: false,
      };
    });

    // Coins sit on or near the racing line, a fresh set every lap.
    this.coinSpots = [];
    const coinCount = 12;
    for (let i = 0; i < coinCount; i += 1) {
      const s = (t.total / coinCount) * i + range(next, 30, 90);
      const side = range(next, -26, 26);
      const p = pointAt(t, s);
      this.coinSpots.push({
        s, side,
        x: p.x - Math.sin(p.angle) * side,
        y: p.y + Math.cos(p.angle) * side,
        taken: false,
      });
    }

    this.damage = 0;
    this.crashCooldown = 0;
    this.scrapeTimer = 0;
    this.score = 0;
    this.coinsCollected = 0;
  }

  /** Title -> countdown. The grid is already placed by reset(). */
  startRace() {
    this.screen = SCREEN.COUNTDOWN;
    this.countdown = 3.4;
    this.lastCount = 4;
  }

  get position() {
    let pos = 1;
    for (const r of this.rivals) if (r.raceDist > this.player.raceDist) pos += 1;
    return pos;
  }

  get currentLapTime() {
    return this.raceTime - this.player.lapStart;
  }

  step(dt, drive) {
    let events = 0;
    this.time += dt;
    this.scrapeTimer -= dt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 2.4);

    if (this.screen === SCREEN.COUNTDOWN) {
      this.countdown -= dt;
      const count = Math.ceil(this.countdown - 0.4);
      if (count < this.lastCount && count >= 1) {
        this.lastCount = count;
        events |= EV.COUNT;
      }
      if (this.countdown <= 0.4 && this.lastCount !== 0) {
        this.lastCount = 0;
        events |= EV.GO;
      }
      if (this.countdown <= 0) {
        this.screen = SCREEN.RACE;
        this.raceTime = 0;
        this.player.lapStart = 0;
      }
      return events;
    }

    if (this.screen !== SCREEN.RACE) return events;
    this.raceTime += dt;
    const t = this.track;
    const p = this.player;

    // --- player physics: a simple arcade car, speed along the nose.
    const nearBefore = nearestOnTrack(t, p.x, p.y);
    p.offroad = nearBefore.dist > t.halfWidth - 4;
    if (drive.throttle) p.speed += CAR.accel * dt;
    if (drive.brake) p.speed -= (p.speed > 0 ? CAR.brake : CAR.accel * 0.6) * dt;
    p.speed -= p.speed * CAR.drag * dt;
    if (!drive.throttle && !drive.brake) p.speed -= Math.sign(p.speed) * Math.min(Math.abs(p.speed), 26 * dt);
    const speedCap = p.offroad ? CAR.offroadMax : CAR.maxSpeed;
    p.speed = Math.max(-CAR.reverseMax, Math.min(speedCap, p.speed));
    const steerAuthority = Math.max(-1, Math.min(1, p.speed / 90));
    p.angle += drive.steer * CAR.turnRate * steerAuthority * dt;
    p.x += Math.cos(p.angle) * p.speed * dt;
    p.y += Math.sin(p.angle) * p.speed * dt;
    p.x = Math.max(14, Math.min(946, p.x));
    p.y = Math.max(14, Math.min(706, p.y));

    // --- progress: unwrap the nearest centreline arc position.
    const near = nearestOnTrack(t, p.x, p.y);
    const sNow = t.lengths[near.index] + near.along;
    p.raceDist += wrapDelta(t, sNow - this.prevS);
    this.prevS = sNow;
    p.s = sNow;
    const lapNow = Math.floor(p.raceDist / t.total) + 1;
    if (lapNow > p.lap && !p.finished) {
      const lapTime = this.raceTime - p.lapStart;
      p.lapTimes.push(lapTime);
      if (p.bestLap === null || lapTime < p.bestLap) p.bestLap = lapTime;
      p.lapStart = this.raceTime;
      p.lap = lapNow;
      this.score += 750;
      for (const c of this.coinSpots) c.taken = false;
      events |= EV.LAP;
      if (p.lap > RACE_LAPS) {
        p.finished = true;
        p.finishTime = this.raceTime;
        this.score += (5 - this.position) * 400;
        this.screen = SCREEN.FINISHED;
        events |= EV.FINISH;
        return events;
      }
    }

    // --- off-road wear: grass is slow and it scrapes.
    if (p.offroad && Math.abs(p.speed) > 30) {
      this.damage = Math.min(100, this.damage + dt * 1.6);
      if (this.scrapeTimer <= 0) {
        events |= EV.SCRAPE;
        this.scrapeTimer = 0.18;
      }
    }

    // --- rivals: pace around the line with a gentle wobble and rubber-banding.
    for (const r of this.rivals) {
      const gap = r.raceDist - p.raceDist;
      let pace = r.baseSpeed * (1 + 0.05 * Math.sin(this.time * 0.4 + r.phase));
      if (gap < -260) pace *= 1.05;
      if (gap > 260) pace *= 0.96;
      if (r.hurt > 0) {
        r.hurt -= dt;
        pace *= 0.68;
      }
      r.speed = pace;
      r.s += pace * dt;
      r.raceDist += pace * dt;
      const c = pointAt(t, r.s);
      const wobble = Math.sin(this.time * 0.7 + r.phase) * 5;
      const side = r.side + wobble;
      r.x = c.x - Math.sin(c.angle) * side;
      r.y = c.y + Math.cos(c.angle) * side;
      r.angle = c.angle;
      if (!r.finished && r.raceDist >= t.total * RACE_LAPS) r.finished = true;
    }

    // --- bodywork: bumping a rival costs speed and paint, but one bump is
    // one bill - a short cooldown stops a grinding contact charging per step.
    if (this.crashCooldown > 0) this.crashCooldown -= dt;
    for (const r of this.rivals) {
      const dx = p.x - r.x;
      const dy = p.y - r.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < 30 * 30 && d2 > 0.01) {
        const d = Math.sqrt(d2);
        const push = (30 - d) / d;
        p.x += dx * push;
        p.y += dy * push;
        if (this.crashCooldown <= 0) {
          p.speed *= 0.6;
          this.damage = Math.min(100, this.damage + 5);
          this.shake = 1;
          this.crashCooldown = 0.6;
          // The rival is shoved toward the far kerb and loses its rhythm,
          // so a barge through costs paint but does get you past.
          r.hurt = 0.9;
          r.side = Math.max(-30, Math.min(30, r.side + (r.side >= (near.lateral ?? 0) ? 12 : -12)));
          events |= EV.CRASH;
        }
      }
    }

    // --- coins and score.
    for (const c of this.coinSpots) {
      if (c.taken) continue;
      const dx = p.x - c.x;
      const dy = p.y - c.y;
      if (dx * dx + dy * dy < 27 * 27) {
        c.taken = true;
        this.coinsCollected += 1;
        this.score += 150;
        events |= EV.COIN;
      }
    }
    this.score += Math.max(0, p.speed) * dt * 0.55;

    if (this.damage >= 100) {
      this.screen = SCREEN.WRECKED;
      events |= EV.WRECK;
    }
    return events;
  }
}
