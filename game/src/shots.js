// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the
// real rules forward from a fresh match, steered by the same AI that drives
// every player in a human game, so the frame is what a real match looks
// like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { PHASE_FULLTIME, PHASE_HALFTIME, PHASE_PLAY } from './state.js';
import { EVENT_FULLTIME, stepHalftime, stepMatch } from './physics.js';
import { driveAllAi } from './ai.js';
import { SCREEN_FULLTIME, SCREEN_HALFTIME, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Steer every player with the AI: the human's man included, for the shots. */
function driveBoth(state, dt) {
  driveAllAi(state, dt, null);
}

/** Advance the match `seconds` of play, honouring the half-time pause. */
function simulate(match, seconds) {
  const state = match.state;
  let events = 0;
  for (let step = 0; step < seconds / STEP; step += 1) {
    if (state.phase === PHASE_HALFTIME) {
      stepHalftime(state, STEP);
    } else if (state.phase === PHASE_PLAY) {
      events = stepMatch(state, STEP, driveBoth);
      if (events & EVENT_FULLTIME) break;
    } else {
      break;
    }
  }
  return events;
}

const PLAY_LIMIT_SECONDS = 200;
const GOAL_LIMIT_SECONDS = 400;
const END_LIMIT_SECONDS = 400;

/**
 * Set `match` to the named scene (start, play, goal or end; any other name
 * is start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, match) {
  const state = match.state;
  match.reset();
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    return { screen: SCREEN_TITLE, best: 0 };
  }
  state.phase = PHASE_PLAY;
  if (name === 'play') {
    // Play until Garuda are building an attack in Samudra's third.
    for (let step = 0; step < PLAY_LIMIT_SECONDS / STEP; step += 1) {
      if (state.phase === PHASE_HALFTIME) stepHalftime(state, STEP);
      else if (state.phase === PHASE_PLAY) {
        stepMatch(state, STEP, driveBoth);
        if (state.goalBanner <= 0 && state.ball.owner !== null && state.ball.owner.team === 0 && state.ball.x > 840) break;
      } else break;
    }
    return { screen: SCREEN_PLAY, best: state.score[0] };
  }
  if (name === 'goal') {
    // Play until Garuda score, then freeze on the celebration frame.
    const before = state.score[0];
    for (let step = 0; step < GOAL_LIMIT_SECONDS / STEP; step += 1) {
      if (state.phase === PHASE_HALFTIME) stepHalftime(state, STEP);
      else if (state.phase === PHASE_PLAY) {
        stepMatch(state, STEP, driveBoth);
        if (state.score[0] > before) break;
      } else break;
    }
    state.goalBanner = 2.2;
    state.crowd = 1;
    return { screen: SCREEN_PLAY, best: state.score[0] };
  }
  // end: play the whole match through to the full-time whistle.
  simulate(match, END_LIMIT_SECONDS);
  const screen = state.phase === PHASE_FULLTIME ? SCREEN_FULLTIME : SCREEN_HALFTIME;
  return { screen, best: state.score[0] };
}
