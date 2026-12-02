// Everything on screen: the neon circuit, the cars, the coins, the HUD
// and the title / countdown / pause / results overlays. The renderer only
// reads the world, never changes it.

import { CAR, KMH, PALETTE, RACE_LAPS, VIEW } from './config.js';
import { SCREEN } from './world.js';
import { makeRandom } from './random.js';

// Grass speckles, fixed once so the frame never shimmers.
const SPECKLES = (() => {
  const rng = makeRandom(99);
  const dots = [];
  for (let i = 0; i < 240; i += 1) {
    dots.push({ x: rng() * VIEW.width, y: rng() * VIEW.height, r: 1 + rng() * 2.2, a: 0.05 + rng() * 0.1 });
  }
  return dots;
})();

export function fmtTime(sec) {
  if (sec === null || sec === undefined) return '--:--.-';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCar(ctx, x, y, angle, color, trim, isPlayer) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  // Wheels.
  ctx.fillStyle = '#05070f';
  for (const [wx, wy] of [[-11, -10], [11, -10], [-11, 10], [11, 10]]) {
    ctx.fillRect(wx - 4, wy - 3, 8, 6);
  }
  // Body.
  ctx.fillStyle = color;
  roundRect(ctx, -CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 5);
  ctx.fill();
  ctx.strokeStyle = trim;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Nose stripe and cockpit.
  ctx.fillStyle = trim;
  ctx.fillRect(CAR.length / 2 - 8, -CAR.width / 2 + 2, 6, CAR.width - 4);
  ctx.fillStyle = 'rgba(10, 16, 34, 0.9)';
  roundRect(ctx, -6, -6, 12, 12, 3);
  ctx.fill();
  // Headlights.
  ctx.fillStyle = '#fff6c8';
  ctx.fillRect(CAR.length / 2 - 2, -7, 2, 3);
  ctx.fillRect(CAR.length / 2 - 2, 4, 2, 3);
  if (isPlayer) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('1', -1, 0);
  }
  ctx.restore();
}

function drawTrack(ctx, world) {
  const t = world.track;
  const pts = t.points;
  // Grass.
  ctx.fillStyle = PALETTE.grass;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = PALETTE.grassDark;
  for (const d of SPECKLES) {
    ctx.globalAlpha = d.a;
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Road ribbon.
  ctx.beginPath();
  pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
  ctx.closePath();
  ctx.strokeStyle = PALETTE.road;
  ctx.lineWidth = t.halfWidth * 2;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // Kerb dashes along both edges: alternate red and white.
  const step = 7;
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < pts.length; i += step) {
      const a = pts[i];
      const b = pts[(i + step) % pts.length];
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const nx = -Math.sin(ang) * side * (t.halfWidth - 2);
      const ny = Math.cos(ang) * side * (t.halfWidth - 2);
      ctx.strokeStyle = (Math.floor(i / step) % 2 === 0) ? PALETTE.kerbA : PALETTE.kerbB;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(a.x + nx, a.y + ny);
      ctx.lineTo(b.x + nx, b.y + ny);
      ctx.stroke();
    }
  }
  // Centre dashes.
  ctx.beginPath();
  pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
  ctx.closePath();
  ctx.strokeStyle = PALETTE.centreDash;
  ctx.lineWidth = 2;
  ctx.setLineDash([16, 24]);
  ctx.globalAlpha = 0.55;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  // Chequered start/finish line across the road at s = 0.
  const p0 = pts[0];
  const ang = t.headings[0];
  const nx = -Math.sin(ang);
  const ny = Math.cos(ang);
  const ux = Math.cos(ang);
  const uy = Math.sin(ang);
  const cols = 8;
  const rows = 2;
  const cellW = (t.halfWidth * 2) / cols;
  const cellH = 7;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? PALETTE.startLine : '#11142a';
      const bx = p0.x + nx * (-t.halfWidth + c * cellW) + ux * (r * cellH - cellH);
      const by = p0.y + ny * (-t.halfWidth + c * cellW) + uy * (r * cellH - cellH);
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(ang);
      ctx.fillRect(0, 0, cellW + 1, cellH + 1);
      ctx.restore();
    }
  }
}

function drawCoins(ctx, world) {
  for (const c of world.coinSpots) {
    if (c.taken) continue;
    const spin = Math.abs(Math.cos(world.time * 3 + c.s * 0.01));
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(0.4 + 0.6 * spin, 1);
    ctx.fillStyle = PALETTE.coin;
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8a6a00';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#8a6a00';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('C', 0, 0);
    ctx.restore();
  }
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(143, 216, 255, 0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawHud(ctx, world) {
  const p = world.player;
  const lap = Math.min(p.lap, RACE_LAPS);
  ctx.textBaseline = 'alphabetic';
  // Top strip: lap, position, time, score, coins, best lap.
  panel(ctx, 12, 10, 596, 46);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '11px monospace';
  ctx.textAlign = 'left';
  const items = [
    ['LAP', `${lap}/${RACE_LAPS}`],
    ['POS', `${world.position}/4`],
    ['TIME', fmtTime(world.raceTime)],
    ['SCORE', String(Math.floor(world.score))],
    ['COINS', String(world.coinsCollected)],
    ['BEST', fmtTime(p.bestLap)],
  ];
  let x = 28;
  for (const [label, value] of items) {
    ctx.fillStyle = PALETTE.dim;
    ctx.fillText(label, x, 26);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 17px monospace';
    ctx.fillText(value, x, 46);
    ctx.font = '11px monospace';
    x += label === 'TIME' || label === 'BEST' ? 118 : 92;
  }
  // Damage bar, bottom left.
  panel(ctx, 12, VIEW.height - 52, 220, 40);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '11px monospace';
  ctx.fillText('DAMAGE', 26, VIEW.height - 34);
  const dmgW = 150;
  ctx.fillStyle = '#1b2340';
  roundRect(ctx, 26, VIEW.height - 28, dmgW, 10, 5);
  ctx.fill();
  ctx.fillStyle = world.damage > 70 ? PALETTE.danger : PALETTE.accent;
  if (world.damage > 0.5) {
    roundRect(ctx, 26, VIEW.height - 28, Math.max(6, dmgW * world.damage / 100), 10, 5);
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 12px monospace';
  ctx.fillText(`${Math.floor(world.damage)}%`, 184, VIEW.height - 19);
  // Speedometer, bottom right.
  panel(ctx, VIEW.width - 232, VIEW.height - 52, 220, 40);
  const kmh = Math.round(Math.abs(p.speed) * KMH);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh), VIEW.width - 78, VIEW.height - 20);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = '11px monospace';
  ctx.fillText('KM/H', VIEW.width - 26, VIEW.height - 20);
  const barW = 96;
  ctx.fillStyle = '#1b2340';
  roundRect(ctx, VIEW.width - 218, VIEW.height - 28, barW, 10, 5);
  ctx.fill();
  ctx.fillStyle = PALETTE.accent;
  roundRect(ctx, VIEW.width - 218, VIEW.height - 28, Math.max(2, barW * Math.abs(p.speed) / CAR.maxSpeed), 10, 5);
  ctx.fill();
  ctx.textAlign = 'left';
}

function overlay(ctx, title, lines, accent) {
  ctx.fillStyle = 'rgba(4, 7, 18, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 560;
  const h = 150 + lines.length * 30;
  const x = (VIEW.width - w) / 2;
  const y = (VIEW.height - h) / 2;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = accent || PALETTE.accent;
  ctx.font = 'bold 44px monospace';
  ctx.fillText(title, VIEW.width / 2, y + 62);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '16px monospace';
  lines.forEach((line, i) => {
    ctx.fillText(line, VIEW.width / 2, y + 104 + i * 30);
  });
  ctx.textAlign = 'left';
}

export function draw(ctx, world) {
  ctx.save();
  if (world.shake > 0) {
    const s = world.shake * 5;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  drawTrack(ctx, world);
  drawCoins(ctx, world);
  for (let i = 0; i < world.rivals.length; i += 1) {
    const r = world.rivals[i];
    drawCar(ctx, r.x, r.y, r.angle, PALETTE.rivals[i], PALETTE.rivalTrim, false);
  }
  drawCar(ctx, world.player.x, world.player.y, world.player.angle, PALETTE.player, PALETTE.playerTrim, true);
  ctx.restore();

  if (world.screen === SCREEN.RACE || world.screen === SCREEN.PAUSED || world.screen === SCREEN.COUNTDOWN) {
    drawHud(ctx, world);
  }
  if (world.screen === SCREEN.COUNTDOWN) {
    const n = Math.ceil(world.countdown - 0.4);
    ctx.textAlign = 'center';
    ctx.fillStyle = n <= 0 ? '#8dff3b' : PALETTE.text;
    ctx.font = 'bold 110px monospace';
    ctx.fillText(n <= 0 ? 'GO!' : String(n), VIEW.width / 2, VIEW.height / 2 + 40);
    ctx.textAlign = 'left';
  }
  if (world.screen === SCREEN.TITLE) {
    overlay(ctx, 'NEON RUSH GP', [
      'A 3-lap neon circuit race against 3 rivals.',
      'Arrows / WASD to drive  -  hold the track halves with the mouse',
      'P pause  -  M mute  -  coins pay 150, laps pay 750',
      'PRESS ENTER OR CLICK TO RACE',
    ], PALETTE.accent);
  }
  if (world.screen === SCREEN.PAUSED) {
    overlay(ctx, 'PAUSED', ['Press P or Esc to keep racing.'], PALETTE.dim);
  }
  if (world.screen === SCREEN.FINISHED) {
    const p = world.player;
    overlay(ctx, `FINISH - P${world.position}`, [
      `Total time  ${fmtTime(p.finishTime)}      Best lap  ${fmtTime(p.bestLap)}`,
      `Coins  ${world.coinsCollected}      Damage  ${Math.floor(world.damage)}%      Score  ${Math.floor(world.score)}`,
      'PRESS ENTER OR CLICK TO RACE AGAIN',
    ], '#8dff3b');
  }
  if (world.screen === SCREEN.WRECKED) {
    overlay(ctx, 'WRECKED!', [
      `Damage hit 100% on lap ${Math.min(world.player.lap, RACE_LAPS)}.`,
      `Score  ${Math.floor(world.score)}      Coins  ${world.coinsCollected}`,
      'PRESS ENTER OR CLICK TO TRY AGAIN',
    ], PALETTE.danger);
  }
}
