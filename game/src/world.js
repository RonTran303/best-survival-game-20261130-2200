// World generation and state for Ashen Vale Survival.
// The world is a clearing in a pine valley: trees to chop, rocks to crack,
// berry bushes to pick, a pond, and deer that flee. Wolves are not part of
// the generated world; the simulation spawns them after dusk.
import { mulberry32, randInt, clamp } from './rng.js';

export const WORLD_WIDTH = 2600;
export const WORLD_HEIGHT = 1800;
export const DAY_LENGTH = 150; // seconds of real time per in-game day
export const START_HOUR = 8; // the game opens at 08:00 on day 1

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';
export const KIND_DEER = 'deer';
export const KIND_WOLF = 'wolf';
export const KIND_FIRE = 'fire';
export const KIND_WALL = 'wall';
export const KIND_TENT = 'tent';

/** A fresh game state for a seed. Nothing here touches the DOM. */
export function createWorld(seed) {
  const rng = mulberry32(seed);
  const state = {
    seed,
    time: 0, // seconds since 08:00 day 1
    day: 1,
    player: {
      x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2,
      radius: 16, speed: 175, facing: 1, swing: 0, swingAt: null,
      hurtFlash: 0,
    },
    health: 100,
    hunger: 100,
    score: 0,
    kills: 0,
    gathered: 0,
    built: 0,
    inventory: { wood: 0, stone: 0, berry: 0, meat: 0 },
    nodes: [], // trees, rocks, bushes (gatherable)
    deer: [],
    wolves: [],
    structures: [], // campfires, walls, tents (built)
    messages: [],
    messageTime: 0,
    over: false,
    won: false,
    started: false,
    shake: 0,
  };
  // A pond in the north-west, kept clear of everything else.
  state.pond = { x: 420, y: 360, rx: 190, ry: 120 };
  const clearOfPond = (x, y, pad) => {
    const dx = (x - state.pond.x) / (state.pond.rx + pad);
    const dy = (y - state.pond.y) / (state.pond.ry + pad);
    return dx * dx + dy * dy > 1;
  };
  const scatter = (count, minEdge) => {
    const spots = [];
    let guard = 0;
    while (spots.length < count && guard < count * 40) {
      guard += 1;
      const x = randInt(rng, minEdge, WORLD_WIDTH - minEdge);
      const y = randInt(rng, minEdge, WORLD_HEIGHT - minEdge);
      if (!clearOfPond(x, y, 60)) continue;
      if (Math.hypot(x - state.player.x, y - state.player.y) < 130) continue;
      if (spots.some((s) => Math.hypot(s.x - x, s.y - y) < 70)) continue;
      spots.push({ x, y });
    }
    return spots;
  };
  for (const s of scatter(48, 70)) {
    state.nodes.push({ kind: KIND_TREE, x: s.x, y: s.y, radius: 20, hp: 3, maxHp: 3, sway: rng() * Math.PI * 2 });
  }
  for (const s of scatter(26, 70)) {
    state.nodes.push({ kind: KIND_ROCK, x: s.x, y: s.y, radius: 18, hp: 3, maxHp: 3, shade: randInt(rng, 0, 2) });
  }
  for (const s of scatter(22, 70)) {
    state.nodes.push({ kind: KIND_BUSH, x: s.x, y: s.y, radius: 16, hp: 1, maxHp: 1, berries: randInt(rng, 2, 3) });
  }
  // Grass tufts and flowers are decoration only, drawn from the seed.
  state.decor = [];
  for (let i = 0; i < 260; i += 1) {
    state.decor.push({
      x: randInt(rng, 20, WORLD_WIDTH - 20), y: randInt(rng, 20, WORLD_HEIGHT - 20),
      flower: rng() < 0.12, phase: rng() * Math.PI * 2,
    });
  }
  for (const s of scatter(4, 200)) {
    state.deer.push({ kind: KIND_DEER, x: s.x, y: s.y, radius: 14, vx: 0, vy: 0, flee: 0, phase: rng() * 6 });
  }
  return state;
}

/** Hour of day (0-24) from elapsed seconds; day 1 starts at 08:00. */
export function hourOf(state) {
  return (START_HOUR + state.time / DAY_LENGTH * 24) % 24;
}

/** True while the sun is down (20:00-06:00). */
export function isNight(state) {
  const h = hourOf(state);
  return h >= 20 || h < 6;
}

/** 0 in full daylight, 1 in the dead of night; smooth at dawn and dusk. */
export function darkness(state) {
  const h = hourOf(state);
  if (h >= 7 && h < 19) return 0;
  if (h >= 20 || h < 5) return 1;
  if (h >= 19) return (h - 19);
  if (h >= 5) return (7 - h) / 2;
  return 1;
}

/** Add a toast message shown above the inventory. */
export function say(state, text) {
  state.messages.push(text);
  if (state.messages.length > 3) state.messages.shift();
  state.messageTime = 4;
}

/** Nearest gatherable node within reach of a point, or null. */
export function nearestNode(state, x, y, reach) {
  let best = null;
  let bestD = reach;
  for (const n of state.nodes) {
    if (n.hp <= 0) continue;
    const d = Math.hypot(n.x - x, n.y - y) - n.radius;
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

/** Nearest wolf within reach of a point, or null. */
export function nearestWolf(state, x, y, reach) {
  let best = null;
  let bestD = reach;
  for (const w of state.wolves) {
    const d = Math.hypot(w.x - x, w.y - y) - w.radius;
    if (d < bestD) { bestD = d; best = w; }
  }
  return best;
}

/** The campfire nearest a point, or null. */
export function nearestFire(state, x, y, reach) {
  let best = null;
  let bestD = reach;
  for (const s of state.structures) {
    if (s.kind !== KIND_FIRE) continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best;
}

/** Clamp a point inside the world. */
export function clampToWorld(x, y, margin) {
  return {
    x: clamp(x, margin, WORLD_WIDTH - margin),
    y: clamp(y, margin, WORLD_HEIGHT - margin),
  };
}
