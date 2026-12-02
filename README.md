[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/1437843430/lumen-moth/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/1437843430/lumen-moth/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

# Lumen Moth

An entry for the [make.fun best arcade game bounty](https://make.fun/bounty/best-arcade-game-20261201-2000).

You are a lumen moth in a dark night garden. Gather starspores, shoot the
thorn wisps that hunt your light, and never touch one. One rule, learned in
ten seconds; a hundred waves to master it.

## How to play

| Control | What it does |
| --- | --- |
| WASD / arrow keys | Fly the moth |
| Mouse | Aim |
| Hold click / Space | Fire light-pulses |
| P / Esc | Pause |
| M | Mute |
| R | Instant restart |
| Click / Space | Start, resume, play again |

## Scoring

- Starspore: **10**. A **risk spore** blooming close to a wisp: **30**.
- Wisp destroyed: **25**. Near miss (**graze**): **+5** and a little combo time.
- Kills and pickups within 4 seconds build the combo multiplier, up to **x5**.
- Clearing a wave pays **+50 × wave number** and bursts fresh spores.

## Wisps

| Wisp | Debut | Behaviour |
| --- | --- | --- |
| Thorn Wisp | Wave 1 | Slow, drifts at the moth. 1 hit. |
| Dart | Wave 2 | Fast; flashes, then lunges in a straight line. 1 hit. |
| Splitter | Wave 3 | Slow and big; on death it splits into 2 fast Splinters. 2 hits. |
| Bramble | Wave 4 | Armoured; sows fading thorn patches behind it. 3 hits. |

Later waves mix all four kinds and spawn them in ring, pincer, line and
spiral formations, a little faster every wave.

## Power-ups

Killed wisps sometimes drop one (15%): **Spread Bloom** (3-way shot, 12 s),
**Lantern Shield** (absorbs one hit), **Slow Dew** (wisps at half speed, 6 s).
Fly over a drop to take it.

## Losing

Three moth-lights. A touch costs one, with a brief flash of invulnerability.
The game-over screen names the cause — which wisp landed the final hit —
and shows the final score, the wave reached, and the best score.

## Running it

```sh
node serve.ts
# open http://localhost:8080
```

Static files only, no network requests, no library: vanilla canvas plus
synthesised WebAudio sounds. `?seed=N` fixes the garden; `?shot=start|play|
wave|end&seed=N` stages the four screenshot scenes.

## Screenshots

1. `1-start.jpg` — title over the night garden, moth circling.
2. `2-play.jpg` — wave 2 in full flow, combo building.
3. `3-wave.jpg` — wave 4 swarm, Spread Bloom active, combo x4+.
4. `4-end.jpg` — game over, final score and named cause of death.
