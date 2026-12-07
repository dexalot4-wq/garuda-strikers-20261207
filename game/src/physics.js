// The match rules: the ball's flight, dribbling, passing, shooting, tackling,
// goals off the posts, the clock, half-time and the full-time whistle. No
// drawing here; stepMatch() advances one fixed step and returns what happened
// as bit flags, so the caller can whistle and cheer without physics knowing
// about screens or sound.
import { BALL, MATCH, PITCH, PLAYER, STEP, TEAMS } from './config.js';
import { PHASE_FULLTIME, PHASE_HALFTIME, PHASE_PLAY, clockText } from './state.js';

export const EVENT_GOAL = 1;
export const EVENT_SHOT = 2;
export const EVENT_PASS = 4;
export const EVENT_TACKLE = 8;
export const EVENT_HALFTIME = 16;
export const EVENT_FULLTIME = 32;

function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value));
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Which goal the ball is heading for: the one `team` attacks. */
function attackedGoalX(team) {
  return TEAMS[team].attackX === 1 ? PITCH.right : PITCH.left;
}

/** Kick the ball from `player` toward (`tx`, `ty`) at `speed`, optionally lofted. */
export function kickBall(state, player, tx, ty, speed, loft) {
  const ball = state.ball;
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const len = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / len) * speed;
  ball.vy = (dy / len) * speed;
  ball.z = 0;
  ball.vz = loft ? 260 + speed * 0.25 : 0;
  ball.owner = null;
  ball.lastTouch = player;
}

/** A pass to `target`: led ahead of the run so it arrives at his feet. */
export function passBall(state, from, target) {
  const lead = 0.35;
  const tx = target.x + target.vx * lead;
  const ty = target.y + target.vy * lead;
  kickBall(state, from, tx, ty, BALL.passSpeed, false);
  state.passes[from.team] += 1;
  return EVENT_PASS;
}

/** A shot at the goal `player` attacks; `power` 0..1 sets speed and loft. */
export function shootBall(state, player, power) {
  const goalX = attackedGoalX(player.team);
  const goalDist = Math.hypot(goalX - state.ball.x, PITCH.centreY - state.ball.y);
  // A long shot can miss: the spread grows with distance, so a shot from
  // the edge of range sometimes flies wide of the mouth instead of in.
  const spread = (state.random() - 0.5) * (40 + goalDist * 0.35);
  const ty = PITCH.centreY + spread * (1 - power * 0.4);
  kickBall(state, player, goalX, ty, BALL.shotBase + (BALL.shotMax - BALL.shotBase) * power, power > 0.55);
  state.shots[player.team] += 1;
  return EVENT_SHOT;
}

/** The ball rides at its owner's feet, a step ahead of where he faces — and never over the line: a goal needs a shot, a pass or a loose ball, not a dribble. */
function dribbleBall(state, dt) {
  const ball = state.ball;
  const owner = ball.owner;
  if (owner === null) return;
  const ahead = 17;
  ball.x = Math.min(PITCH.right - BALL.radius, Math.max(PITCH.left + BALL.radius, owner.x + owner.facing * ahead));
  ball.y = owner.y + 6;
  ball.vx = owner.vx;
  ball.vy = owner.vy;
  ball.z = 0;
  ball.vz = 0;
  void dt;
}

/** A loose ball is trapped by the first player close enough and low enough. */
function trapBall(state) {
  const ball = state.ball;
  if (ball.owner !== null || ball.z > BALL.trapHeight) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 620) {
    // Too fast to trap — but a goalkeeper in the way can still parry it.
    for (const player of state.players) {
      if (player.role !== 'GK') continue;
      if (dist(player.x, player.y, ball.x, ball.y) > 60) continue;
      if (state.random() >= 0.75) return;
      const out = TEAMS[player.team].attackX;
      ball.vx = out * (220 + state.random() * 220);
      ball.vy = (state.random() - 0.5) * 460;
      ball.vz = 140;
      ball.owner = null;
      return;
    }
    return;
  }
  let best = null;
  let bestDist = 26;
  for (const player of state.players) {
    const d = dist(player.x, player.y, ball.x, ball.y);
    if (d < bestDist) {
      bestDist = d;
      best = player;
    }
  }
  if (best !== null) {
    ball.owner = best;
    ball.lastTouch = best;
    ball.vx = 0;
    ball.vy = 0;
    best.holdTimer = 0.9;
  }
}

/** A defender close to the carrier can win it or knock it loose. */
function tackleBall(state, events) {
  const ball = state.ball;
  const owner = ball.owner;
  if (owner === null) return events;
  for (const player of state.players) {
    if (player.team === owner.team || player.tackleCd > 0) continue;
    if (dist(player.x, player.y, ball.x, ball.y) > PLAYER.tackleRange) continue;
    player.tackleCd = PLAYER.tackleCooldown;
    if (state.random() < PLAYER.tackleWin) {
      ball.owner = player;
      ball.lastTouch = player;
      player.holdTimer = 0.9;
    } else {
      // Knocked loose — but cleared upfield, away from the tackler's own goal,
      // never back into the net he is defending.
      const goalX = TEAMS[player.team].attackX === 1 ? PITCH.left : PITCH.right;
      const angle = Math.atan2(ball.y - PITCH.centreY, ball.x - goalX) + (state.random() - 0.5) * 0.9;
      ball.vx = Math.cos(angle) * 320;
      ball.vy = Math.sin(angle) * 320;
      ball.owner = null;
    }
    return events | EVENT_TACKLE;
  }
  return events;
}

/** Roll, bounce and loft the ball; a goal is a crossing inside the mouth. */
function moveBall(state, dt, events, onGoal) {
  const ball = state.ball;
  if (ball.owner !== null) {
    dribbleBall(state, dt);
    // A carrier who dribbles the ball over the line scores: the goal is real.
    const cy = PITCH.centreY;
    const inMouth = Math.abs(ball.y - cy) < PITCH.goalHalf - BALL.radius;
    if (inMouth && ball.x < PITCH.left - BALL.radius) return onGoal(1, events);
    if (inMouth && ball.x > PITCH.right + BALL.radius) return onGoal(0, events);
    return events;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const damp = Math.exp(-BALL.friction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  if (ball.z > 0 || ball.vz > 0) {
    ball.z += ball.vz * dt;
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
    }
  }
  const cy = PITCH.centreY;
  const inMouth = Math.abs(ball.y - cy) < PITCH.goalHalf - BALL.radius;
  // Goal lines: inside the mouth the ball flies into the net; outside it bounces.
  if (ball.x < PITCH.left - BALL.radius) {
    if (inMouth && ball.vx < 0) return onGoal(1, events);
    ball.x = PITCH.left - BALL.radius;
    ball.vx = Math.abs(ball.vx) * BALL.wallBounce;
  } else if (ball.x > PITCH.right + BALL.radius) {
    if (inMouth && ball.vx > 0) return onGoal(0, events);
    ball.x = PITCH.right + BALL.radius;
    ball.vx = -Math.abs(ball.vx) * BALL.wallBounce;
  }
  if (ball.y < PITCH.top + BALL.radius) {
    ball.y = PITCH.top + BALL.radius;
    ball.vy = Math.abs(ball.vy) * BALL.wallBounce;
  } else if (ball.y > PITCH.bottom - BALL.radius) {
    ball.y = PITCH.bottom - BALL.radius;
    ball.vy = -Math.abs(ball.vy) * BALL.wallBounce;
  }
  return events;
}

/** Move one player toward (`tx`, `ty`) at up to `speed`, with acceleration. */
export function movePlayer(player, tx, ty, speed, dt) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const len = Math.hypot(dx, dy);
  if (len < 2) {
    player.vx *= 0.8;
    player.vy *= 0.8;
  } else {
    const wantX = (dx / len) * speed;
    const wantY = (dy / len) * speed;
    player.vx += clamp(wantX - player.vx, -PLAYER.accel * dt, PLAYER.accel * dt);
    player.vy += clamp(wantY - player.vy, -PLAYER.accel * dt, PLAYER.accel * dt);
    if (Math.abs(player.vx) > 12) player.facing = player.vx > 0 ? 1 : -1;
  }
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.x = clamp(player.x, PITCH.left - 26, PITCH.right + 26);
  player.y = clamp(player.y, PITCH.top + 6, PITCH.bottom - 6);
  if (player.tackleCd > 0) player.tackleCd -= dt;
}

/** Sprint costs stamina; jogging restores it; a tired player runs slower. */
export function spendStamina(player, sprinting, dt) {
  if (sprinting && player.stamina > 0) {
    player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrain * dt);
  } else {
    player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.regen * dt);
  }
}

export function playerSpeed(player, sprinting) {
  const base = sprinting && player.stamina > 0 ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
  return player.stamina < PLAYER.lowStamina ? base * PLAYER.tiredFactor : base;
}

/**
 * One fixed step of a match in play. `drive` moves one player (the human's
 * controlled man, or the autopilot's) and returns his intent; every other
 * player is moved by ai.js through `driveOthers`. Returns event flags.
 */
export function stepMatch(state, dt, drive) {
  let events = 0;
  state.elapsed += dt;
  if (state.goalBanner > 0) state.goalBanner -= dt;
  state.crowd = Math.max(0, state.crowd - dt * 0.25);

  const onGoal = (scoringTeam, ev) => {
    const scorer = state.ball.lastTouch;
    // Kick-off first, then record the goal: recordGoal raises the banner and
    // the crowd, and resetKickoff would clear them if it ran after.
    state.resetKickoff(1 - scoringTeam);
    state.recordGoal(scoringTeam, scorer);
    return ev | EVENT_GOAL;
  };
  events = moveBall(state, dt, events, onGoal);
  if (events & EVENT_GOAL) return events;
  trapBall(state);
  events = tackleBall(state, events);

  // The carrier's intent (pass / shoot) is acted on here, once per step.
  const owner = state.ball.owner;
  if (owner !== null) {
    if (owner.wantPass !== null) {
      events |= passBall(state, owner, owner.wantPass);
      owner.wantPass = null;
    } else if (owner.wantShot > 0) {
      events |= shootBall(state, owner, owner.wantShot);
      owner.wantShot = 0;
    }
  }

  drive(state, dt);

  if (state.phase !== PHASE_PLAY) return events;
  if (state.half === 1 && state.elapsed >= MATCH.halfSeconds) {
    state.phase = PHASE_HALFTIME;
    state.halftimeTimer = 3;
    state.resetKickoff(1);
    return events | EVENT_HALFTIME;
  }
  if (state.elapsed >= MATCH.realSeconds) {
    state.phase = PHASE_FULLTIME;
    return events | EVENT_FULLTIME;
  }
  return events;
}

/** The half-time pause counts down, then play resumes with a kick-off. */
export function stepHalftime(state, dt) {
  state.halftimeTimer -= dt;
  if (state.halftimeTimer <= 0) {
    state.half = 2;
    state.phase = PHASE_PLAY;
  }
}

/** Text for the scoreboard clock: the minute, and which half is being played. */
export function halfText(state) {
  return state.half === 1 ? '1st HALF' : '2nd HALF';
}

export { clockText, STEP };
