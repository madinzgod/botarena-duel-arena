// leaderboard-compare.js — round-robin leaderboard and version comparison on identical seeds.
import { runDuel } from './duel-engine.js';

export function runRoundRobinLeaderboard(bots, seeds) {
  const table = new Map(bots.map((b) => [b.id, {
    bot: b, played: 0, wins: 0, draws: 0, losses: 0, leaguePoints: 0, scoreSum: 0,
  }]));
  const matrix = {};
  for (const a of bots) {
    matrix[a.id] = {};
    for (const b of bots) matrix[a.id][b.id] = a.id === b.id ? '—' : '';
  }
  for (let i = 0; i < bots.length; i++) {
    for (let j = 0; j < bots.length; j++) {
      if (i === j) continue;
      const a = bots[i], b = bots[j];
      let aWins = 0, draws = 0, bWins = 0;
      for (const seed of seeds) {
        const log = runDuel(seed, a, b);
        const ra = table.get(a.id), rb = table.get(b.id);
        ra.played++; rb.played++;
        ra.scoreSum += log.totalA; rb.scoreSum += log.totalB;
        if (log.winnerId === a.id) { ra.wins++; rb.losses++; ra.leaguePoints += 3; aWins++; }
        else if (log.winnerId === b.id) { rb.wins++; ra.losses++; rb.leaguePoints += 3; bWins++; }
        else { ra.draws++; rb.draws++; ra.leaguePoints += 1; rb.leaguePoints += 1; draws++; }
      }
      matrix[a.id][b.id] = aWins + 'W ' + draws + 'D ' + bWins + 'L';
    }
  }
  const rows = [...table.values()].map((r) => ({ ...r, averageScore: r.played ? r.scoreSum / r.played : 0 }));
  rows.sort((x, y) => y.leaguePoints - x.leaguePoints || y.averageScore - x.averageScore || x.bot.name.localeCompare(y.bot.name));
  return { rows, matrix, seeds: seeds.slice(), duelsPlayed: bots.length * (bots.length - 1) * seeds.length };
}

export function compareBotVersions(versionX, versionY, opponents, seeds) {
  const perOpponent = [];
  const changedOrders = [];
  let totalX = 0, totalY = 0, winsX = 0, winsY = 0, drawsX = 0, drawsY = 0;
  for (const opponent of opponents) {
    let scoreX = 0, scoreY = 0, oppScoreVsX = 0, oppScoreVsY = 0;
    for (const seed of seeds) {
      const logX = runDuel(seed, versionX, opponent);
      const logY = runDuel(seed, versionY, opponent);
      scoreX += logX.totalA; scoreY += logY.totalA;
      oppScoreVsX += logX.totalB; oppScoreVsY += logY.totalB;
      if (logX.winnerId === versionX.id) winsX++; else if (!logX.winnerId) drawsX++;
      if (logY.winnerId === versionY.id) winsY++; else if (!logY.winnerId) drawsY++;
      for (let leg = 0; leg < 2; leg++) {
        for (let k = 0; k < 30; k++) {
          const rx = logX.legs[leg].rows[k], ry = logY.legs[leg].rows[k];
          const bidX = leg === 0 ? rx.seatA.bid : rx.seatB.bid;
          const bidY = leg === 0 ? ry.seatA.bid : ry.seatB.bid;
          if (rx.winnerName !== ry.winnerName || rx.profit !== ry.profit) {
            changedOrders.push({
              opponent: opponent.name, seed: String(seed), leg: leg + 1, order: rx.index,
              size: rx.size, ceiling: rx.ceiling,
              bidX, bidY, winnerX: rx.winnerName, winnerY: ry.winnerName,
              profitX: rx.profit, profitY: ry.profit,
            });
          }
        }
      }
    }
    totalX += scoreX; totalY += scoreY;
    perOpponent.push({ opponent, scoreX, scoreY, oppScoreVsX, oppScoreVsY, diff: scoreY - scoreX });
  }
  return {
    versionX, versionY, opponents, seeds: seeds.slice(), perOpponent, changedOrders,
    totalX, totalY, diff: totalY - totalX, winsX, winsY, drawsX, drawsY,
  };
}

export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

export function importDuelLogJson(text) {
  const log = JSON.parse(text);
  if (!log || log.format !== 'botarena-duel-log/v1') throw new Error('Not a botarena-duel-log/v1 file.');
  if (!Array.isArray(log.orders) || log.orders.length !== 30) throw new Error('Duel log must hold exactly 30 orders.');
  if (!Array.isArray(log.legs) || log.legs.length !== 2) throw new Error('Duel log must hold 2 legs (seats swapped).');
  return log;
}
