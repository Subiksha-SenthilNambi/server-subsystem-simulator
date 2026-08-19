// ============================================================
//  SATELLITE COMMAND & TELEMETRY SERVER
//  server12.js
// ============================================================

const express  = require('express');
const cors     = require('cors');
const fs       = require('fs');
const path     = require('path');
const sqlite3  = require('sqlite3').verbose();
const { SerialPort } = require('serialport');

const app  = express();
const PORT = 5848;

// ============================================================
//  SETTINGS
// ============================================================

const BAUD_RATE        = 9600;
const SIMULATION_MODE  = false;
const SERIAL_PORT_PATH = '/dev/ttyACM0';

// ============================================================
//  MIDDLEWARE
// ============================================================

app.use(cors());
app.use(express.json());

// Serve frontend files from public/
app.use(express.static(path.join(__dirname, 'public')));

app.use('/downloads', express.static(path.join(__dirname, 'downloads')));

// ============================================================
//  FOLDER DEFINITIONS
// ============================================================

const DB_ROOT = path.join(__dirname, 'databases');

const TC_FOLDERS = {
  'manual'   : path.join(DB_ROOT, 'TC_manual'),
  'power'    : path.join(DB_ROOT, 'TC_power'),
  'attitude' : path.join(DB_ROOT, 'TC_attitude'),
  'orbit'    : path.join(DB_ROOT, 'TC_orbit'),
  'payload'  : path.join(DB_ROOT, 'TC_payload'),
  'comm'     : path.join(DB_ROOT, 'TC_comm'),
  'software' : path.join(DB_ROOT, 'TC_software'),
  'safemode' : path.join(DB_ROOT, 'TC_safemode'),
};

const TM_FOLDERS = {
  'manual'   : path.join(DB_ROOT, 'TM_manual'),
  'power'    : path.join(DB_ROOT, 'TM_power'),
  'attitude' : path.join(DB_ROOT, 'TM_attitude'),
  'orbit'    : path.join(DB_ROOT, 'TM_orbit'),
  'payload'  : path.join(DB_ROOT, 'TM_payload'),
  'comm'     : path.join(DB_ROOT, 'TM_comm'),
  'software' : path.join(DB_ROOT, 'TM_software'),
  'safemode' : path.join(DB_ROOT, 'TM_safemode'),
};

const SYSLOG_DIR = path.join(DB_ROOT, 'SYSLOGS');

// ── CREATE ALL FOLDERS IF NOT EXIST ──────────────────────────

function ensureDir(p) {
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
}

ensureDir(DB_ROOT);
ensureDir(SYSLOG_DIR);
Object.values(TC_FOLDERS).forEach(ensureDir);
Object.values(TM_FOLDERS).forEach(ensureDir);

// ============================================================
//  SERIAL STATE
// ============================================================

let port        = null;
let isConnected = false;

// ============================================================
//  HELPERS
// ============================================================

function todayStr() {
  return new Date().toISOString().split('T')[0];
}

function getDBPath(dir, prefix) {
  return path.join(dir, `${prefix}_${todayStr()}.db`);
}

function getLatestDBPath(dir) {
  if (!fs.existsSync(dir)) return null;
  const files = fs.readdirSync(dir)
    .filter(f => f.endsWith('.db'))
    .sort();
  if (files.length === 0) return null;
  return path.join(dir, files[files.length - 1]);
}

function initDB(dbPath) {
  return new Promise((resolve, reject) => {
    const db = new sqlite3.Database(dbPath, err => {
      if (err) return reject(err);
      db.run(`
        CREATE TABLE IF NOT EXISTS logs (
          id        INTEGER PRIMARY KEY AUTOINCREMENT,
          timestamp TEXT,
          category  TEXT,
          command   TEXT,
          status    TEXT
        )
      `, err2 => {
        if (err2) return reject(err2);
        resolve(db);
      });
    });
  });
}

async function insertLog(dbPath, row) {
  const db = await initDB(dbPath);
  return new Promise((resolve, reject) => {
    db.run(
      `INSERT INTO logs (timestamp, category, command, status) VALUES (?, ?, ?, ?)`,
      [row.timestamp, row.category, row.command, row.status],
      err => { db.close(); if (err) reject(err); else resolve(); }
    );
  });
}

function readAllRows(dbPath) {
  return new Promise((resolve, reject) => {
    const db = new sqlite3.Database(dbPath, err => {
      if (err) return reject(err);
      db.all(`SELECT * FROM logs`, (err2, rows) => {
        db.close();
        if (err2) reject(err2); else resolve(rows);
      });
    });
  });
}

function categoryToKey(category) {
  if (!category) return 'manual';
  const c = category.toLowerCase();
  if (c.includes('commanding') || c === 'manual' || c === 'tc_manual' || c === 'tm_manual') return 'manual';
  if (c.includes('power'))    return 'power';
  if (c.includes('attitude')) return 'attitude';
  if (c.includes('orbit'))    return 'orbit';
  if (c.includes('payload'))  return 'payload';
  if (c.includes('software')) return 'software';
  if (c.includes('safemode') || c.includes('safe')) return 'safemode';
  if (c.includes('comm'))     return 'comm';
  return 'manual';
}

function getDirForType(type, category) {
  if (type === 'SYSLOG') return SYSLOG_DIR;
  if (type === 'TC') return TC_FOLDERS[categoryToKey(category)];
  if (type === 'TM') return TM_FOLDERS[categoryToKey(category)];
  return null;
}

// ============================================================
//  CONNECT UART
// ============================================================

app.get('/connect', async (req, res) => {
  try {
    if (SIMULATION_MODE) {
      isConnected = true;
      return res.json({ success: true, simulation: true });
    }
    if (isConnected) return res.json({ success: true, message: 'Already connected' });

    port = new SerialPort({ path: SERIAL_PORT_PATH, baudRate: BAUD_RATE });
    port.on('open', () => { isConnected = true; console.log('[UART OPENED]'); });
    port.on('close', () => { isConnected = false; });
    port.on('error', err => { isConnected = false; console.log('[UART ERROR]', err.message); });

    let rxBuffer = '';

port.on('data', data => {
  rxBuffer += data.toString();
  const lines = rxBuffer.split('\n');
  rxBuffer = lines.pop();
  lines.forEach(line => {
    line = line.trim();
    if (line.length > 0) {
      console.log('[RX]', line);
      handleIncomingTelemetry(line);
    }
  });
});

    setTimeout(() => {
      res.json(isConnected
        ? { success: true }
        : { success: false, error: 'UART connection failed' });
    }, 3000);
  } catch (err) {
    res.json({ success: false, error: err.message });
  }
});

app.get('/disconnect', (req, res) => {
  if (port && port.isOpen) {
    port.close(err => {
      isConnected = false;
      if (err) return res.json({ success: false, error: err.message });
      console.log('[UART CLOSED]');
      res.json({ success: true });
    });
  } else {
    isConnected = false;
    res.json({ success: true });
  }
});
// ============================================================
//  STATUS
// ============================================================

app.get('/status', (req, res) => res.json({ connected: isConnected }));

// ============================================================
//  SEND COMMAND
// ============================================================

app.post('/send-command', async (req, res) => {
  try {
    const { command } = req.body;
    if (!command) return res.json({ success: false, error: 'No command received' });

    if (SIMULATION_MODE) {
      console.log('[SIM TX]', command);
      return res.json({ success: true, simulation: true });
    }

    if (!isConnected || !port) return res.json({ success: false, error: 'UART not connected' });

    port.write(command + '\n', err => {
      if (err) return res.json({ success: false, error: err.message });
      console.log('[TX]', command);
      res.json({ success: true });
    });
  } catch (err) {
    res.json({ success: false, error: err.message });
  }
});

// ============================================================
//  SAVE LOG
// ============================================================

app.post('/save-log', async (req, res) => {
  try {
    const { type, category, row } = req.body;
    if (!type || !row) return res.json({ success: false, error: 'Invalid request' });

    let dbPath;
    const key = categoryToKey(category);

    if (type === 'SYSLOG') {
      dbPath = getDBPath(SYSLOG_DIR, 'SYSLOG');
    } else if (type === 'TC') {
      dbPath = getDBPath(TC_FOLDERS[key], `TC_${key}`);
    } else if (type === 'TM') {
      dbPath = getDBPath(TM_FOLDERS[key], `TM_${key}`);
    } else {
      return res.json({ success: false, error: 'Unknown type' });
    }

    await insertLog(dbPath, row);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.json({ success: false, error: err.message });
  }
});

// ============================================================
//  LATEST DB
// ============================================================

app.get('/latest-db', async (req, res) => {
  try {
    const { type, category } = req.query;
    const dir = getDirForType(type, category);
    if (!dir) return res.json({ rows: [], filename: '' });

    const dbPath = getLatestDBPath(dir);
    if (!dbPath) return res.json({ rows: [], filename: '' });

    const rows = await readAllRows(dbPath);
    res.json({ rows, filename: path.basename(dbPath) });
  } catch (err) {
    console.error(err);
    res.json({ rows: [], filename: '' });
  }
});

// ============================================================
//  LIST DB FILES ON SERVER
// ============================================================

app.get('/list-db-files', (req, res) => {
  try {
    const { type, category } = req.query;
    const dir = getDirForType(type, category);
    if (!dir || !fs.existsSync(dir)) return res.json([]);

    const files = fs.readdirSync(dir)
      .filter(f => f.endsWith('.db'))
      .sort()
      .reverse();

    res.json(files);
  } catch (err) {
    console.error(err);
    res.json([]);
  }
});

// ============================================================
//  DOWNLOAD A SPECIFIC DB FILE
// ============================================================

app.get('/download-db', (req, res) => {
  try {
    const { type, category, filename } = req.query;
    const dir = getDirForType(type, category);
    if (!dir) return res.status(400).send('Invalid type');

    // Sanitize filename — no path separators allowed
    const safeName = path.basename(filename);
    const filePath = path.join(dir, safeName);

    if (!filePath.startsWith(dir)) return res.status(403).send('Forbidden');
    if (!fs.existsSync(filePath))  return res.status(404).send('File not found');

    res.download(filePath);
  } catch (err) {
    console.error(err);
    res.status(500).send('Server error');
  }
});

// ============================================================
//  ROOT
// ============================================================

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ============================================================
//  START
// ============================================================
function getISTTimestamp() {
  const now = new Date();
  const istTime = new Date(now.getTime() + 330 * 60 * 1000);
  return istTime.toISOString().replace('T', ' ').slice(0, 19);
}

async function handleIncomingTelemetry(line) {
  try {
    const timestamp = getISTTimestamp();
    const tmPath    = getDBPath(TM_FOLDERS['comm'], 'TM_comm');
    const slPath    = getDBPath(SYSLOG_DIR, 'SYSLOG');

    await insertLog(tmPath, {
      timestamp,
      category: 'comm',
      command:  'RAW',
      status:   line
    });

    await insertLog(slPath, {
      timestamp,
      category: 'SYSTEM',
      command:  'RAW',
      status:   line
    });

    console.log('[COMM TM]', line);

  } catch (err) {
    console.error('[TM SAVE ERROR]', err.message);
  }
}

app.post('/forward-tm', async (req, res) => {
  try {
    const { line } = req.body;
    if (!line) return res.json({ success: false });
    await handleIncomingTelemetry(line);
    res.json({ success: true });
  } catch (err) {
    res.json({ success: false, error: err.message });
  }
}); 

app.get('/bridge.py', (req, res) => {
  res.download(path.join(__dirname, 'bridge.py'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`
==================================================
SATELLITE COMMAND SERVER STARTED
PORT            : ${PORT}
SIMULATION MODE : ${SIMULATION_MODE}
SERIAL PORT     : ${SERIAL_PORT_PATH}
BAUD RATE       : ${BAUD_RATE}
ACCESS URL      : http://0.0.0.0:${PORT}
==================================================
`);
});
