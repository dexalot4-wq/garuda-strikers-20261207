# Garuda Strikers — 2D Soccer

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/dexalot4-wq/garuda-strikers-20261207/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/dexalot4-wq/garuda-strikers-20261207/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

A complete 2D soccer match built for the [make.fun bounty "Make the best soccer game"](https://make.fun/bounty/best-soccer-game-20261207-1600) ($100 pool, 50 paid places).

Garuda (red) vs Samudra (blue), 5-a-side on a striped pitch with two goals, a live scoreboard and a 90-minute clock compressed into 3 real minutes. The crowd watches from the stands and erupts — jumping, cheering — every time the net ripples. Half time comes at 45', the full-time whistle at 90', and the final screen lists every goal with its minute.

## Play

Open `game/index.html` in a desktop browser (or serve `game/` with any static server — `node serve.ts`), no network needed. All art is painted by the game's own canvas renderer and all sounds are synthesized with WebAudio. No assets are loaded.

- **Steer the man in gold** — the game auto-switches control to the teammate nearest the ball, or to the carrier when Garuda have it.
- **WASD / arrows** move · **X** passes to the most open teammate · **hold SPACE** to charge a shot, release to strike (harder charges loft the ball) · **click** shoots at the clicked spot · **SHIFT** sprints.
- **Stamina matters**: sprinting drains it, jogging restores it, and a tired player runs slower and shoots weaker — build the attack instead of chasing the ball.
- **The AI plays both sides**: teammates make supporting runs, defenders press in pairs, the keeper tracks the ball and rushes loose balls, and the carrier passes when pressed or shoots in range.
- **M** mute · **P** pause · **R** play again after full time · **Enter** kick off.

## Layout

- `game/index.html` — the page shell (canvas + status line).
- `game/src/config.js` — canvas size, pitch, match length, teams, formations, palette.
- `game/src/random.js` — seeded random (mulberry32) so matches and screenshots repeat.
- `game/src/state.js` — the match state: teams, ball, clock, score, goal log, kick-offs.
- `game/src/physics.js` — ball flight, dribbling, passing, shooting, tackling, goals, clock.
- `game/src/ai.js` — the football brain: carrier decisions, support runs, pressing, keeper.
- `game/src/input.js` — keyboard + mouse, charged shots, one-shot action flags.
- `game/src/audio.js` — synthesized WebAudio: kicks, passes, crowd cheers, whistles.
- `game/src/render.js` — stands and crowd, striped pitch, goals, players, scoreboard, banners.
- `game/src/shots.js` — the four screenshot scenes, staged by playing the real match.
- `game/src/main.js` — the loop: title, play, pause, half-time and full-time screens, `?shot=` staging.
- `main.ts` — the entry program: copies `game/` + `screenshots/` to `/output` and writes `dossier.json`.
- `shots.json` — the four screenshot scenes and their URLs.

## License

MIT — see [LICENSE](LICENSE).
