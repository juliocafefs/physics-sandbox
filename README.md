# physics-sandbox

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/juliocafefs/physics-sandbox/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/juliocafefs/physics-sandbox/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

**Sandbox Forge** — a 2D physics sandbox game for the desktop browser, built on a rigid-body engine written from scratch for this game (no physics library, no assets, no network: every part, sound and spark is generated in code).

Build anything from crates, planks, wheels, wedges and steel beams; join parts with pins, ropes, springs and glue; then wreck your creation with a wrecking ball, TNT chain reactions, balloons that lift it into the sky, or rockets you bolt on and fire with SPACE. Gravity runs from Moon to Jupiter and can be flipped upside down.

- **Engine:** boxes, circles and convex polygons with rotation, SAT collision, a sequential-impulse solver with warm starting, friction, restitution, breakable joints and sleeping bodies, so tall towers stand still until you knock them down.
- **17 tools:** Grab (drag and fling), Crate, Plank, Ball, Wheel, Wedge, Beam, TNT, Balloon, Rocket, Pin, Rope, Spring, Glue, Fuse, Freeze and Erase — each with a keyboard shortcut.
- **One-click scenes:** a tower with a wrecking crane, a rocket car on a ramp, a catapult, a welded bridge you can drive over (or demolish), and a pyramid with a balloon lift.
- **Scored challenges:** *Demolition* (knock all 5 gold stars off their perches), *Distance Run* (how far your car gets, measured in metres) and *Tower Height* (build 4 m high) — with in-world result banners and confetti.
- **Presentation:** procedural wood, steel, rubber and gold part art, dust, splinters, explosion fire and screen shake, plus WebAudio-synthesised clicks, thuds, pops and booms. No audio files.

## Run it

```sh
git clone https://github.com/juliocafefs/physics-sandbox.git
cd physics-sandbox
node serve.ts
# then open http://localhost:8080 in a desktop browser
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=91wfp2sq&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>
