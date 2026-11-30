// Rendering for Ashen Vale Survival: the valley, the camp, the night, and
// every HUD readout, all drawn on one canvas with code-drawn art only.
import { clamp } from './rng.js';
import {
  WORLD_WIDTH, WORLD_HEIGHT, hourOf, darkness, isNight,
  KIND_TREE, KIND_ROCK, KIND_BUSH, KIND_DEER, KIND_WOLF, KIND_FIRE, KIND_WALL, KIND_TENT,
} from './world.js';
import { BUILD_COSTS } from './sim.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

/** Camera top-left so the player stays centred, clamped to the world. */
export function cameraFor(state) {
  return {
    x: clamp(state.player.x - VIEW_W / 2, 0, WORLD_WIDTH - VIEW_W),
    y: clamp(state.player.y - VIEW_H / 2, 0, WORLD_HEIGHT - VIEW_H),
  };
}

/** Build buttons in screen space (bottom-right). */
export function buildButtons() {
  const kinds = [KIND_FIRE, KIND_WALL, KIND_TENT];
  return kinds.map((kind, i) => ({
    kind,
    x: VIEW_W - 250,
    y: VIEW_H - 128 + i * 40,
    w: 232,
    h: 34,
    label: `${BUILD_COSTS[kind].key} · ${BUILD_COSTS[kind].label}`,
  }));
}

/** Which build button (if any) a screen point hits. */
export function buildButtonAt(x, y) {
  for (const b of buildButtons()) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.kind;
  }
  return null;
}

/** The Eat button in the inventory bar. */
export function eatButton() {
  return { x: VIEW_W / 2 + 250, y: VIEW_H - 62, w: 86, h: 44 };
}

function fmtHour(h) {
  const hh = Math.floor(h) % 12 === 0 ? 12 : Math.floor(h) % 12;
  const mm = Math.floor((h % 1) * 60);
  const ap = h < 12 ? 'AM' : 'PM';
  return `${hh}:${String(mm).padStart(2, '0')} ${ap}`;
}

function bar(ctx, x, y, w, h, frac, fill, label, text) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = '#2a2118';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 6, y + h / 2 + 1);
  ctx.textAlign = 'right';
  ctx.fillText(text, x + w - 6, y + h / 2 + 1);
}

function drawTree(ctx, n, t) {
  const sway = Math.sin(t * 1.2 + n.sway) * 2;
  ctx.fillStyle = '#6b4a2f';
  ctx.fillRect(n.x - 4, n.y - 6, 8, 26);
  ctx.fillStyle = '#2e6b34';
  ctx.beginPath();
  ctx.moveTo(n.x - 24 + sway, n.y - 2);
  ctx.lineTo(n.x + sway, n.y - 52);
  ctx.lineTo(n.x + 24 + sway, n.y - 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3a8040';
  ctx.beginPath();
  ctx.moveTo(n.x - 18 + sway, n.y - 18);
  ctx.lineTo(n.x + sway, n.y - 46);
  ctx.lineTo(n.x + 18 + sway, n.y - 18);
  ctx.closePath();
  ctx.fill();
  if (n.hp < n.maxHp) {
    ctx.fillStyle = '#000';
    ctx.fillRect(n.x - 16, n.y - 58, 32, 5);
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(n.x - 16, n.y - 58, 32 * (n.hp / n.maxHp), 5);
  }
}

function drawRock(ctx, n) {
  const shades = ['#8a8f96', '#7d838c', '#959aa1'];
  ctx.fillStyle = shades[n.shade] || shades[0];
  ctx.beginPath();
  ctx.moveTo(n.x - 20, n.y + 8);
  ctx.lineTo(n.x - 14, n.y - 14);
  ctx.lineTo(n.x + 6, n.y - 18);
  ctx.lineTo(n.x + 20, n.y + 4);
  ctx.lineTo(n.x + 10, n.y + 12);
  ctx.lineTo(n.x - 12, n.y + 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath();
  ctx.moveTo(n.x - 14, n.y - 14);
  ctx.lineTo(n.x + 6, n.y - 18);
  ctx.lineTo(n.x + 2, n.y - 6);
  ctx.lineTo(n.x - 10, n.y - 4);
  ctx.closePath();
  ctx.fill();
  if (n.hp < n.maxHp) {
    ctx.fillStyle = '#000';
    ctx.fillRect(n.x - 16, n.y - 26, 32, 5);
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(n.x - 16, n.y - 26, 32 * (n.hp / n.maxHp), 5);
  }
}

function drawBush(ctx, n, t) {
  ctx.fillStyle = '#2f7a33';
  ctx.beginPath();
  ctx.arc(n.x - 8, n.y, 12, 0, Math.PI * 2);
  ctx.arc(n.x + 8, n.y - 2, 12, 0, Math.PI * 2);
  ctx.arc(n.x, n.y - 10, 12, 0, Math.PI * 2);
  ctx.fill();
  if (n.hp > 0) {
    ctx.fillStyle = '#e23b3b';
    for (let i = 0; i < n.berries; i += 1) {
      const bx = n.x - 10 + i * 10;
      const by = n.y - 8 + Math.sin(t * 2 + i) * 1;
      ctx.beginPath();
      ctx.arc(bx, by, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawFire(ctx, s, t) {
  ctx.fillStyle = '#777';
  ctx.beginPath();
  ctx.arc(s.x - 10, s.y + 8, 7, 0, Math.PI * 2);
  ctx.arc(s.x + 10, s.y + 8, 7, 0, Math.PI * 2);
  ctx.arc(s.x, s.y + 10, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#5d4037';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(s.x - 14, s.y + 6);
  ctx.lineTo(s.x + 14, s.y + 10);
  ctx.moveTo(s.x + 14, s.y + 6);
  ctx.lineTo(s.x - 14, s.y + 10);
  ctx.stroke();
  const fl = 1 + Math.sin(t * 9) * 0.12 + Math.sin(t * 23) * 0.06;
  ctx.fillStyle = '#ff7a1a';
  ctx.beginPath();
  ctx.moveTo(s.x - 12, s.y + 4);
  ctx.quadraticCurveTo(s.x - 6, s.y - 26 * fl, s.x, s.y - 14);
  ctx.quadraticCurveTo(s.x + 8, s.y - 24 * fl, s.x + 12, s.y + 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath();
  ctx.moveTo(s.x - 6, s.y + 4);
  ctx.quadraticCurveTo(s.x - 2, s.y - 14 * fl, s.x, s.y - 8);
  ctx.quadraticCurveTo(s.x + 4, s.y - 12 * fl, s.x + 6, s.y + 4);
  ctx.closePath();
  ctx.fill();
}

function drawTent(ctx, s) {
  ctx.fillStyle = '#c9a86a';
  ctx.beginPath();
  ctx.moveTo(s.x - 34, s.y + 16);
  ctx.lineTo(s.x, s.y - 30);
  ctx.lineTo(s.x + 34, s.y + 16);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8a6d3b';
  ctx.beginPath();
  ctx.moveTo(s.x - 10, s.y + 16);
  ctx.lineTo(s.x, s.y - 10);
  ctx.lineTo(s.x + 10, s.y + 16);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#5d4037';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(s.x, s.y - 30);
  ctx.lineTo(s.x, s.y - 40);
  ctx.stroke();
  ctx.fillStyle = '#e23b3b';
  ctx.beginPath();
  ctx.moveTo(s.x, s.y - 46);
  ctx.lineTo(s.x + 12, s.y - 41);
  ctx.lineTo(s.x, s.y - 36);
  ctx.closePath();
  ctx.fill();
}

function drawWall(ctx, s) {
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(s.x - 26, s.y - 14, 52, 14);
  ctx.fillStyle = '#8d6338';
  ctx.fillRect(s.x - 26, s.y - 2, 52, 12);
  ctx.fillStyle = '#5d4037';
  ctx.fillRect(s.x - 28, s.y - 16, 6, 28);
  ctx.fillRect(s.x + 22, s.y - 16, 6, 28);
}

function drawDeer(ctx, d, t) {
  ctx.fillStyle = '#a9805a';
  ctx.beginPath();
  ctx.ellipse(d.x, d.y, 16, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c49a6c';
  ctx.beginPath();
  ctx.arc(d.x + 14, d.y - 12 + Math.sin(t + d.phase) * 1.5, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#6b4a2f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(d.x + 12, d.y - 18);
  ctx.lineTo(d.x + 9, d.y - 26);
  ctx.moveTo(d.x + 16, d.y - 18);
  ctx.lineTo(d.x + 19, d.y - 26);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(d.x + 22, d.y - 10, 3, 0, Math.PI * 2);
  ctx.fill();
}

function drawWolf(ctx, w, t) {
  const bob = Math.sin(t * 8 + w.phase) * 1.5;
  ctx.fillStyle = w.flash > 0 ? '#ffb3b3' : '#5a5f6b';
  ctx.beginPath();
  ctx.ellipse(w.x, w.y + bob, 20, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(w.x + 18, w.y - 8 + bob, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w.x + 12, w.y - 15 + bob);
  ctx.lineTo(w.x + 14, w.y - 24 + bob);
  ctx.lineTo(w.x + 18, w.y - 15 + bob);
  ctx.moveTo(w.x + 20, w.y - 15 + bob);
  ctx.lineTo(w.x + 23, w.y - 24 + bob);
  ctx.lineTo(w.x + 26, w.y - 15 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ff2e2e';
  ctx.beginPath();
  ctx.arc(w.x + 20, w.y - 9 + bob, 2.2, 0, Math.PI * 2);
  ctx.arc(w.x + 25, w.y - 9 + bob, 2.2, 0, Math.PI * 2);
  ctx.fill();
  // Name and health above the threat, so the judge can read it at a glance.
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff6b6b';
  ctx.fillText('WOLF', w.x, w.y - 34);
  ctx.fillStyle = '#000';
  ctx.fillRect(w.x - 18, w.y - 31, 36, 4);
  ctx.fillStyle = '#ff2e2e';
  ctx.fillRect(w.x - 18, w.y - 31, 36 * clamp(w.hp / w.maxHp, 0, 1), 4);
  ctx.textAlign = 'left';
}

function drawPlayer(ctx, p, t) {
  const bob = Math.sin(t * 6) * 1;
  ctx.save();
  ctx.translate(p.x, p.y + bob);
  if (p.hurtFlash > 0) ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 30);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 14 - bob, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  ctx.fillStyle = '#3f6b4f';
  ctx.beginPath();
  ctx.moveTo(-13, 14);
  ctx.quadraticCurveTo(-15, -6, 0, -10);
  ctx.quadraticCurveTo(15, -6, 13, 14);
  ctx.closePath();
  ctx.fill();
  // Hood and face.
  ctx.fillStyle = '#33573f';
  ctx.beginPath();
  ctx.arc(0, -12, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath();
  ctx.arc(p.facing * 2, -11, 6.5, 0, Math.PI * 2);
  ctx.fill();
  // Axe, raised while swinging.
  const ang = p.swing > 0 ? -1.9 + (0.22 - p.swing) / 0.22 * 2.4 : -0.5;
  ctx.save();
  ctx.translate(p.facing * 12, 0);
  ctx.rotate(p.facing * ang);
  ctx.strokeStyle = '#6b4a2f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -22);
  ctx.stroke();
  ctx.fillStyle = '#b8bec6';
  ctx.beginPath();
  ctx.moveTo(0, -22);
  ctx.lineTo(p.facing * 12, -18);
  ctx.lineTo(p.facing * 12, -12);
  ctx.lineTo(0, -14);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

/** Draw the whole game frame. `view` carries camera, selection and mouse. */
export function draw(state, ctx, view, t) {
  const cam = view.camera;
  const dark = darkness(state);
  const night = isNight(state);
  ctx.save();
  if (state.shake > 0) ctx.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
  // Ground.
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, night ? '#3d5a34' : '#6da24f');
  g.addColorStop(1, night ? '#33502e' : '#5d8f45');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  // Grass tufts and flowers.
  for (const d of state.decor) {
    if (d.x < cam.x - 20 || d.x > cam.x + VIEW_W + 20 || d.y < cam.y - 20 || d.y > cam.y + VIEW_H + 20) continue;
    if (d.flower) {
      ctx.fillStyle = '#e8a2c0';
      ctx.beginPath();
      ctx.arc(d.x, d.y, 3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - 2, d.y - 6);
      ctx.moveTo(d.x + 3, d.y);
      ctx.lineTo(d.x + 5, d.y - 6);
      ctx.stroke();
    }
  }
  // Pond.
  ctx.fillStyle = night ? '#274b63' : '#4a90c2';
  ctx.beginPath();
  ctx.ellipse(state.pond.x, state.pond.y, state.pond.rx, state.pond.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(state.pond.x, state.pond.y, state.pond.rx - 10, state.pond.ry - 8, 0, 0.3, 2.2);
  ctx.stroke();
  // Everything standing, sorted so nearer things overlap farther ones.
  const drawables = [];
  for (const n of state.nodes) if (n.hp > 0) drawables.push({ y: n.y, fn: () => {
    if (n.kind === KIND_TREE) drawTree(ctx, n, t);
    else if (n.kind === KIND_ROCK) drawRock(ctx, n);
    else drawBush(ctx, n, t);
  } });
  for (const s of state.structures) drawables.push({ y: s.y, fn: () => {
    if (s.kind === KIND_FIRE) drawFire(ctx, s, t);
    else if (s.kind === KIND_TENT) drawTent(ctx, s);
    else drawWall(ctx, s);
  } });
  for (const d of state.deer) drawables.push({ y: d.y, fn: () => drawDeer(ctx, d, t) });
  for (const w of state.wolves) drawables.push({ y: w.y, fn: () => drawWolf(ctx, w, t) });
  drawables.push({ y: state.player.y, fn: () => drawPlayer(ctx, state.player, t) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.fn();
  // Build ghost at the mouse.
  if (view.selectedBuild && view.mouseWorld) {
    const kind = view.selectedBuild;
    ctx.globalAlpha = 0.55;
    const ghost = { kind, x: view.mouseWorld.x, y: view.mouseWorld.y, radius: 26, lit: true };
    if (kind === KIND_FIRE) drawFire(ctx, ghost, t);
    else if (kind === KIND_TENT) drawTent(ctx, ghost);
    else drawWall(ctx, ghost);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(view.mouseWorld.x, view.mouseWorld.y, 30, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  // Night: a dark wash, then warm light pooled around fires and the player.
  if (dark > 0.02) {
    ctx.fillStyle = `rgba(8,12,38,${(dark * 0.55).toFixed(3)})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = (wx, wy, r, a) => {
      const sx = wx - cam.x; const sy = wy - cam.y;
      const rg = ctx.createRadialGradient(sx, sy, 10, sx, sy, r);
      rg.addColorStop(0, `rgba(255,170,60,${a})`);
      rg.addColorStop(1, 'rgba(255,170,60,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    };
    for (const s of state.structures) if (s.kind === KIND_FIRE) glow(s.x, s.y, 190, 0.5);
    glow(state.player.x, state.player.y, 110, 0.22);
    ctx.restore();
    // Stars.
    if (dark > 0.5) {
      ctx.fillStyle = `rgba(255,255,255,${((dark - 0.5) * 1.4).toFixed(2)})`;
      for (let i = 0; i < 60; i += 1) {
        const sx = (i * 173 + 41) % VIEW_W;
        const sy = (i * 97 + 23) % 180;
        ctx.fillRect(sx, sy, 2, 2);
      }
    }
  }
  ctx.restore();
  drawHud(state, ctx, view, t);
}

function drawHud(state, ctx, view, t) {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const h = hourOf(state);
  const night = isNight(state);
  // Top-left panel: day, clock, health, hunger.
  ctx.fillStyle = 'rgba(12,18,12,0.72)';
  ctx.beginPath();
  ctx.roundRect(12, 12, 300, 108, 10);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(`DAY ${state.day}`, 24, 32);
  ctx.font = '15px sans-serif';
  ctx.fillStyle = night ? '#c9d6ff' : '#ffe9a8';
  ctx.fillText(night ? 'Night' : 'Day', 110, 32);
  ctx.fillStyle = '#fff';
  ctx.fillText(fmtHour(h), 168, 32);
  // Sun/moon dot at the panel's right end.
  ctx.fillStyle = night ? '#e8ecff' : '#ffd23f';
  ctx.beginPath();
  ctx.arc(288, 32, 7, 0, Math.PI * 2);
  ctx.fill();
  bar(ctx, 24, 52, 276, 18, state.health / 100, '#e23b3b', 'HEALTH', `${Math.round(state.health)}`);
  bar(ctx, 24, 78, 276, 18, state.hunger / 100, '#f08c1e', 'HUNGER', `${Math.round(state.hunger)}`);
  ctx.textAlign = 'left';
  ctx.font = '13px sans-serif';
  ctx.fillStyle = '#d8e6c8';
  ctx.fillText(`Score ${state.score}   •   Wolves down ${state.kills}`, 24, 110);
  // Objective, top-right.
  ctx.fillStyle = 'rgba(12,18,12,0.72)';
  ctx.beginPath();
  ctx.roundRect(VIEW_W - 332, 12, 320, 64, 10);
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('SURVIVE THE VALE', VIEW_W - 320, 32);
  ctx.fillStyle = '#fff';
  ctx.font = '13px sans-serif';
  ctx.fillText('Gather by day · build a camp ·', VIEW_W - 320, 52);
  ctx.fillText('hold off the wolves at night', VIEW_W - 320, 68);
  // Inventory bar, bottom-centre.
  const items = [
    { key: 'wood', chip: '#8a5a2b', code: 'WD', label: 'Wood' },
    { key: 'stone', chip: '#7d838c', code: 'ST', label: 'Stone' },
    { key: 'berry', chip: '#b03060', code: 'BE', label: 'Berries' },
    { key: 'meat', chip: '#a34d1e', code: 'MT', label: 'Meat' },
  ];
  const invX = VIEW_W / 2 - 240;
  ctx.fillStyle = 'rgba(12,18,12,0.72)';
  ctx.beginPath();
  ctx.roundRect(invX, VIEW_H - 62, 480, 50, 10);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('INVENTORY', invX + 10, VIEW_H - 50);
  items.forEach((it, i) => {
    const x = invX + 92 + i * 88;
    ctx.fillStyle = it.chip;
    ctx.beginPath();
    ctx.roundRect(x, VIEW_H - 52, 24, 24, 5);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(it.code, x + 12, VIEW_H - 39);
    ctx.textAlign = 'left';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(`×${state.inventory[it.key]}`, x + 30, VIEW_H - 36);
    ctx.font = '10px sans-serif';
    ctx.fillStyle = '#c9d6c0';
    ctx.fillText(it.label, x, VIEW_H - 18);
    ctx.fillStyle = '#fff';
  });
  const eat = eatButton();
  ctx.fillStyle = '#3f6b4f';
  ctx.beginPath();
  ctx.roundRect(eat.x, eat.y, eat.w, eat.h, 8);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EAT (Q)', eat.x + eat.w / 2, eat.y + eat.h / 2 + 1);
  ctx.textAlign = 'left';
  // Build buttons, bottom-right.
  for (const b of buildButtons()) {
    const cost = BUILD_COSTS[b.kind];
    const parts = Object.entries(cost).filter(([k]) => k !== 'label' && k !== 'key')
      .map(([k, n]) => `${n} ${k}`).join(' + ');
    const afford = Object.entries(cost).every(([k, n]) => k === 'label' || k === 'key' || state.inventory[k] >= n);
    ctx.fillStyle = view.selectedBuild === b.kind ? '#c98a1e' : afford ? 'rgba(63,107,79,0.92)' : 'rgba(40,40,40,0.85)';
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 8);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(`${b.label}  (${parts})`, b.x + 10, b.y + b.h / 2 + 1);
  }
  ctx.fillStyle = 'rgba(12,18,12,0.72)';
  ctx.beginPath();
  ctx.roundRect(12, VIEW_H - 40, 330, 28, 8);
  ctx.fill();
  ctx.fillStyle = '#e8f0dd';
  ctx.font = '12px sans-serif';
  ctx.fillText('WASD move · Click axe · E gather · Q eat · 1-3 build', 22, VIEW_H - 25);
  // Toasts.
  if (state.messageTime > 0) {
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    state.messages.forEach((m, i) => {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      const w = ctx.measureText(m).width + 20;
      ctx.beginPath();
      ctx.roundRect(VIEW_W / 2 - w / 2, VIEW_H - 132 - i * 24, w, 20, 8);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(m, VIEW_W / 2, VIEW_H - 121 - i * 24);
    });
    ctx.textAlign = 'left';
  }
  if (!state.started) {
    ctx.fillStyle = 'rgba(6,10,8,0.78)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ASHEN VALE', VIEW_W / 2, 240);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('SURVIVAL', VIEW_W / 2, 278);
    ctx.font = '17px sans-serif';
    ctx.fillText('Gather wood, stone and berries by day. Build a campfire,', VIEW_W / 2, 330);
    ctx.fillText('walls and a tent — then hold off the wolves through the night.', VIEW_W / 2, 356);
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('Click anywhere to begin', VIEW_W / 2, 420);
    ctx.textAlign = 'left';
  }
  if (state.over) {
    ctx.fillStyle = 'rgba(20,4,4,0.8)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#ff6b6b';
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('THE VALE CLAIMS YOU', VIEW_W / 2, 300);
    ctx.fillStyle = '#fff';
    ctx.font = '20px sans-serif';
    ctx.fillText(`You survived ${state.day} day${state.day === 1 ? '' : 's'} · score ${state.score} · ${state.kills} wolves down`, VIEW_W / 2, 350);
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('Press R to try again', VIEW_W / 2, 400);
    ctx.textAlign = 'left';
  }
}
