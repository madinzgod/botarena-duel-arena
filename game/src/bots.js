// bots.js — built-in deterministic bots: Sprint, Marge, Taktik v1/v2, Zufall-fix. Bot interface: bid(state) -> integer bid or null to pass.
import { seededRandom } from './duel-engine.js';

function clampBid(state, wanted) {
  if (state.capacityLeft < state.size) return null;
  const bid = Math.round(wanted);
  if (bid <= state.cost || bid > state.ceiling) return null;
  return bid;
}

export function makeSprintBot() {
  return {
    id: 'sprint', name: 'Sprint', version: 'v1', color: '#ff7a59',
    blurb: 'Bids low to win volume: cost + 1, ceiling permitting.',
    bid(state) { return clampBid(state, state.cost + 1); },
  };
}

export function makeMargeBot(marginPerUnit = 1.6, version = 'v1') {
  return {
    id: 'marge-' + version, name: 'Marge ' + version, version, color: '#ffd166',
    blurb: 'Bids for margin: cost + ' + marginPerUnit + ' per unit, passes on thin ceilings.',
    bid(state) {
      const wanted = state.cost + Math.max(2, Math.round(state.size * marginPerUnit));
      if (wanted > state.ceiling) return null;
      return clampBid(state, wanted);
    },
  };
}

export function makeTaktikBot(version = 'v1') {
  const v2 = version === 'v2';
  return {
    id: 'taktik-' + version, name: 'Taktik ' + version, version, color: '#4cc9f0',
    blurb: v2
      ? 'Adapts margin to capacity pressure, orders left and ceiling headroom; protects late capacity.'
      : 'Adapts margin to remaining capacity and orders left.',
    bid(state) {
      if (state.capacityLeft < state.size) return null;
      const headroom = state.ceiling - state.cost;
      if (headroom < 1) return null;
      const capacityShare = state.capacityLeft / 24;
      const timeShare = state.ordersLeft / 30;
      let margin;
      if (v2) {
        // v2 learned from v1's losses: skip orders whose ceiling barely
        // covers cost (they burn capacity for pennies), price the margin
        // off the ceiling headroom, and spend leftover capacity late.
        if (headroom / state.size < 1.5 && state.ordersLeft > 5) return null;
        const late = state.ordersLeft <= 5;
        margin = Math.max(state.size * (late ? 1.0 : 1.5), headroom * (late ? 0.35 : 0.55));
        if (capacityShare > timeShare + 0.25 && !late) margin += 1;
      } else {
        margin = 1 + capacityShare * 4 + (state.ordersLeft > 15 ? 1 : 0);
      }
      return clampBid(state, state.cost + Math.max(1, Math.min(headroom, Math.round(margin))));
    },
  };
}

export function makeZufallFixBot() {
  return {
    id: 'zufall-fix', name: 'Zufall-fix', version: 'v1', color: '#b8f135',
    blurb: 'Seeded pseudo-random bid between cost+1 and the ceiling — same seed, same bids.',
    bid(state) {
      const rnd = seededRandom(state.seed + ':' + state.leg + ':' + state.seat + ':' + state.orderIndex);
      const headroom = state.ceiling - state.cost;
      if (headroom < 1 || rnd() < 0.12) return null;
      return clampBid(state, state.cost + 1 + Math.floor(rnd() * headroom));
    },
  };
}

export function makeCustomBot(name, marginPerUnit, passBelowHeadroom) {
  const clean = String(name || 'Custom').trim().slice(0, 24) || 'Custom';
  return {
    id: 'custom-' + clean.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    name: clean, version: 'custom', color: '#f72585',
    blurb: 'Custom bot: cost + ' + marginPerUnit + '/unit, passes when headroom < ' + passBelowHeadroom + '.',
    bid(state) {
      if (state.ceiling - state.cost < passBelowHeadroom) return null;
      return clampBid(state, state.cost + Math.max(1, Math.round(state.size * marginPerUnit)));
    },
  };
}

export const BOT_INTERFACE_DOC = [
  '// A bot is a JavaScript object with one function:',
  '//   bid(state) -> integer bid, or null to pass',
  '// state = { seed, leg, seat, orderIndex, ordersLeft,',
  '//           size, ceiling, cost, costPerUnit,',
  '//           capacityLeft, score, history }',
  '// A bid counts only if cost < bid <= ceiling',
  '// and capacityLeft >= size. Lowest valid bid wins;',
  '// Seat A wins equal bids. Profit = bid - cost.',
].join('\n');

export function builtinBots() {
  return [makeSprintBot(), makeMargeBot(1.6, 'v1'), makeTaktikBot('v1'), makeTaktikBot('v2'), makeZufallFixBot()];
}

export function botById(id, extraBots = []) {
  return [...builtinBots(), ...extraBots].find((b) => b.id === id) || makeTaktikBot('v2');
}
