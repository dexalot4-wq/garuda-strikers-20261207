// Boot and the one loop: input is read every frame, the match advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The match moves between five screens:
// title, play, paused, half-time and full time.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createMatch, PHASE_FULLTIME, PHASE_HALFTIME, PHASE_PLAY, PHASE_TITLE } from './state.js';
import { EVENT_FULLTIME, EVENT_GOAL, EVENT_HALFTIME, EVENT_PASS, EVENT_SHOT, EVENT_TACKLE, kickBall, movePlayer, playerSpeed, spendStamina, stepHalftime, stepMatch } from './physics.js';
import { chooseControlled, choosePassTarget, driveAiPlayer, driveAllAi } from './ai.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PASS, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_FULLTIME, SCREEN_HALFTIME, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const match = createMatch(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, match);
  let painted = 0;
  function paint() {
    renderer.draw(match.state, scene.screen, scene.best, 0, performance.now() / 1000);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let charge = 0;
  /** Seconds since the human last touched a control: past 1.5 s the AI takes the man, so an idle player watches a match instead of conceding one every three seconds. */
  let idleTimer = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function startMatch() {
    match.reset();
    match.state.phase = PHASE_PLAY;
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.whistle(1);
    announce('Kick-off. Garuda versus Samudra.');
  }

  function endMatch() {
    screen = SCREEN_FULLTIME;
    if (match.state.score[0] > best) {
      best = match.state.score[0];
      saveBest(best);
    }
    announce(`Full time. Garuda ${match.state.score[0]}, Samudra ${match.state.score[1]}.`);
  }

  /** Drive the human's man from the keys and the mouse; the AI drives the rest. */
  function driveHuman(state, dt) {
    const controlled = chooseControlled(state);
    for (const player of state.players) player.controlled = player === controlled;
    if (!input.inputActive()) {
      idleTimer += dt;
      if (idleTimer > 1.5) {
        // Idle assist: the AI plays the controlled man until the human acts.
        charge = 0;
        driveAiPlayer(state, controlled, dt);
        driveAllAi(state, dt, controlled);
        return;
      }
    } else {
      idleTimer = 0;
    }
    const dir = input.direction();
    const sprinting = input.sprinting() && controlled.stamina > 0;
    const speed = playerSpeed(controlled, sprinting);
    spendStamina(controlled, sprinting, dt);
    const len = Math.hypot(dir.x, dir.y) || 1;
    movePlayer(controlled, controlled.x + (dir.x / len) * 100, controlled.y + (dir.y / len) * 100, dir.x === 0 && dir.y === 0 ? 0 : speed, dt);
    const ball = state.ball;
    if (ball.owner === controlled) {
      if (input.takePass()) {
        const target = choosePassTarget(state, controlled);
        if (target !== null) controlled.wantPass = target;
      }
      charge = input.chargeShot(dt);
      const power = input.takeShot();
      if (power > 0) controlled.wantShot = power;
      const click = input.takeClick();
      if (click !== null) {
        // A mouse click shoots at the clicked spot, hard and high.
        kickBall(state, controlled, click.x, click.y, 780, true);
        audio.kick();
      }
    } else {
      charge = 0;
      input.takePass();
      input.takeClick();
    }
    driveAllAi(state, dt, controlled);
  }

  function handleEvents(events) {
    if (events & EVENT_GOAL) {
      const scorer = match.state.goalScorer;
      audio.cheer();
      audio.whistle(1);
      announce(scorer ? `Goal! ${scorer.name} scores for ${scorer.team === 0 ? 'Garuda' : 'Samudra'}.` : 'Goal!');
    }
    if (events & EVENT_SHOT) audio.kick();
    if (events & EVENT_PASS) audio.pass();
    if (events & EVENT_TACKLE) audio.kick();
    if (events & EVENT_HALFTIME) {
      screen = SCREEN_HALFTIME;
      audio.whistle(2);
      announce(`Half time. Garuda ${match.state.score[0]}, Samudra ${match.state.score[1]}.`);
    }
    if (events & EVENT_FULLTIME) {
      audio.whistle(3);
      endMatch();
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE || screen === SCREEN_FULLTIME) {
      if (actions & (ACTION_CONFIRM | ACTION_RESTART)) startMatch();
    } else if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      }
    } else if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
  }

  function step() {
    if (match.state.phase === PHASE_HALFTIME) {
      stepHalftime(match.state, STEP);
      if (match.state.phase === PHASE_PLAY) {
        screen = SCREEN_PLAY;
        audio.whistle(1);
        announce('Second half.');
      }
      return;
    }
    if (match.state.phase !== PHASE_PLAY) return;
    const events = stepMatch(match.state, STEP, driveHuman);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_HALFTIME) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_HALFTIME)) {
        if (screen === SCREEN_TITLE) {
          accumulator -= STEP;
          continue;
        }
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(match.state, screen, best, charge, now / 1000);
  }

  // Leaving the tab pauses a running match rather than letting it play unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Garuda Strikers. Press Enter or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
