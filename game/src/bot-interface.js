// The BotArena bot interface — what a developer writes to enter a bot.
//
// A bot is a plain JavaScript object: { id, name, blurb, bid(state) }.
// bid(state) returns one hidden integer bid, or null to pass. It must be
// deterministic: same state (and same state.rng stream) -> same bid.
//
// state = {
//   orderIndex, ordersLeft,        // 0..29, and how many orders remain incl. this one
//   size, ceiling, cost,           // this order: capacity needed, price ceiling, your cost (3 x size)
//   leg, seat,                     // 1|2 — seats swap between legs; Seat 1 wins ties
//   myCapacity, oppCapacity,       // capacity left (starts at 24 each leg)
//   myScore, oppScore,             // points banked this leg
//   history,                       // every finished round this leg, both bids revealed
//   rng,                           // seeded () => [0,1); use this, never Math.random
// }
//
// A bid counts only if cost < bid <= ceiling and myCapacity >= size.
// Lowest valid bid wins and earns bid - cost; the loser spends nothing.

/** Wrap a bid function into a bot the arena can run. */
export function defineBot({ id, name, blurb = '', version = 'v1', bid }) {
  if (!id || !name || typeof bid !== 'function') {
    throw new Error('defineBot needs { id, name, bid(state) }');
  }
  return { id, name, blurb, version, bid };
}

/** The exact snippet shown on the Developer page (kept honest: it runs). */
export const SAMPLE_BOT_CODE = `import { defineBot } from './bot-interface.js';

export const myBot = defineBot({
  id: 'my-bot', name: 'MyBot', version: 'v1',
  blurb: 'Bids cost + 4, hungrier when capacity is idle.',
  bid(state) {
    if (state.myCapacity < state.size) return null; // cannot carry it
    const margin = state.ordersLeft < 8 ? 2 : 4;    // late: win volume
    const bid = state.cost + margin;
    return bid <= state.ceiling ? bid : null;        // pass if unprofitable
  },
});`;

/** Evaluate a developer-pasted bot module body in a tiny sandbox of names. */
export function loadBotFromCode(code) {
  const factory = new Function('defineBot', `'use strict';\n${code}\n;return myBot;`);
  const bot = factory(defineBot);
  if (!bot || typeof bot.bid !== 'function') throw new Error('code must define const myBot = defineBot({...})');
  return bot;
}
