// BotArena UI — five screens over the pure duel engine:
// Arena (live duel), Replay (step a finished duel), Leaderboard (round-robin),
// Compare (bot version vs version), Developer (bot interface + log export/import).
// Everything shown is derived from seeds, so any screen can be reproduced exactly.
import { runDuel, TIE_PRIORITY } from './duel-engine.js';
import { BUILTIN_BOTS, VERSION_PAIRS, botById } from './builtin-bots.js';
import { exportDuelLogJson, importDuelLogJson, replayFrames, duelVerdict } from './replay-log.js';
import { runRoundRobin, compareVersions } from './leaderboard.js';
import { SAMPLE_BOT_CODE, loadBotFromCode } from './bot-interface.js';

const app = document.getElementById('app');
const tabsEl = document.getElementById('tabs');
const params = new URLSearchParams(location.search);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const SCREENS = [
  ['arena', '⚔️ Arena'], ['replay', '⏪ Replay'], ['board', '🏆 Leaderboard'],
  ['compare', '🔀 Version compare'], ['dev', '🛠️ Developer'],
];
let screen = params.get('shot') === 'board' ? 'board'
  : params.get('shot') === 'compare' ? 'compare'
  : params.get('shot') === 'replay' ? 'replay' : 'arena';

const state = {
  botA: 'taktik', botB: 'marge', seed: 'arena-42',
  log: null, frames: [], step: 0, playing: false, timer: null,
  replaySeed: 'arena-42', replayA: 'taktik', replayB: 'marge', replayLog: null, replayStep: 37,
  leagueSeed: 'league-7', pairIdx: 0, customBot: null, devMsg: '',
};
function loadDuel() {
  state.log = runDuel(state.seed, botById(state.botA), botById(state.botB));
  state.frames = replayFrames(state.log);
}
function loadReplay() {
  state.replayLog = runDuel(state.replaySeed, botById(state.replayA), botById(state.replayB));
}
loadDuel(); loadReplay();
if (params.get('shot') === 'arena') state.step = 10;   // mid-duel cover shot: both bids in, Taktik +5
if (params.get('shot') === 'replay') state.replayStep = 37;

function botOptions(selected) {
  return BUILTIN_BOTS.map((b) => `<option value="${b.id}" ${b.id === selected ? 'selected' : ''}>${b.name} ${b.version}</option>`).join('');
}
function seedHash(log, big = false) {
  return `<div class="seedhash ${big ? 'bigseed' : ''}">seed <b>${esc(log.seed)}</b> · log hash <b>${log.hash}</b></div>`;
}
function dots(log, frames, step) {
  return `<div class="dots">${frames.map((f, i) => {
    const cls = f.round.winner === null ? 'none' : f.round.winner === log.botA ? 'a' : 'b';
    return `<div class="dot ${i <= step ? cls : ''} ${i === step ? 'now' : ''}" title="Leg ${f.leg} order ${f.round.index + 1}">${f.leg === 2 && f.round.index === 0 ? '⇄' : ''}</div>`;
  }).join('')}</div>
  <div class="muted" style="margin-top:6px">■ ${esc(log.botAName)} won &nbsp; ■ ${esc(log.botBName)} won &nbsp; ■ nobody &nbsp;·&nbsp; ⇄ seats swap for leg 2</div>`;
}
function botCard(name, blurb, total, legScore, capacity, bid, valid, isWinner, color) {
  return `<div class="card botcard ${isWinner ? 'win' : ''}">
    <div class="botname" style="color:${color}">${esc(name)} ${isWinner ? '👑' : ''}</div>
    <div class="botblurb">${esc(blurb)}</div>
    <div class="score">${total}</div><div class="muted">total points (this leg ${legScore})</div>
    <div class="capbar"><div class="capfill" style="width:${(capacity / 24) * 100}%"></div></div>
    <div class="muted">capacity left <b style="color:var(--ink)">${capacity} / 24</b></div>
    <div class="bid">${bid === null ? 'pass' : bid}<small>${bid === null ? 'no bid this order' : valid ? 'sealed bid revealed' : 'invalid bid'}</small></div>
  </div>`;
}
function stageHtml(log, frames, step) {
  const f = frames[step], r = f.round;
  const botA = botById(log.botA), botB = botById(log.botB);
  return `<div class="stage">
    ${botCard(log.botAName, botA.blurb, f.aTotal, f.aLegScore, f.aCapacity, f.aBid, f.aValid, r.winner === log.botA, 'var(--amber)')}
    <div class="card order">
      <div class="num">LEG ${f.leg} · ORDER ${r.index + 1} / 30 · STEP ${step + 1} / 60</div>
      <div class="size">📦 ${r.size}</div>
      <div>capacity units needed</div>
      <div class="ceil">ceiling ${r.ceiling} pts · cost ${r.cost} pts</div>
      <div class="muted" style="margin-top:8px">valid bid: ${r.cost} &lt; bid ≤ ${r.ceiling}, capacity ≥ ${r.size}<br>${esc(TIE_PRIORITY)}</div>
      <div class="verdict">${r.winner ? `${esc(f.winnerName)} +${r.profit}` : 'No winner'}</div>
    </div>
    ${botCard(log.botBName, botB.blurb, f.bTotal, f.bLegScore, f.bCapacity, f.bBid, f.bValid, r.winner === log.botB, 'var(--teal)')}
  </div>
  <div class="explain">💡 ${esc(r.explanation)}</div>
  ${dots(log, frames, step)}`;
}

// ---------- Arena ----------
function renderArena() {
  const log = state.log, f = state.frames[state.step];
  app.innerHTML = `
  <div class="card"><div class="row">
    <label>Bot A <select id="botA">${botOptions(state.botA)}</select></label>
    <span style="font-size:22px;font-weight:900">VS</span>
    <label>Bot B <select id="botB">${botOptions(state.botB)}</select></label>
    <label>Seed <input type="text" id="seed" value="${esc(state.seed)}" size="12"></label>
    <button class="act" id="newDuel">▶ New duel</button>
    ${seedHash(log)}
  </div>
  <div class="row" style="margin-top:14px">
    <button class="ghost" id="toStart">⏮</button>
    <button class="ghost" id="back">◀ Step back</button>
    <button class="act" id="play">${state.playing ? '⏸ Pause' : '▶ Play'}</button>
    <button class="ghost" id="fwd">Step forward ▶</button>
    <button class="ghost" id="toEnd">⏭</button>
    <input type="range" id="scrub" min="0" max="59" value="${state.step}">
    <span class="muted">order ${f.round.index + 1}/30 · leg ${f.leg}</span>
  </div></div>
  ${stageHtml(log, state.frames, state.step)}
  ${state.step === 59 ? `<div class="verdict">🏁 ${esc(duelVerdict(log))} — open Replay to step through why.</div>` : ''}`;
  const rerun = () => {
    state.botA = document.getElementById('botA').value;
    state.botB = document.getElementById('botB').value;
    state.seed = document.getElementById('seed').value.trim() || 'arena-42';
    stopPlay(); loadDuel(); state.step = 0; render();
  };
  document.getElementById('newDuel').onclick = rerun;
  document.getElementById('botA').onchange = rerun;
  document.getElementById('botB').onchange = rerun;
  document.getElementById('back').onclick = () => { stopPlay(); state.step = Math.max(0, state.step - 1); render(); };
  document.getElementById('fwd').onclick = () => { stopPlay(); state.step = Math.min(59, state.step + 1); render(); };
  document.getElementById('toStart').onclick = () => { stopPlay(); state.step = 0; render(); };
  document.getElementById('toEnd').onclick = () => { stopPlay(); state.step = 59; render(); };
  document.getElementById('scrub').oninput = (e) => { stopPlay(); state.step = Number(e.target.value); render(); };
  document.getElementById('play').onclick = () => {
    if (state.playing) { stopPlay(); render(); return; }
    if (state.step >= 59) state.step = 0;
    state.playing = true;
    state.timer = setInterval(() => {
      if (state.step >= 59) { stopPlay(); render(); return; }
      state.step++; render();
    }, 700);
    render();
  };
}
function stopPlay() { state.playing = false; if (state.timer) clearInterval(state.timer); state.timer = null; }

// ---------- Replay ----------
function renderReplay() {
  const log = state.replayLog, frames = replayFrames(log);
  const f = frames[state.replayStep];
  app.innerHTML = `
  <div class="card"><div class="row">
    <label>Bot A <select id="rA">${botOptions(state.replayA)}</select></label>
    <label>Bot B <select id="rB">${botOptions(state.replayB)}</select></label>
    <label>Seed <input type="text" id="rSeed" value="${esc(state.replaySeed)}" size="12"></label>
    <button class="act" id="rLoad">⏪ Open replay</button>
    <span class="muted">Same seed + same bots ⇒ identical log, every time. Final: <b style="color:var(--ink)">${esc(duelVerdict(log))}</b></span>
  </div>
  <div style="margin-top:12px">${seedHash(log, true)}</div>
  <div class="row" style="margin-top:14px">
    <button class="ghost" id="rBack">◀ Prev order</button>
    <input type="range" id="rScrub" min="0" max="59" value="${state.replayStep}">
    <button class="ghost" id="rFwd">Next order ▶</button>
    <span class="muted">leg ${f.leg} · order ${f.round.index + 1}/30</span>
  </div></div>
  ${stageHtml(log, frames, state.replayStep)}`;
  const rerun = () => {
    state.replayA = document.getElementById('rA').value;
    state.replayB = document.getElementById('rB').value;
    state.replaySeed = document.getElementById('rSeed').value.trim() || 'arena-42';
    loadReplay(); state.replayStep = 0; render();
  };
  document.getElementById('rLoad').onclick = rerun;
  document.getElementById('rBack').onclick = () => { state.replayStep = Math.max(0, state.replayStep - 1); render(); };
  document.getElementById('rFwd').onclick = () => { state.replayStep = Math.min(59, state.replayStep + 1); render(); };
  document.getElementById('rScrub').oninput = (e) => { state.replayStep = Number(e.target.value); render(); };
}

// ---------- Leaderboard ----------
function renderBoard() {
  const { table, duels } = runRoundRobin(BUILTIN_BOTS, state.leagueSeed);
  app.innerHTML = `
  <div class="card"><div class="row">
    <h2 style="margin:0">🏆 Round-robin league</h2>
    <label>League seed <input type="text" id="leagueSeed" value="${esc(state.leagueSeed)}" size="12"></label>
    <button class="act" id="rerunLeague">↻ Re-run league</button>
    <span class="muted">Every pair meets in both seat orders (12 duels, each 2 legs). 3 pts a win, 1 a draw.</span>
  </div>
  <table><tr><th>#</th><th>BOT</th><th>PLAYED</th><th>W</th><th>D</th><th>L</th><th>LEAGUE PTS</th><th>AVG SCORE</th><th>FOR – AGAINST</th></tr>
  ${table.map((r, i) => `<tr class="${i === 0 ? 'me' : ''}"><td>${i + 1}</td><td><b>${esc(r.bot.name)}</b> <span class="muted">${r.bot.version} — ${esc(r.bot.blurb)}</span></td>
    <td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td><td><b class="amber">${r.points}</b></td>
    <td>${r.avgScore.toFixed(1)}</td><td>${r.scoreFor} – ${r.scoreAgainst}</td></tr>`).join('')}
  </table></div>
  <div class="grid2">
    <div class="card"><h3 style="margin-top:0">All 12 duels (click one to replay it)</h3>
    ${duels.map((d, i) => `<div class="row" style="justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--line)">
      <span>${esc(d.botAName)} vs ${esc(d.botBName)}</span><b>${d.totalA}–${d.totalB}</b>
      <span class="seedhash" style="font-size:12.5px">seed <b>${esc(d.seed)}</b> · <b>${d.hash}</b></span>
      <button class="ghost" data-replay="${i}">⏪ Replay</button></div>`).join('')}
    </div>
    <div class="card"><h3 style="margin-top:0">How to read this</h3>
      <p class="changed">Points reward winning duels; average score rewards fat margins. A volume bot
      (Sprint) can top the points while scoring least per duel — it wins by <i>denying</i> orders,
      not by profiting from them. Marge is the opposite: fewer wins, richest average.</p>
      <p class="changed">Every duel above is reproducible: paste its seed into Replay with the same
      two bots and the log hash must match the one shown here.</p>
    </div>
  </div>`;
  document.getElementById('rerunLeague').onclick = () => {
    state.leagueSeed = document.getElementById('leagueSeed').value.trim() || 'league-7'; render();
  };
  app.querySelectorAll('[data-replay]').forEach((btn) => {
    btn.onclick = () => {
      const d = duels[Number(btn.dataset.replay)];
      state.replaySeed = d.seed; state.replayA = d.botA; state.replayB = d.botB;
      loadReplay(); state.replayStep = 0; screen = 'replay'; render();
    };
  });
}

// ---------- Version compare ----------
function renderCompare() {
  const pair = VERSION_PAIRS[state.pairIdx];
  const opponents = BUILTIN_BOTS.filter((b) => b.id !== pair.newer.id && b.id !== 'taktik');
  const cmp = compareVersions(pair.older, pair.newer, opponents.slice(0, 3));
  const delta = cmp.newerPoints - cmp.olderPoints;
  app.innerHTML = `
  <div class="card"><div class="row">
    <h2 style="margin:0">🔀 Version comparison</h2>
    <select id="pair">${VERSION_PAIRS.map((p, i) => `<option value="${i}" ${i === state.pairIdx ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}</select>
    <span class="muted">Both versions face the same 3 opponents (${opponents.slice(0, 3).map((o) => o.name).join(', ')}) on the same seeds cmp-1..3 — ${cmp.duels} duels each. Only the bot changed.</span>
  </div>
  <div class="grid3">
    <div class="card botcard"><div class="botname">${esc(pair.older.name)} ${pair.older.version}</div>
      <div class="score">${cmp.olderPoints}</div><div class="muted">league points · total score ${cmp.olderScore}</div></div>
    <div class="card botcard"><div class="botname ${delta >= 0 ? 'teal' : 'pink'}">${delta >= 0 ? '▲ +' : '▼ '}${delta} pts</div>
      <div class="muted" style="font-size:17px;margin-top:10px">${cmp.changedOrders.length} individual orders changed winner or profit.<br>
      ${delta > 0 ? 'The new tuning is a real improvement on identical tasks.' : delta < 0 ? 'The new tuning regresses — read the changed orders below.' : 'No points change; check the order-level diff.'}</div></div>
    <div class="card botcard"><div class="botname" style="color:var(--amber)">${esc(pair.newer.name)} ${pair.newer.version}</div>
      <div class="score">${cmp.newerPoints}</div><div class="muted">league points · total score ${cmp.newerScore}</div></div>
  </div>
  <table style="margin-top:14px"><tr><th>OPPONENT</th><th>SEED</th><th>${pair.older.version.toUpperCase()}</th><th>${pair.newer.version.toUpperCase()}</th><th>SCORE SWING</th></tr>
  ${cmp.matchups.map((m) => `<tr><td>${esc(m.opponent)}</td><td class="muted">${esc(m.seed)}</td><td>${m.before}</td><td><b>${m.after}</b></td>
    <td class="${m.swing >= 0 ? 'teal' : 'pink'}"><b>${m.swing >= 0 ? '+' : ''}${m.swing}</b></td></tr>`).join('')}
  </table></div>
  <div class="devstrip">
    <div class="card"><h3 style="margin-top:0">Orders where the result changed (first 6 of ${cmp.changedOrders.length})</h3>
      <ul class="changed">${cmp.changedOrders.slice(0, 6).map((c) => `<li>vs ${esc(c.opponent)} · seed ${esc(c.seed)} · leg ${c.leg} order ${c.order} (📦${c.size}, ceiling ${c.ceiling}): <b>${esc(c.before)} → ${esc(c.after)}</b></li>`).join('') || '<li>None — identical behaviour.</li>'}</ul>
    </div>
    <div class="card"><h3 style="margin-top:0">🛠️ Developer: the bot interface</h3>
      <pre>${esc(SAMPLE_BOT_CODE.split('\n').slice(0, 9).join('\n'))}</pre>
      <div class="muted">Full interface, paste-your-own-bot tester and duel-log JSON export/import live on the Developer tab.</div>
    </div>
  </div>`;
  document.getElementById('pair').onchange = (e) => { state.pairIdx = Number(e.target.value); render(); };
}

// ---------- Developer ----------
function renderDev() {
  const log = state.log;
  app.innerHTML = `
  <div class="grid2">
    <div class="card"><h2 style="margin-top:0">🛠️ Write a bot</h2>
      <p>A bot is one deterministic function. It sees the order, both capacities and scores,
      and the revealed history — never the rival's current bid. Return an integer bid
      (<b>cost &lt; bid ≤ ceiling</b>) or <b>null</b> to pass. Use <b>state.rng</b> (seeded),
      never Math.random, or your duels will not replay.</p>
      <pre>${esc(SAMPLE_BOT_CODE)}</pre>
      <p class="muted">state = { orderIndex, ordersLeft, size, ceiling, cost, leg, seat,
      myCapacity, oppCapacity, myScore, oppScore, history, rng }</p>
    </div>
    <div class="card"><h2 style="margin-top:0">🧪 Try your bot</h2>
      <textarea id="botCode" spellcheck="false">${esc(SAMPLE_BOT_CODE)}</textarea>
      <div class="row" style="margin-top:10px">
        <button class="act" id="testBot">⚔️ Duel vs Taktik (seed arena-42)</button>
        <span id="devMsg" class="muted">${esc(state.devMsg)}</span>
      </div>
      <h2>📦 Duel log export / import</h2>
      <p class="muted">Current arena duel: <b style="color:var(--ink)">${esc(duelVerdict(log))}</b></p>
      ${seedHash(log)}
      <div class="row" style="margin:10px 0">
        <button class="ghost" id="exportLog">⬇ Export duel log JSON</button>
        <button class="ghost" id="importLog">⬆ Import &amp; replay</button>
      </div>
      <textarea id="logJson" spellcheck="false" placeholder="Export fills this box; paste a log here and Import to replay it (hash is verified)."></textarea>
    </div>
  </div>`;
  document.getElementById('testBot').onclick = () => {
    try {
      const bot = loadBotFromCode(document.getElementById('botCode').value);
      const duel = runDuel('arena-42', bot, botById('taktik'));
      state.devMsg = `${bot.name} vs Taktik: ${duelVerdict(duel)} · hash ${duel.hash}`;
    } catch (e) { state.devMsg = `⚠️ ${e.message}`; }
    document.getElementById('devMsg').textContent = state.devMsg;
  };
  document.getElementById('exportLog').onclick = () => {
    document.getElementById('logJson').value = exportDuelLogJson(state.log);
  };
  document.getElementById('importLog').onclick = () => {
    try {
      const { log: imported, hashOk } = importDuelLogJson(document.getElementById('logJson').value);
      if (!hashOk) { state.devMsg = '⚠️ Hash mismatch — log was altered; refusing to replay it as authentic.'; render(); return; }
      state.replayLog = imported; state.replaySeed = imported.seed;
      state.replayA = imported.botA; state.replayB = imported.botB; state.replayStep = 0;
      screen = 'replay'; render();
    } catch (e) { state.devMsg = `⚠️ ${e.message}`; render(); }
  };
}

function render() {
  tabsEl.innerHTML = SCREENS.map(([id, label]) =>
    `<button data-screen="${id}" class="${screen === id ? 'on' : ''}">${label}</button>`).join('');
  tabsEl.querySelectorAll('button').forEach((b) => {
    b.onclick = () => { stopPlay(); screen = b.dataset.screen; render(); };
  });
  ({ arena: renderArena, replay: renderReplay, board: renderBoard, compare: renderCompare, dev: renderDev })[screen]();
}
render();
window.BotArena = { runDuel, get log() { return state.log; } };
