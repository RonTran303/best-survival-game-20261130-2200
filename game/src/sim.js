// Simulation for Ashen Vale Survival: movement, gathering, building,
// hunger and health, the day/night clock, and the wolves that hunt at night.
// Pure state transitions; rendering lives in render.js.
import { clamp, dist } from './rng.js';
import {
  createWorld, hourOf, isNight, nearestNode, nearestWolf, nearestFire,
  clampToWorld, say,
  KIND_TREE, KIND_ROCK, KIND_BUSH, KIND_WOLF, KIND_FIRE, KIND_WALL, KIND_TENT,
} from './world.js';

export const BUILD_COSTS = {
  [KIND_FIRE]: { wood: 5, stone: 3, label: 'Campfire', key: '1' },
  [KIND_WALL]: { wood: 4, label: 'Log wall', key: '2' },
  [KIND_TENT]: { wood: 10, label: 'Tent', key: '3' },
};
const AXE_RANGE = 62;
const AXE_DAMAGE = 12;
const WOLF_HP = 30;
const WOLF_SPEED = 138;
const WOLF_DAMAGE = 8;

/** Start a new run from a seed. */
export function newGame(seed) {
  const state = createWorld(seed);
  state.started = true;
  return state;
}

/** Can the player afford this structure? */
export function canAfford(state, kind) {
  const cost = BUILD_COSTS[kind];
  return Object.entries(cost).every(([item, n]) => item === 'label' || item === 'key' || state.inventory[item] >= n);
}

/** Place a structure in front of the player, paying its cost. Returns true on success. */
export function build(state, kind, x, y) {
  const cost = BUILD_COSTS[kind];
  if (!cost) return false;
  for (const [item, n] of Object.entries(cost)) {
    if (item === 'label' || item === 'key') continue;
    if (state.inventory[item] < n) { say(state, `Need ${n} ${item} for a ${cost.label.toLowerCase()}`); return false; }
  }
  for (const [item, n] of Object.entries(cost)) {
    if (item === 'label' || item === 'key') continue;
    state.inventory[item] -= n;
  }
  const spot = clampToWorld(x, y, 40);
  const radius = kind === KIND_TENT ? 34 : kind === KIND_FIRE ? 22 : 26;
  state.structures.push({ kind, x: spot.x, y: spot.y, radius, lit: kind === KIND_FIRE });
  state.built += 1;
  state.score += 25;
  say(state, `${cost.label} built! (+25)`);
  return true;
}

/** Swing the axe at a world point: chop, crack, pick, or hit a wolf. */
export function swingAt(state, wx, wy) {
  if (state.over || !state.started) return;
  const p = state.player;
  p.swing = 0.22;
  p.swingAt = { x: wx, y: wy };
  const wolf = nearestWolf(state, wx, wy, AXE_RANGE + 26);
  if (wolf) {
    wolf.hp -= AXE_DAMAGE;
    wolf.flash = 0.2;
    if (wolf.hp <= 0) {
      state.wolves = state.wolves.filter((w) => w !== wolf);
      state.inventory.meat += 2;
      state.kills += 1;
      state.score += 40;
      say(state, 'Wolf down! +2 meat (+40)');
    }
    return;
  }
  const node = nearestNode(state, wx, wy, AXE_RANGE + 26);
  if (!node) return;
  node.hp -= 1;
  if (node.hp > 0) return;
  if (node.kind === KIND_TREE) {
    state.inventory.wood += 3;
    say(state, '+3 wood');
  } else if (node.kind === KIND_ROCK) {
    state.inventory.stone += 2;
    say(state, '+2 stone');
  } else if (node.kind === KIND_BUSH) {
    state.inventory.berry += node.berries;
    say(state, `+${node.berries} berries`);
  }
  state.gathered += 1;
  state.score += 5;
}

/** Eat: a berry first, else meat (cooked by a nearby campfire). */
export function eat(state) {
  if (state.over || !state.started) return;
  if (state.inventory.berry > 0) {
    state.inventory.berry -= 1;
    state.hunger = clamp(state.hunger + 28, 0, 100);
    say(state, 'Ate a berry (+28 food)');
    return;
  }
  if (state.inventory.meat > 0) {
    state.inventory.meat -= 1;
    const fire = nearestFire(state, state.player.x, state.player.y, 120);
    if (fire) {
      state.hunger = clamp(state.hunger + 45, 0, 100);
      say(state, 'Ate cooked meat by the fire (+45 food)');
    } else {
      state.hunger = clamp(state.hunger + 30, 0, 100);
      state.health = clamp(state.health - 4, 0, 100);
      say(state, 'Ate raw meat (+30 food, -4 health)');
    }
  } else {
    say(state, 'Nothing to eat — gather berries first');
  }
}

/** Spawn a wolf at the world edge, at night. */
function spawnWolf(state) {
  const side = Math.floor(Math.random() * 4);
  const m = 60;
  let x = 0; let y = 0;
  if (side === 0) { x = Math.random() * 2600; y = m; }
  if (side === 1) { x = Math.random() * 2600; y = 1800 - m; }
  if (side === 2) { x = m; y = Math.random() * 1800; }
  if (side === 3) { x = 2600 - m; y = Math.random() * 1800; }
  state.wolves.push({ kind: KIND_WOLF, x, y, radius: 15, hp: WOLF_HP, maxHp: WOLF_HP, cooldown: 0, flash: 0, phase: Math.random() * 6 });
}

/** One simulation step. `input` is {mx, my, sprint} from input.js. */
export function step(state, dt, input) {
  if (state.over || !state.started) return;
  const p = state.player;
  state.time += dt;
  const newDay = Math.floor(state.time / 150) + 1;
  if (newDay !== state.day) {
    state.day = newDay;
    state.score += 100;
    say(state, `You survived to Day ${newDay}! (+100)`);
    // Berry bushes regrow a little each dawn.
    for (const n of state.nodes) {
      if (n.kind === KIND_BUSH && n.hp <= 0 && Math.random() < 0.5) { n.hp = 1; n.berries = 2; }
    }
  }
  // Movement, with walls, trees and rocks as soft obstacles.
  const speed = p.speed * (input.sprint ? 1.35 : 1);
  let nx = p.x + input.mx * speed * dt;
  let ny = p.y + input.my * speed * dt;
  const solid = [...state.nodes.filter((n) => n.hp > 0 && n.kind !== KIND_BUSH), ...state.structures];
  for (const s of solid) {
    const d = dist(nx, ny, s.x, s.y);
    const min = s.radius * 0.8 + p.radius * 0.7;
    if (d < min && d > 0.01) {
      nx = s.x + (nx - s.x) / d * min;
      ny = s.y + (ny - s.y) / d * min;
    }
  }
  const clamped = clampToWorld(nx, ny, 24);
  p.x = clamped.x;
  p.y = clamped.y;
  if (input.mx !== 0) p.facing = input.mx > 0 ? 1 : -1;
  if (p.swing > 0) p.swing -= dt;
  if (p.hurtFlash > 0) p.hurtFlash -= dt;
  if (state.shake > 0) state.shake -= dt;
  if (state.messageTime > 0) state.messageTime -= dt;

  // Hunger drains; an empty stomach drains health. A fed survivor near a
  // lit campfire or inside a tent slowly recovers.
  state.hunger = clamp(state.hunger - dt * 0.55, 0, 100);
  const fire = nearestFire(state, p.x, p.y, 130);
  const tent = state.structures.find((s) => s.kind === KIND_TENT && dist(p.x, p.y, s.x, s.y) < 90);
  if (state.hunger <= 0) state.health -= dt * 2.2;
  else if ((fire || tent) && state.health < 100) state.health = clamp(state.health + dt * 1.6, 0, 100);

  // Wolves hunt only after dark, up to three at once.
  if (isNight(state) && state.wolves.length < 3 && Math.random() < dt * 0.12) spawnWolf(state);
  for (const w of state.wolves) {
    if (w.flash > 0) w.flash -= dt;
    if (w.cooldown > 0) w.cooldown -= dt;
    const d = dist(w.x, w.y, p.x, p.y);
    const wallsBetween = state.structures.some((s) => s.kind === KIND_WALL && dist(w.x, w.y, s.x, s.y) < 40);
    if (d < 460 && !wallsBetween) {
      const vx = (p.x - w.x) / (d || 1);
      const vy = (p.y - w.y) / (d || 1);
      w.x += vx * WOLF_SPEED * dt;
      w.y += vy * WOLF_SPEED * dt;
      if (d < p.radius + w.radius + 6 && w.cooldown <= 0) {
        w.cooldown = 1.1;
        state.health = clamp(state.health - WOLF_DAMAGE, 0, 100);
        p.hurtFlash = 0.35;
        state.shake = 0.25;
        say(state, 'A wolf bit you! (-8 health)');
      }
    } else {
      // Prowl in a slow circle when the player is far away.
      w.phase += dt;
      w.x += Math.cos(w.phase) * 22 * dt;
      w.y += Math.sin(w.phase * 0.7) * 22 * dt;
    }
    const c = clampToWorld(w.x, w.y, 20);
    w.x = c.x; w.y = c.y;
  }
  // Daybreak scatters the pack.
  if (!isNight(state) && state.wolves.length > 0 && hourOf(state) > 6.5) {
    state.wolves = [];
    say(state, 'Dawn breaks — the wolves scatter');
  }
  // Deer drift away from the player.
  for (const d of state.deer) {
    const dd = dist(d.x, d.y, p.x, p.y);
    if (dd < 150) {
      d.flee = 1.2;
      const vx = (d.x - p.x) / (dd || 1);
      const vy = (d.y - p.y) / (dd || 1);
      d.x += vx * 130 * dt;
      d.y += vy * 130 * dt;
      const c = clampToWorld(d.x, d.y, 30);
      d.x = c.x; d.y = c.y;
    } else if (d.flee > 0) {
      d.flee -= dt;
    } else {
      d.phase += dt;
      d.x += Math.cos(d.phase * 0.4) * 12 * dt;
      d.y += Math.sin(d.phase * 0.3) * 12 * dt;
    }
  }
  if (state.health <= 0) {
    state.health = 0;
    state.over = true;
  }
}
