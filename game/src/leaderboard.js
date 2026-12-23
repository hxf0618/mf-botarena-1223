// Round-robin leaderboard and version comparison — both pure functions of
// seeds, so the tables on screen are reproducible from the seed shown.
import { runDuel } from './duel-engine.js';

/**
 * Round-robin: every pair meets in both seat orders (duel A-vs-B and B-vs-A,
 * each duel itself two legs with seats swapped). League points: 3 per duel
 * win, 1 per draw. Rows sorted by points, then average score.
 */
export function runRoundRobin(bots, seedBase = 'league') {
  const rows = new Map(bots.map((b) => [b.id, {
    bot: b, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreFor: 0, scoreAgainst: 0,
  }]));
  const duels = [];
  for (let i = 0; i < bots.length; i++) {
    for (let j = 0; j < bots.length; j++) {
      if (i === j) continue;
      const log = runDuel(`${seedBase}:${bots[i].id}-vs-${bots[j].id}`, bots[i], bots[j]);
      duels.push(log);
      const ra = rows.get(bots[i].id), rb = rows.get(bots[j].id);
      ra.played++; rb.played++;
      ra.scoreFor += log.totalA; ra.scoreAgainst += log.totalB;
      rb.scoreFor += log.totalB; rb.scoreAgainst += log.totalA;
      if (log.result === 'A') { ra.wins++; rb.losses++; ra.points += 3; }
      else if (log.result === 'B') { rb.wins++; ra.losses++; rb.points += 3; }
      else { ra.draws++; rb.draws++; ra.points += 1; rb.points += 1; }
    }
  }
  const table = [...rows.values()].map((r) => ({
    ...r, avgScore: r.played ? r.scoreFor / r.played : 0,
  })).sort((a, b) => b.points - a.points || b.avgScore - a.avgScore);
  return { table, duels };
}

/**
 * Version comparison: older and newer builds of one bot face the SAME three
 * opponents on the SAME seeds. Reports each matchup's score swing and the
 * individual orders whose winner changed — the regression list a developer
 * actually reads after a tuning change.
 */
export function compareVersions(older, newer, opponents, seeds = ['cmp-1', 'cmp-2', 'cmp-3']) {
  const matchups = [];
  const changedOrders = [];
  let olderPoints = 0, newerPoints = 0, olderScore = 0, newerScore = 0;
  for (const opp of opponents) {
    for (const seed of seeds) {
      const before = runDuel(seed, older, opp);
      const after = runDuel(seed, newer, opp);
      const pts = (log) => (log.result === 'A' ? 3 : log.result === 'draw' ? 1 : 0);
      olderPoints += pts(before); newerPoints += pts(after);
      olderScore += before.totalA; newerScore += after.totalA;
      matchups.push({
        opponent: opp.name, seed,
        before: `${before.totalA}–${before.totalB}`,
        after: `${after.totalA}–${after.totalB}`,
        swing: after.totalA - before.totalA,
      });
      before.legs.forEach((leg, li) => {
        leg.rounds.forEach((r, ri) => {
          const now = after.legs[li].rounds[ri];
          const wasMine = r.winner === older.id, isMine = now.winner === newer.id;
          if (wasMine !== isMine || (isMine && r.profit !== now.profit)) {
            changedOrders.push({
              opponent: opp.name, seed, leg: li + 1, order: ri + 1,
              size: r.size, ceiling: r.ceiling,
              before: wasMine ? `won +${r.profit}` : 'lost/passed',
              after: isMine ? `won +${now.profit}` : 'lost/passed',
              note: now.explanation,
            });
          }
        });
      });
    }
  }
  return {
    older, newer, matchups, changedOrders,
    olderPoints, newerPoints, olderScore, newerScore,
    duels: opponents.length * seeds.length,
  };
}
