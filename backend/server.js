const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
require('dotenv').config({ path: path.join(__dirname, '.env') });

const app = express();
const PORT = process.env.PORT || 4000;
const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_change_me';

app.use(cors({ origin: '*'}));
app.use(express.json());

// SQLite setup
const dbPath = path.join(__dirname, 'app.db');
const db = new sqlite3.Database(dbPath);

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE,
    email TEXT UNIQUE,
    password_hash TEXT NOT NULL,
    balance REAL DEFAULT 1000.0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS bets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    game TEXT NOT NULL,
    amount REAL NOT NULL,
    payload TEXT,
    result TEXT,
    payout REAL NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id)
  )`);
});

function signToken(user) {
  return jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });
}

function authMiddleware(req, res, next) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Missing token' });
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

// Auth routes
app.post('/api/auth/register', (req, res) => {
  const { username, email, password } = req.body || {};
  if (!username || !email || !password) return res.status(400).json({ error: 'username, email, password required' });
  const password_hash = bcrypt.hashSync(password, 10);
  const stmt = db.prepare('INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)');
  stmt.run(username, email, password_hash, function(err) {
    if (err) {
      const message = err.message && err.message.includes('UNIQUE') ? 'username or email already exists' : 'registration failed';
      return res.status(400).json({ error: message });
    }
    const user = { id: this.lastID, username, email };
    const token = signToken(user);
    res.json({ token, user: { id: user.id, username, email }, balance: 1000 });
  });
});

app.post('/api/auth/login', (req, res) => {
  const { usernameOrEmail, password } = req.body || {};
  if (!usernameOrEmail || !password) return res.status(400).json({ error: 'usernameOrEmail and password required' });
  const query = `SELECT * FROM users WHERE username = ? OR email = ? LIMIT 1`;
  db.get(query, [usernameOrEmail, usernameOrEmail], (err, row) => {
    if (err || !row) return res.status(401).json({ error: 'invalid credentials' });
    const ok = bcrypt.compareSync(password, row.password_hash);
    if (!ok) return res.status(401).json({ error: 'invalid credentials' });
    const token = signToken(row);
    res.json({ token, user: { id: row.id, username: row.username, email: row.email }, balance: row.balance });
  });
});

app.get('/api/me', authMiddleware, (req, res) => {
  db.get('SELECT id, username, email, balance FROM users WHERE id = ?', [req.user.id], (err, row) => {
    if (err || !row) return res.status(404).json({ error: 'user not found' });
    res.json(row);
  });
});

// Game helpers
function adjustBalance(userId, delta, cb) {
  db.run('UPDATE users SET balance = balance + ? WHERE id = ?', [delta, userId], function(err) {
    if (err) return cb(err);
    db.get('SELECT balance FROM users WHERE id = ?', [userId], (err2, row) => cb(err2, row ? row.balance : null));
  });
}

function createBet(userId, game, amount, payload, result, payout, cb) {
  const stmt = db.prepare('INSERT INTO bets (user_id, game, amount, payload, result, payout) VALUES (?, ?, ?, ?, ?, ?)');
  stmt.run(userId, game, amount, JSON.stringify(payload||{}), JSON.stringify(result||{}), payout, function(err) {
    cb(err, this && this.lastID);
  });
}

// Rock Paper Scissors
const RPS_CHOICES = ['rock', 'paper', 'scissors'];
function rpsOutcome(player, cpu) {
  if (player === cpu) return 'tie';
  if ((player === 'rock' && cpu === 'scissors') || (player === 'paper' && cpu === 'rock') || (player === 'scissors' && cpu === 'paper')) return 'win';
  return 'lose';
}

app.post('/api/games/rps/play', authMiddleware, (req, res) => {
  const { move, amount } = req.body || {};
  if (!RPS_CHOICES.includes(move)) return res.status(400).json({ error: 'move must be rock|paper|scissors' });
  const wager = Number(amount);
  if (!Number.isFinite(wager) || wager <= 0) return res.status(400).json({ error: 'invalid amount' });

  db.get('SELECT balance FROM users WHERE id = ?', [req.user.id], (err, row) => {
    if (err || !row) return res.status(400).json({ error: 'user not found' });
    if (row.balance < wager) return res.status(400).json({ error: 'insufficient balance' });

    const cpu = RPS_CHOICES[Math.floor(Math.random()*3)];
    const outcome = rpsOutcome(move, cpu);

    let payout = 0;
    if (outcome === 'win') payout = wager * 2; // 2x return including stake
    else if (outcome === 'tie') payout = wager; // refund
    else payout = 0;

    const netDelta = payout - wager;

    adjustBalance(req.user.id, netDelta, (balErr, newBalance) => {
      if (balErr) return res.status(500).json({ error: 'balance update failed' });
      createBet(req.user.id, 'rps', wager, { move }, { cpu, outcome }, payout, () => {
        res.json({ cpu, outcome, wager, payout, balance: newBalance });
      });
    });
  });
});

// Color Prediction (red|green|blue) with different payouts
const COLORS = ['red','green','blue'];
const COLOR_PAYOUT = { red: 2.0, green: 2.0, blue: 2.0 };
app.post('/api/games/color/play', authMiddleware, (req, res) => {
  const { color, amount } = req.body || {};
  if (!COLORS.includes(color)) return res.status(400).json({ error: 'color must be red|green|blue' });
  const wager = Number(amount);
  if (!Number.isFinite(wager) || wager <= 0) return res.status(400).json({ error: 'invalid amount' });

  db.get('SELECT balance FROM users WHERE id = ?', [req.user.id], (err, row) => {
    if (err || !row) return res.status(400).json({ error: 'user not found' });
    if (row.balance < wager) return res.status(400).json({ error: 'insufficient balance' });

    const roll = COLORS[Math.floor(Math.random()*COLORS.length)];
    const won = roll === color;
    const payout = won ? wager * COLOR_PAYOUT[color] : 0;
    const netDelta = payout - wager;

    adjustBalance(req.user.id, netDelta, (balErr, newBalance) => {
      if (balErr) return res.status(500).json({ error: 'balance update failed' });
      createBet(req.user.id, 'color', wager, { choice: color }, { roll, won }, payout, () => {
        res.json({ roll, won, wager, payout, balance: newBalance });
      });
    });
  });
});

// Aviator: server returns crash multiplier; client can decide auto cashout at provided cashoutMultiplier
app.post('/api/games/aviator/round', authMiddleware, (req, res) => {
  const { amount, autoCashoutMultiplier } = req.body || {};
  const wager = Number(amount);
  if (!Number.isFinite(wager) || wager <= 0) return res.status(400).json({ error: 'invalid amount' });
  const autoM = Number(autoCashoutMultiplier || 0);

  db.get('SELECT balance FROM users WHERE id = ?', [req.user.id], (err, row) => {
    if (err || !row) return res.status(400).json({ error: 'user not found' });
    if (row.balance < wager) return res.status(400).json({ error: 'insufficient balance' });

    // Simple crash distribution: exponential-ish between 1.0 - ~10x
    const r = Math.random();
    const crash = Math.max(1.0, Math.round((1 / (1 - r + 0.1)) * 100) / 100); // biased but capped by game flow
    const cashedOut = autoM && autoM <= crash;
    const payout = cashedOut ? Math.round((wager * autoM) * 100) / 100 : 0;
    const netDelta = payout - wager;

    adjustBalance(req.user.id, netDelta, (balErr, newBalance) => {
      if (balErr) return res.status(500).json({ error: 'balance update failed' });
      createBet(req.user.id, 'aviator', wager, { autoCashoutMultiplier: autoM }, { crash, cashedOut }, payout, () => {
        res.json({ crash, cashedOut, wager, payout, balance: newBalance });
      });
    });
  });
});

app.get('/api/games', (req, res) => {
  res.json([
    { key: 'rps', name: 'Rock Paper Scissors' },
    { key: 'color', name: 'Color Prediction' },
    { key: 'aviator', name: 'Aviator' }
  ]);
});

app.listen(PORT, () => {
  console.log(`API server listening on http://localhost:${PORT}`);
});