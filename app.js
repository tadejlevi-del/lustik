import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import { getDatabase, ref, get, set, update, push, onValue, off, query, limitToLast } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyAw_E-qv9AsVUH5hevhHUIW9bm1re5kAGo",
  authDomain: "lustik-c5cb0.firebaseapp.com",
  databaseURL: "https://lustik-c5cb0-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "lustik-c5cb0",
  storageBucket: "lustik-c5cb0.firebasestorage.app",
  messagingSenderId: "668349488648",
  appId: "1:668349488648:web:7a2ec3c0609802c5aafbbd"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);
const provider = new GoogleAuthProvider();

const AI_BOTS = [
  { name: 'Ana', avatar: 'https://randomuser.me/api/portraits/women/44.jpg' },
  { name: 'Luka', avatar: 'https://randomuser.me/api/portraits/men/32.jpg' },
  { name: 'Maja', avatar: 'https://randomuser.me/api/portraits/women/68.jpg' }
];
const GUEST_AVATAR = 'https://randomuser.me/api/portraits/men/85.jpg';

/* =========================================================================
   ZVOK (Realističen šum karte + pobiranje)
   ========================================================================= */
let soundEnabled = true;
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

window.toggleSound = () => {
  soundEnabled = !soundEnabled;
  document.getElementById('btn-sound').textContent = soundEnabled ? '🔊' : '🔇';
};

function playSound(type) {
  if (!soundEnabled) return;
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const now = audioCtx.currentTime;

  if (type === 'card') {
    const bufferSize = audioCtx.sampleRate * 0.065;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }
    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1100;

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.065);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    noise.start(now);
  } else if (type === 'collect') {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.16);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.16);
    osc.start(now); osc.stop(now + 0.16);
  } else if (type === 'win') {
    [523.25, 659.25, 783.99, 1046.50].forEach((f, i) => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.connect(g); g.connect(audioCtx.destination);
      o.frequency.value = f;
      g.gain.setValueAtTime(0.14, now + i * 0.1);
      g.gain.exponentialRampToValueAtTime(0.01, now + i * 0.1 + 0.3);
      o.start(now + i * 0.1); o.stop(now + i * 0.1 + 0.3);
    });
  }
}

/* =========================================================================
   AVTENTIKACIJA IN PROFIL
   ========================================================================= */
let currentUser = null;

window.loginGoogle = async () => {
  try { await signInWithPopup(auth, provider); }
  catch (e) { alert("Prijava ni uspela: " + e.message); }
};

window.logoutGoogle = async () => {
  if (mpRoomCode) await window.leaveMultiplayerRoom();
  await signOut(auth);
};

onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  const statusText = document.getElementById('auth-status-text');
  const btnLogin = document.getElementById('btn-login');
  const btnLogout = document.getElementById('btn-logout');
  const mpWarn = document.getElementById('mp-auth-warning');

  if (user) {
    statusText.innerHTML = `Prijavljen kot <b>${user.displayName}</b>`;
    btnLogin.style.display = 'none';
    btnLogout.style.display = 'inline-block';
    mpWarn.style.display = 'none';
    await loadCloudProfile();
  } else {
    statusText.textContent = 'Prijavi se z Google računom za beleženje vseh iger, lestvico in spletne sobe.';
    btnLogin.style.display = 'inline-flex';
    btnLogout.style.display = 'none';
    mpWarn.style.display = 'block';
    refreshLocalProfile();
  }
  renderSeatsMeta();
});

/* =========================================================================
   STATISTIKA, DOSEŽKI IN LESTVICA
   ========================================================================= */
function getKeys() {
  const id = currentUser ? currentUser.uid : 'guest';
  return { stats: `lustik_stats_${id}`, history: `lustik_history_${id}` };
}
function getStats() {
  return JSON.parse(localStorage.getItem(getKeys().stats) || '{"played":0,"won":0,"totalPoints":0,"currentStreak":0,"bestStreak":0,"sevensPlayed":0}');
}
function getHistory() {
  return JSON.parse(localStorage.getItem(getKeys().history) || '[]');
}
function computeAchievements(s) {
  const list = [];
  if (s.won >= 1) list.push('🏅 Prva zmaga');
  if (s.won >= 10) list.push('🔥 Klubski veteran (10 zmag)');
  if (s.bestStreak >= 3) list.push('⚡ Vroč niz (3 zmage zapored)');
  if (s.sevensPlayed >= 15) list.push('7️⃣ Mojster sedmic');
  if (s.totalPoints >= 500) list.push('💎 Zbiralec točk (500+)');
  return list;
}

function refreshLocalProfile() {
  const s = getStats();
  document.getElementById('kpi-played').textContent = s.played;
  document.getElementById('kpi-won').textContent = s.won;
  document.getElementById('kpi-rate').textContent = (s.played ? Math.round((s.won / s.played) * 100) : 0) + '%';
  document.getElementById('kpi-pts').textContent = s.totalPoints || 0;
  document.getElementById('kpi-streak').textContent = s.bestStreak || 0;
  document.getElementById('kpi-sevens').textContent = s.sevensPlayed || 0;

  const achs = computeAchievements(s);
  document.getElementById('achievements-wrap').innerHTML = achs.length
    ? achs.map(a => `<span class="badge-ach">${a}</span>`).join('')
    : '<span style="font-size:0.8rem; color:#64748b;">Odigraj igre za odklepanje dosežkov!</span>';

  const hist = getHistory();
  const hList = document.getElementById('history-list');
  if (!hist.length) {
    hList.innerHTML = '<div style="color:#64748b; text-align:center; padding:12px;">Še ni zabeleženih iger.</div>';
  } else {
    hList.innerHTML = hist.map(g => {
      const dateStr = new Date(g.timestamp).toLocaleString('sl-SI', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' });
      const label = g.isOnline ? 'Spletna soba' : ({ easy: 'AI Lahka', medium: 'AI Srednja', hard: 'AI Težka' }[g.difficulty] || 'AI');
      return `<div class="history-item ${g.won ? 'win' : 'loss'}">
        <div><b>${g.won ? 'Zmaga' : 'Poraz'}</b> (${g.mode} igralci · ${label})<br><small style="color:#94a3b8;">${dateStr}</small></div>
        <div style="font-weight:800; color:${g.won ? '#4ade80' : '#f87171'};">${g.myScore} : ${g.oppScore}</div>
      </div>`;
    }).join('');
  }
}

async function loadCloudProfile() {
  if (!currentUser) return;
  const uid = currentUser.uid;
  try {
    const userSnap = await get(ref(db, `users/${uid}/stats`));
    if (userSnap.exists()) localStorage.setItem(`lustik_stats_${uid}`, JSON.stringify(userSnap.val()));
    const gamesSnap = await get(query(ref(db, `games/${uid}`), limitToLast(25)));
    if (gamesSnap.exists()) {
      localStorage.setItem(`lustik_history_${uid}`, JSON.stringify(Object.values(gamesSnap.val()).reverse()));
    }
  } catch (e) { console.warn(e); }
  refreshLocalProfile();
}

async function fetchLeaderboard() {
  const container = document.getElementById('leaderboard-list');
  container.innerHTML = 'Nalaganje lestvice...';
  try {
    const snap = await get(ref(db, 'users'));
    if (!snap.exists()) {
      container.innerHTML = '<div style="color:#94a3b8; text-align:center;">Lestvica je še prazna.</div>';
      return;
    }
    const players = Object.values(snap.val())
      .filter(u => u.stats && u.stats.played > 0)
      .sort((a, b) => (b.stats.won - a.stats.won) || (b.stats.totalPoints - a.stats.totalPoints))
      .slice(0, 10);

    container.innerHTML = players.map((p, i) => {
      const rate = Math.round((p.stats.won / p.stats.played) * 100);
      return `<div class="lb-row">
        <div class="lb-user">
          <b>#${i + 1}</b>
          <img src="${p.photoURL || GUEST_AVATAR}" alt="">
          <span>${p.name}</span>
        </div>
        <div><b>${p.stats.won} zmag</b> <small style="color:#94a3b8;">(${rate}% | ${p.stats.totalPoints || 0} t.)</small></div>
      </div>`;
    }).join('');
  } catch (e) {
    container.innerHTML = '<div style="color:#fca5a5;">Napaka pri nalaganju lestvice.</div>';
  }
}

/* =========================================================================
   MODALI IN ZAVIHKI
   ========================================================================= */
window.openModal = (tab) => {
  document.getElementById('main-overlay').style.display = 'flex';
  document.getElementById('gameover-overlay').style.display = 'none';
  window.switchTab(tab);
};

window.switchTab = (tab) => {
  ['menu', 'multiplayer', 'stats', 'leaderboard'].forEach(t => {
    document.getElementById('view-' + t).style.display = (t === tab) ? 'block' : 'none';
    document.getElementById('tab-' + t).classList.toggle('active', t === tab);
  });
  if (tab === 'stats') refreshLocalProfile();
  if (tab === 'leaderboard') fetchLeaderboard();
};

/* =========================================================================
   STANJE IGRE IN NARAVNO POSTAVLJANJE KART NA MIZO
   ========================================================================= */
const SUITS = ['♥', '♦', '♣', '♠'];
const RANKS = ['7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

let config = { mode: 4, diff: 'medium' };
let isOnline = false;
let mpMode = 4;
let mpRoomCode = null;
let mpRoomRef = null;
let mySeat = 0;
let isHost = false;
let roomPlayers = [];
let lastAnimatedTrickLen = 0;

let state = {
  deck: [],
  hands: [],
  scores: [],
  currentTrick: [],
  leadPlayer: 0,
  turnPlayer: 0,
  currentWinner: 0,
  isExtended: false,
  status: 'playing',
  statusText: ''
};
let busy = false;
let sessionSevens = 0;
let gameSaved = false;

window.selectOpt = (key, val, btn) => {
  config[key] = val;
  btn.parentElement.querySelectorAll('.btn-choice').forEach(b => b.classList.remove('selected'));
  btn.classList.add('selected');
};

window.selectMpMode = (val, btn) => {
  mpMode = val;
  btn.parentElement.querySelectorAll('.btn-choice').forEach(b => b.classList.remove('selected'));
  btn.classList.add('selected');
};

function createDeck(mode) {
  let d = [];
  for (let s of SUITS) {
    for (let r of RANKS) {
      if (mode === 3 && r === '8' && (s === '♣' || s === '♠')) continue;
      d.push({ suit: s, rank: r, isRed: (s === '♥' || s === '♦') });
    }
  }
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

function buildInitialGameState(mode, playersList) {
  const deck = createDeck(mode);
  const hands = Array.from({ length: mode }, () => []);
  for (let i = 0; i < 4; i++) {
    for (let p = 0; p < mode; p++) hands[p].push(deck.pop());
  }
  return {
    deck,
    hands,
    scores: mode === 4 ? [0, 0] : [0, 0, 0],
    currentTrick: [],
    leadPlayer: 0,
    turnPlayer: 0,
    currentWinner: 0,
    isExtended: false,
    status: 'playing',
    statusText: `${playersList[0].name} začne igro.`
  };
}

function getCardScatter(playerIdx, trickIndex) {
  const slot = getVisualSlot(playerIdx);
  const cycle = Math.floor(trickIndex / config.mode);
  const baseMap = {
    bottom: { x: 0,   y: 44,  rot: -3 },
    top:    { x: 0,   y: -44, rot: 4 },
    left:   { x: -64, y: 0,   rot: 11 },
    right:  { x: 64,  y: 0,   rot: -11 }
  };
  const b = baseMap[slot];
  const seed = (trickIndex * 37 + playerIdx * 13) % 19 - 9;
  const jitterX = seed * 1.4 + cycle * 8;
  const jitterY = ((seed * 7) % 13 - 6) + cycle * 6;
  const jitterRot = b.rot + seed * 1.3;
  return { x: Math.round(b.x + jitterX), y: Math.round(b.y + jitterY), rot: Math.round(jitterRot) };
}

/* =========================================================================
   LOKALNA IGRA PROTI AI
   ========================================================================= */
window.startLocalGame = async () => {
  if (mpRoomCode) await window.leaveMultiplayerRoom();
  isOnline = false;
  mySeat = 0;
  isHost = true;
  sessionSevens = 0;
  gameSaved = false;
  busy = false;
  lastAnimatedTrickLen = 0;

  document.getElementById('header-room-badge').style.display = 'none';
  document.getElementById('main-overlay').style.display = 'none';
  document.getElementById('gameover-overlay').style.display = 'none';

  const myName = currentUser ? currentUser.displayName.split(' ')[0] : 'Ti';
  const myPhoto = (currentUser && currentUser.photoURL) ? currentUser.photoURL : GUEST_AVATAR;

  if (config.mode === 4) {
    roomPlayers = [
      { name: myName, avatar: myPhoto, isBot: false },
      { name: AI_BOTS[1].name, avatar: AI_BOTS[1].avatar, isBot: true },
      { name: AI_BOTS[0].name, avatar: AI_BOTS[0].avatar, isBot: true },
      { name: AI_BOTS[2].name, avatar: AI_BOTS[2].avatar, isBot: true }
    ];
  } else {
    roomPlayers = [
      { name: myName, avatar: myPhoto, isBot: false },
      { name: AI_BOTS[1].name, avatar: AI_BOTS[1].avatar, isBot: true },
      { name: AI_BOTS[2].name, avatar: AI_BOTS[2].avatar, isBot: true }
    ];
  }

  state = buildInitialGameState(config.mode, roomPlayers);
  renderSeatsMeta();
  updateUI();
};

/* =========================================================================
   MULTIPLAYER SOBE (FIREBASE REALTIME DATABASE)
   ========================================================================= */
function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

window.createMultiplayerRoom = async () => {
  if (!currentUser) { alert("Najprej se prijavi z Google računom!"); return; }
  const code = generateRoomCode();
  const roomRef = ref(db, `rooms/${code}`);

  const hostPlayer = {
    uid: currentUser.uid,
    name: currentUser.displayName.split(' ')[0],
    avatar: currentUser.photoURL || GUEST_AVATAR,
    isBot: false
  };

  await set(roomRef, {
    code,
    hostUid: currentUser.uid,
    mode: mpMode,
    status: 'lobby',
    players: [hostPlayer],
    createdAt: Date.now()
  });

  attachToRoom(code);
};

window.joinMultiplayerRoom = async () => {
  if (!currentUser) { alert("Najprej se prijavi z Google računom!"); return; }
  const code = document.getElementById('join-code-input').value.trim().toUpperCase();
  if (code.length !== 4) { alert("Vnesi 4-mestno kodo sobe."); return; }

  const roomRef = ref(db, `rooms/${code}`);
  const snap = await get(roomRef);
  if (!snap.exists()) { alert("Soba s to kodo ne obstaja."); return; }

  const room = snap.val();
  if (room.status !== 'lobby') { alert("Igra v tej sobi se je že začela."); return; }

  const players = room.players || [];
  const existingIdx = players.findIndex(p => p.uid === currentUser.uid);

  if (existingIdx === -1) {
    if (players.length >= room.mode) { alert("Soba je že polna."); return; }
    players.push({
      uid: currentUser.uid,
      name: currentUser.displayName.split(' ')[0],
      avatar: currentUser.photoURL || GUEST_AVATAR,
      isBot: false
    });
    await update(roomRef, { players });
  }

  attachToRoom(code);
};

function attachToRoom(code) {
  if (mpRoomRef) off(mpRoomRef);
  mpRoomCode = code;
  mpRoomRef = ref(db, `rooms/${code}`);
  isOnline = true;
  lastAnimatedTrickLen = 0;

  document.getElementById('mp-setup-panel').style.display = 'none';
  document.getElementById('mp-lobby-panel').style.display = 'block';
  document.getElementById('lobby-code-display').textContent = code;

  const badge = document.getElementById('header-room-badge');
  badge.textContent = `SOBA: ${code}`;
  badge.style.display = 'inline-block';

  onValue(mpRoomRef, (snap) => {
    if (!snap.exists()) return;
    const room = snap.val();
    config.mode = room.mode;
    roomPlayers = room.players || [];
    isHost = (room.hostUid === currentUser.uid);

    const foundSeat = roomPlayers.findIndex(p => p.uid === currentUser.uid);
    if (foundSeat !== -1) mySeat = foundSeat;

    const seatsHtml = [];
    for (let i = 0; i < room.mode; i++) {
      const p = roomPlayers[i];
      const teamLabel = room.mode === 4 ? (i % 2 === 0 ? 'Ekipa A' : 'Ekipa B') : `Sedež ${i + 1}`;
      if (p) {
        seatsHtml.push(`<div class="seat-row"><span><b>${p.name}</b> ${p.uid === room.hostUid ? '👑' : ''}</span><span style="color:var(--gold)">${teamLabel}</span></div>`);
      } else {
        seatsHtml.push(`<div class="seat-row" style="opacity:0.5;"><span>Čakanje na igralca (ali AI)...</span><span>${teamLabel}</span></div>`);
      }
    }
    document.getElementById('lobby-seats-list').innerHTML = seatsHtml.join('');
    document.getElementById('btn-start-mp').style.display = isHost ? 'block' : 'none';

    if (room.status === 'playing' && room.gameState) {
      document.getElementById('main-overlay').style.display = 'none';
      document.getElementById('gameover-overlay').style.display = 'none';

      const gs = room.gameState;
      const prevLen = state.currentTrick ? state.currentTrick.length : 0;
      state = {
        deck: gs.deck || [],
        hands: Array.from({ length: room.mode }, (_, idx) => (gs.hands && gs.hands[idx]) ? gs.hands[idx] : []),
        scores: gs.scores || (room.mode === 4 ? [0, 0] : [0, 0, 0]),
        currentTrick: gs.currentTrick || [],
        leadPlayer: gs.leadPlayer || 0,
        turnPlayer: gs.turnPlayer || 0,
        currentWinner: gs.currentWinner || 0,
        isExtended: !!gs.isExtended,
        status: gs.status || 'playing',
        statusText: gs.statusText || ''
      };

      if (state.currentTrick.length > prevLen) playSound('card');

      renderSeatsMeta();
      updateUI();

      if (state.status === 'finished' && !gameSaved) {
        finishOnlineGameForClient();
      } else if (isHost && state.status === 'playing' && roomPlayers[state.turnPlayer]?.isBot) {
        setTimeout(() => {
          if (state.isExtended) aiDecideExtend(state.turnPlayer);
          else aiPlayTurn(state.turnPlayer);
        }, 800);
      }
    }
  });
}

window.hostStartMultiplayerGame = async () => {
  if (!isHost || !mpRoomRef) return;
  const filledPlayers = [...roomPlayers];
  let botIdx = 0;
  while (filledPlayers.length < config.mode) {
    const b = AI_BOTS[botIdx++ % AI_BOTS.length];
    filledPlayers.push({ uid: 'bot_' + botIdx, name: b.name + ' (AI)', avatar: b.avatar, isBot: true });
  }
  sessionSevens = 0;
  gameSaved = false;
  lastAnimatedTrickLen = 0;
  const initialGs = buildInitialGameState(config.mode, filledPlayers);
  await update(mpRoomRef, {
    status: 'playing',
    players: filledPlayers,
    gameState: initialGs
  });
};

window.leaveMultiplayerRoom = async () => {
  if (mpRoomRef) off(mpRoomRef);
  mpRoomCode = null;
  mpRoomRef = null;
  isOnline = false;
  document.getElementById('mp-setup-panel').style.display = 'block';
  document.getElementById('mp-lobby-panel').style.display = 'none';
  document.getElementById('header-room-badge').style.display = 'none';
};

async function syncStateToCloud() {
  if (!isOnline || !mpRoomRef) return;
  await update(mpRoomRef, { gameState: state });
}

/* =========================================================================
   PRAVILA IN POTEZE IGRE
   ========================================================================= */
function getLeadRank() { return state.currentTrick.length > 0 ? state.currentTrick[0].card.rank : null; }
function canExtend(p) {
  const lr = getLeadRank();
  return lr && state.hands[p] && state.hands[p].some(c => c.rank === lr || c.rank === '7');
}
function isCardPlayable(card) {
  if (!state.isExtended) return true;
  const lr = getLeadRank();
  return card.rank === lr || card.rank === '7';
}
function cardPoints(c) { return (c.rank === 'A' || c.rank === '10') ? 10 : 0; }
function trickPoints() { return state.currentTrick.reduce((s, x) => s + cardPoints(x.card), 0); }

window.playCard = async (player, idx) => {
  if (busy || player !== state.turnPlayer) return;
  if (isOnline && player !== mySeat && !roomPlayers[player]?.isBot) return;

  const card = state.hands[player][idx];
  if (!card || !isCardPlayable(card)) return;

  busy = true;
  playSound('card');
  if (player === mySeat && card.rank === '7') sessionSevens++;

  state.hands[player].splice(idx, 1);
  state.currentTrick.push({ player, card });

  const lr = getLeadRank();
  if (state.currentTrick.length === 1 || card.rank === lr || card.rank === '7') {
    state.currentWinner = player;
  }

  const n = config.mode;
  const nextP = (state.turnPlayer + 1) % n;

  if (state.currentTrick.length % n === 0) {
    if (canExtend(state.leadPlayer)) {
      state.turnPlayer = state.leadPlayer;
      state.isExtended = true;
      state.statusText = `${roomPlayers[state.leadPlayer].name} lahko podaljša štih ali ga pusti.`;
      busy = false;
      updateUI();
      if (isOnline) await syncStateToCloud();
      else if (state.leadPlayer !== mySeat) setTimeout(() => aiDecideExtend(state.leadPlayer), 750);
      return;
    } else {
      await finishTrick();
      return;
    }
  }

  state.turnPlayer = nextP;
  state.statusText = `Na vrsti: ${roomPlayers[state.turnPlayer].name}`;
  busy = false;
  updateUI();

  if (isOnline) {
    await syncStateToCloud();
  } else if (state.turnPlayer !== mySeat) {
    setTimeout(() => aiPlayTurn(state.turnPlayer), 650);
  }
};

window.humanPassTrick = async () => {
  if (busy || state.turnPlayer !== mySeat || !state.isExtended) return;
  busy = true;
  await finishTrick();
};

async function finishTrick() {
  const pts = trickPoints();
  const isLast = state.deck.length === 0 && state.hands.every(h => h.length === 0);
  const wonPts = pts + (isLast ? 10 : 0);

  state.statusText = `${roomPlayers[state.currentWinner].name} pobere štih (+${wonPts} točk)!`;
  updateUI();
  playSound('collect');

  const trickEl = document.getElementById('trick-cards');
  const dir = getSeatDirection(state.currentWinner);
  trickEl.style.transform = `translate(${dir.x}px, ${dir.y}px) scale(0.25)`;
  trickEl.style.opacity = '0';

  setTimeout(async () => {
    if (config.mode === 4) {
      state.scores[(state.currentWinner % 2 === 0) ? 0 : 1] += wonPts;
    } else {
      state.scores[state.currentWinner] += wonPts;
    }

    const n = config.mode;
    while (state.deck.length > 0 && state.hands[state.currentWinner].length < 4) {
      for (let i = 0; i < n; i++) {
        const p = (state.currentWinner + i) % n;
        if (state.deck.length > 0 && state.hands[p].length < 4) state.hands[p].push(state.deck.pop());
      }
    }

    trickEl.style.transition = 'none';
    trickEl.style.transform = 'translate(0,0) scale(1)';
    trickEl.style.opacity = '1';
    setTimeout(() => trickEl.style.transition = 'transform 0.55s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.5s ease', 50);

    state.currentTrick = [];
    lastAnimatedTrickLen = 0;
    state.isExtended = false;

    if (isLast) {
      state.status = 'finished';
      state.statusText = 'Konec igre!';
      busy = false;
      updateUI();
      if (isOnline) await syncStateToCloud();
      else await endLocalGame();
      return;
    }

    state.leadPlayer = state.currentWinner;
    state.turnPlayer = state.currentWinner;
    state.statusText = `Na vrsti: ${roomPlayers[state.turnPlayer].name}`;
    busy = false;
    updateUI();

    if (isOnline) {
      await syncStateToCloud();
    } else if (state.turnPlayer !== mySeat) {
      setTimeout(() => aiPlayTurn(state.turnPlayer), 650);
    }
  }, 650);
}

/* =========================================================================
   UMETNA INTELIGENCA (AI)
   ========================================================================= */
function isPartner(p1, p2) { return config.mode === 4 && (p1 % 2 === p2 % 2); }

function aiDecideExtend(player) {
  const pts = trickPoints();
  const teamWin = (state.currentWinner === player) || isPartner(player, state.currentWinner);
  const lr = getLeadRank();
  const valid = state.hands[player].map((c, idx) => ({ c, idx })).filter(x => x.c.rank === lr || x.c.rank === '7');

  if (teamWin) { finishTrick(); return; }
  const nonSeven = valid.find(x => x.c.rank === lr);
  if (nonSeven) window.playCard(player, nonSeven.idx);
  else if (pts >= 10 && config.diff !== 'easy') window.playCard(player, valid[0].idx);
  else finishTrick();
}

function aiPlayTurn(player) {
  const hand = state.hands[player];
  if (!hand || !hand.length) return;
  const valid = hand.map((_, i) => i).filter(i => isCardPlayable(hand[i]));

  if (!isOnline && config.diff === 'easy') {
    window.playCard(player, valid[Math.floor(Math.random() * valid.length)]);
    return;
  }

  const lr = getLeadRank();
  const pts = trickPoints();
  const teamWin = state.currentTrick.length > 0 && (state.currentWinner === player || isPartner(player, state.currentWinner));

  if (state.currentTrick.length === 0) {
    const safe = valid.find(i => cardPoints(hand[i]) === 0 && hand[i].rank !== '7');
    if (safe !== undefined) { window.playCard(player, safe); return; }
    const no7 = valid.find(i => hand[i].rank !== '7');
    window.playCard(player, no7 !== undefined ? no7 : valid[0]);
    return;
  }

  if (teamWin) {
    const ptCard = valid.find(i => cardPoints(hand[i]) > 0);
    if (ptCard !== undefined && (config.diff === 'hard' || state.currentTrick.length === config.mode - 1)) {
      window.playCard(player, ptCard); return;
    }
    const trash = valid.find(i => cardPoints(hand[i]) === 0 && hand[i].rank !== '7');
    window.playCard(player, trash !== undefined ? trash : valid[0]);
    return;
  }

  if (pts >= 10 || (config.diff === 'hard' && Math.random() > 0.4)) {
    const match = valid.find(i => hand[i].rank === lr);
    if (match !== undefined) { window.playCard(player, match); return; }
    const seven = valid.find(i => hand[i].rank === '7');
    if (seven !== undefined && pts >= 10) { window.playCard(player, seven); return; }
  }

  const trash = valid.find(i => cardPoints(hand[i]) === 0 && hand[i].rank !== '7');
  window.playCard(player, trash !== undefined ? trash : valid[0]);
}

/* =========================================================================
   PRIKAZ MIZE IN ROTACIJA SEDEŽEV GLEDE NA IGRALCA
   ========================================================================= */
function getVisualSlot(playerIdx) {
  const n = config.mode;
  const rel = (playerIdx - mySeat + n) % n;
  if (rel === 0) return 'bottom';
  if (n === 4) return ['bottom', 'left', 'top', 'right'][rel];
  return ['bottom', 'left', 'right'][rel];
}

function getSeatDirection(playerIdx) {
  const s = getVisualSlot(playerIdx);
  if (s === 'bottom') return { x: 0, y: 180 };
  if (s === 'top') return { x: 0, y: -180 };
  if (s === 'left') return { x: -260, y: 0 };
  return { x: 260, y: 0 };
}

function renderSeatsMeta() {
  document.getElementById('seat-top').style.display = (config.mode === 4) ? 'flex' : 'none';
  if (!roomPlayers.length) return;

  for (let p = 0; p < config.mode; p++) {
    const slot = getVisualSlot(p);
    const info = roomPlayers[p];
    if (!info) continue;
    document.getElementById('name-' + slot).textContent = info.name;
    document.getElementById('avatar-' + slot).src = info.avatar || GUEST_AVATAR;

    if (p === mySeat) {
      document.getElementById('role-' + slot).textContent = currentUser ? 'Ti' : 'Gost';
    } else if (config.mode === 4 && isPartner(p, mySeat)) {
      document.getElementById('role-' + slot).textContent = 'Tvoj partner';
    } else {
      document.getElementById('role-' + slot).textContent = 'Nasprotnik';
    }
  }
}

function renderCardHTML(card, playable = false, idx = -1) {
  const isPt = cardPoints(card) > 0;
  const cls = `card ${card.isRed ? 'red' : 'black'} ${isPt ? 'point-card' : ''} ${playable ? 'playable' : (state.turnPlayer === mySeat ? 'disabled' : '')}`;
  const click = playable ? `onclick="playCard(${mySeat}, ${idx})"` : '';
  return `<div class="${cls}" ${click}>
    <div class="card-corner"><span>${card.rank}</span><small>${card.suit}</small></div>
    <div class="card-center">${card.suit}</div>
    <div class="card-corner card-bottom"><span>${card.rank}</span><small>${card.suit}</small></div>
  </div>`;
}

function updateUI() {
  document.getElementById('status-bar').textContent = state.statusText;
  document.getElementById('deck-count').textContent = state.deck.length;
  document.getElementById('deck-stack').style.opacity = state.deck.length > 0 ? '1' : '0.35';
  document.getElementById('trick-pts-badge').textContent = `Štih: ${trickPoints()} t.`;

  const sb = document.getElementById('scoreboard');
  if (config.mode === 4) {
    const myTeam = mySeat % 2;
    const oppTeam = 1 - myTeam;
    sb.innerHTML = `<span>Vaša ekipa: <b style="color:var(--gold)">${state.scores[myTeam]}</b></span> <span>Nasprotnika: <b>${state.scores[oppTeam]}</b></span>`;
  } else {
    sb.innerHTML = roomPlayers.map((p, i) => `<span>${p.name}: <b style="${i === mySeat ? 'color:var(--gold)' : ''}">${state.scores[i]}</b></span>`).join(' ');
  }

  document.getElementById('btn-pass').style.display = (state.turnPlayer === mySeat && state.isExtended && !busy) ? 'inline-block' : 'none';

  ['bottom', 'left', 'top', 'right'].forEach(s => {
    document.getElementById('pill-' + s).classList.remove('active', 'holding-trick');
  });
  document.getElementById('pill-' + getVisualSlot(state.turnPlayer)).classList.add('active');
  if (state.currentTrick.length > 0) {
    document.getElementById('pill-' + getVisualSlot(state.currentWinner)).classList.add('holding-trick');
  }

  for (let p = 0; p < config.mode; p++) {
    const slot = getVisualSlot(p);
    const el = document.getElementById('hand-' + slot);
    const hand = state.hands[p] || [];
    if (p === mySeat) {
      el.innerHTML = hand.map((c, i) => renderCardHTML(c, (state.turnPlayer === mySeat && !busy && isCardPlayable(c)), i)).join('');
    } else {
      el.innerHTML = hand.map(() => `<div class="card-back"></div>`).join('');
    }
  }

  const trickContainer = document.getElementById('trick-cards');
  const currentLen = state.currentTrick.length;
  if (currentLen < lastAnimatedTrickLen) lastAnimatedTrickLen = 0;

  trickContainer.innerHTML = state.currentTrick.map((item, idx) => {
    const pos = getCardScatter(item.player, idx);
    const slot = getVisualSlot(item.player);
    const isNew = idx >= lastAnimatedTrickLen;
    const animClass = isNew ? `anim-${slot}` : '';
    const isPt = cardPoints(item.card) > 0;
    const styleStr = `z-index:${idx + 1}; --tx:${pos.x}px; --ty:${pos.y}px; --rot:${pos.rot}deg; transform: translate(${pos.x}px, ${pos.y}px) rotate(${pos.rot}deg);`;

    return `<div class="card played-card ${item.card.isRed ? 'red' : 'black'} ${isPt ? 'point-card' : ''} ${animClass}" style="${styleStr}">
      <div class="card-corner"><span>${item.card.rank}</span><small>${item.card.suit}</small></div>
      <div class="card-center">${item.card.suit}</div>
      <div class="card-corner card-bottom"><span>${item.card.rank}</span><small>${item.card.suit}</small></div>
    </div>`;
  }).join('');

  lastAnimatedTrickLen = currentLen;
}

/* =========================================================================
   KONEC IGRE IN ZAPIS V BAZO
   ========================================================================= */
async function saveGameOutcome(won, myScore, oppScore, msg) {
  if (gameSaved) return;
  gameSaved = true;

  const keys = getKeys();
  const prevStats = getStats();
  const prevAchs = computeAchievements(prevStats);

  const newStats = {
    played: prevStats.played + 1,
    won: prevStats.won + (won ? 1 : 0),
    totalPoints: (prevStats.totalPoints || 0) + myScore,
    currentStreak: won ? (prevStats.currentStreak || 0) + 1 : 0,
    bestStreak: Math.max(prevStats.bestStreak || 0, won ? (prevStats.currentStreak || 0) + 1 : 0),
    sevensPlayed: (prevStats.sevensPlayed || 0) + sessionSevens
  };
  localStorage.setItem(keys.stats, JSON.stringify(newStats));

  const gameRecord = {
    timestamp: Date.now(),
    mode: config.mode,
    difficulty: isOnline ? 'online' : config.diff,
    isOnline,
    myScore,
    oppScore,
    won
  };
  const hist = getHistory();
  hist.unshift(gameRecord);
  localStorage.setItem(keys.history, JSON.stringify(hist.slice(0, 30)));

  const newAchs = computeAchievements(newStats).filter(a => !prevAchs.includes(a));
  document.getElementById('go-new-badges').innerHTML = newAchs.length
    ? '<div style="font-size:0.85rem; color:#94a3b8; margin-bottom:4px;">Novi dosežki:</div>' + newAchs.map(a => `<span class="badge-ach">${a}</span>`).join('')
    : '';

  refreshLocalProfile();

  if (currentUser) {
    const uid = currentUser.uid;
    try {
      await push(ref(db, `games/${uid}`), gameRecord);
      await set(ref(db, `users/${uid}`), {
        name: currentUser.displayName || 'Igralec',
        photoURL: currentUser.photoURL || '',
        stats: newStats,
        lastPlayed: Date.now()
      });
    } catch (e) { console.warn(e); }
  }

  if (won) playSound('win');
  document.getElementById('go-title').textContent = won ? '🏆 Čestitke, zmagal si!' : 'Konec igre';
  document.getElementById('go-summary').innerHTML = msg;
  document.getElementById('gameover-overlay').style.display = 'flex';
}

async function endLocalGame() {
  let won = false, myScore = state.scores[0], oppScore = 0, msg = '';
  if (config.mode === 4) {
    oppScore = state.scores[1];
    won = myScore > oppScore;
    msg = `Vaša ekipa: <b>${myScore} točk</b><br>Nasprotnika: <b>${oppScore} točk</b>`;
  } else {
    oppScore = Math.max(state.scores[1], state.scores[2]);
    won = myScore > oppScore;
    msg = roomPlayers.map((p, i) => `${p.name}: <b>${state.scores[i]}</b>`).join(' | ');
  }
  await saveGameOutcome(won, myScore, oppScore, msg);
}

async function finishOnlineGameForClient() {
  let won = false, myScore = 0, oppScore = 0, msg = '';
  if (config.mode === 4) {
    const myTeam = mySeat % 2;
    myScore = state.scores[myTeam];
    oppScore = state.scores[1 - myTeam];
    won = myScore > oppScore;
    msg = `Vaša ekipa: <b>${myScore} točk</b><br>Nasprotnika: <b>${oppScore} točk</b>`;
  } else {
    myScore = state.scores[mySeat];
    const others = state.scores.filter((_, i) => i !== mySeat);
    oppScore = Math.max(...others);
    won = myScore > oppScore;
    msg = roomPlayers.map((p, i) => `${p.name}: <b>${state.scores[i]}</b>`).join(' | ');
  }
  await saveGameOutcome(won, myScore, oppScore, msg);
}

window.handlePlayAgain = () => {
  if (isOnline) {
    if (isHost) window.hostStartMultiplayerGame();
    else alert("Počakaj, da gostitelj sobe začne novo igro.");
  } else {
    window.startLocalGame();
  }
};

refreshLocalProfile();
