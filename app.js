import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getAuth, signInWithPopup, GoogleAuthProvider, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import { getDatabase, ref, set, get, push, update, onValue, off } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyAw_E-qv9AsVUH5hevhHUIW9bm1re5kAGo",
  authDomain: "lustik-c5cb0.firebaseapp.com",
  databaseURL: "https://lustik-c5cb0-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "lustik-c5cb0",
  storageBucket: "lustik-c5cb0.firebasestorage.app",
  messagingSenderId: "668349488648",
  appId: "1:668349488648:web:7a2ec3c0609802c5aafbbd"
};

let auth = null, db = null, provider = null;
try {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getDatabase(app);
  provider = new GoogleAuthProvider();
} catch (e) {
  console.warn("Firebase ni na voljo:", e);
}

const DEFAULT_GUEST_AVATAR = "https://randomuser.me/api/portraits/men/85.jpg";
const AI_PROFILES = [
  { name: "Ti", avatar: DEFAULT_GUEST_AVATAR },
  { name: "Luka", avatar: "https://randomuser.me/api/portraits/men/32.jpg" },
  { name: "Ana", avatar: "https://randomuser.me/api/portraits/women/44.jpg" },
  { name: "Maja", avatar: "https://randomuser.me/api/portraits/women/68.jpg" }
];

let currentUser = null;
let soundEnabled = true;
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

window.toggleSound = function () {
  soundEnabled = !soundEnabled;
  document.getElementById("btn-sound").textContent = soundEnabled ? "🔊" : "🔇";
};

function playSound(type) {
  if (!soundEnabled) return;
  if (audioCtx.state === "suspended") audioCtx.resume();
  const now = audioCtx.currentTime;
  if (type === "card") {
    const bufferSize = audioCtx.sampleRate * 0.08;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;
    const filter = audioCtx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1100;
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    noise.start(now);
  } else if (type === "collect") {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.18);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.18);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  } else if (type === "win") {
    [440, 554.37, 659.25, 880].forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "triangle";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.15, now + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.01, now + i * 0.11 + 0.35);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.35);
    });
  }
}

/* --- ILUSTRACIJE PRAVIH KART (Kralj, Dama, Fant, As in mreža znakov) --- */
function getCardSVG(rank, suit, isRed) {
  const main = isRed ? "#b91c1c" : "#1e293b";
  const accent = "#d97706";
  const skin = "#fde68a";
  if (rank === "A") {
    return `<svg viewBox="0 0 80 110">
      <circle cx="40" cy="55" r="26" fill="none" stroke="${accent}" stroke-width="1.5" stroke-dasharray="3 2"/>
      <circle cx="40" cy="55" r="21" fill="none" stroke="${main}" stroke-width="1"/>
      <text x="40" y="67" text-anchor="middle" font-size="38" fill="${main}" font-family="Georgia,serif">${suit}</text>
    </svg>`;
  }
  if (rank === "K") {
    return `<svg viewBox="0 0 80 110">
      <rect x="6" y="6" width="68" height="98" rx="4" fill="none" stroke="${accent}" stroke-width="1.2"/>
      <path d="M22 32 L28 16 L40 26 L52 16 L58 32 Z" fill="${accent}" stroke="${main}" stroke-width="1.2"/>
      <circle cx="40" cy="44" r="12" fill="${skin}" stroke="${main}" stroke-width="1.3"/>
      <path d="M29 48 Q40 62 51 48 L48 58 Q40 66 32 58 Z" fill="${main}"/>
      <circle cx="36" cy="42" r="1.4" fill="${main}"/><circle cx="44" cy="42" r="1.4" fill="${main}"/>
      <path d="M18 96 L24 62 L56 62 L62 96 Z" fill="${main}"/>
      <path d="M32 62 L40 82 L48 62 Z" fill="${accent}"/>
      <text x="40" y="92" text-anchor="middle" font-size="14" fill="#fff">${suit}</text>
    </svg>`;
  }
  if (rank === "Q") {
    return `<svg viewBox="0 0 80 110">
      <rect x="6" y="6" width="68" height="98" rx="4" fill="none" stroke="${accent}" stroke-width="1.2"/>
      <path d="M25 30 L32 18 L40 26 L48 18 L55 30 Z" fill="${accent}" stroke="${main}" stroke-width="1.2"/>
      <path d="M25 32 Q20 55 27 64 L53 64 Q60 55 55 32 Z" fill="${accent}"/>
      <circle cx="40" cy="44" r="11.5" fill="${skin}" stroke="${main}" stroke-width="1.3"/>
      <circle cx="36" cy="42" r="1.3" fill="${main}"/><circle cx="44" cy="42" r="1.3" fill="${main}"/>
      <path d="M37 49 Q40 52 43 49" fill="none" stroke="${main}" stroke-width="1.2"/>
      <path d="M20 96 L27 62 L53 62 L60 96 Z" fill="${main}"/>
      <circle cx="40" cy="78" r="8" fill="#fff"/>
      <text x="40" y="83" text-anchor="middle" font-size="13" fill="${main}">${suit}</text>
    </svg>`;
  }
  return `<svg viewBox="0 0 80 110">
    <rect x="6" y="6" width="68" height="98" rx="4" fill="none" stroke="${accent}" stroke-width="1.2"/>
    <path d="M24 31 Q40 16 56 31 Z" fill="${main}"/>
    <rect x="22" y="29" width="36" height="4" rx="2" fill="${accent}"/>
    <circle cx="40" cy="45" r="11.5" fill="${skin}" stroke="${main}" stroke-width="1.3"/>
    <circle cx="36" cy="43" r="1.3" fill="${main}"/><circle cx="44" cy="43" r="1.3" fill="${main}"/>
    <path d="M37 50 L43 50" stroke="${main}" stroke-width="1.3"/>
    <path d="M20 96 L26 62 L54 62 L60 96 Z" fill="${accent}"/>
    <path d="M30 62 L40 96 L50 62 Z" fill="${main}"/>
    <text x="40" y="82" text-anchor="middle" font-size="14" fill="#fff">${suit}</text>
  </svg>`;
}

function renderCardInner(card) {
  const corners = `
    <div class="card-corner top-left"><span class="card-rank">${card.rank}</span><span class="card-suit-sm">${card.suit}</span></div>
    <div class="card-corner bottom-right"><span class="card-rank">${card.rank}</span><span class="card-suit-sm">${card.suit}</span></div>
  `;
  if (["K", "Q", "J", "A"].includes(card.rank)) {
    return `${corners}<div class="card-art-box">${getCardSVG(card.rank, card.suit, card.isRed)}</div>`;
  }
  const s = card.suit;
  if (card.rank === "7") {
    return `${corners}<div class="pip-grid pips-7">
      <span>${s}</span><span>${s}</span>
      <span>${s}</span><span>${s}</span>
      <span class="pip-flip">${s}</span><span class="pip-flip">${s}</span>
      <div class="pip-center-top">${s}</div>
    </div>`;
  }
  if (card.rank === "8") {
    return `${corners}<div class="pip-grid pips-8">
      <span>${s}</span><span>${s}</span>
      <span>${s}</span><span>${s}</span>
      <span class="pip-flip">${s}</span><span class="pip-flip">${s}</span>
      <span class="pip-flip">${s}</span><span class="pip-flip">${s}</span>
    </div>`;
  }
  if (card.rank === "9") {
    return `${corners}<div class="pip-grid pips-9">
      <span>${s}</span><span>${s}</span>
      <span>${s}</span><span>${s}</span>
      <span class="pip-flip">${s}</span><span class="pip-flip">${s}</span>
      <span class="pip-flip">${s}</span><span class="pip-flip">${s}</span>
      <div class="pip-center-mid">${s}</div>
    </div>`;
  }
  return `${corners}<div class="pip-grid pips-10">
    <span>${s}</span><span>${s}</span>
    <span>${s}</span><span>${s}</span>
    <span class="pip-flip">${s}</span><span class="pip-flip">${s}</span>
    <span class="pip-flip">${s}</span><span class="pip-flip">${s}</span>
    <div class="pip-center-top">${s}</div>
    <div class="pip-center-bot">${s}</div>
  </div>`;
}
/* --- PRIJAVE, STATISTIKA IN LESTVICA --- */
function getLocalStats() {
  return JSON.parse(localStorage.getItem("lustik_pro_stats") || '{"played":0,"won":0,"points":0,"streak":0,"bestStreak":0,"sevens":0,"history":[]}');
}
function saveLocalStats(st) {
  localStorage.setItem("lustik_pro_stats", JSON.stringify(st));
}

window.loginGoogle = async function () {
  if (!auth) return alert("Firebase ni inicializiran.");
  try { await signInWithPopup(auth, provider); } catch (e) { alert("Napaka pri prijavi: " + e.message); }
};
window.logoutGoogle = async function () {
  if (auth) await signOut(auth);
};

if (auth) {
  onAuthStateChanged(auth, async (user) => {
    currentUser = user;
    const loginBtn = document.getElementById("btn-login");
    const logoutBtn = document.getElementById("btn-logout");
    const statusTxt = document.getElementById("auth-status-text");
    const mpWarn = document.getElementById("mp-auth-warning");
    if (user) {
      loginBtn.style.display = "none";
      logoutBtn.style.display = "inline-block";
      statusTxt.textContent = `Prijavljen kot ${user.displayName}`;
      if (mpWarn) mpWarn.style.display = "none";
      document.getElementById("name-bottom").textContent = user.displayName.split(" ")[0];
      document.getElementById("role-bottom").textContent = "Prijavljen igralec";
      document.getElementById("avatar-bottom").src = user.photoURL || DEFAULT_GUEST_AVATAR;
      await syncUserCloudData();
    } else {
      loginBtn.style.display = "inline-flex";
      logoutBtn.style.display = "none";
      statusTxt.textContent = "Prijavi se z Google računom za beleženje vseh iger, lestvico in spletne sobe.";
      if (mpWarn) mpWarn.style.display = "block";
      document.getElementById("name-bottom").textContent = "Ti";
      document.getElementById("role-bottom").textContent = "Gost";
      document.getElementById("avatar-bottom").src = DEFAULT_GUEST_AVATAR;
    }
    renderStatsUI();
  });
}

async function syncUserCloudData() {
  if (!currentUser || !db) return;
  const userRef = ref(db, `users/${currentUser.uid}`);
  const snap = await get(userRef);
  const local = getLocalStats();
  if (snap.exists()) {
    const cloud = snap.val();
    const merged = {
      played: Math.max(local.played, cloud.played || 0),
      won: Math.max(local.won, cloud.won || 0),
      points: Math.max(local.points, cloud.points || 0),
      streak: Math.max(local.streak, cloud.streak || 0),
      bestStreak: Math.max(local.bestStreak, cloud.bestStreak || 0),
      sevens: Math.max(local.sevens, cloud.sevens || 0),
      history: local.history || []
    };
    saveLocalStats(merged);
    await update(userRef, {
      name: currentUser.displayName,
      photo: currentUser.photoURL || DEFAULT_GUEST_AVATAR,
      played: merged.played, won: merged.won, points: merged.points,
      bestStreak: merged.bestStreak, sevens: merged.sevens
    });
  } else {
    await set(userRef, {
      name: currentUser.displayName,
      photo: currentUser.photoURL || DEFAULT_GUEST_AVATAR,
      played: local.played, won: local.won, points: local.points,
      bestStreak: local.bestStreak, sevens: local.sevens
    });
  }
}

async function recordFinishedGame(won, myPoints, oppPoints, modeLabel, sevensPlayedInGame) {
  const st = getLocalStats();
  st.played++;
  if (won) {
    st.won++;
    st.streak++;
    if (st.streak > st.bestStreak) st.bestStreak = st.streak;
  } else {
    st.streak = 0;
  }
  st.points += myPoints;
  st.sevens += sevensPlayedInGame;
  const entry = {
    date: new Date().toLocaleDateString("sl-SI"),
    won, myPoints, oppPoints, mode: modeLabel
  };
  st.history = [entry, ...(st.history || [])].slice(0, 20);
  saveLocalStats(st);

  if (currentUser && db) {
    try {
      await update(ref(db, `users/${currentUser.uid}`), {
        name: currentUser.displayName,
        photo: currentUser.photoURL || DEFAULT_GUEST_AVATAR,
        played: st.played, won: st.won, points: st.points,
        bestStreak: st.bestStreak, sevens: st.sevens
      });
      await push(ref(db, `games/${currentUser.uid}`), { ...entry, ts: Date.now() });
    } catch (e) { console.warn(e); }
  }
  return st;
}

function getUnlockedBadges(st) {
  const badges = [];
  if (st.won >= 1) badges.push("🏅 Prva zmaga");
  if (st.bestStreak >= 3) badges.push("🔥 Vroč niz (3x)");
  if (st.sevens >= 10) badges.push("7️⃣ Mojster sedmic");
  if (st.points >= 250) badges.push("💎 Zbiralec točk");
  if (st.played >= 10) badges.push("🃏 Veteran mize");
  return badges;
}

function renderStatsUI() {
  const st = getLocalStats();
  document.getElementById("kpi-played").textContent = st.played;
  document.getElementById("kpi-won").textContent = st.won;
  document.getElementById("kpi-rate").textContent = (st.played ? Math.round((st.won / st.played) * 100) : 0) + "%";
  document.getElementById("kpi-pts").textContent = st.points;
  document.getElementById("kpi-streak").textContent = st.bestStreak;
  document.getElementById("kpi-sevens").textContent = st.sevens;

  const badges = getUnlockedBadges(st);
  document.getElementById("achievements-wrap").innerHTML = badges.length
    ? badges.map(b => `<span class="badge-ach">${b}</span>`).join("")
    : `<span style="font-size:0.8rem; color:#94a3b8;">Odigraj prvo igro za odklep dosežkov.</span>`;

  const hist = st.history || [];
  document.getElementById("history-list").innerHTML = hist.length
    ? hist.map(h => `<div class="history-item ${h.won ? "win" : "loss"}">
        <span><b>${h.won ? "Zmaga" : "Poraz"}</b> (${h.mode}) — ${h.date}</span>
        <span><b>${h.myPoints}</b> : ${h.oppPoints}</span>
      </div>`).join("")
    : `<div style="font-size:0.82rem; color:#94a3b8; text-align:center;">Še ni zabeleženih iger.</div>`;
}

async function loadLeaderboard() {
  const el = document.getElementById("leaderboard-list");
  if (!db) { el.innerHTML = "Lestvica zahteva povezavo s Firebase."; return; }
  el.innerHTML = "Nalaganje lestvice...";
  try {
    const snap = await get(ref(db, "users"));
    if (!snap.exists()) { el.innerHTML = "Še ni vpisanih igralcev."; return; }
    const arr = Object.values(snap.val())
      .filter(u => u && u.name)
      .sort((a, b) => (b.won || 0) - (a.won || 0) || (b.points || 0) - (a.points || 0))
      .slice(0, 10);
    el.innerHTML = arr.map((u, idx) => `
      <div class="lb-row">
        <div class="lb-user">
          <b>#${idx + 1}</b>
          <img src="${u.photo || DEFAULT_GUEST_AVATAR}" alt="" />
          <span>${u.name}</span>
        </div>
        <span><b>${u.won || 0}</b> zmag (${u.points || 0} t.)</span>
      </div>`).join("");
  } catch (e) { el.innerHTML = "Napaka pri nalaganju lestvice."; }
}

/* --- NAVIGACIJA MENIJA --- */
window.openModal = function (tab = "menu") {
  document.getElementById("main-overlay").style.display = "flex";
  document.getElementById("gameover-overlay").style.display = "none";
  switchTab(tab);
};

window.switchTab = function (tab) {
  ["menu", "multiplayer", "stats", "leaderboard"].forEach(t => {
    document.getElementById("tab-" + t).classList.toggle("active", t === tab);
    document.getElementById("view-" + t).style.display = t === tab ? "block" : "none";
  });
  if (tab === "stats") renderStatsUI();
  if (tab === "leaderboard") loadLeaderboard();
};

/* --- LOGIKA IGRE LUŠTIK & ANIMACIJA KUPA NA SREDINI --- */
const SUITS = ["♥", "♦", "♣", "♠"];
const RANKS = ["7", "8", "9", "10", "J", "Q", "K", "A"];
let config = { mode: 4, diff: "medium", mpMode: 4 };
let state = {
  isMp: false, roomCode: null, mySeat: 0, hostUid: null,
  deck: [], hands: [], scores: [], trick: [],
  lead: 0, turn: 0, winner: 0, extended: false,
  busy: false, sevensCount: 0, seatsInfo: []
};
let roomUnsub = null;

window.selectOpt = function (key, val, btn) {
  config[key] = val;
  btn.parentElement.querySelectorAll(".btn-choice").forEach(b => b.classList.remove("selected"));
  btn.classList.add("selected");
};

window.selectMpMode = function (val, btn) {
  config.mpMode = val;
  btn.parentElement.querySelectorAll(".btn-choice").forEach(b => b.classList.remove("selected"));
  btn.classList.add("selected");
};

function buildDeck(mode) {
  const d = [];
  for (const s of SUITS) {
    for (const r of RANKS) {
      if (mode === 3 && r === "8" && (s === "♣" || s === "♠")) continue;
      d.push({ suit: s, rank: r, isRed: s === "♥" || s === "♦" });
    }
  }
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

function getSlotForSeat(seat) {
  const n = config.mode;
  const rel = (seat - state.mySeat + n) % n;
  if (rel === 0) return "bottom";
  if (n === 4) return ["bottom", "left", "top", "right"][rel];
  return ["bottom", "left", "right"][rel];
}

function getDirectionOffset(slot) {
  if (slot === "bottom") return { x: 0, y: 170 };
  if (slot === "top") return { x: 0, y: -170 };
  if (slot === "left") return { x: -240, y: 0 };
  return { x: 240, y: 0 };
}

function getLeadRank() {
  return state.trick.length > 0 ? state.trick[0].card.rank : null;
}

function isCardPlayable(seat, card) {
  if (!state.extended) return true;
  const lr = getLeadRank();
  return card.rank === lr || card.rank === "7";
}

function canExtend(seat) {
  const lr = getLeadRank();
  return lr && (state.hands[seat] || []).some(c => c.rank === lr || c.rank === "7");
}

function cardPoints(c) {
  return c.rank === "A" || c.rank === "10" ? 10 : 0;
}

function trickPoints() {
  return state.trick.reduce((s, item) => s + cardPoints(item.card), 0);
}

window.startLocalGame = function () {
  if (roomUnsub) { roomUnsub(); roomUnsub = null; }
  state.isMp = false;
  state.roomCode = null;
  state.mySeat = 0;
  document.getElementById("header-room-badge").style.display = "none";
  document.getElementById("main-overlay").style.display = "none";
  document.getElementById("gameover-overlay").style.display = "none";

  const n = config.mode;
  const deck = buildDeck(n);
  const hands = Array.from({ length: n }, () => []);
  for (let r = 0; r < 4; r++) {
    for (let p = 0; p < n; p++) hands[p].push(deck.pop());
  }

  state = {
    ...state,
    deck, hands,
    scores: n === 4 ? [0, 0] : [0, 0, 0],
    trick: [], lead: 0, turn: 0, winner: 0,
    extended: false, busy: false, sevensCount: 0,
    seatsInfo: Array.from({ length: n }, (_, i) => ({
      name: i === 0 ? (currentUser ? currentUser.displayName.split(" ")[0] : "Ti") : AI_PROFILES[i].name,
      avatar: i === 0 && currentUser ? (currentUser.photoURL || DEFAULT_GUEST_AVATAR) : AI_PROFILES[i].avatar,
      isAi: i !== 0
    }))
  };
  setupTableSeats();
  renderBoard("Ti si na vrsti — vrzi karto.", true);
};

function setupTableSeats() {
  const n = config.mode;
  document.getElementById("seat-top").style.display = n === 4 ? "flex" : "none";
  for (let s = 0; s < n; s++) {
    const slot = getSlotForSeat(s);
    const info = state.seatsInfo[s] || AI_PROFILES[s];
    document.getElementById("name-" + slot).textContent = info.name;
    document.getElementById("avatar-" + slot).src = info.avatar || DEFAULT_GUEST_AVATAR;
    if (slot !== "bottom") {
      const isPartner = n === 4 && (s % 2 === state.mySeat % 2);
      document.getElementById("role-" + slot).textContent = isPartner ? "Tvoj partner" : "Nasprotnik";
    }
  }
}

window.playMyCard = function (idx) {
  if (state.busy || state.turn !== state.mySeat) return;
  const card = state.hands[state.mySeat][idx];
  if (!card || !isCardPlayable(state.mySeat, card)) return;
  executePlayCard(state.mySeat, idx);
};

window.humanPassTrick = function () {
  if (state.busy || state.turn !== state.mySeat || !state.extended) return;
  executeFinishTrick();
};

function executePlayCard(seat, cardIdx) {
  state.busy = true;
  const card = state.hands[seat].splice(cardIdx, 1)[0];
  if (seat === state.mySeat && card.rank === "7") state.sevensCount++;

  // Realističen naključen zamik in zasuk za kupček na sredini mize
  const rot = Math.round((Math.random() * 26) - 13);
  const tx = Math.round((Math.random() * 22) - 11);
  const ty = Math.round((Math.random() * 18) - 9);
  state.trick.push({ seat, card, rot, tx, ty });

  const lr = getLeadRank();
  if (state.trick.length === 1 || card.rank === lr || card.rank === "7") {
    state.winner = seat;
  }

  playSound("card");
  const n = config.mode;

  if (state.trick.length % n === 0) {
    if (canExtend(state.lead)) {
      state.turn = state.lead;
      state.extended = true;
      state.busy = false;
      const leaderName = state.seatsInfo[state.lead].name;
      renderBoard(state.lead === state.mySeat ? "Lahko podaljšaš štih (enaka karta ali 7) ali ga pustiš." : `${leaderName} razmišlja o podaljšanju...`, true);
      if (state.isMp) pushMpState();
      else if (state.seatsInfo[state.turn].isAi) setTimeout(() => aiDecideExtend(state.turn), 850);
      return;
    } else {
      renderBoard(`${state.seatsInfo[state.winner].name} pobere štih!`, true);
      if (state.isMp) pushMpState();
      setTimeout(() => executeFinishTrick(), 850);
      return;
    }
  }

  state.turn = (seat + 1) % n;
  state.busy = false;
  renderBoard(`Na vrsti je: ${state.seatsInfo[state.turn].name}`, true);

  if (state.isMp) {
    pushMpState();
  } else if (state.seatsInfo[state.turn].isAi) {
    setTimeout(() => aiTakeTurn(state.turn), 720);
  }
}

function executeFinishTrick() {
  state.busy = true;
  const pts = trickPoints();
  const isLast = state.deck.length === 0 && state.hands.every(h => h.length === 0);
  const wonPts = pts + (isLast ? 10 : 0);

  playSound("collect");
  const trickEl = document.getElementById("trick-cards");
  const winSlot = getSlotForSeat(state.winner);
  const dir = getDirectionOffset(winSlot);
  trickEl.style.transform = `translate(${dir.x}px, ${dir.y}px) scale(0.25)`;
  trickEl.style.opacity = "0";

  setTimeout(async () => {
    const n = config.mode;
    if (n === 4) {
      const team = state.winner % 2;
      state.scores[team] += wonPts;
    } else {
      state.scores[state.winner] += wonPts;
    }

    while (state.deck.length > 0 && state.hands[state.winner].length < 4) {
      for (let i = 0; i < n; i++) {
        const p = (state.winner + i) % n;
        if (state.deck.length > 0 && state.hands[p].length < 4) {
          state.hands[p].push(state.deck.pop());
        }
      }
    }

    trickEl.style.transition = "none";
    trickEl.style.transform = "translate(0,0) scale(1)";
    trickEl.style.opacity = "1";
    setTimeout(() => trickEl.style.transition = "transform 0.55s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.5s ease", 40);

    state.trick = [];
    state.extended = false;

    if (isLast) {
      if (state.isMp) pushMpState(true);
      await finishEntireGame();
      return;
    }

    state.lead = state.winner;
    state.turn = state.winner;
    state.busy = false;
    renderBoard(`Na vrsti je: ${state.seatsInfo[state.turn].name}`, false);

    if (state.isMp) {
      pushMpState();
    } else if (state.seatsInfo[state.turn].isAi) {
      setTimeout(() => aiTakeTurn(state.turn), 720);
    }
  }, 600);
}

/* --- UMETNA INTELIGENCA (AI) --- */
function isSameTeam(a, b) {
  return config.mode === 4 && (a % 2 === b % 2);
}

function aiDecideExtend(seat) {
  const hand = state.hands[seat];
  const lr = getLeadRank();
  const valid = hand.map((c, i) => ({ c, i })).filter(x => x.c.rank === lr || x.c.rank === "7");
  if (!valid.length || isSameTeam(seat, state.winner) || seat === state.winner) {
    executeFinishTrick();
    return;
  }
  const same = valid.find(x => x.c.rank === lr);
  if (same) executePlayCard(seat, same.i);
  else if (trickPoints() >= 10 && config.diff !== "easy") executePlayCard(seat, valid[0].i);
  else executeFinishTrick();
}

function aiTakeTurn(seat) {
  const hand = state.hands[seat];
  const valid = hand.map((_, i) => i).filter(i => isCardPlayable(seat, hand[i]));
  if (!valid.length) return;

  if (config.diff === "easy") {
    executePlayCard(seat, valid[Math.floor(Math.random() * valid.length)]);
    return;
  }

  const lr = getLeadRank();
  const pts = trickPoints();
  const teamWin = state.trick.length > 0 && (state.winner === seat || isSameTeam(seat, state.winner));

  if (state.trick.length === 0) {
    const low = valid.find(i => cardPoints(hand[i]) === 0 && hand[i].rank !== "7");
    if (low !== undefined) return executePlayCard(seat, low);
    const no7 = valid.find(i => hand[i].rank !== "7");
    return executePlayCard(seat, no7 !== undefined ? no7 : valid[0]);
  }

  if (teamWin) {
    const ptCard = valid.find(i => cardPoints(hand[i]) > 0);
    if (ptCard !== undefined && (config.diff === "hard" || state.trick.length === config.mode - 1)) {
      return executePlayCard(seat, ptCard);
    }
    const trash = valid.find(i => cardPoints(hand[i]) === 0 && hand[i].rank !== "7");
    return executePlayCard(seat, trash !== undefined ? trash : valid[0]);
  }

  if (pts >= 10 || (config.diff === "hard" && Math.random() > 0.45)) {
    const match = valid.find(i => hand[i].rank === lr);
    if (match !== undefined) return executePlayCard(seat, match);
    const seven = valid.find(i => hand[i].rank === "7");
    if (seven !== undefined && pts >= 10) return executePlayCard(seat, seven);
  }

  const trash = valid.find(i => cardPoints(hand[i]) === 0 && hand[i].rank !== "7");
  executePlayCard(seat, trash !== undefined ? trash : valid[0]);
}

/* --- IZRIS MIZE IN KUPA NA SREDINI --- */
function renderBoard(statusMsg, animateLastCard) {
  if (statusMsg) document.getElementById("status-bar").textContent = statusMsg;
  document.getElementById("deck-visual").textContent = state.deck.length;
  document.getElementById("trick-pts-badge").textContent = `Štih: ${trickPoints()} t.`;

  const sb = document.getElementById("scoreboard");
  if (config.mode === 4) {
    const myTeam = state.mySeat % 2;
    sb.innerHTML = `<span>Vaša ekipa: <b style="color:var(--gold-light)">${state.scores[myTeam]}</b></span>
                    <span>Nasprotnika: <b>${state.scores[1 - myTeam]}</b></span>`;
  } else {
    sb.innerHTML = state.scores.map((sc, i) => `<span>${state.seatsInfo[i].name}: <b>${sc}</b></span>`).join("");
  }

  const passBtn = document.getElementById("btn-pass");
  passBtn.style.display = (state.turn === state.mySeat && state.extended && !state.busy) ? "inline-block" : "none";

  ["bottom", "left", "top", "right"].forEach(sl => {
    document.getElementById("pill-" + sl).classList.remove("active", "holding-trick");
  });
  document.getElementById("pill-" + getSlotForSeat(state.turn)).classList.add("active");
  if (state.trick.length > 0) {
    document.getElementById("pill-" + getSlotForSeat(state.winner)).classList.add("holding-trick");
  }

  for (let s = 0; s < config.mode; s++) {
    const slot = getSlotForSeat(s);
    const el = document.getElementById("hand-" + slot);
    const hand = state.hands[s] || [];
    if (s === state.mySeat) {
      el.innerHTML = hand.map((c, idx) => {
        const playable = (state.turn === state.mySeat && !state.busy && isCardPlayable(s, c));
        const ptCls = cardPoints(c) > 0 ? "point-card" : "";
        const stCls = playable ? "playable" : (state.turn === state.mySeat ? "disabled" : "");
        const click = playable ? `onclick="playMyCard(${idx})"` : "";
        return `<div class="card ${c.isRed ? "red" : "black"} ${ptCls} ${stCls}" ${click}>${renderCardInner(c)}</div>`;
      }).join("");
    } else {
      el.innerHTML = hand.map(() => `<div class="card-back"></div>`).join("");
    }
  }

  // Izris kart na kupu na sredini mize (vsaka karta z lastnim zasukom in zamikom)
  const trickEl = document.getElementById("trick-cards");
  trickEl.innerHTML = state.trick.map((item, i) => {
    const c = item.card;
    const isLast = animateLastCard && (i === state.trick.length - 1);
    const fromSlot = getSlotForSeat(item.seat);
    const animCls = isLast ? `throw-${fromSlot}` : "";
    const ptCls = cardPoints(c) > 0 ? "point-card" : "";
    const style = `--tx:${item.tx || 0}px; --ty:${item.ty || 0}px; --rot:${item.rot || 0}deg; transform: translate(${item.tx || 0}px, ${item.ty || 0}px) rotate(${item.rot || 0}deg); z-index:${i + 1};`;
    return `<div class="card trick-card ${c.isRed ? "red" : "black"} ${ptCls} ${animCls}" style="${style}">${renderCardInner(c)}</div>`;
  }).join("");
}

async function finishEntireGame() {
  let won = false, myPts = 0, oppPts = 0;
  if (config.mode === 4) {
    const myTeam = state.mySeat % 2;
    myPts = state.scores[myTeam];
    oppPts = state.scores[1 - myTeam];
    won = myPts > oppPts;
  } else {
    myPts = state.scores[state.mySeat];
    oppPts = Math.max(...state.scores.filter((_, i) => i !== state.mySeat));
    won = myPts > oppPts;
  }

  const modeLbl = state.isMp ? `Spletna soba (${config.mode} igralci)` : `${config.mode} igralci • ${config.diff}`;
  const oldBadges = getUnlockedBadges(getLocalStats());
  const newSt = await recordFinishedGame(won, myPts, oppPts, modeLbl, state.sevensCount);
  const newBadges = getUnlockedBadges(newSt).filter(b => !oldBadges.includes(b));

  if (won) playSound("win");
  document.getElementById("go-title").textContent = won ? "🏆 Čestitke, zmagal si!" : "Konec igre";
  document.getElementById("go-summary").innerHTML = `Tvoj rezultat: <b>${myPts} točk</b><br>Nasprotnik: <b>${oppPts} točk</b>`;
  document.getElementById("go-new-badges").innerHTML = newBadges.length
    ? `<div style="font-size:0.82rem; color:#fde68a; margin-bottom:4px;">Nov dosežek!</div>` + newBadges.map(b => `<span class="badge-ach">${b}</span>`).join("")
    : "";
  document.getElementById("gameover-overlay").style.display = "flex";
}

window.handlePlayAgain = function () {
  if (state.isMp) openModal("multiplayer");
  else startLocalGame();
};

/* --- SPLETNE SOBE (FIREBASE MULTIPLAYER) --- */
window.createMultiplayerRoom = async function () {
  if (!currentUser || !db) return alert("Najprej se prijavi z Google računom!");
  const code = Math.random().toString(36).substring(2, 6).toUpperCase();
  const n = config.mpMode;
  const seats = {};
  seats[0] = { uid: currentUser.uid, name: currentUser.displayName.split(" ")[0], avatar: currentUser.photoURL || DEFAULT_GUEST_AVATAR, isAi: false };
  await set(ref(db, `rooms/${code}`), {
    code, mode: n, hostUid: currentUser.uid, status: "waiting", seats
  });
  subscribeToRoom(code, 0);
};

window.joinMultiplayerRoom = async function () {
  if (!currentUser || !db) return alert("Najprej se prijavi z Google računom!");
  const code = document.getElementById("join-code-input").value.trim().toUpperCase();
  if (code.length !== 4) return alert("Vpiši 4-mestno kodo sobe.");
  const snap = await get(ref(db, `rooms/${code}`));
  if (!snap.exists()) return alert("Soba s to kodo ne obstaja.");
  const room = snap.val();
  if (room.status !== "waiting") return alert("Igra v tej sobi se je že začela.");

  const seats = room.seats || {};
  let freeSeat = -1;
  for (let i = 0; i < room.mode; i++) {
    if (!seats[i]) { freeSeat = i; break; }
  }
  if (freeSeat === -1) return alert("Soba je že polna.");

  await set(ref(db, `rooms/${code}/seats/${freeSeat}`), {
    uid: currentUser.uid, name: currentUser.displayName.split(" ")[0], avatar: currentUser.photoURL || DEFAULT_GUEST_AVATAR, isAi: false
  });
  subscribeToRoom(code, freeSeat);
};

function subscribeToRoom(code, mySeat) {
  if (roomUnsub) roomUnsub();
  state.isMp = true;
  state.roomCode = code;
  state.mySeat = mySeat;
  document.getElementById("mp-setup-panel").style.display = "none";
  document.getElementById("mp-lobby-panel").style.display = "block";
  document.getElementById("lobby-code-display").textContent = code;
  document.getElementById("header-room-badge").textContent = "SOBA: " + code;
  document.getElementById("header-room-badge").style.display = "inline-block";

  const roomRef = ref(db, `rooms/${code}`);
  const listener = onValue(roomRef, (snap) => {
    if (!snap.exists()) return;
    const room = snap.val();
    config.mode = room.mode;
    state.hostUid = room.hostUid;
    const seats = room.seats || {};

    if (room.status === "waiting") {
      document.getElementById("btn-start-mp").style.display = (currentUser && room.hostUid === currentUser.uid) ? "block" : "none";
      let html = "";
      for (let i = 0; i < room.mode; i++) {
        const s = seats[i];
        html += `<div class="seat-row"><span>Sedež ${i + 1}</span><b>${s ? s.name : "Prosto (AI)"}</b></div>`;
      }
      document.getElementById("lobby-seats-list").innerHTML = html;
    } else if (room.status === "playing" && room.game) {
      document.getElementById("main-overlay").style.display = "none";
      const g = room.game;
      state.deck = g.deck || [];
      state.hands = Array.from({ length: room.mode }, (_, i) => (g.hands && g.hands[i]) ? g.hands[i] : []);
      state.scores = g.scores || [];
      state.trick = g.trick || [];
      state.lead = g.lead || 0;
      state.turn = g.turn || 0;
      state.winner = g.winner || 0;
      state.extended = !!g.extended;
      state.busy = false;
      state.seatsInfo = Array.from({ length: room.mode }, (_, i) => seats[i] || AI_PROFILES[i]);
      setupTableSeats();
      renderBoard(`Na vrsti je: ${state.seatsInfo[state.turn].name}`, true);

      if (currentUser && room.hostUid === currentUser.uid && state.seatsInfo[state.turn].isAi) {
        setTimeout(() => {
          if (state.extended && state.turn === state.lead) aiDecideExtend(state.turn);
          else aiTakeTurn(state.turn);
        }, 800);
      }
    }
  });
  roomUnsub = () => off(roomRef, "value", listener);
}

window.hostStartMultiplayerGame = async function () {
  if (!state.roomCode || !db) return;
  const roomRef = ref(db, `rooms/${state.roomCode}`);
  const snap = await get(roomRef);
  if (!snap.exists()) return;
  const room = snap.val();
  const n = room.mode;
  const seats = room.seats || {};
  for (let i = 0; i < n; i++) {
    if (!seats[i]) seats[i] = { name: AI_PROFILES[i].name, avatar: AI_PROFILES[i].avatar, isAi: true };
  }
  const deck = buildDeck(n);
  const hands = Array.from({ length: n }, () => []);
  for (let r = 0; r < 4; r++) {
    for (let p = 0; p < n; p++) hands[p].push(deck.pop());
  }
  await update(roomRef, {
    status: "playing",
    seats,
    game: { deck, hands, scores: n === 4 ? [0, 0] : [0, 0, 0], trick: [], lead: 0, turn: 0, winner: 0, extended: false }
  });
};

function pushMpState(finished = false) {
  if (!state.isMp || !state.roomCode || !db) return;
  update(ref(db, `rooms/${state.roomCode}`), {
    status: finished ? "finished" : "playing",
    game: {
      deck: state.deck, hands: state.hands, scores: state.scores,
      trick: state.trick, lead: state.lead, turn: state.turn,
      winner: state.winner, extended: state.extended
    }
  });
}

window.leaveMultiplayerRoom = function () {
  if (roomUnsub) { roomUnsub(); roomUnsub = null; }
  state.isMp = false;
  state.roomCode = null;
  document.getElementById("mp-lobby-panel").style.display = "none";
  document.getElementById("mp-setup-panel").style.display = "block";
  document.getElementById("header-room-badge").style.display = "none";
};

renderStatsUI();
