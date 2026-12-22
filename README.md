# botarena-duel-arena

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/madinzgod/botarena-duel-arena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/madinzgod/botarena-duel-arena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

BotArena is a complete, offline browser app where autonomous bot strategies duel over sealed-bid delivery orders: watch a live duel order by order, replay a finished duel from its seed move by move, check the round-robin leaderboard, and compare two bot versions against the same opponents on identical seeds.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

No build step and no network requests: `game/` is plain static files (HTML + ES modules). Serve `game/` with any static HTTP server, or use the bundled `serve.ts` (Node 22, standard library only).

## The duel rules

- A duel has exactly 30 delivery orders. Each order needs 1 to 5 capacity units and has a price ceiling of 8 to 28 points.
- Each bot starts each leg with 24 capacity units. Cost is 3 points per capacity unit.
- On every order both bots see the order size, the price ceiling and their own remaining capacity, then submit one hidden integer bid or pass.
- A bid is valid only if it is above the bot's cost, not above the ceiling, and the bot has enough capacity left. An order with no valid bid goes to nobody.
- The lowest valid bid wins; on equal bids Seat A has fixed priority (shown in the app).
- The winner spends the capacity and earns its bid minus its cost.
- The same order sequence is played twice with the seats swapped. The higher total score wins the duel; equal totals are a draw.
- Determinism: the same seed and the same two bots always produce exactly the same duel log. The seed and a short hash of the duel log are shown on the Arena and Replay screens.

## Screens

1. **Arena / live duel** — choose bot A, bot B and a seed; play, pause, step forward and back order by order with both bids, the winner, capacity left and running score visible.
2. **Replay** — reopen any finished duel from its seed (or an imported log) and step through every order, with why each order was won or lost.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat orders, 12 seeds), with wins, draws, losses, league points (3 per win, 1 per draw) and average score, plus a head-to-head matrix.
4. **Version comparison** — run bot version X and version Y against the same three opponents on the same seeds, see the score difference and the orders where the result changed.
5. **Developer page** — the bot interface, add-your-own-bot form, and JSON export/import of a full duel log.

## Built-in bots

- **Sprint** — bids low to win volume (cost + 1).
- **Marge v1** — bids for margin (cost + 1.6 per unit), passes on thin ceilings.
- **Taktik v1 / v2** — adapts margin to remaining capacity, orders left and ceiling headroom; v2 also protects late capacity.
- **Zufall-fix** — seeded pseudo-random bids; same seed, same bids.

All bots are deterministic and ship with the app (`game/src/bots.js`).

## The bot interface

A bot is a JavaScript object with one function:

```js
// bid(state) -> integer bid, or null to pass
// state = { seed, leg, seat, orderIndex, ordersLeft,
//           size, ceiling, cost, costPerUnit,
//           capacityLeft, score, history }
```

A bid counts only if `cost < bid <= ceiling` and `capacityLeft >= size`. The lowest valid bid wins; Seat A wins equal bids. Profit is `bid - cost`.

## Add a bot

Use the Developer page form (name, margin per unit, pass threshold) to duel a custom bot immediately, or add a factory like `makeSprintBot()` in `game/src/bots.js` returning `{ id, name, version, color, blurb, bid(state) }` and include it in `builtinBots()`.

## Layout

- `game/index.html` — page shell and styles
- `game/src/duel-engine.js` — deterministic engine: orders, bid validation, seat-swap duel, log hash
- `game/src/bots.js` — built-in bots and the bot interface
- `game/src/leaderboard-compare.js` — round-robin leaderboard, version comparison, JSON export/import
- `game/src/arena-ui.js` — the five screens
- `main.ts` — entry program: copies `game/` and `screenshots/` to `/output`, writes `dossier.json`
- `screenshots/` — real captures of the running app

## License

MIT — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
