// The shell: the frame loop, screen transitions, sounds, and the staged
// screenshot mode (?shot=start|play|end&seed=N renders one frame and stops).

import { CAR, VIEW } from './config.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { EV, SCREEN, World } from './world.js';
import { draw } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const shotSeed = Number(params.get('seed') || 1) || 1;

const world = new World(shotSeed);
const input = new Input(canvas);
const sounds = new SoundBank();

function playEvents(events) {
  if (events & EV.COUNT) sounds.count();
  if (events & EV.GO) sounds.go();
  if (events & EV.COIN) sounds.coin();
  if (events & EV.LAP) sounds.lap();
  if (events & EV.CRASH) sounds.crash();
  if (events & EV.SCRAPE) sounds.scrape();
  if (events & EV.FINISH) sounds.finish();
  if (events & EV.WRECK) sounds.crash();
}

function primaryAction() {
  sounds.ensure();
  if (world.screen === SCREEN.TITLE) {
    world.startRace();
  } else if (world.screen === SCREEN.FINISHED || world.screen === SCREEN.WRECKED) {
    world.reset(shotSeed);
    world.startRace();
  } else if (world.screen === SCREEN.PAUSED) {
    world.screen = SCREEN.RACE;
  }
}

if (shotName) {
  // Staged mode: one deterministic frame, no loop, no sound.
  stageShot(world, shotName, shotSeed);
  draw(ctx, world);
} else {
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;

    if (input.take('Enter') || input.take('Space')) primaryAction();
    if (input.take('KeyM')) sounds.setMuted(!sounds.muted);
    if (input.take('KeyP') || input.take('Escape')) {
      if (world.screen === SCREEN.RACE) world.screen = SCREEN.PAUSED;
      else if (world.screen === SCREEN.PAUSED) world.screen = SCREEN.RACE;
    }
    const click = input.takeClick();
    if (click) {
      sounds.ensure();
      if (world.screen === SCREEN.TITLE || world.screen === SCREEN.FINISHED || world.screen === SCREEN.WRECKED) {
        primaryAction();
      }
    }

    let events = 0;
    if (world.screen === SCREEN.COUNTDOWN || world.screen === SCREEN.RACE) {
      const drive = world.screen === SCREEN.RACE ? input.drive() : { throttle: false, brake: false, steer: 0 };
      events = world.step(dt, drive);
    } else if (world.screen === SCREEN.TITLE) {
      world.time += dt;
    }
    sounds.setSpeed(world.screen === SCREEN.RACE ? Math.abs(world.player.speed) / CAR.maxSpeed : 0);
    playEvents(events);
    draw(ctx, world);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
