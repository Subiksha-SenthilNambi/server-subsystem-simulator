// ============================================================
//  SATELLITE UART BRIDGE — bridge.js
//  Run this on the CLIENT PC
//  Usage: node bridge.js
// ============================================================

const { SerialPort }     = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline');

// ── CONFIGURE THESE ──────────────────────────────────────────

const SERVER_URL  = 'http://<server ip>';
const SERIAL_PATH = process.platform === 'win32' ? 'COM3' : '/dev/ttyACM0';
const BAUD_RATE   = 9600;
const RETRY_DELAY = 3000;

// ─────────────────────────────────────────────────────────────

let port   = null;
let active = false;

function log(msg) {
  const ts = new Date().toISOString().replace('T',' ').slice(0,19);
  console.log(`[${ts}] ${msg}`);
}

async function postLine(line) {
  try {
    const res  = await fetch(`${SERVER_URL}/forward-tm`, {
      method : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body   : JSON.stringify({ line })
    });
    const data = await res.json();
    log(data.success ? `[FWD OK] ${line}` : `[FWD FAIL] ${line}`);
  } catch (err) {
    log(`[HTTP ERROR] ${err.message}`);
  }
}

function connect() {
  if (active) return;
  active = true;
  log(`Connecting to ${SERIAL_PATH} at ${BAUD_RATE} baud...`);

  port = new SerialPort({ path: SERIAL_PATH, baudRate: BAUD_RATE });
  const parser = port.pipe(new ReadlineParser({ delimiter: '\n' }));

  port.on('open', () => log(`Serial port OPEN — forwarding to ${SERVER_URL}`));

  parser.on('data', async line => {
    line = line.trim();
    if (!line) return;
    log(`[RX] ${line}`);
    await postLine(line);
  });

  port.on('close', () => {
    log(`Serial port CLOSED — retrying in ${RETRY_DELAY}ms...`);
    active = false; port = null;
    setTimeout(connect, RETRY_DELAY);
  });

  port.on('error', err => {
    log(`Serial error: ${err.message} — retrying in ${RETRY_DELAY}ms...`);
    active = false; port = null;
    setTimeout(connect, RETRY_DELAY);
  });
}

log('='.repeat(52));
log(' SATELLITE UART BRIDGE');
log(` Server : ${SERVER_URL}`);
log(` Serial : ${SERIAL_PATH}`);
log(` Baud   : ${BAUD_RATE}`);
log('='.repeat(52));

connect();
