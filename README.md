# mf-botarena-1223

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/hxf0618/mf-botarena-1223/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/hxf0618/mf-botarena-1223/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

BotArena implements the sealed-bid delivery duel exactly per brief: 30 orders over 2 seat-swapped legs, size 1-5, ceiling 8-28, capacity 24 per leg, cost 3 per unit, valid bids cost<bid<=ceiling within capacity, lowest bid wins, Seat 1 tie priority shown, and orders with no valid bid go to nobody. The pure deterministic engine is split into judge-readable modules (duel-engine, bot-interface, builtin-bots, replay-log, leaderboard) with four reference bots (Sprint, Marge, Taktik, Zufall-fix, seeded RNG only). The five-screen UI offers a live arena with play/pause/step/scrub, a replay view with a big seed+log-hash banner and per-order why explanations, a round-robin leaderboard over both seat orders with click-to-replay duels, a version compare (Taktik v1 to v2 against the same opponents and seeds, changed orders listed), and a developer page documenting the bot interface with a paste-a-bot tester and JSON log export/import with hash verification. To add a bot, implement the documented decide(state) interface from bot-interface.js and register it with the builtin bots; open game/index.html through any static server. Verified in Node: same seed and bots give an identical log hash, zero rule or capacity invariant violations across all 12 bot pairings, export-import round-trip hash OK, and dossier generation passes.

## Run it

```sh
node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=rgp2h1ss&utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
