// BotArena duel engine — pure, deterministic, no DOM.
// A duel is 30 sealed-bid delivery orders played twice with seats swapped.
// Rules (brief): order size 1..5, price ceiling 8..28, each bot starts each leg
// with 24 capacity, cost is 3 points per capacity unit, a valid bid is an
// integer above cost and at or below the ceiling from a bot with enough
// capacity, the lowest valid bid wins, ties go to the fixed seat priority
// (Seat 1), the winner spends the capacity and earns bid - cost. Higher total
// over both legs wins the duel; equal totals draw. No valid bid: nobody wins.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const TIE_PRIORITY = 'Seat 1 wins ties (bots swap seats for leg 2, so each holds Seat 1 once)';

/** Hash a seed string/number to a uint32 (FNV-1a). */
export function seedToInt(seed) {
  const s = String(seed);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
/** Deterministic PRNG (mulberry32) — same seed, same stream, everywhere. */
export function seededRng(seed) {
  let a = seedToInt(seed);
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** The 30 orders for a seed: identical for both legs, every replay, every machine. */
export function createOrders(seed) {
  const rng = seededRng(`orders:${seed}`);
  return Array.from({ length: ORDERS_PER_DUEL }, (_, i) => ({
    index: i,
    size: 1 + Math.floor(rng() * 5),          // 1..5 capacity units
    ceiling: 8 + Math.floor(rng() * 21),      // 8..28 points
  }));
}
export function orderCost(order) { return order.size * COST_PER_UNIT; }

/** Why a bid counts or not — the same wording the replay screen shows. */
export function validateBid(bid, order, capacity) {
  const cost = orderCost(order);
  if (bid === null || bid === undefined) return { valid: false, reason: 'passed' };
  if (!Number.isInteger(bid)) return { valid: false, reason: `bid ${bid} is not an integer` };
  if (capacity < order.size) return { valid: false, reason: `needs ${order.size} capacity, only ${capacity} left` };
  if (bid <= cost) return { valid: false, reason: `bid ${bid} is not above cost ${cost}` };
  if (bid > order.ceiling) return { valid: false, reason: `bid ${bid} is above the ceiling ${order.ceiling}` };
  return { valid: true, reason: `valid bid ${bid} (cost ${cost}, ceiling ${order.ceiling})` };
}

/**
 * The visible state a bot receives. A bot is a function (state) => bid | null.
 * It sees the order, its own capacity/score and the public history — never the
 * opponent's hidden bid for the current order. state.rng is seeded per bot,
 * per leg, so a bot that uses it stays deterministic.
 */
export function visibleState({ order, leg, seat, me, opp, history, rng }) {
  return {
    orderIndex: order.index,
    ordersLeft: ORDERS_PER_DUEL - order.index,
    size: order.size,
    ceiling: order.ceiling,
    cost: orderCost(order),
    leg, seat,
    myCapacity: me.capacity, oppCapacity: opp.capacity,
    myScore: me.score, oppScore: opp.score,
    history: history.map((r) => ({ ...r })),
    rng,
  };
}

function playLeg(seed, orders, seat1Bot, seat2Bot, leg) {
  const sides = [
    { bot: seat1Bot, seat: 1, capacity: START_CAPACITY, score: 0 },
    { bot: seat2Bot, seat: 2, capacity: START_CAPACITY, score: 0 },
  ];
  const rngs = sides.map((s) => seededRng(`bot:${seed}:leg${leg}:${s.bot.id}`));
  const rounds = [];
  for (const order of orders) {
    const bids = sides.map((s, i) => {
      const state = visibleState({
        order, leg, seat: s.seat, me: s, opp: sides[1 - i],
        history: rounds, rng: rngs[i],
      });
      let bid;
      try { bid = s.bot.bid(state); } catch (e) { bid = null; }
      return bid === undefined ? null : bid;
    });
    const checks = sides.map((s, i) => validateBid(bids[i], order, s.capacity));
    let winner = -1; // index into sides, -1 = nobody
    if (checks[0].valid && checks[1].valid) winner = bids[0] <= bids[1] ? 0 : 1; // tie -> Seat 1
    else if (checks[0].valid) winner = 0;
    else if (checks[1].valid) winner = 1;
    let explanation;
    if (winner === -1) {
      explanation = `No valid bid — ${sides[0].bot.name} ${checks[0].reason}; ${sides[1].bot.name} ${checks[1].reason}. Order goes to nobody.`;
    } else {
      const w = sides[winner], l = sides[1 - winner];
      const profit = bids[winner] - orderCost(order);
      w.capacity -= order.size; w.score += profit;
      if (!checks[1 - winner].valid) {
        explanation = `${w.bot.name} wins unopposed at ${bids[winner]} (${l.bot.name} ${checks[1 - winner].reason}); profit ${bids[winner]} - cost ${orderCost(order)} = ${profit}.`;
      } else if (bids[0] === bids[1]) {
        explanation = `Equal bids at ${bids[0]} — ${TIE_PRIORITY.split(' (')[0]}, so ${w.bot.name} takes it; profit ${profit}.`;
      } else {
        explanation = `${w.bot.name}'s ${bids[winner]} undercuts ${l.bot.name}'s ${bids[1 - winner]}; profit ${bids[winner]} - cost ${orderCost(order)} = ${profit}.`;
      }
    }
    rounds.push({
      leg, index: order.index, size: order.size, ceiling: order.ceiling, cost: orderCost(order),
      seat1: { bot: sides[0].bot.id, bid: bids[0], valid: checks[0].valid, why: checks[0].reason, capacityAfter: sides[0].capacity, scoreAfter: sides[0].score },
      seat2: { bot: sides[1].bot.id, bid: bids[1], valid: checks[1].valid, why: checks[1].reason, capacityAfter: sides[1].capacity, scoreAfter: sides[1].score },
      winner: winner === -1 ? null : sides[winner].bot.id,
      winnerSeat: winner === -1 ? null : winner + 1,
      profit: winner === -1 ? 0 : bids[winner] - orderCost(order),
      explanation,
    });
  }
  return {
    leg,
    seat1Bot: seat1Bot.id, seat2Bot: seat2Bot.id,
    scoreSeat1: sides[0].score, scoreSeat2: sides[1].score,
    capacityLeftSeat1: sides[0].capacity, capacityLeftSeat2: sides[1].capacity,
    rounds,
  };
}

/**
 * Run a full duel: botA vs botB on a seed. Leg 1 seats A first, leg 2 swaps.
 * Returns the complete duel log — the replay, export and hash all read this.
 */
export function runDuel(seed, botA, botB) {
  const orders = createOrders(seed);
  const leg1 = playLeg(seed, orders, botA, botB, 1);
  const leg2 = playLeg(seed, orders, botB, botA, 2);
  const totalA = leg1.scoreSeat1 + leg2.scoreSeat2;
  const totalB = leg1.scoreSeat2 + leg2.scoreSeat1;
  const log = {
    kind: 'botarena-duel/v1',
    seed: String(seed),
    botA: botA.id, botB: botB.id,
    botAName: botA.name, botBName: botB.name,
    tiePriority: TIE_PRIORITY,
    orders,
    legs: [leg1, leg2],
    totalA, totalB,
    result: totalA > totalB ? 'A' : totalB > totalA ? 'B' : 'draw',
  };
  log.hash = hashDuelLog(log);
  return log;
}

/** Short stable hash of a duel log (two FNV-1a passes, 12 hex chars shown). */
export function hashDuelLog(log) {
  const { hash, ...rest } = log;
  const text = JSON.stringify(rest);
  const fnv = (init) => {
    let h = init;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(16).padStart(8, '0');
  };
  return (fnv(0x811c9dc5) + fnv(0x01000193)).slice(0, 12);
}
