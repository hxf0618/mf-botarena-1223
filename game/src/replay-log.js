// Duel-log export / import / replay frames.
// A duel log is self-contained JSON: seed, bots, all 60 rounds (2 legs x 30
// orders) with both bids, capacities, scores and a plain-words explanation of
// every order, plus a short hash. Importing a log replays it exactly; the
// hash is recomputed on import so a tampered log is flagged, not trusted.
import { hashDuelLog, ORDERS_PER_DUEL } from './duel-engine.js';

/** Serialize a duel log for download / clipboard (pretty JSON). */
export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

/** Parse and validate an imported duel log. Throws with a readable reason. */
export function importDuelLogJson(text) {
  let log;
  try { log = JSON.parse(text); } catch (e) { throw new Error(`not JSON: ${e.message}`); }
  if (!log || log.kind !== 'botarena-duel/v1') throw new Error('not a botarena-duel/v1 log');
  if (!Array.isArray(log.legs) || log.legs.length !== 2) throw new Error('log must hold exactly 2 legs');
  for (const leg of log.legs) {
    if (!Array.isArray(leg.rounds) || leg.rounds.length !== ORDERS_PER_DUEL) {
      throw new Error(`leg ${leg.leg} must hold ${ORDERS_PER_DUEL} rounds`);
    }
  }
  const recomputed = hashDuelLog(log);
  return { log, hashOk: recomputed === log.hash, recomputed };
}

/**
 * Flatten a log into 60 replay frames. Frame i shows the state AFTER round i
 * (bids revealed, winner, capacities, running totals for both named bots),
 * so stepping forward/backward is a pure index change — a true replay.
 */
export function replayFrames(log) {
  const frames = [];
  let totalA = 0, totalB = 0;
  log.legs.forEach((leg, legIdx) => {
    let legA = 0, legB = 0;
    leg.rounds.forEach((r) => {
      const aIsSeat1 = leg.seat1Bot === log.botA;
      const aSide = aIsSeat1 ? r.seat1 : r.seat2;
      const bSide = aIsSeat1 ? r.seat2 : r.seat1;
      legA = aSide.scoreAfter; legB = bSide.scoreAfter;
      frames.push({
        step: frames.length,
        leg: legIdx + 1,
        round: r,
        aBid: aSide.bid, bBid: bSide.bid,
        aValid: aSide.valid, bValid: bSide.valid,
        aCapacity: aSide.capacityAfter, bCapacity: bSide.capacityAfter,
        aLegScore: legA, bLegScore: legB,
        aTotal: (legIdx === 0 ? 0 : log.legs[0].seat1Bot === log.botA ? log.legs[0].scoreSeat1 : log.legs[0].scoreSeat2) + legA,
        bTotal: (legIdx === 0 ? 0 : log.legs[0].seat1Bot === log.botB ? log.legs[0].scoreSeat1 : log.legs[0].scoreSeat2) + legB,
        winnerName: r.winner === null ? null : r.winner === log.botA ? log.botAName : log.botBName,
      });
    });
    totalA += legA; totalB += legB;
  });
  return frames;
}

/** One-line verdict for a finished duel, e.g. "Taktik beats Marge 87–74". */
export function duelVerdict(log) {
  if (log.result === 'draw') return `Draw ${log.totalA}–${log.totalB}`;
  const winner = log.result === 'A' ? log.botAName : log.botBName;
  const loser = log.result === 'A' ? log.botBName : log.botAName;
  return `${winner} beats ${loser} ${Math.max(log.totalA, log.totalB)}–${Math.min(log.totalA, log.totalB)}`;
}
