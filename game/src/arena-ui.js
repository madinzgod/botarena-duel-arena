// arena-ui.js — BotArena screens: arena live duel, replay, leaderboard, version comparison, developer export/import.
import { runDuel, flattenDuelRows, SEAT_PRIORITY } from './duel-engine.js';
import { builtinBots, botById, makeCustomBot, BOT_INTERFACE_DOC } from './bots.js';
import { runRoundRobinLeaderboard, compareBotVersions, exportDuelLogJson, importDuelLogJson } from './leaderboard-compare.js';

const app = document.getElementById('app');
const params = new URLSearchParams(location.search);
const state = {
  screen: params.get('shot') || 'arena',
  botAId: params.get('a') || 'taktik-v2',
  botBId: params.get('b') || 'marge-v1',
  seed: params.get('seed') || 'arena-46',
  step: Number(params.get('step') || 18),
  playing: false,
  timer: null,
  customBots: [],
  importedLog: null,
  compareX: 'taktik-v1',
  compareY: 'taktik-v2',
};
if (!['arena', 'replay', 'leaderboard', 'compare', 'developer'].includes(state.screen)) state.screen = 'arena';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const allBots = () => [...builtinBots(), ...state.customBots];
const botOptions = (selected) => allBots().map((b) =>
  `<option value="${esc(b.id)}" ${b.id === selected ? 'selected' : ''}>${esc(b.name)}</option>`).join('');

function currentLog() {
  if (state.importedLog) return state.importedLog;
  return runDuel(state.seed, botById(state.botAId, state.customBots), botById(state.botBId, state.customBots));
}

function seedBar(log) {
  return `<div class="seedbar">
    <div><div class="lbl">Seed</div><div class="big">${esc(log.seed)}</div></div>
    <div><div class="lbl">Duel-log hash</div><div class="big hash">#${esc(log.hash)}</div></div>
    <div class="rules-strip">30 orders · size 1–5 · ceiling 8–28 · cost 3/unit · start capacity 24<br>
    Lowest valid bid wins · ${esc(SEAT_PRIORITY)} · same orders twice, seats swapped</div>
  </div>`;
}

function botCard(seatLabel, bot, bidRow, capacity, score, isWinner, tiedBid, ordersWon) {
  const bidText = bidRow.bid === null ? 'PASS' : bidRow.bid;
  const verdict = isWinner ? '<span class="lime">★ WINS ORDER</span>'
    : bidRow.valid && tiedBid ? '<span class="muted">equal bid — Seat A priority</span>'
    : bidRow.valid ? '<span class="muted">valid bid, beaten</span>'
    : `<span style="color:#ff8fa3">${esc(bidRow.reason)}</span>`;
  return `<section class="botcard ${isWinner ? 'winner' : ''}" style="border-top:8px solid ${esc(bot.color || '#4cc9f0')}">
    <div class="seat">${esc(seatLabel)}</div>
    <div class="name" style="color:${esc(bot.color || '#fff')}">${esc(bot.name)}</div>
    <div class="blurb">${esc(bot.blurb || '')}</div>
    <div class="bid">${bidText} <small>${bidRow.bid === null ? '' : 'pts bid'}</small></div>
    <div class="verdict">${verdict}</div>
    <div class="meter"><i style="width:${Math.round(capacity / 24 * 100)}%;background:${esc(bot.color || '#4cc9f0')}"></i></div>
    <div class="stats"><div><span>Capacity</span> ${capacity}/24</div><div><span>Leg score</span> ${score}</div><div><span>Orders won</span> ${ordersWon}</div></div>
  </section>`;
}

function orderStrip(log, legIndex, currentIndex) {
  const rows = log.legs[legIndex].rows;
  const colorA = botById(log.legs[legIndex].seatAId, state.customBots).color || '#ff7a59';
  const colorB = botById(log.legs[legIndex].seatBId, state.customBots).color || '#4cc9f0';
  return `<div class="strip" aria-label="Orders in this leg">${rows.map((r) => {
    let cls = '', style = '';
    if (r.index < currentIndex) {
      if (r.winnerBotId === null) cls = 'done-none';
      else style = `background:${r.winnerBotId === log.legs[legIndex].seatAId ? colorA : colorB};color:#10131f;border-color:transparent`;
    }
    if (r.index === currentIndex) cls += ' now';
    return `<i class="${cls}" style="${style}">${r.index}</i>`;
  }).join('')}</div>
  <div class="muted" style="font-size:14px">Leg ${legIndex + 1} of 2 — <b style="color:${colorA}">${esc(log.legs[legIndex].seatAName)}</b> in Seat A vs <b style="color:${colorB}">${esc(log.legs[legIndex].seatBName)}</b> in Seat B; strip cells take the winner's colour, grey = nobody.</div>`;
}

function duelControls(prefix) {
  return `<div class="controls">
    <label>Bot A <select id="${prefix}-a">${botOptions(state.botAId)}</select></label>
    <label>Bot B <select id="${prefix}-b">${botOptions(state.botBId)}</select></label>
    <label>Seed <input type="text" id="${prefix}-seed" value="${esc(state.seed)}" size="12"></label>
    <button class="btn primary" id="${prefix}-open">Open duel</button>
    <button class="btn" id="${prefix}-back">◀ Step back</button>
    <button class="btn" id="${prefix}-play">${state.playing ? '❚❚ Pause' : '▶ Play'}</button>
    <button class="btn" id="${prefix}-fwd">Step forward ▶</button>
    <span class="muted" style="font-weight:800">Order ${Math.min(state.step, 60)} / 60 (2 legs × 30)</span>
  </div>`;
}

function wireDuelControls(prefix) {
  const open = document.getElementById(prefix + '-open');
  if (!open) return;
  open.onclick = () => {
    state.botAId = document.getElementById(prefix + '-a').value;
    state.botBId = document.getElementById(prefix + '-b').value;
    state.seed = document.getElementById(prefix + '-seed').value.trim() || 'arena-42';
    state.importedLog = null; state.step = 1; stopPlaying(); render();
  };
  document.getElementById(prefix + '-back').onclick = () => { state.step = Math.max(1, state.step - 1); stopPlaying(); render(); };
  document.getElementById(prefix + '-fwd').onclick = () => { state.step = Math.min(60, state.step + 1); stopPlaying(); render(); };
  document.getElementById(prefix + '-play').onclick = () => { state.playing ? stopPlaying() : startPlaying(); render(); };
}

function startPlaying() {
  state.playing = true;
  state.timer = setInterval(() => {
    if (state.step >= 60) { stopPlaying(); render(); return; }
    state.step += 1; render();
  }, 900);
}
function stopPlaying() { state.playing = false; if (state.timer) clearInterval(state.timer); state.timer = null; }

function duelView(log, mode) {
  const rows = flattenDuelRows(log);
  const step = Math.max(1, Math.min(60, state.step));
  const row = rows[step - 1];
  const leg = log.legs[row.leg - 1];
  const botSeatA = botById(leg.seatAId, state.customBots);
  const botSeatB = botById(leg.seatBId, state.customBots);
  const totalSoFarA = rows.slice(0, step).reduce((s, r) => s + (r.winnerBotId === log.botAId ? r.profit : 0), 0);
  const totalSoFarB = rows.slice(0, step).reduce((s, r) => s + (r.winnerBotId === log.botBId ? r.profit : 0), 0);
  const recent = rows.slice(Math.max(0, step - 5), step);
  const winsSoFar = (botId) => leg.rows.slice(0, row.index).filter((r) => r.winnerBotId === botId).length;
  const nextOrders = leg.rows.slice(row.index, row.index + 5);
  const hero = mode === 'replay'
    ? `<div class="replay-hero"><div class="muted" style="font-weight:900;letter-spacing:.16em">REPLAY — REOPENED FROM SEED, STEPPED TO ORDER ${row.index} OF LEG ${row.leg}</div>
       <div class="seedhash">seed ${esc(log.seed)}<br><span class="hash">hash #${esc(log.hash)}</span></div>
       <div style="font-size:20px;font-weight:800">Same seed + same bots = exactly this log, every time. Final: ${esc(log.botAName)} ${log.totalA} — ${log.totalB} ${esc(log.botBName)} · ${log.winnerId ? esc(log.winnerName) + ' wins the duel' : 'draw'}</div></div>`
    : seedBar(log);
  return `${hero}
  ${duelControls(mode)}
  <div class="versus">
    ${botCard('Seat A · tie priority', botSeatA, row.seatA, row.capacityAfter[0], row.scoreAfter[0], row.winnerBotId === leg.seatAId, row.seatA.valid && row.seatA.bid === row.seatB.bid, winsSoFar(leg.seatAId))}
    <section class="ordercard">
      <div class="kicker">Leg ${row.leg} · delivery order</div>
      <div class="orderno">#${row.index} <span class="muted" style="font-size:26px">/ 30</span></div>
      <div class="orderfacts">
        <div class="fact"><b>${row.size}</b><span>capacity units</span></div>
        <div class="fact"><b>${row.ceiling}</b><span>price ceiling</span></div>
        <div class="fact"><b>${row.cost}</b><span>cost (3/unit)</span></div>
      </div>
      <div class="why">${esc(row.why)}</div>
      ${row.profit ? `<span class="profit">+${row.profit} profit = bid − cost</span>` : '<span class="profit" style="background:#39415f;color:#fff">no profit — nobody won</span>'}
      <div class="nextqueue"><span>Next orders</span>${nextOrders.length
        ? nextOrders.map((n) => `<i>#${n.index} · ${n.size}u · ≤${n.ceiling}</i>`).join('')
        : '<i>leg complete — seats swap next</i>'}</div>
    </section>
    ${botCard('Seat B', botSeatB, row.seatB, row.capacityAfter[1], row.scoreAfter[1], row.winnerBotId === leg.seatBId, row.seatB.valid && row.seatA.bid === row.seatB.bid, winsSoFar(leg.seatBId))}
  </div>
  ${orderStrip(log, row.leg - 1, row.index)}
  <div class="scoreboard">
    <div class="scorebox"><div class="who">${esc(log.botAName)} · running total</div><div class="pts">${totalSoFarA}</div><div class="muted">final ${log.totalA} (leg 1 ${log.legs[0].scoreA} + leg 2 ${log.legs[1].scoreB})</div></div>
    <div class="scorebox"><div class="who">${esc(log.botBName)} · running total</div><div class="pts">${totalSoFarB}</div><div class="muted">final ${log.totalB} (leg 1 ${log.legs[0].scoreB} + leg 2 ${log.legs[1].scoreA})</div></div>
    <div class="scorebox"><div class="who">Duel result</div><div class="pts" style="font-size:34px;padding-top:8px">${step >= 60 ? esc(log.winnerName) + (log.winnerId ? ' wins' : '') : 'in progress…'}</div><div class="muted">higher total over both legs wins; equal totals draw</div></div>
  </div>
  <section class="panel"><h2>${mode === 'replay' ? 'Why each order was won or lost' : 'Duel log — latest orders'}</h2>
    <table><thead><tr><th>Leg·#</th><th>Size</th><th>Ceiling</th><th>Seat A bid</th><th>Seat B bid</th><th>Winner</th><th>Profit</th><th>Why</th></tr></thead>
    <tbody>${recent.map((r) => `<tr class="${r.leg === row.leg && r.index === row.index ? 'now' : ''}">
      <td>${r.leg}·${r.index}</td><td>${r.size}</td><td>${r.ceiling}</td>
      <td>${r.seatA.bid ?? 'pass'} (${esc(r.seatA.botName)})</td><td>${r.seatB.bid ?? 'pass'} (${esc(r.seatB.botName)})</td>
      <td><b>${esc(r.winnerName)}</b></td><td>${r.profit ? '+' + r.profit : '0'}</td><td>${esc(r.why)}</td></tr>`).join('')}
    </tbody></table></section>`;
}

function leaderboardView() {
  const bots = builtinBots();
  const seeds = Array.from({ length: 12 }, (_, i) => 'league-' + (i + 1));
  const { rows, matrix, duelsPlayed } = runRoundRobinLeaderboard(bots, seeds);
  return `<div class="seedbar"><div><div class="lbl">Leaderboard</div><div class="big">Round-robin · ${duelsPlayed} duels</div></div>
    <div class="rules-strip">Every pair, both seat orders, 12 seeds each<br>3 league points per win · 1 per draw · average score per duel</div></div>
  <section class="panel"><h2>League table — all built-in bots</h2>
    <table><thead><tr><th>#</th><th>Bot</th><th>Played</th><th>Wins</th><th>Draws</th><th>Losses</th><th>League points</th><th>Average score</th></tr></thead>
    <tbody>${rows.map((r, i) => `<tr class="${i === 0 ? 'now' : ''}"><td>${i + 1}</td>
      <td><b style="color:${esc(r.bot.color)}">${esc(r.bot.name)}</b><div class="muted" style="font-size:13px">${esc(r.bot.blurb)}</div></td>
      <td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td>
      <td><b class="gold" style="font-size:22px">${r.leaguePoints}</b></td><td>${r.averageScore.toFixed(1)}</td></tr>`).join('')}
    </tbody></table></section>
  <section class="panel"><h2>Head-to-head matrix (row bot vs column bot)</h2>
    <table><thead><tr><th></th>${bots.map((b) => `<th>${esc(b.name)}</th>`).join('')}</tr></thead>
    <tbody>${bots.map((a) => `<tr><td><b style="color:${esc(a.color)}">${esc(a.name)}</b></td>${bots.map((b) => `<td>${esc(matrix[a.id][b.id])}</td>`).join('')}</tr>`).join('')}
    </tbody></table>
    <p>Each duel already plays the same 30 orders twice with seats swapped; the matrix runs both seat orders as separate duels on seeds league-1…league-12, so no seat or seed luck hides in the table.</p></section>`;
}

function compareView() {
  const versionX = botById(state.compareX, state.customBots);
  const versionY = botById(state.compareY, state.customBots);
  const opponents = builtinBots().filter((b) => b.id !== versionX.id && b.id !== versionY.id).slice(0, 3);
  const seeds = Array.from({ length: 8 }, (_, i) => 'compare-' + (i + 1));
  const cmp = compareBotVersions(versionX, versionY, opponents, seeds);
  const shown = cmp.changedOrders.slice(0, 8);
  return `<div class="seedbar"><div><div class="lbl">Version comparison</div>
    <div class="big">${esc(versionX.name)} <span class="muted">→</span> <span class="hash">${esc(versionY.name)}</span></div></div>
    <div class="rules-strip">Same 3 opponents · same 8 seeds · both legs<br>${cmp.changedOrders.length} orders changed result</div></div>
  <div class="controls">
    <label>Version X <select id="cmp-x">${botOptions(state.compareX)}</select></label>
    <label>Version Y <select id="cmp-y">${botOptions(state.compareY)}</select></label>
    <button class="btn primary" id="cmp-run">Compare on identical tasks</button>
    <span style="font-size:20px;font-weight:900">Total ${cmp.totalX} → ${cmp.totalY}
      <span class="${cmp.diff >= 0 ? 'lime' : ''}" style="${cmp.diff < 0 ? 'color:#ff8fa3' : ''}">(${cmp.diff >= 0 ? '+' : ''}${cmp.diff})</span>
      · duel wins ${cmp.winsX} → ${cmp.winsY}</span>
  </div>
  <section class="panel"><h2>Against the same three opponents, same seeds</h2>
    <table><thead><tr><th>Opponent</th><th>${esc(versionX.name)} score</th><th>${esc(versionY.name)} score</th><th>Difference</th><th>Opponent vs X / vs Y</th></tr></thead>
    <tbody>${cmp.perOpponent.map((r) => `<tr><td><b style="color:${esc(r.opponent.color)}">${esc(r.opponent.name)}</b></td>
      <td>${r.scoreX}</td><td><b>${r.scoreY}</b></td>
      <td><b class="${r.diff >= 0 ? 'lime' : ''}" style="${r.diff < 0 ? 'color:#ff8fa3' : ''}">${r.diff >= 0 ? '+' : ''}${r.diff}</b></td>
      <td>${r.oppScoreVsX} / ${r.oppScoreVsY}</td></tr>
      <tr><td colspan="5" style="padding-top:0"><div class="diffbar"><i style="width:${Math.min(100, Math.abs(r.diff) / 7)}%;background:${r.diff >= 0 ? '#b8f135' : '#ff8fa3'}"></i></div></td></tr>`).join('')}
    </tbody></table></section>
  <div class="grid2">
    <section class="panel"><h2>Orders where the result changed</h2>
      <table><thead><tr><th>Vs</th><th>Seed·leg·#</th><th>Bid X→Y</th><th>Winner X→Y</th><th>Profit X→Y</th></tr></thead>
      <tbody>${shown.map((c) => `<tr><td>${esc(c.opponent)}</td><td>${esc(c.seed)}·${c.leg}·${c.order}</td>
        <td>${c.bidX ?? 'pass'} → ${c.bidY ?? 'pass'}</td><td>${esc(c.winnerX)} → ${esc(c.winnerY)}</td>
        <td>${c.profitX} → ${c.profitY}</td></tr>`).join('') || '<tr><td colspan="5">No order changed.</td></tr>'}
      </tbody></table>
      <p class="muted">First ${shown.length} of ${cmp.changedOrders.length} changed orders. Identical seeds mean every difference is the version change, never task luck.</p></section>
    <section class="panel"><h2>Developer — bot interface, export &amp; import</h2>
      <pre>${esc(BOT_INTERFACE_DOC)}</pre>
      <div class="controls" style="margin:0">
        <button class="btn primary" id="dev-export">Export duel log JSON</button>
        <button class="btn" id="dev-goto">Open developer page</button>
      </div>
      <p>Export writes the full duel log (seed, orders, both legs, hash). Import on the developer page reopens it in Replay and re-checks the hash.</p></section>
  </div>`;
}

function developerView() {
  const log = currentLog();
  return `<div class="seedbar"><div><div class="lbl">Developer page</div><div class="big">Bot interface · JSON export / import</div></div>
    <div class="rules-strip">seed ${esc(log.seed)} · hash #${esc(log.hash)}<br>${esc(log.botAName)} ${log.totalA} — ${log.totalB} ${esc(log.botBName)}</div></div>
  <div class="grid2">
    <section class="panel"><h2>The bot interface</h2><pre>${esc(BOT_INTERFACE_DOC)}</pre>
      <p>A bot sees the order size, the price ceiling and its own remaining capacity — never the opponent's hidden bid. Return an integer bid or <code>null</code> to pass. Deterministic bots only: same state, same bid.</p>
      <h2>Add your own bot</h2>
      <div class="controls">
        <label>Name <input type="text" id="custom-name" value="MyBot" size="10"></label>
        <label>Margin/unit <input type="number" id="custom-margin" value="1.2" step="0.1" min="0.1" max="6" style="width:80px"></label>
        <label>Pass if headroom &lt; <input type="number" id="custom-pass" value="2" min="0" max="20" style="width:70px"></label>
        <button class="btn primary" id="custom-add">Add bot &amp; duel it</button>
      </div>
      <p class="muted" id="custom-msg">Built-in bots: Sprint (volume), Marge (margin), Taktik v1/v2 (capacity-aware), Zufall-fix (seeded random).</p></section>
    <section class="panel"><h2>Export / import a full duel log</h2>
      <div class="controls">
        <button class="btn primary" id="dev-export">Export current duel JSON</button>
        <button class="btn" id="dev-download">Download .json</button>
      </div>
      <textarea id="dev-json" aria-label="Duel log JSON" placeholder="Exported duel log JSON appears here — or paste one to import."></textarea>
      <div class="controls">
        <button class="btn" id="dev-import">Import &amp; open in Replay</button>
        <span class="muted" id="dev-msg"></span>
      </div>
      <p>Import validates the format, 30 orders and 2 seat-swapped legs, then Replay steps through the imported log order by order with its seed and hash.</p></section>
  </div>`;
}

function wireCompareAndDeveloper() {
  const run = document.getElementById('cmp-run');
  if (run) run.onclick = () => {
    state.compareX = document.getElementById('cmp-x').value;
    state.compareY = document.getElementById('cmp-y').value;
    render();
  };
  const gotoDev = document.getElementById('dev-goto');
  if (gotoDev) gotoDev.onclick = () => { state.screen = 'developer'; render(); };
  const exportBtn = document.getElementById('dev-export');
  if (exportBtn) exportBtn.onclick = () => {
    const text = exportDuelLogJson(currentLog());
    const area = document.getElementById('dev-json');
    if (area) area.value = text;
    else { state.screen = 'developer'; render(); document.getElementById('dev-json').value = text; }
  };
  const download = document.getElementById('dev-download');
  if (download) download.onclick = () => {
    const blob = new Blob([exportDuelLogJson(currentLog())], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'botarena-duel-' + currentLog().seed + '.json';
    a.click(); URL.revokeObjectURL(a.href);
  };
  const importBtn = document.getElementById('dev-import');
  if (importBtn) importBtn.onclick = () => {
    const msg = document.getElementById('dev-msg');
    try {
      state.importedLog = importDuelLogJson(document.getElementById('dev-json').value);
      state.seed = state.importedLog.seed; state.step = 1; state.screen = 'replay'; render();
    } catch (err) { msg.textContent = 'Import failed: ' + err.message; }
  };
  const add = document.getElementById('custom-add');
  if (add) add.onclick = () => {
    const bot = makeCustomBot(
      document.getElementById('custom-name').value,
      Number(document.getElementById('custom-margin').value) || 1,
      Number(document.getElementById('custom-pass').value) || 0,
    );
    state.customBots = [...state.customBots.filter((b) => b.id !== bot.id), bot];
    state.botAId = bot.id; state.importedLog = null; state.step = 1; state.screen = 'arena'; render();
  };
}

function render() {
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.screen === state.screen));
  if (state.screen === 'arena') { app.innerHTML = duelView(currentLog(), 'arena'); wireDuelControls('arena'); }
  else if (state.screen === 'replay') { app.innerHTML = duelView(currentLog(), 'replay'); wireDuelControls('replay'); }
  else if (state.screen === 'leaderboard') app.innerHTML = leaderboardView();
  else if (state.screen === 'compare') { app.innerHTML = compareView(); wireCompareAndDeveloper(); }
  else { app.innerHTML = developerView(); wireCompareAndDeveloper(); }
}

document.querySelectorAll('#tabs button').forEach((b) => {
  b.onclick = () => { stopPlaying(); state.screen = b.dataset.screen; render(); };
});
render();
