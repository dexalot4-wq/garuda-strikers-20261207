// The football brain: who runs where, when to pass, when to shoot, who
// presses and who holds shape. The human's controlled man is driven by
// input.js instead; everyone else — both teams — is driven here, so the
// screenshot autopilot plays the same game a person does.
import { PITCH, TEAMS } from './config.js';
import { movePlayer, playerSpeed, spendStamina } from './physics.js';

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function ownGoalX(team) {
  return TEAMS[team].attackX === 1 ? PITCH.left : PITCH.right;
}

function attackedGoalX(team) {
  return TEAMS[team].attackX === 1 ? PITCH.right : PITCH.left;
}

/** The `team` player nearest the ball (goalkeepers count only when it is loose and close). */
export function nearestToBall(state, team) {
  let best = null;
  let bestDist = Infinity;
  for (const player of state.players) {
    if (player.team !== team) continue;
    const d = dist(player.x, player.y, state.ball.x, state.ball.y);
    if (d < bestDist) {
      bestDist = d;
      best = player;
    }
  }
  return best;
}

/** The most open teammate: far from opponents, preferably further up the pitch. */
export function choosePassTarget(state, passer) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of state.players) {
    if (mate.team !== passer.team || mate === passer) continue;
    let nearestFoe = Infinity;
    for (const foe of state.players) {
      if (foe.team === passer.team) continue;
      nearestFoe = Math.min(nearestFoe, dist(mate.x, mate.y, foe.x, foe.y));
    }
    const forward = (mate.x - passer.x) * TEAMS[passer.team].attackX;
    const score = nearestFoe + forward * 0.6 - dist(passer.x, passer.y, mate.x, mate.y) * 0.15;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/** Where a player stands when his team is building up: his spot, pulled toward the ball. */
function supportSpot(state, player) {
  const home = { x: player.homeX, y: player.homeY };
  const pull = player.role === 'FW' ? 0.55 : 0.35;
  return {
    tx: home.x + (state.ball.x - home.x) * pull,
    ty: home.y + (state.ball.y - home.y) * pull,
  };
}

/** A defender's spot when the other team has it: goal-side of his home spot. */
function defendSpot(state, player) {
  const goalX = ownGoalX(player.team);
  return {
    tx: player.homeX + (goalX - player.homeX) * 0.3,
    ty: player.homeY + (state.ball.y - player.homeY) * 0.25,
  };
}

/** The carrier's decision: dribble at the goal, pass when pressed, shoot in range. */
function carrierDecision(state, player) {
  const goalX = attackedGoalX(player.team);
  const goalY = PITCH.centreY;
  const goalDist = dist(player.x, player.y, goalX, goalY);
  // A carrier who has just won the ball holds it first: no instant ping-pong.
  if (player.holdTimer > 0) {
    return { tx: goalX, ty: goalY + (player.y - goalY) * 0.3, sprint: false };
  }
  let nearestFoe = Infinity;
  for (const foe of state.players) {
    if (foe.team === player.team) continue;
    nearestFoe = Math.min(nearestFoe, dist(player.x, player.y, foe.x, foe.y));
  }
  if (goalDist < 250 && Math.abs(player.y - goalY) < 140) {
    return { tx: goalX, ty: goalY, sprint: false, shootPower: Math.min(1, Math.max(0.45, goalDist / 300)) };
  }
  if (nearestFoe < 52) {
    const target = choosePassTarget(state, player);
    if (target !== null) return { tx: player.x, ty: player.y, sprint: false, pass: target };
  }
  if (state.random() < 0.0006) {
    const target = choosePassTarget(state, player);
    if (target !== null) return { tx: player.x, ty: player.y, sprint: false, pass: target };
  }
  return { tx: goalX, ty: goalY + (player.y - goalY) * 0.3, sprint: goalDist > 220 };
}

/** The goalkeeper: hold the line, track the ball, rush a loose ball nearby. */
function keeperDecision(state, player) {
  const ball = state.ball;
  const goalX = ownGoalX(player.team);
  const looseNear = ball.owner === null && dist(player.x, player.y, ball.x, ball.y) < 200;
  if (looseNear) return { tx: ball.x, ty: ball.y, sprint: false };
  // A carrier closing on the goal gets charged down: stand off and he walks it in.
  const carrier = ball.owner;
  if (carrier !== null && carrier.team !== player.team) {
    const goalDist = dist(ball.x, ball.y, goalX, PITCH.centreY);
    if (goalDist < 180 && Math.abs(ball.y - PITCH.centreY) < 170) {
      return { tx: ball.x, ty: ball.y, sprint: true };
    }
  }
  // Track the ball along the line, stepping out to cut the angle.
  const y = PITCH.centreY + (ball.y - PITCH.centreY) * 0.6;
  return {
    tx: goalX + TEAMS[player.team].attackX * 56,
    ty: Math.min(PITCH.centreY + 62, Math.max(PITCH.centreY - 62, y)),
    sprint: false,
  };
}

/**
 * One AI step for one player: pick a target and a pace, move there, and set
 * wantPass / wantShot on the carrier for physics.js to act on.
 */
export function driveAiPlayer(state, player, dt) {
  const ball = state.ball;
  if (player.holdTimer > 0) player.holdTimer -= dt;
  let decision;
  if (ball.owner === player) {
    // Whoever has the ball plays it — the goalkeeper included: holding it on
    // the line invites exactly the own goal the clamp above prevents.
    decision = carrierDecision(state, player);
  } else if (player.role === 'GK') {
    decision = keeperDecision(state, player);
  } else if (ball.owner !== null && ball.owner.team === player.team) {
    decision = { ...supportSpot(state, player), sprint: false };
  } else if (ball.owner !== null) {
    // Defending: the two nearest outfield men press the carrier, the rest hold.
    const pressers = state.players
      .filter((p) => p.team === player.team && p.role !== 'GK')
      .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y))
      .slice(0, 2);
    if (pressers.includes(player)) {
      decision = { tx: ball.x, ty: ball.y, sprint: dist(player.x, player.y, ball.x, ball.y) > 130 };
    } else {
      decision = { ...defendSpot(state, player), sprint: false };
    }
  } else {
    // Loose ball: the nearest man chases it, the rest hold their shape.
    const chaser = nearestToBall(state, player.team);
    if (chaser === player) decision = { tx: ball.x, ty: ball.y, sprint: dist(player.x, player.y, ball.x, ball.y) > 120 };
    else decision = { ...defendSpot(state, player), sprint: false };
  }

  if (decision.pass) player.wantPass = decision.pass;
  if (decision.shootPower) player.wantShot = decision.shootPower;
  const sprinting = Boolean(decision.sprint) && player.stamina > 0;
  spendStamina(player, sprinting, dt);
  movePlayer(player, decision.tx, decision.ty, playerSpeed(player, sprinting), dt);
}

/** Drive every player except `except` (the human's man, or null for all-AI). */
export function driveAllAi(state, dt, except) {
  for (const player of state.players) {
    if (player === except) continue;
    driveAiPlayer(state, player, dt);
  }
}

/** The human's man: the carrier when Garuda has it, else the nearest to the ball. */
export function chooseControlled(state) {
  const ball = state.ball;
  if (ball.owner !== null && ball.owner.team === 0) return ball.owner;
  return nearestToBall(state, 0);
}
