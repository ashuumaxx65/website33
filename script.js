const API_BASE = 'http://localhost:4000';

const games = [
  { title: "Dragon V/S Tiger", tag: "HOT", img: "images/Dragon.jpg" },
  { title: "Chicken Road Cross", tag: "NEW", img: "images/chicken-road.jpeg" },
  { title: "Roulette", tag: "HOT", img: "images/RLT.jpg" },
  { title: "Rock Paper Scissors", tag: "HOT", img: "images/rock.jpg", key: 'rps' },
  { title: "Marble Race", tag: "POPULAR", img: "images/marble.jpg" },
  { title: "Teenpatti Joker", tag: "POPULAR", img: "images/teen.jpg" },
  { title: "Wheel Spin", tag: "NEW", img: "images/lucky.jpg" },
  { title: "Aviator", tag: "TRENDING", img: "images/avitor.jpeg", key: 'aviator' },
  { title: "Color Prediction", tag: "HOT", img: "images/lucky.jpg", key: 'color' }
];

let authToken = localStorage.getItem('token') || null;

function setToken(t) {
  authToken = t;
  if (t) localStorage.setItem('token', t); else localStorage.removeItem('token');
  updateAuthUI();
}

async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers||{}) };
  if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

async function updateAuthUI() {
  const loginBtn = document.querySelector('.btn.login');
  const signupBtn = document.querySelector('.btn.signup');
  let me = null;
  if (authToken) {
    try { me = await api('/api/me'); } catch {}
  }
  if (me) {
    signupBtn.style.display = 'none';
    loginBtn.textContent = `Logout (${me.username}) • $${Number(me.balance).toFixed(2)}`;
    loginBtn.onclick = () => { setToken(null); alert('Logged out'); };
  } else {
    signupBtn.style.display = 'inline-block';
    loginBtn.textContent = 'Login';
    loginBtn.onclick = openLogin;
  }
}

function openLogin() {
  const mode = prompt('Type: login or register');
  if (!mode) return;
  const usernameOrEmail = prompt('Username or Email:');
  const password = prompt('Password:');
  if (!usernameOrEmail || !password) return;

  if (mode.toLowerCase().startsWith('reg')) {
    const email = usernameOrEmail.includes('@') ? usernameOrEmail : `${usernameOrEmail}@example.com`;
    const username = usernameOrEmail.includes('@') ? usernameOrEmail.split('@')[0] : usernameOrEmail;
    api('/api/auth/register', { method: 'POST', body: JSON.stringify({ username, email, password }) })
      .then(d => { setToken(d.token); alert('Registered and logged in'); })
      .catch(e => alert(e.message));
  } else {
    api('/api/auth/login', { method: 'POST', body: JSON.stringify({ usernameOrEmail, password }) })
      .then(d => { setToken(d.token); alert('Logged in'); })
      .catch(e => alert(e.message));
  }
}

const grid = document.getElementById("gameGrid");

games.forEach(g => {
  const card = document.createElement("div");
  card.className = "card";
  card.style.backgroundImage = `url(${g.img})`;
  card.style.backgroundSize = "cover";
  card.style.backgroundPosition = "center";
  card.innerHTML = `<div class="overlay">
                      <div class="title">${g.title}</div>
                      <div class="sub">${g.tag}</div>
                    </div>`;
  card.addEventListener("click", () => onOpenGame(g));
  grid.appendChild(card);
});

function onOpenGame(g) {
  if (!g.key) return alert(`Opening: ${g.title}`);
  if (!authToken) return openLogin();
  if (g.key === 'rps') return playRPS();
  if (g.key === 'color') return playColor();
  if (g.key === 'aviator') return startAviatorRound();
}

document.querySelectorAll(".tab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
    tab.classList.add("active");
  });
});

// Aviator animation section (client visual only)
function startAviator() {
  let multiplier = 1.00;
  const plane = document.querySelector("#plane");
  const multiplierEl = document.querySelector("#multiplier");
  const statusEl = document.querySelector("#status");

  statusEl.innerText = "Flying...";
  let flyTime = Math.random() * 5 + 2;
  let elapsed = 0;

  const interval = setInterval(() => {
    multiplier += 0.05 + Math.random() * 0.1;
    multiplierEl.innerText = `x${multiplier.toFixed(2)}`;
    plane.style.transform = `translateX(${elapsed * 50}px)`;
    elapsed += 0.1;

    if (elapsed >= flyTime) {
      clearInterval(interval);
      statusEl.innerText = "💥 Plane Crashed!";
      plane.style.transform = "translateX(0px)";
    }
  }, 100);
}

async function startAviatorRound() {
  const amount = Number(prompt('Aviator bet amount:'));
  if (!amount) return;
  const auto = Number(prompt('Auto-cashout multiplier (e.g., 1.5). Leave blank for none:') || 0);
  try {
    const r = await api('/api/games/aviator/round', { method: 'POST', body: JSON.stringify({ amount, autoCashoutMultiplier: auto }) });
    alert(`Crash: x${r.crash}\nCashed out: ${r.cashedOut ? 'Yes' : 'No'}\nPayout: $${r.payout}\nBalance: $${r.balance}`);
  } catch (e) { alert(e.message); }
}

async function playRPS() {
  const move = prompt('Your move (rock, paper, scissors):');
  const amount = Number(prompt('Bet amount:'));
  if (!move || !amount) return;
  try {
    const r = await api('/api/games/rps/play', { method: 'POST', body: JSON.stringify({ move: move.toLowerCase(), amount }) });
    alert(`CPU: ${r.cpu}\nOutcome: ${r.outcome}\nPayout: $${r.payout}\nBalance: $${r.balance}`);
  } catch (e) { alert(e.message); }
}

async function playColor() {
  const color = prompt('Pick color (red, green, blue):');
  const amount = Number(prompt('Bet amount:'));
  if (!color || !amount) return;
  try {
    const r = await api('/api/games/color/play', { method: 'POST', body: JSON.stringify({ color: color.toLowerCase(), amount }) });
    alert(`Roll: ${r.roll}\n${r.won ? 'You won!' : 'You lost.'}\nPayout: $${r.payout}\nBalance: $${r.balance}`);
  } catch (e) { alert(e.message); }
}

updateAuthUI();

