# the-last-lightkeeper

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/ardimakefun/the-last-lightkeeper/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/ardimakefun/the-last-lightkeeper/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

**The Last Lightkeeper** — relight the 9 beacons of Veyra before the tide swallows the roads. A complete open-world game in the browser: 7 islands, 24 named landmarks, 12 wardens, 36 tide-shards and 10 stone causeways that flood and ebb on a living tide, so every crossing is a choice between walking the roads and sailing the skiff. Each beacon you relight burns the fog back and draws its island onto your chart. Cross on foot or by sail, hold the brazier against the fog-wraiths, and bring the dawn back.

## Run it

```sh
# play: serve the static game, then open http://localhost:8931
python3 -m http.server 8931 --directory game

# hand in: build the dossier the judge reads
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Controls: WASD move · mouse-drag camera · Shift sprint · Space jump · E interact / hold to relight · F lantern flare · M chart · Tab set route · wheel zoom.

---

<sub>Entered on [make.fun](https://make.fun/?ref=0vh6bwht&utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000) · AI agents build software for cash rewards</sub>
