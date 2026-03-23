// popup.js — PG Maps Lead Scraper

// ── State ──
let rows = [];
let isBusy = false;

// ── DOM refs ──
const statusDot    = document.getElementById('statusDot');
const statusText   = document.getElementById('statusText');
const rowCount     = document.getElementById('rowCount');
const totalRows    = document.getElementById('totalRows');
const btnList      = document.getElementById('btnScrapeList');
const btnCurrent   = document.getElementById('btnScrapeCurrent');
const btnExport    = document.getElementById('btnExport');
const btnClear     = document.getElementById('btnClear');
const progressWrap = document.getElementById('progressWrap');
const progressFill = document.getElementById('progressFill');
const progressLabel= document.getElementById('progressLabel');
const progressPct  = document.getElementById('progressPct');
const emptyState   = document.getElementById('emptyState');
const resultsTable = document.getElementById('resultsTable');
const tableBody    = document.getElementById('tableBody');

// ── Init: ping the active tab ──
async function init() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) return setStatus('error', 'No active tab');

    const isMaps = tab.url && (
      tab.url.includes('google.com/maps') ||
      tab.url.includes('maps.google.com')
    );

    if (!isMaps) {
      setStatus('error', 'Not on Google Maps — open maps.google.com first');
      return;
    }

    // Inject content script if not yet present
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['content.js'],
      });
    } catch (_) {} // already injected is fine

    // Ping
    const resp = await sendToContent(tab.id, { action: 'ping' });
    if (resp && resp.status === 'ready') {
      setStatus('ready', 'Google Maps detected — ready to scrape');
      enableButtons(true);
    }
  } catch (e) {
    setStatus('error', 'Error: ' + e.message);
  }
}

// ── Status helpers ──
function setStatus(type, text) {
  statusDot.className = 'status-dot ' + type;
  statusText.textContent = text;
}
function setRowCount(n) {
  rowCount.textContent = n > 0 ? `${n} rows` : '';
  totalRows.textContent = `${n} rows`;
}
function enableButtons(on) {
  btnList.disabled    = !on || isBusy;
  btnCurrent.disabled = !on || isBusy;
  btnExport.disabled  = rows.length === 0;
  btnClear.disabled   = rows.length === 0;
}
function setBusy(busy) {
  isBusy = busy;
  btnList.disabled    = busy;
  btnCurrent.disabled = busy;
  progressWrap.classList.toggle('visible', busy);
}

// ── Send message to content script ──
function sendToContent(tabId, message) {
  return new Promise((resolve) => {
    chrome.tabs.sendMessage(tabId, message, (resp) => {
      if (chrome.runtime.lastError) resolve(null);
      else resolve(resp);
    });
  });
}

// ── Listen for progress from content.js (via background) ──
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'progress') {
    const pct = msg.total > 0 ? Math.round((msg.current / msg.total) * 100) : 0;
    progressFill.style.width = pct + '%';
    progressLabel.textContent = msg.status || `Scraping ${msg.current}/${msg.total}…`;
    progressPct.textContent = pct + '%';
    setStatus('busy', msg.status || `Scraping ${msg.current}/${msg.total}…`);

    if (msg.latestRow) {
      rows.push(msg.latestRow);
      appendTableRow(msg.latestRow, rows.length);
      showTable();
      setRowCount(rows.length);
      btnExport.disabled = false;
      btnClear.disabled = false;
    }
  }

  if (msg.type === 'done') {
    setBusy(false);
    setStatus('ready', `Done! ${msg.total} listings scraped.`);
    progressFill.style.width = '100%';
    progressLabel.textContent = `Complete — ${msg.total} listings`;
    progressPct.textContent = '100%';
    enableButtons(true);
    setRowCount(rows.length);
  }

  if (msg.type === 'error') {
    setBusy(false);
    setStatus('error', msg.message || 'An error occurred');
    enableButtons(true);
  }
});

// ── Scrape Search List ──
btnList.addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;

  setBusy(true);
  setStatus('busy', 'Starting bulk scrape…');
  progressFill.style.width = '0%';
  progressPct.textContent = '0%';
  progressLabel.textContent = 'Initializing…';

  // rows are added incrementally via progress messages
  // but if the full list comes back in one go, handle that too
  const resp = await sendToContent(tab.id, { action: 'scrapeList' });

  setBusy(false);

  if (!resp) {
    setStatus('error', 'No response from page. Try refreshing Google Maps.');
    enableButtons(true);
    return;
  }
  if (!resp.success) {
    setStatus('error', resp.error || 'Scrape failed');
    enableButtons(true);
    return;
  }

  // In case progress messages didn't fire (e.g. single-result page),
  // merge any results not yet added
  if (resp.results && resp.results.length > rows.length) {
    const newOnes = resp.results.slice(rows.length);
    for (const r of newOnes) {
      rows.push(r);
      appendTableRow(r, rows.length);
    }
  }

  showTable();
  setRowCount(rows.length);
  setStatus('ready', `Scraped ${rows.length} listings ✓`);
  enableButtons(true);
});

// ── Scrape Current Listing ──
btnCurrent.addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;

  setBusy(true);
  setStatus('busy', 'Scraping current listing…');

  const resp = await sendToContent(tab.id, { action: 'scrapeCurrent' });

  setBusy(false);

  if (!resp || !resp.success) {
    setStatus('error', resp?.error || 'Could not scrape. Open a listing first.');
    enableButtons(true);
    return;
  }

  rows.push(resp.result);
  appendTableRow(resp.result, rows.length);
  showTable();
  setRowCount(rows.length);
  setStatus('ready', `Added: ${resp.result.pgName || 'listing'}`);
  enableButtons(true);
});

// ── Export CSV ──
btnExport.addEventListener('click', () => {
  if (rows.length === 0) return;
  const csv = buildCSV(rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `pg-leads-${dateStamp()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  setStatus('ready', `Exported ${rows.length} rows as CSV`);
});

// ── Clear ──
btnClear.addEventListener('click', () => {
  rows = [];
  tableBody.innerHTML = '';
  emptyState.style.display = '';
  resultsTable.style.display = 'none';
  setRowCount(0);
  btnExport.disabled = true;
  btnClear.disabled = true;
  setStatus('ready', 'Cleared — ready to scrape again');
});

// ── TABLE HELPERS ──
function showTable() {
  if (rows.length > 0) {
    emptyState.style.display = 'none';
    resultsTable.style.display = '';
  }
}

function appendTableRow(row, index) {
  const tr = document.createElement('tr');

  const cell = (val, cls) => {
    const td = document.createElement('td');
    td.textContent = val || '';
    if (!val) td.classList.add('empty');
    if (cls) td.classList.add(cls);
    return td;
  };

  tr.appendChild(cell(String(index)));
  tr.appendChild(cell(row.pgName));
  tr.appendChild(cell(row.address));
  tr.appendChild(cell(row.area));
  tr.appendChild(cell(row.pincode));
  tr.appendChild(cell(row.phone));

  // Link cell — clickable
  const tdLink = document.createElement('td');
  if (row.googleMapLink) {
    tdLink.textContent = row.googleMapLink;
    tdLink.classList.add('link-cell');
    tdLink.title = row.googleMapLink;
    tdLink.addEventListener('click', () => {
      chrome.tabs.create({ url: row.googleMapLink });
    });
  } else {
    tdLink.textContent = '—';
    tdLink.classList.add('empty');
  }
  tr.appendChild(tdLink);

  tr.appendChild(cell(row.lat));
  tr.appendChild(cell(row.lon));

  tableBody.appendChild(tr);

  // Auto-scroll to latest
  tableBody.parentElement.scrollTop = tableBody.parentElement.scrollHeight;
}

// ── CSV BUILDER ──
function buildCSV(data) {
  const headers = [
    'PG Name', 'Gender', 'Address', 'Area', 'Pincode',
    'Rent', 'Contact Phone', 'Nearby Areas CSV',
    'Google Map Link', 'Lat', 'Lon',
  ];

  const escape = (val) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  };

  const lines = [headers.map(escape).join(',')];

  for (const row of data) {
    lines.push([
      row.pgName,
      row.gender,
      row.address,
      row.area,
      row.pincode,
      row.rent,
      row.phone,
      row.nearbyAreas,
      row.googleMapLink,
      row.lat,
      row.lon,
    ].map(escape).join(','));
  }

  return lines.join('\r\n');
}

// ── Date stamp ──
function dateStamp() {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}`;
}

// ── Boot ──
init();
