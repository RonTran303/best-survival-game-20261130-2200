// Deterministic screenshot scenes for Ashen Vale Survival.
// Each scene builds a real game state with the same functions a player
// uses (build, swingAt, eat, step) and the same renderer draws it, so a
// screenshot is a genuine frame of play, not a mockup. Seeds are fixed, so
// the same scene always renders the same frame.
import { newGame, build, swingAt } from './sim.js';
import { KIND_FIRE, KIND_WALL, KIND_TENT, KIND_WOLF } from './world.js';

function camp(state) {
  // A lived-in camp at the centre of the world: fire, tent and log walls.
  // Stocked generously first so every build can pay its cost.
  state.inventory = { wood: 26, stone: 9, berry: 6, meat: 2 };
  const cx = 1300; const cy = 900;
  state.player.x = cx - 40;
  state.player.y = cy + 130;
  build(state, KIND_FIRE, cx, cy);
  build(state, KIND_TENT, cx + 130, cy - 60);
  build(state, KIND_WALL, cx - 120, cy - 40);
  build(state, KIND_WALL, cx + 120, cy + 90);
  // Clear trees that would hide the camp from the camera.
  for (const n of state.nodes) {
    if (Math.hypot(n.x - cx, n.y - cy) < 260) n.hp = 0;
  }
  state.inventory = { wood: 14, stone: 9, berry: 6, meat: 2 };
}

function addWolf(state, x, y) {
  state.wolves.push({ kind: KIND_WOLF, x, y, radius: 15, hp: 30, maxHp: 30, cooldown: 0, flash: 0, phase: 1.2 });
}

/**
 * Stage a named scene and return the state to draw.
 * day: morning light, camp built, inventory full, a wolf prowling far off.
 * night: dead of night, firelight, two wolves closing in on the camp.
 * wolf: dusk, a wolf lunging at the player mid axe-swing.
 * build: day two, a bigger camp with the player chopping a tree.
 */
export function stageShot(name) {
  const state = newGame(7);
  state.started = true;
  if (name === 'night') {
    camp(state);
    state.time = (23 - 8) / 24 * 150; // 23:00
    state.day = 1;
    addWolf(state, state.player.x + 190, state.player.y - 120);
    addWolf(state, state.player.x - 210, state.player.y - 60);
    state.health = 82;
    state.hunger = 64;
    state.kills = 1;
    state.score = 245;
    return state;
  }
  if (name === 'wolf') {
    camp(state);
    state.time = (19.5 - 8) / 24 * 150; // 19:30, dusk
    state.day = 1;
    addWolf(state, state.player.x + 70, state.player.y - 30);
    state.player.swing = 0.16;
    state.player.swingAt = { x: state.player.x + 70, y: state.player.y - 30 };
    state.health = 62;
    state.hunger = 48;
    state.score = 180;
    return state;
  }
  if (name === 'build') {
    camp(state);
    state.time = (8.5 - 8) / 24 * 150; // 08:30 on day 2
    state.day = 2;
    build(state, KIND_WALL, 1300 - 180, 900 + 40);
    build(state, KIND_WALL, 1300 + 180, 900 - 40);
    state.inventory = { wood: 18, stone: 12, berry: 8, meat: 3 };
    // The player is mid-chop on the nearest tree, then steps back toward
    // camp so the tree and the camp share the frame.
    const tree = state.nodes.find((n) => n.kind === 'tree' && n.hp > 0 && Math.hypot(n.x - state.player.x, n.y - state.player.y) < 500);
    if (tree) {
      state.player.x = tree.x - 50;
      state.player.y = tree.y + 40;
      swingAt(state, tree.x, tree.y);
      swingAt(state, tree.x, tree.y);
      state.player.x = (tree.x + 1300) / 2;
      state.player.y = (tree.y + 900) / 2;
    }
    state.health = 100;
    state.hunger = 88;
    state.score = 320;
    return state;
  }
  // Default: day.
  camp(state);
  state.time = (10.5 - 8) / 24 * 150; // 10:30
  state.day = 1;
  addWolf(state, state.player.x + 420, state.player.y - 180);
  state.health = 96;
  state.hunger = 84;
  state.score = 120;
  return state;
}
