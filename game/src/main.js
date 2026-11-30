// Boot and game loop for Ashen Vale Survival.
// Normal play: click to start, WASD/arrows to move, mouse to swing the axe.
// Screenshot mode: ?shot=day|night|wolf|build stages a fixed scene and
// draws one frame, so headless Chrome captures a real frame of the game.
// Self-test mode: ?selftest=1 runs the simulation headlessly and reports
// pass/fail in the document title for automated checks.
import { newGame, step, swingAt, eat, build, canAfford } from './sim.js';
import { createWorld, isNight } from './world.js';
import { createInput, pressed } from './input.js';
import { draw, cameraFor, buildButtonAt, eatButton, VIEW_W, VIEW_H } from './render.js';
import { stageShot } from './shots.js';
import { KIND_FIRE, KIND_WALL, KIND_TENT } from './world.js';
import { sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const input = createInput(canvas);

let state = newGame(20261130);
let selectedBuild = null;
let last = performance.now();
let elapsed = 0;

/** World coordinates under a screen point. */
function toWorld(sx, sy) {
  const cam = cameraFor(state);
  return { x: sx + cam.x, y: sy + cam.y };
}

/** Handle one mouse click: HUD buttons first, then the world. */
function handleClick(click) {
  if (!state.started) {
    state.started = true;
    return;
  }
  if (state.over) return;
  const eatBtn = eatButton();
  if (click.x >= eatBtn.x && click.x <= eatBtn.x + eatBtn.w && click.y >= eatBtn.y && click.y <= eatBtn.y + eatBtn.h) {
    eat(state);
    sfx.eat();
    return;
  }
  const kind = buildButtonAt(click.x, click.y);
  if (kind) {
    selectedBuild = selectedBuild === kind ? null : kind;
    return;
  }
  const w = toWorld(click.x, click.y);
  if (selectedBuild) {
    const ok = build(state, selectedBuild, w.x, w.y);
    if (ok) sfx.build();
    selectedBuild = null;
    return;
  }
  swingAt(state, w.x, w.y);
  sfx.chop();
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  elapsed += dt;
  // Edge-triggered keys.
  if (pressed(input, 'e')) {
    const w = toWorld(input.mouse.x, input.mouse.y);
    swingAt(state, w.x, w.y);
    sfx.chop();
  }
  if (pressed(input, 'q')) { eat(state); sfx.eat(); }
  if (pressed(input, '1')) selectedBuild = selectedBuild === KIND_FIRE ? null : KIND_FIRE;
  if (pressed(input, '2')) selectedBuild = selectedBuild === KIND_WALL ? null : KIND_WALL;
  if (pressed(input, '3')) selectedBuild = selectedBuild === KIND_TENT ? null : KIND_TENT;
  if (pressed(input, 'r') && state.over) {
    state = newGame((Math.random() * 1e9) | 0);
    selectedBuild = null;
  }
  if (input.mouse.clicked) {
    const click = input.mouse.clicked;
    input.mouse.clicked = null;
    handleClick(click);
  }
  const wasNight = isNight(state);
  step(state, dt, input.move());
  if (isNight(state) && !wasNight) sfx.wolf();
  const cam = cameraFor(state);
  const mouseWorld = toWorld(input.mouse.x, input.mouse.y);
  draw(state, ctx, { camera: cam, selectedBuild, mouseWorld }, elapsed);
  requestAnimationFrame(frame);
}

// Headless self-test: run the sim for a few game-minutes and report.
function selfTest() {
  try {
    const s = newGame(42);
    s.started = true;
    for (let i = 0; i < 600; i += 1) step(s, 0.1, { mx: 1, my: 0, sprint: false });
    const okMove = s.player.x > 1300;
    const shot = stageShot('night');
    const okShot = shot.wolves.length === 2 && shot.structures.length >= 4;
    const okBuild = (() => {
      const b = newGame(3);
      b.started = true;
      b.inventory.wood = 10; b.inventory.stone = 5;
      return build(b, KIND_FIRE, 1300, 900) && b.structures.length === 1 && b.inventory.wood === 5;
    })();
    const okEat = (() => {
      const b = newGame(3);
      b.started = true;
      b.inventory.berry = 1; b.hunger = 50;
      eat(b);
      return b.hunger === 78 && b.inventory.berry === 0;
    })();
    const pass = okMove && okShot && okBuild && okEat;
    document.title = pass ? 'SELFTEST PASS' : `SELFTEST FAIL move=${okMove} shot=${okShot} build=${okBuild} eat=${okEat}`;
  } catch (err) {
    document.title = `SELFTEST ERROR ${err.message}`;
  }
}

const shot = params.get('shot');
if (params.get('selftest') === '1') {
  selfTest();
} else if (shot) {
  // One staged frame, no loop: the screenshot is deterministic.
  state = stageShot(shot);
  const cam = cameraFor(state);
  draw(state, ctx, { camera: cam, selectedBuild: null, mouseWorld: null }, 1.6);
  document.title = `shot-ready:${shot}`;
} else {
  // Title screen first; the loop starts immediately so the title animates.
  state.started = false;
  requestAnimationFrame(frame);
}
