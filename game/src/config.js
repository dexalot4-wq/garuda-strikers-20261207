// Garuda Strikers — every tuning number, colour and team in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.

export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The pitch, in logical pixels. The stands sit outside it; the scoreboard above it. */
export const PITCH = {
  left: 96,
  top: 104,
  right: 1184,
  bottom: 648,
  /** How deep the goal mouth is drawn past the goal line. */
  goalDepth: 30,
  /** Half the height of the goal mouth (the mouth is 140 tall). */
  goalHalf: 70,
  centreX: 640,
  centreY: 376,
};

/** A full match is 180 real seconds, shown as 90 game minutes (1 s = 30 game-seconds). */
export const MATCH = { realSeconds: 180, halfSeconds: 90, gameMinutes: 90 };

export const PLAYER = {
  radius: 13,
  walkSpeed: 158,
  sprintSpeed: 238,
  accel: 1400,
  /** Stamina: 100 at kick-off, sprint drains it, jogging refills it. */
  staminaMax: 100,
  sprintDrain: 24,
  regen: 10,
  lowStamina: 25,
  /** A tired player runs at this fraction of full speed. */
  tiredFactor: 0.72,
  tackleRange: 30,
  tackleCooldown: 0.9,
  /** Chance a tackle wins the ball outright (the rest knocks it loose). */
  tackleWin: 0.55,
};

export const BALL = {
  radius: 8,
  /** Exponential damping per second while rolling. */
  friction: 0.55,
  /** Wall bounce keeps this much of the speed. */
  wallBounce: 0.62,
  passSpeed: 540,
  shotBase: 430,
  shotMax: 900,
  /** A ball higher than this cannot be trapped. */
  trapHeight: 16,
  gravity: 900,
};

/** The two teams: Garuda (red, the player's side, attacks right) and Samudra (blue). */
export const TEAMS = [
  {
    name: 'GARUDA',
    short: 'GRD',
    kit: '#d21f2b',
    trim: '#ffffff',
    shorts: '#6e0d15',
    attackX: 1,
    names: ['Bima', 'Raka', 'Dimas', 'Fajar', 'Agus'],
  },
  {
    name: 'SAMUDRA',
    short: 'SMD',
    kit: '#1f5fd2',
    trim: '#ffffff',
    shorts: '#0d2f6e',
    attackX: -1,
    names: ['Rian', 'Yoga', 'Dedi', 'Ilham', 'Tono'],
  },
];

/**
 * 5-a-side formation: one goalkeeper, two defenders, one midfielder, one
 * striker. Spots are fractions of the pitch, measured from the team's own
 * goal (u across, v down), so the same table serves both sides.
 */
export const FORMATION = [
  { role: 'GK', num: 1, u: 0.04, v: 0.5 },
  { role: 'DF', num: 2, u: 0.26, v: 0.24 },
  { role: 'DF', num: 3, u: 0.26, v: 0.76 },
  { role: 'MF', num: 8, u: 0.52, v: 0.5 },
  { role: 'FW', num: 9, u: 0.72, v: 0.5 },
];

export const PALETTE = {
  backdrop: '#0d1a12',
  stand: '#12241a',
  standDark: '#0e1d15',
  grassA: '#2f9e44',
  grassB: '#2a8f3d',
  line: '#eef5ee',
  goalNet: '#dfe8df',
  ball: '#f8faf8',
  panel: '#101820',
  panelEdge: '#2b3a46',
  text: '#f2f5f2',
  muted: '#9fb3a4',
  gold: '#f2c94c',
  banner: '#d21f2b',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'garuda-strikers.best';
