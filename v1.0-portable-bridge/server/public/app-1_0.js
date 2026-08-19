// ============================================================
//  SATELLITE COMMAND & TELEMETRY — app12.js
// ============================================================

// Automatically points to whatever server served this page
const SERVER = window.location.origin;

function getISTTimestamp() {
  const now = new Date();
  // UTC+5:30 = 330 minutes
  const istOffset = 330;
  const istTime = new Date(now.getTime() + istOffset * 60 * 1000);
  return istTime.toISOString().replace('T', ' ').slice(0, 19);
}

const telemCounters = {};
const browsingMode = {}; // tracks which tabs are currently showing a browsed file
const TELEM_TABS = [
  'power-telem', 'attitude-telem', 'orbit-telem',
  'payload-telem', 'comm-telem', 'software-telem',
  'safemode-telem', 'commanding-telem'
];

// ============================================================
//  SEND COMMAND
// ============================================================

async function sendCommand(command) {
  const res = await fetch(`${SERVER}/send-command`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ command })
  });
  return await res.json();
}

// ============================================================
//  SAVE LOG HELPERS
// ============================================================

async function saveTCLog(category, command) {
  await fetch(`${SERVER}/save-log`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type: 'TC',
      category,
      row: {
        timestamp: getISTTimestamp(),
        category,
        command,
        status: 'COMMAND SENT'
      }
    })
  });
}

async function saveTMLog(category, command, status) {
  await fetch(`${SERVER}/save-log`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type: 'TM',
      category,
      row: {
        timestamp: getISTTimestamp(),
        category,
        command,
        status
      }
    })
  });
}

async function saveSyslog(command, status) {
  await fetch(`${SERVER}/save-log`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type: 'SYSLOG',
      category: 'SYSTEM',
      row: {
        //timestamp: new Date().toISOString(),
        timestamp: getISTTimestamp(),
        category: 'SYSTEM',
        command,
        status
      }
    })
  });
}

// ============================================================
//  RENDER TELEMETRY ROWS
// ============================================================

function renderTelemetryRows(tabId, rows) {
  const box = document.getElementById('telem-' + tabId);
  if (!box) return;
  if (!rows || rows.length === 0) {
    box.innerHTML = '<div class="telem-placeholder">No telemetry data found.</div>';
    return;
  }

  const total    = rows.length;
  const reversed = rows.slice().reverse();

  let html = `
    <div class="log-header">
      <span>#</span><span>TIMESTAMP</span><span>COMMAND</span><span>STATUS</span>
    </div>`;

  reversed.forEach((r, i) => {
    html += `
      <div class="log-row">
        <span class="log-id">${total - i}</span>
        <span class="log-ts">${r.timestamp.replace('T',' ').slice(0,19)}</span>
        <span class="log-cmd">${(r.command || '').toUpperCase()}</span>
        <span class="log-resp">${(r.status  || '').toUpperCase()}</span>
      </div>`;
  });

  box.innerHTML = html;
}

// ============================================================
//  RENDER SYSLOGS
// ============================================================

function renderLogs(rows) {
  const box = document.getElementById('logsDisplay');
  if (!rows || rows.length === 0) {
    box.innerHTML = '<div class="telem-placeholder">No logs found.</div>';
    return;
  }

  const total    = rows.length;
  const reversed = rows.slice().reverse();

  let html = `
    <div class="log-header">
      <span>#</span><span>TIMESTAMP</span><span>COMMAND</span><span>STATUS</span>
    </div>`;

  reversed.forEach((r, i) => {
    html += `
      <div class="log-row">
        <span class="log-id">${total - i}</span>
        <span class="log-ts">${r.timestamp.replace('T',' ').slice(0,19)}</span>
        <span class="log-cmd">${(r.command || '').toUpperCase()}</span>
        <span class="log-resp">${(r.status  || '').toUpperCase()}</span>
      </div>`;
  });

  box.innerHTML = html;
}

// ============================================================
//  LOAD LATEST TM FOR A TAB
// ============================================================

async function loadLatestDBForTab(tabId) {
  try {
    browsingMode[tabId] = false;  // exit browsing mode

    const res      = await fetch(`${SERVER}/latest-db?type=TM&category=${tabId}`);
    const data     = await res.json();
    const rows     = data.rows     || [];
    const filename = data.filename || '';

    renderTelemetryRows(tabId, rows);

    const label = document.getElementById('loadedDb-' + tabId);
    if (label) {
      label.textContent = filename ? 'LOADED: ' + filename : 'NO DATABASE FOUND';
    }
  } catch (err) {
    console.error(err);
  }
}

async function loadLatestDB() {
  try {
    browsingMode['system-logs'] = false;  // exit browsing mode

    const res      = await fetch(`${SERVER}/latest-db?type=SYSLOG`);
    const data     = await res.json();
    const rows     = data.rows     || [];
    const filename = data.filename || '';

    renderLogs(rows);

    const label = document.getElementById('loadedDbName');
    if (label) {
      label.textContent = filename ? 'LOADED: ' + filename : 'NO DATABASE FOUND';
    }
  } catch (err) {
    console.error(err);
  }
}


// ============================================================
//  SHOW TELEMETRY ENTRY (live)
// ============================================================

async function showTelemEntry(tabId, cmd, msg, isError) {
  const cmdUp = cmd.toUpperCase();
  const msgUp = msg.toUpperCase();

  await saveTMLog(tabId, cmdUp, msgUp);
  browsingMode[tabId] = false;  // new command sent, go back to live view
  await loadLatestDBForTab(tabId);
}
// ============================================================
//  BROWSE DB FILES FROM SERVER (dropdown picker)
// ============================================================

async function openServerFilePicker(type, category, tabId) {
  try {
    const url = type === 'SYSLOG'
      ? `${SERVER}/list-db-files?type=SYSLOG`
      : `${SERVER}/list-db-files?type=${type}&category=${category}`;

    const res   = await fetch(url);
    const files = await res.json();

    if (files.length === 0) {
      alert('No database files found on server.');
      return;
    }

    const list  = files.map((f, i) => `${i + 1}. ${f}`).join('\n');
    const input = prompt(`Select a file:\n\n${list}\n\nEnter number:`);
    const index = parseInt(input) - 1;

    if (isNaN(index) || index < 0 || index >= files.length) return;

    const filename = files[index];

    const dlUrl = type === 'SYSLOG'
      ? `${SERVER}/download-db?type=SYSLOG&filename=${filename}`
      : `${SERVER}/download-db?type=${type}&category=${category}&filename=${filename}`;

    const dlRes       = await fetch(dlUrl);
    const arrayBuffer = await dlRes.arrayBuffer();

    const SQL = await initSqlJs({
      locateFile: f => `/${f}`
    });
    const db = new SQL.Database(new Uint8Array(arrayBuffer));

    const result = db.exec(`SELECT * FROM logs`);

    const label = type === 'SYSLOG'
      ? document.getElementById('loadedDbName')
      : document.getElementById('loadedDb-' + tabId);

    if (label) label.textContent = 'LOADED: ' + filename;

    // Mark this tab as "browsing" so auto-refresh skips it
    const key = type === 'SYSLOG' ? 'system-logs' : tabId;
    browsingMode[key] = true;

    if (result.length === 0) {
      if (type === 'SYSLOG') renderLogs([]);
      else renderTelemetryRows(tabId, []);
      return;
    }

    const rows = result[0].values.map(v => {
      const obj = {};
      result[0].columns.forEach((c, i) => obj[c] = v[i]);
      return obj;
    });

    if (type === 'SYSLOG') renderLogs(rows);
    else renderTelemetryRows(tabId, rows);

  } catch (err) {
    console.error(err);
    alert('Error loading file from server.');
  }
}

// ============================================================
//  TAB SWITCHING
// ============================================================

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('tab-' + btn.dataset.tab).classList.add('active');

    const tab = btn.dataset.tab;
    if (TELEM_TABS.includes(tab)) loadLatestDBForTab(tab);
    if (tab === 'system-logs') loadLogs();
  });
});

// ============================================================
//  COMMAND BUTTONS
// ============================================================

document.querySelectorAll('.cmd-btn').forEach(btn => {
  btn.addEventListener('click', async () => {
    const cmd   = btn.dataset.cmd;
    const telem = btn.dataset.telem;

    btn.classList.add('sending');
    try {
      const result = await sendCommand(cmd);
      if (!result.success) throw new Error(result.error);

      await saveTCLog(telem, cmd);
      await saveSyslog(cmd, 'COMMAND EXECUTED');
      await showTelemEntry(telem, cmd, 'COMMAND EXECUTED', false);

      setTimeout(() => btn.classList.remove('sending'), 800);
      btn.classList.add('success');
      setTimeout(() => btn.classList.remove('success'), 2000);
    } catch (err) {
      btn.classList.remove('sending');
      await showTelemEntry(telem, cmd, 'TX ERROR: ' + err.message, true);
      saveSyslog(cmd, 'TX ERROR: ' + err.message);
    }
  });
});

// ============================================================
//  MANUAL MODE
// ============================================================

function isValid4ByteHex(str) {
  return /^[0-9A-Fa-f]{8}$/.test(str.trim());
}

const modeSelect   = document.getElementById('commandingModeSelect');
const directModeUI = document.getElementById('directModeUI');
const fileModeUI   = document.getElementById('fileModeUI');

modeSelect.addEventListener('change', () => {
  const val = modeSelect.value;
  directModeUI.classList.toggle('hidden', val !== 'direct');
  fileModeUI.classList.toggle('hidden',   val !== 'file');
  resetDirectMode();
  resetFileMode();
});

// ── DIRECT MODE ───────────────────────────────────────────────

const hexInput          = document.getElementById('hexInput');
const hexError          = document.getElementById('hexError');
const transmitDirectBtn = document.getElementById('transmitDirectBtn');

function resetDirectMode() {
  hexInput.value = '';
  hexInput.className = 'hex-input';
  hexError.classList.add('hidden');
  transmitDirectBtn.disabled = true;
}

hexInput.addEventListener('input', () => {
  const val = hexInput.value;
  if (val.trim() === '') {
    hexInput.className = 'hex-input';
    hexError.classList.add('hidden');
    transmitDirectBtn.disabled = true;
    return;
  }
  if (isValid4ByteHex(val)) {
    hexInput.className = 'hex-input valid';
    hexError.classList.add('hidden');
    transmitDirectBtn.disabled = false;
  } else {
    hexInput.className = 'hex-input invalid';
    hexError.classList.remove('hidden');
    transmitDirectBtn.disabled = true;
  }
});

transmitDirectBtn.addEventListener('click', async () => {
  const rawCmd = hexInput.value.trim().toUpperCase();
  transmitDirectBtn.textContent = 'SENDING…';
  transmitDirectBtn.disabled = true;

  await new Promise(r => setTimeout(r, 400));

  try {
    const result = await sendCommand(rawCmd);
    if (!result.success) throw new Error(result.error);

    await saveTCLog('commanding-telem', rawCmd);
    await saveSyslog(rawCmd, 'MANUAL DIRECT TX');
    await showTelemEntry('commanding-telem', rawCmd, 'COMMAND TRANSMITTED', true);

    transmitDirectBtn.textContent = 'SENT ✓';
    setTimeout(() => {
      transmitDirectBtn.textContent = 'TRANSMIT';
      transmitDirectBtn.disabled = false;
    }, 2000);
  } catch (err) {
    transmitDirectBtn.textContent = 'TRANSMIT';
    transmitDirectBtn.disabled = false;
    await showTelemEntry('commanding-telem', rawCmd, 'TX ERROR: ' + err.message, false);
    saveSyslog(rawCmd, 'TX ERROR: ' + err.message);
  }
});

// ── FILE MODE ─────────────────────────────────────────────────

const cmdFileInput        = document.getElementById('cmdFileInput');
const fileNameDisplay     = document.getElementById('fileNameDisplay');
const fileCommandsBox     = document.getElementById('fileCommandsBox');
const fileValidationError = document.getElementById('fileValidationError');
const transmitFileBtn     = document.getElementById('transmitFileBtn');

let fileCommands = [];

function resetFileMode() {
  fileNameDisplay.textContent = 'No file selected';
  fileCommandsBox.classList.add('hidden');
  fileCommandsBox.innerHTML = '';
  fileValidationError.classList.add('hidden');
  fileValidationError.textContent = '';
  transmitFileBtn.disabled = true;
  fileCommands = [];
  cmdFileInput.value = '';
}

cmdFileInput.addEventListener('change', () => {
  const file = cmdFileInput.files[0];
  if (!file) return;
  fileNameDisplay.textContent = file.name;
  const fr = new FileReader();
  fr.onload = e => {
    const lines = e.target.result
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(l => l.length > 0);
    fileCommands = lines.map((line, i) => ({
      serial: i + 1,
      hex: line,
      valid: isValid4ByteHex(line)
    }));
    renderFileCommands();
  };
  fr.readAsText(file);
});

function renderFileCommands() {
  fileCommandsBox.classList.remove('hidden');
  fileCommandsBox.innerHTML = '';
  fileValidationError.classList.add('hidden');

  const invalidSerials = [];
  fileCommands.forEach(row => {
    const div = document.createElement('div');
    div.className = 'file-cmd-row';
    div.innerHTML = `
      <span class="file-cmd-serial">${String(row.serial).padStart(2,'0')}</span>
      <span class="file-cmd-hex" style="color:${row.valid ? 'var(--accent)' : 'var(--red)'}">
        ${row.hex.toUpperCase()}
      </span>`;
    fileCommandsBox.appendChild(div);
    if (!row.valid) invalidSerials.push(row.serial);
  });

  if (invalidSerials.length > 0) {
    fileValidationError.textContent = `INVALID COMMANDS AT — ${invalidSerials.join(', ')}`;
    fileValidationError.classList.remove('hidden');
    transmitFileBtn.disabled = true;
  } else if (fileCommands.length > 0) {
    transmitFileBtn.disabled = false;
  }
}

transmitFileBtn.addEventListener('click', async () => {
  const interval = Math.max(
    parseInt(document.getElementById('timeIntervalInput').value, 10) || 1000,
    300
  );
  transmitFileBtn.disabled    = true;
  transmitFileBtn.textContent = 'TRANSMITTING…';

  for (let i = 0; i < fileCommands.length; i++) {
    const row   = fileCommands[i];
    const hexUp = row.hex.toUpperCase();
    try {
      const result = await sendCommand(hexUp);
      if (!result.success) throw new Error(result.error);

      await saveTCLog('commanding-telem', hexUp);
      await saveSyslog(hexUp, `MANUAL FILE TX [${row.serial}/${fileCommands.length}]`);
      await showTelemEntry('commanding-telem', hexUp, 'COMMAND TRANSMITTED', true);
    } catch (err) {
      await showTelemEntry('commanding-telem', hexUp, 'TX ERROR: ' + err.message, false);
      saveSyslog(hexUp, `FILE TX ERROR [${row.serial}]: ${err.message}`);
      break;
    }
    if (i < fileCommands.length - 1) {
      await new Promise(r => setTimeout(r, interval));
    }
  }

  transmitFileBtn.textContent = 'DONE ✓';
  setTimeout(() => {
    transmitFileBtn.textContent = 'TRANSMIT';
    transmitFileBtn.disabled = false;
  }, 2500);
});

// ============================================================
//  UART CONNECT BUTTON
// ============================================================

document.getElementById('connectBtn').onclick = async () => {
  const btn = document.getElementById('connectBtn');
  btn.disabled    = true;
  btn.textContent = 'CONNECTING...';

  try {
    const res  = await fetch(`${SERVER}/connect`);
    const data = await res.json();
    if (data.success) {
      document.getElementById('connStatus').textContent = ' CONNECTED';
      document.getElementById('connStatus').className  = 'conn-badge connected';
      btn.disabled    = true;
      btn.textContent = 'CONNECTED';
      document.getElementById('disconnectBtn').disabled = false;
    } else {
      alert(data.error || 'Connection failed');
      document.getElementById('connStatus').textContent = ' DISCONNECTED';
      document.getElementById('connStatus').className  = 'conn-badge disconnected';
      btn.disabled    = false;
      btn.textContent = 'CONNECT UART';
    }
  } catch (err) {
    alert(err.message);
    document.getElementById('connStatus').textContent = ' SERVER OFFLINE';
    document.getElementById('connStatus').className  = 'conn-badge disconnected';
    btn.disabled    = false;
    btn.textContent = 'CONNECT UART';
  }
};

// ============================================================
//  POLL CONNECTION STATUS
// ============================================================

async function checkConnectionStatus() {
  try {
    const res  = await fetch(`${SERVER}/status`);
    const data = await res.json();
    if (data.connected) {
      document.getElementById('connStatus').textContent = ' CONNECTED';
      document.getElementById('connStatus').className  = 'conn-badge connected';
      document.getElementById('connectBtn').disabled    = true;
      document.getElementById('connectBtn').textContent = 'CONNECTED';
    } else {
      document.getElementById('connStatus').textContent = ' DISCONNECTED';
      document.getElementById('connStatus').className  = 'conn-badge disconnected';
      document.getElementById('connectBtn').disabled    = false;
      document.getElementById('connectBtn').textContent = 'CONNECT UART';
    }
  } catch {
    document.getElementById('connStatus').textContent = ' SERVER OFFLINE';
    document.getElementById('connStatus').className  = 'conn-badge disconnected';
  }
}

setInterval(checkConnectionStatus, 2000);
checkConnectionStatus();

// ============================================================
//  AUTO-LOAD ALL LATEST DBs ON PAGE OPEN
// ============================================================

window.addEventListener('load', async () => {
  for (const tabId of TELEM_TABS) {
    await loadLatestDBForTab(tabId);
  }
  await loadLogs();
});

// ============================================================
//  AUTO-REFRESH ACTIVE TELEMETRY TAB EVERY 5 SECONDS
// ============================================================

const TM_REFRESH_INTERVAL = 5000; // ms

setInterval(() => {
  const activeBtn = document.querySelector('.tab-btn.active');
  if (!activeBtn) return;
  const tab = activeBtn.dataset.tab;

  if (TELEM_TABS.includes(tab)) {
    if (browsingMode[tab]) return;   // skip refresh while browsing
    loadLatestDBForTab(tab);
  }
  if (tab === 'system-logs') {
    if (browsingMode['system-logs']) return;   // skip refresh while browsing
    loadLogs();
  }
}, TM_REFRESH_INTERVAL);
// ============================================================
//  UART DISCONNECT BUTTON
// ============================================================

document.getElementById('disconnectBtn').onclick = async () => {
  try {
    const res  = await fetch(`${SERVER}/disconnect`);
    const data = await res.json();
    if (data.success) {
      document.getElementById('connStatus').textContent = ' DISCONNECTED';
      document.getElementById('connStatus').className  = 'conn-badge disconnected';
      document.getElementById('connectBtn').disabled    = false;
      document.getElementById('connectBtn').textContent = 'CONNECT UART';
      document.getElementById('disconnectBtn').disabled = true;
    }
  } catch (err) {
    alert('Disconnect failed: ' + err.message);
  }
};
