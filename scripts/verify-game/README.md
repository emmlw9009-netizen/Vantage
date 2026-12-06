# verify-game

Each game-mode task puts its checks in its own module here, so parallel tasks never edit the same block of
`scripts/verify.cjs`. Every `*.cjs` file is loaded in name order.

```js
// scripts/verify-game/<task>.cjs
module.exports = {
  routes: ["/leagues"],            // optional: added to ROUTES (screenshots, overflow, links)
  async run(ctx) {                 // called after the core flows, before "every page x theme x device"
    await ctx.section("T5: league table", async () => { /* … */ });
  },
};
```

`ctx` = `{ section, check, browser, BASE, storage, consent, state, stateWhen, waitFor, watch, loadTs, devices, SHOTS }`.
`storage` is the storage state at the end of the core flows (onboarded, consented, Premium in test mode, a few trades).

`ctx.loadTs("src/lib/game/rules.ts")` transpiles a TypeScript module and runs it in a vm. `@/…` and relative imports
resolve recursively through the same loader with a module cache; `import type` is erased; `@/store/sync` is stubbed.
Use it for pure modules only (no React, no browser APIs).

## Test hook (T2)

A page loaded with `window.__VANTAGE_TEST__ = true` (set it with `context.addInitScript`; users never have it) exposes:

- `window.__vantageTest.game.finishSession(result)`, `.loseHeart(exerciseId)`, `.openCache(nodeId)`,
  `.reconcile(now?)`, `.setDailyGoal(goal)`: the store's game actions, each under the cross-tab write lock. Promises.
- `window.__vantageTest.game.seed(partialGameState)`: replaces game fields (validated; `xp` re-derived from `xpLog`).
- `window.__vantageTest.game.snapshot(now?)`: the `GameSnapshot` the UI reads (`useGame()`), at any time.
- `window.__vantageTest.modules.gameRules`, `.grade`, `.leagueTable`, `.closeWeek`: the pure modules in the page.
