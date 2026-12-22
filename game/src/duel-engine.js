// duel-engine.js — deterministic sealed-bid duel engine: 30 orders, seat swap, log hash.
export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const SEAT_PRIORITY = 'Seat A wins equal bids';

export function hashSeedText(text) {
  let h = 2166136261;
  const s = String(text);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function seededRandom(seed) {
  let a = hashSeedText(seed) || 1;
  return function nextRandom() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateOrders(seed) {
  const rnd = seededRandom('orders:' + seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    const size = 1 + Math.floor(rnd() * 5);
    const ceiling = 8 + Math.floor(rnd() * 21);
    orders.push({ index: i + 1, size, ceiling, cost: size * COST_PER_UNIT });
  }
  return orders;
}

export function validateBid(bid, order, capacityLeft) {
  if (capacityLeft < order.size) return { valid: false, reason: 'not enough capacity' };
  if (bid === null || bid === undefined) return { valid: false, reason: 'pass' };
  if (!Number.isInteger(bid)) return { valid: false, reason: 'not an integer' };
  if (bid <= order.cost) return { valid: false, reason: 'not above cost ' + order.cost };
  if (bid > order.ceiling) return { valid: false, reason: 'above ceiling ' + order.ceiling };
  return { valid: true, reason: 'valid' };
}

export function explainOrder(row) {
  const a = row.seatA, b = row.seatB;
  if (!a.valid && !b.valid) return 'No valid bid — order goes to nobody.';
  if (a.valid && !b.valid) return a.botName + ' wins: only valid bid (' + b.botName + ': ' + b.reason + ').';
  if (!a.valid && b.valid) return b.botName + ' wins: only valid bid (' + a.botName + ': ' + a.reason + ').';
  if (a.bid < b.bid) return a.botName + ' wins with the lower bid ' + a.bid + ' vs ' + b.bid + '.';
  if (b.bid < a.bid) return b.botName + ' wins with the lower bid ' + b.bid + ' vs ' + a.bid + '.';
  return 'Equal bids ' + a.bid + ' — ' + SEAT_PRIORITY + ', so ' + a.botName + ' wins.';
}

export function runLeg(orders, botSeatA, botSeatB, seed, legNumber) {
  const seats = [
    { bot: botSeatA, capacity: START_CAPACITY, score: 0, wins: 0 },
    { bot: botSeatB, capacity: START_CAPACITY, score: 0, wins: 0 },
  ];
  const history = [];
  const rows = [];
  for (const order of orders) {
    const bids = seats.map((seat, seatIndex) => {
      const state = {
        seed: String(seed), leg: legNumber, seat: seatIndex === 0 ? 'A' : 'B',
        orderIndex: order.index, ordersLeft: ORDERS_PER_DUEL - order.index + 1,
        size: order.size, ceiling: order.ceiling, cost: order.cost,
        costPerUnit: COST_PER_UNIT, capacityLeft: seat.capacity,
        score: seat.score, history: history.slice(),
      };
      let bid = null;
      try { bid = seat.bot.bid(state); } catch { bid = null; }
      const check = validateBid(bid, order, seat.capacity);
      return { botId: seat.bot.id, botName: seat.bot.name, bid: bid ?? null, valid: check.valid, reason: check.reason };
    });
    let winnerSeat = -1;
    if (bids[0].valid && bids[1].valid) winnerSeat = bids[0].bid <= bids[1].bid ? 0 : 1;
    else if (bids[0].valid) winnerSeat = 0;
    else if (bids[1].valid) winnerSeat = 1;
    let profit = 0;
    if (winnerSeat >= 0) {
      profit = bids[winnerSeat].bid - order.cost;
      seats[winnerSeat].capacity -= order.size;
      seats[winnerSeat].score += profit;
      seats[winnerSeat].wins += 1;
    }
    const row = {
      leg: legNumber, index: order.index, size: order.size, ceiling: order.ceiling, cost: order.cost,
      seatA: bids[0], seatB: bids[1],
      winnerBotId: winnerSeat >= 0 ? seats[winnerSeat].bot.id : null,
      winnerName: winnerSeat >= 0 ? seats[winnerSeat].bot.name : 'nobody',
      profit,
      capacityAfter: [seats[0].capacity, seats[1].capacity],
      scoreAfter: [seats[0].score, seats[1].score],
    };
    row.why = explainOrder(row);
    rows.push(row);
    history.push({ index: order.index, size: order.size, ceiling: order.ceiling, winnerName: row.winnerName, winningBid: winnerSeat >= 0 ? bids[winnerSeat].bid : null });
  }
  return {
    leg: legNumber, seatAId: botSeatA.id, seatBId: botSeatB.id,
    seatAName: botSeatA.name, seatBName: botSeatB.name, rows,
    scoreA: seats[0].score, scoreB: seats[1].score,
    capacityA: seats[0].capacity, capacityB: seats[1].capacity,
    winsA: seats[0].wins, winsB: seats[1].wins,
  };
}

export function duelLogHash(log) {
  const canonical = JSON.stringify({
    seed: log.seed, botA: log.botAId, botB: log.botBId, orders: log.orders,
    legs: log.legs.map((l) => l.rows.map((r) => [r.seatA.bid, r.seatB.bid, r.winnerBotId, r.profit])),
    totals: log.totals,
  });
  let h1 = 0xdeadbeef ^ hashSeedText(canonical);
  let h2 = 0x41c6ce57 ^ canonical.length;
  for (let i = 0; i < canonical.length; i++) {
    const ch = canonical.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

export function runDuel(seed, botA, botB) {
  const orders = generateOrders(seed);
  const leg1 = runLeg(orders, botA, botB, seed, 1);
  const leg2 = runLeg(orders, botB, botA, seed, 2);
  const totalA = leg1.scoreA + leg2.scoreB;
  const totalB = leg1.scoreB + leg2.scoreA;
  const log = {
    format: 'botarena-duel-log/v1', seed: String(seed),
    botAId: botA.id, botAName: botA.name, botBId: botB.id, botBName: botB.name,
    seatPriority: SEAT_PRIORITY, orders, legs: [leg1, leg2],
    totals: { [botA.id]: totalA, [botB.id]: totalB },
    totalA, totalB,
    winnerId: totalA === totalB ? null : (totalA > totalB ? botA.id : botB.id),
    winnerName: totalA === totalB ? 'Draw' : (totalA > totalB ? botA.name : botB.name),
  };
  log.hash = duelLogHash(log);
  return log;
}

export function flattenDuelRows(log) {
  return log.legs.flatMap((leg) => leg.rows.map((row) => ({ ...row, legSeatAName: leg.seatAName, legSeatBName: leg.seatBName })));
}
