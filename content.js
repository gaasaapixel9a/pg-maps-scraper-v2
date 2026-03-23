// ============================================================
// content.js — PG Maps Lead Scraper  v1.1
// Runs on: https://www.google.com/maps/*
// ============================================================

'use strict';

var sleep = function(ms) { return new Promise(function(r) { setTimeout(r, ms); }); };

// ─────────────────────────────────────────────────────────────
// UTILITY: Poll until condFn returns truthy or timeout
// ─────────────────────────────────────────────────────────────
async function waitFor(condFn, timeoutMs, intervalMs) {
  timeoutMs  = timeoutMs  || 8000;
  intervalMs = intervalMs || 200;
  var start = Date.now();
  while (Date.now() - start < timeoutMs) {
    var result = condFn();
    if (result) return result;
    await sleep(intervalMs);
  }
  return null;
}

// ─────────────────────────────────────────────────────────────
// UTILITY: Extract lat/lon from URL string
// ─────────────────────────────────────────────────────────────
function extractCoordsFromUrl(url) {
  if (!url) url = location.href;

  // Pattern: /@12.9764,77.5504,15z
  var re1 = new RegExp('@(-?\\d+\\.\\d+),(-?\\d+\\.\\d+)');
  var m1 = url.match(re1);
  if (m1) return { lat: m1[1], lon: m1[2] };

  // Pattern: ?q=12.9764,77.5504
  var re2 = new RegExp('[?&]q=(-?\\d+\\.\\d+),(-?\\d+\\.\\d+)');
  var m2 = url.match(re2);
  if (m2) return { lat: m2[1], lon: m2[2] };

  // Pattern: ll=12.9764,77.5504
  var re3 = new RegExp('[?&]ll=(-?\\d+\\.\\d+),(-?\\d+\\.\\d+)');
  var m3 = url.match(re3);
  if (m3) return { lat: m3[1], lon: m3[2] };

  return { lat: '', lon: '' };
}

// ─────────────────────────────────────────────────────────────
// UTILITY: querySelector with fallback list
// ─────────────────────────────────────────────────────────────
function qs(sels, root) {
  root = root || document;
  if (typeof sels === 'string') sels = [sels];
  for (var i = 0; i < sels.length; i++) {
    try { var el = root.querySelector(sels[i]); if (el) return el; } catch (e) {}
  }
  return null;
}

// ─────────────────────────────────────────────────────────────
// EXTRACT: Business name from detail panel
// ─────────────────────────────────────────────────────────────
function extractName() {
  var el = qs(['h1.DUwDvf', 'h1.fontHeadlineLarge', '.qBF1Pd', 'h1']);
  return el ? el.textContent.trim() : '';
}

// ─────────────────────────────────────────────────────────────
// EXTRACT: Address
// ─────────────────────────────────────────────────────────────
function extractAddress() {
  // data-item-id="address"
  var addrEl = qs('[data-item-id="address"]');
  if (addrEl) {
    var inner = qs('.fontBodyMedium, .rogA2c, .Io6YTe', addrEl);
    if (inner && inner.textContent.trim().length > 5) return inner.textContent.trim();
    var spans = addrEl.querySelectorAll('span');
    for (var i = 0; i < spans.length; i++) {
      var t = spans[i].textContent.trim();
      if (t.length > 10 && t.indexOf(',') !== -1) return t;
    }
  }

  // button aria-label contains address
  var btns = document.querySelectorAll('button[aria-label]');
  for (var i = 0; i < btns.length; i++) {
    var lbl = btns[i].getAttribute('aria-label') || '';
    if (/address/i.test(lbl) && lbl.length > 20) {
      return lbl.replace(/^address[:\s]*/i, '').trim();
    }
  }

  // .Io6YTe that looks like address
  var cells = document.querySelectorAll('.Io6YTe');
  for (var i = 0; i < cells.length; i++) {
    var txt = cells[i].textContent.trim();
    if (txt.indexOf(',') !== -1 && /\d/.test(txt) && txt.length > 15 && txt.length < 200) {
      return txt;
    }
  }

  return '';
}

// ─────────────────────────────────────────────────────────────
// EXTRACT: Phone number
// ─────────────────────────────────────────────────────────────
function extractPhone() {
  // data-item-id starts with "phone:"
  var phoneEl = qs('[data-item-id^="phone:"]');
  if (phoneEl) {
    var inner = qs('.fontBodyMedium, .rogA2c, .Io6YTe', phoneEl);
    if (inner) return inner.textContent.trim();
    var lbl = phoneEl.getAttribute('aria-label') || '';
    var m = lbl.match(/(\+?[\d\s\-(). ]{8,})/);
    if (m) return m[1].replace(/[^\d+]/g, '');
  }

  // button aria-label contains phone/call
  var btns = document.querySelectorAll('button[aria-label]');
  for (var i = 0; i < btns.length; i++) {
    var lbl = btns[i].getAttribute('aria-label') || '';
    if (/phone|call|mobile/i.test(lbl) && /\d{5}/.test(lbl)) {
      var m = lbl.match(/(\+?[\d\s\-(). ]{8,})/);
      if (m) return m[1].replace(/[^\d+]/g, '');
    }
  }

  // text matching Indian phone
  var cells = document.querySelectorAll('.Io6YTe, .rogA2c');
  for (var i = 0; i < cells.length; i++) {
    var txt = cells[i].textContent.trim().replace(/[\s\-()]/g, '');
    if (/^\+?0?[6-9]\d{9}$/.test(txt)) return txt;
  }

  return '';
}

// ─────────────────────────────────────────────────────────────
// EXTRACT: Parse area + pincode from address
// ─────────────────────────────────────────────────────────────
function parseIndianAddress(addr) {
  if (!addr) return { area: '', pincode: '' };

  var pm = addr.match(/\b(\d{6})\b/);
  var pincode = pm ? pm[1] : '';

  var parts = addr.split(',').map(function(p) { return p.trim(); }).filter(Boolean);
  var clean = parts.map(function(p) { return p.replace(/\b\d{6}\b/, '').trim(); }).filter(Boolean);

  var area = '';
  if (clean.length >= 3) {
    area = clean[clean.length - 3] || clean[1] || '';
  } else if (clean.length === 2) {
    area = clean[0];
  }

  area = area.replace(/\b(Karnataka|India|Maharashtra|Tamil Nadu|Telangana|Andhra Pradesh)\b/gi, '').trim();
  area = area.replace(/[,\s]+$/, '').trim();

  return { area: area, pincode: pincode };
}

// ─────────────────────────────────────────────────────────────
// SHARE LINK: Click share → wait for goo.gl URL in dialog
// ─────────────────────────────────────────────────────────────
async function getShareLink() {
  try {
    // ── 1. Find the Share button ──
    var shareBtn = null;
    var allBtns = document.querySelectorAll('button, [role="button"]');
    for (var i = 0; i < allBtns.length; i++) {
      var el = allBtns[i];
      var ariaLabel  = (el.getAttribute('aria-label')  || '').trim().toLowerCase();
      var tooltip    = (el.getAttribute('data-tooltip') || '').trim().toLowerCase();
      var text       = el.textContent.trim().toLowerCase();

      if (ariaLabel === 'share' || tooltip === 'share' || text === 'share' ||
          ariaLabel.indexOf('share ') === 0 || tooltip.indexOf('share ') === 0) {
        shareBtn = el;
        break;
      }
    }

    if (!shareBtn) {
      console.warn('[PGScraper] Share button not found');
      return '';
    }

    // ── 2. Click share ──
    shareBtn.click();

    // ── 3. Wait up to 7s for goo.gl URL to appear ──
    var shortUrl = await waitFor(function() {
      // Check input values
      var inputs = document.querySelectorAll('input');
      for (var j = 0; j < inputs.length; j++) {
        var v = inputs[j].value || '';
        if (v.indexOf('goo.gl') !== -1) return v;
      }
      // Check anchor hrefs
      var anchors = document.querySelectorAll('a');
      for (var j = 0; j < anchors.length; j++) {
        var h = anchors[j].href || '';
        if (h.indexOf('goo.gl') !== -1) return h;
      }
      // Check data-value attributes
      var dvEls = document.querySelectorAll('[data-value]');
      for (var j = 0; j < dvEls.length; j++) {
        var dv = dvEls[j].getAttribute('data-value') || '';
        if (dv.indexOf('goo.gl') !== -1) return dv;
      }
      return null;
    }, 7000, 250);

    var result = shortUrl ? shortUrl.trim() : '';

    // ── 4. Close the share dialog ──
    await sleep(150);
    // ESC is the most reliable close method
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true, cancelable: true }));
    await sleep(500);

    return result;

  } catch (e) {
    console.error('[PGScraper] getShareLink error:', e);
    return '';
  }
}

// ─────────────────────────────────────────────────────────────
// SCRAPE: Currently open listing
// ─────────────────────────────────────────────────────────────
async function scrapeCurrentListing() {
  var name     = extractName();
  var address  = extractAddress();
  var phone    = extractPhone();
  var coords   = extractCoordsFromUrl(location.href);
  var shareUrl = await getShareLink();
  var parsed   = parseIndianAddress(address);

  return {
    pgName:        name,
    gender:        '',
    address:       address,
    area:          parsed.area,
    pincode:       parsed.pincode,
    rent:          '',
    phone:         phone,
    nearbyAreas:   '',
    googleMapLink: shareUrl,
    lat:           coords.lat,
    lon:           coords.lon,
  };
}

// ─────────────────────────────────────────────────────────────
// SCRAPE: All results in search sidebar
// ─────────────────────────────────────────────────────────────
async function scrapeSearchResults() {
  var results = [];

  // Collect all result card hrefs upfront
  var linkEls = document.querySelectorAll('a.hfpxzc');
  if (linkEls.length === 0) {
    // Try feed wrapper
    var feed = document.querySelector('[role="feed"]');
    if (feed) linkEls = feed.querySelectorAll('a');
  }

  // Deduplicate hrefs
  var seen = {};
  var hrefs = [];
  for (var i = 0; i < linkEls.length; i++) {
    var href = linkEls[i].getAttribute('href') || '';
    if (href && !seen[href]) {
      seen[href] = true;
      hrefs.push(href);
    }
  }

  if (hrefs.length === 0) {
    chrome.runtime.sendMessage({
      type: 'error',
      message: 'No listings found in sidebar. Search for PGs on Google Maps first, then click Scrape List.',
    });
    return [];
  }

  var total = hrefs.length;
  chrome.runtime.sendMessage({ type: 'progress', current: 0, total: total, status: 'Found ' + total + ' listings. Starting scrape…' });

  for (var idx = 0; idx < total; idx++) {
    var href = hrefs[idx];

    try {
      // Re-find the link in current DOM
      var currentLinks = document.querySelectorAll('a.hfpxzc');
      var targetLink = null;
      for (var j = 0; j < currentLinks.length; j++) {
        if ((currentLinks[j].getAttribute('href') || '') === href) {
          targetLink = currentLinks[j];
          break;
        }
      }

      var prevName = extractName();

      if (targetLink) {
        targetLink.scrollIntoView({ behavior: 'smooth', block: 'center' });
        await sleep(400);
        targetLink.click();
      } else {
        // Direct navigation fallback
        var fullUrl = href.startsWith('http') ? href : ('https://www.google.com' + href);
        location.href = fullUrl;
        await sleep(3500);
      }

      // Wait for detail panel to load (name changes from previous)
      await waitFor(function() {
        var n = extractName();
        return n && n.length > 1 && n !== prevName;
      }, 9000, 300);
      await sleep(500); // extra buffer for phone/address

      var name     = extractName();
      var address  = extractAddress();
      var phone    = extractPhone();
      var coords   = extractCoordsFromUrl(location.href);
      var shareUrl = await getShareLink();
      var parsed   = parseIndianAddress(address);

      var row = {
        pgName:        name,
        gender:        '',
        address:       address,
        area:          parsed.area,
        pincode:       parsed.pincode,
        rent:          '',
        phone:         phone,
        nearbyAreas:   '',
        googleMapLink: shareUrl,
        lat:           coords.lat,
        lon:           coords.lon,
      };

      results.push(row);

      chrome.runtime.sendMessage({
        type:      'progress',
        current:   idx + 1,
        total:     total,
        status:    'Scraped ' + (idx + 1) + '/' + total + ': ' + (name || '(no name)'),
        latestRow: row,
      });

      // ── Navigate back to results list ──
      var backBtn = qs([
        'button[aria-label="Back"]',
        'button[aria-label="back"]',
      ]);
      if (backBtn) {
        backBtn.click();
      } else {
        history.back();
      }

      // Wait for feed/list to reappear
      await waitFor(function() {
        return document.querySelectorAll('a.hfpxzc').length > 0;
      }, 6000, 300);
      await sleep(400);

    } catch (err) {
      console.error('[PGScraper] Error on listing ' + idx, err);

      var errRow = {
        pgName:        '[ERROR ' + (idx + 1) + ']',
        gender: '', address: '', area: '', pincode: '',
        rent: '', phone: '', nearbyAreas: '',
        googleMapLink: '', lat: '', lon: '',
      };
      results.push(errRow);

      chrome.runtime.sendMessage({
        type:      'progress',
        current:   idx + 1,
        total:     total,
        status:    'Error on #' + (idx + 1) + ' — skipping',
        latestRow: errRow,
      });

      try { history.back(); } catch (e2) {}
      await sleep(1500);
    }
  }

  chrome.runtime.sendMessage({ type: 'done', results: results, total: total });
  return results;
}

// ─────────────────────────────────────────────────────────────
// MESSAGE LISTENER
// ─────────────────────────────────────────────────────────────
chrome.runtime.onMessage.addListener(function(request, sender, sendResponse) {
  if (request.action === 'ping') {
    sendResponse({ status: 'ready', url: location.href });
    return false;
  }

  if (request.action === 'scrapeCurrent') {
    scrapeCurrentListing()
      .then(function(r) { sendResponse({ success: true, result: r }); })
      .catch(function(e) { sendResponse({ success: false, error: e.message }); });
    return true;
  }

  if (request.action === 'scrapeList') {
    scrapeSearchResults()
      .then(function(r) { sendResponse({ success: true, results: r }); })
      .catch(function(e) { sendResponse({ success: false, error: e.message }); });
    return true;
  }
});

console.log('[PGScraper] v1.1 loaded:', location.href);
