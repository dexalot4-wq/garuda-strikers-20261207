// The match state and nothing else: the two teams of five, the ball, the
// clock, the score and the goal log. No drawing and no browser in here; the
// rules live in physics.js, the decisions in ai.js, the pictures in render.js.
// step() is not here — main.js drives state through physics.stepMatch().
import { FORMATION, MATCH, PITCH, PLAYER, TEAMS } from './config.js';

export const PHASE_TITLE = 'title';
export const PHASE_PLAY = 'play';
export const PHASE_HALFTIME = 'halftime';
export const PHASE_FULLTIME = 'fulltime';

/** Game minutes shown for `elapsed` real seconds (180 s = 90 game minutes). */
export function gameMinutes(elapsed) {
  return (elapsed / MATCH.realSeconds) * MATCH.gameMinutes;
}

/** "67:23" for `elapsed` real seconds of play. */
export function clockText(elapsed) {
  const minutes = gameMinutes(elapsed);
  const whole = Math.floor(minutes);
  const seconds = Math.floor((minutes - whole) * 60);
  return `${String(whole).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/** Where a formation spot sits on the pitch for the team attacking `attackX`. */
export function formationSpot(team, spot) {
  const u = team.attackX === 1 ? spot.u : 1 - spot.u;
  return {
    x: PITCH.left + u * (PITCH.right - PITCH.left),
    y: PITCH.top + spot.v * (PITCH.bottom - PITCH.top),
  };
}

export function createMatch(random) {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let index = 0; index < FORMATION.length; index += 1) {
      const spot = FORMATION[index];
      const at = formationSpot(TEAMS[team], spot);
      players.push({
        team,
        role: spot.role,
        num: spot.num,
        name: TEAMS[team].names[index],
        x: at.x,
        y: at.y,
        vx: 0,
        vy: 0,
        homeX: at.x,
        homeY: at.y,
        stamina: PLAYER.staminaMax,
        facing: TEAMS[team].attackX,
        tackleCd: 0,
        /** Seconds a carrier must hold the ball before he may pass or shoot. */
        holdTimer: 0,
        controlled: false,
        /** Where the carrier is aiming this step (ai.js writes it, physics reads it). */
        wantPass: null,
        wantShot: 0,
      });
    }
  }

  const ball = { x: PITCH.centreX, y: PITCH.centreY, vx: 0, vy: 0, z: 0, vz: 0, owner: null, lastTouch: null };
  const state = {
    random,
    players,
    ball,
    elapsed: 0,
    half: 1,
    phase: PHASE_TITLE,
    score: [0, 0],
    goals: [],
    /** Seconds left on the GOAL banner and the crowd's excitement (0..1). */
    goalBanner: 0,
    goalScorer: null,
    crowd: 0,
    halftimeTimer: 0,
    kickoffTeam: 0,
    shots: [0, 0],
    passes: [0, 0],
  };

  /** Put everyone on their formation spots and the ball on the centre spot. */
  function resetKickoff(kickoffTeam) {
    state.kickoffTeam = kickoffTeam;
    for (const player of players) {
      player.x = player.homeX;
      player.y = player.homeY;
      player.vx = 0;
      player.vy = 0;
      player.stamina = PLAYER.staminaMax;
      player.facing = TEAMS[player.team].attackX;
      player.tackleCd = 0;
      player.wantPass = null;
      player.wantShot = 0;
    }
    // The kick-off taker stands over the ball; his striker partner just behind.
    const taker = players[kickoffTeam * FORMATION.length + 4];
    taker.x = PITCH.centreX - TEAMS[kickoffTeam].attackX * 24;
    taker.y = PITCH.centreY;
    // Nobody else may crowd the spot: the other team's midfielder starts on
    // it by formation, so push anyone too close back toward his own goal.
    for (const player of players) {
      if (player === taker) continue;
      const dx = player.x - PITCH.centreX;
      const dy = player.y - PITCH.centreY;
      const d = Math.hypot(dx, dy);
      if (d < 70) {
        const push = 70 - d;
        player.x -= Math.sign(dx || TEAMS[player.team].attackX) * push;
        player.y -= (dy / (d || 1)) * push * 0.5;
      }
    }
    ball.x = PITCH.centreX;
    ball.y = PITCH.centreY;
    ball.vx = 0;
    ball.vy = 0;
    ball.z = 0;
    ball.vz = 0;
    ball.owner = taker;
    ball.lastTouch = taker;
    state.goalBanner = 0;
    state.goalScorer = null;
  }

  function reset() {
    state.elapsed = 0;
    state.half = 1;
    state.phase = PHASE_TITLE;
    state.score = [0, 0];
    state.goals = [];
    state.crowd = 0;
    state.halftimeTimer = 0;
    state.shots = [0, 0];
    state.passes = [0, 0];
    resetKickoff(0);
  }

  /** Record a goal: score, log line, banner and a crowd that erupts. */
  function recordGoal(team, scorer) {
    state.score[team] += 1;
    const minute = Math.max(1, Math.round(gameMinutes(state.elapsed)));
    state.goals.push({ team, minute, scorer: scorer ? `${scorer.name} (#${scorer.num})` : '—' });
    state.goalScorer = scorer;
    state.goalBanner = 2.6;
    state.crowd = 1;
    state.phase = PHASE_PLAY;
  }

  // physics.js calls these through the state object.
  state.resetKickoff = resetKickoff;
  state.recordGoal = recordGoal;

  reset();
  return { state, reset, resetKickoff, recordGoal };
}
