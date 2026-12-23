// Built-in reference bots. All deterministic; Zufall-fix draws only from the
// seeded state.rng, so its "random" bids replay exactly.
import { defineBot } from './bot-interface.js';

const clampBid = (state, bid) => {
  if (state.myCapacity < state.size) return null;
  if (bid <= state.cost) bid = state.cost + 1;
  return bid <= state.ceiling ? bid : null;
};

/** Sprint — bids barely above cost, wins volume, burns capacity early. */
export const sprint = defineBot({
  id: 'sprint', name: 'Sprint', version: 'v2',
  blurb: 'Bids just above cost to win volume; fades when its trucks are full.',
  bid(state) {
    const margin = 1 + Math.floor(Math.max(0, state.ceiling - state.cost) / 6);
    return clampBid(state, state.cost + margin);
  },
});

/** Marge — holds out for margin; only discounts when capacity would idle. */
export const marge = defineBot({
  id: 'marge', name: 'Marge', version: 'v2',
  blurb: 'Asks ~64% of the ceiling; discounts late so capacity never idles.',
  bid(state) {
    const idleRisk = state.myCapacity / Math.max(1, state.ordersLeft);
    const share = idleRisk > 1.6 ? 0.46 : idleRisk > 1.0 ? 0.55 : 0.64;
    return clampBid(state, Math.round(state.ceiling * share));
  },
});

/** Taktik — adapts to capacity, orders left, score gap and rival habits. */
function taktikBid(state, tune) {
  if (state.myCapacity < state.size) return null;
  const room = state.ceiling - state.cost;
  if (room <= 0) return null;
  // How badly do I need this order? Idle capacity at the end is worthless.
  const pressure = state.myCapacity / Math.max(1, state.ordersLeft); // >1: must win often
  const behind = state.oppScore - state.myScore;
  // Learn the rival's typical margin from revealed history.
  const rivalMargins = state.history
    .map((r) => (r.seat1.bot === 'taktik' || r.seat1.bot.startsWith('taktik') ? r.seat2 : r.seat1))
    .filter((s) => s.valid)
    .map((s, i) => s.bid - state.history[i].cost);
  const rivalTypical = rivalMargins.length
    ? rivalMargins.reduce((a, b) => a + b, 0) / rivalMargins.length
    : tune.baseMargin + 2;
  let margin = Math.min(rivalTypical - 1, tune.baseMargin + room * tune.roomShare);
  margin -= Math.max(0, pressure - 0.8) * tune.pressureCut;   // hungry: cut
  margin -= behind > 12 ? 2 : behind < -12 ? -1 : 0;          // chase / protect
  if (state.ordersLeft <= 3 && state.myCapacity >= state.size) margin = Math.min(margin, 1);
  // Save capacity for fat orders: skip thin ones early while trucks are scarce.
  if (state.ordersLeft > 18 && state.myCapacity < 10 && room < 4) return null;
  return clampBid(state, state.cost + Math.max(1, Math.round(margin)));
}
export const taktik = defineBot({
  id: 'taktik', name: 'Taktik', version: 'v2',
  blurb: 'Adapts to capacity, orders left, score gap and your revealed margins.',
  bid: (state) => taktikBid(state, { baseMargin: 3, roomShare: 0.28, pressureCut: 3 }),
});
/** Taktik v1 — the older tuning, kept for version comparison. */
export const taktikV1 = defineBot({
  id: 'taktik-v1', name: 'Taktik', version: 'v1',
  blurb: 'Older tuning: greedier margins, slower to cut when capacity idles.',
  bid: (state) => taktikBid(state, { baseMargin: 5, roomShare: 0.42, pressureCut: 1.2 }),
});

/** Zufall-fix — seeded pseudo-random margins; replays bit-for-bit. */
export const zufallFix = defineBot({
  id: 'zufall-fix', name: 'Zufall-fix', version: 'v1',
  blurb: 'Seeded pseudo-random margin each order — chaotic, yet replayable.',
  bid(state) {
    if (state.myCapacity < state.size) return null;
    const room = state.ceiling - state.cost;
    if (room <= 0) return null;
    if (state.rng() < 0.12) return null; // occasional pass
    const margin = 1 + Math.floor(state.rng() * Math.max(1, room));
    return clampBid(state, state.cost + margin);
  },
});

/** Every bot the arena ships, in roster order. */
export const BUILTIN_BOTS = [sprint, marge, taktik, zufallFix];
/** Version pairs offered on the Compare screen. */
export const VERSION_PAIRS = [
  { label: 'Taktik v1 → v2', older: taktikV1, newer: taktik },
  { label: 'Sprint (same) sanity check', older: sprint, newer: sprint },
];
export function botById(id) {
  return [...BUILTIN_BOTS, taktikV1].find((b) => b.id === id) || BUILTIN_BOTS[0];
}
