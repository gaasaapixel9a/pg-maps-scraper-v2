# PG Maps Lead Scraper — Chrome Extension
## For pgnearyou.com · Built by Satish

---

## Installation (Load Unpacked)

1. Open Chrome → go to `chrome://extensions/`
2. Enable **Developer Mode** (toggle top-right)
3. Click **"Load unpacked"**
4. Select the `pg-maps-scraper` folder
5. The extension icon appears in your toolbar

---

## How to Use

### Option A — Scrape a Full Search List (Recommended for bulk)
1. Go to [maps.google.com](https://maps.google.com)
2. Search: `PG near Koramangala`, `Paying Guest HSR Layout`, etc.
3. Wait for the sidebar results to load
4. Click the extension icon → click **⚡ Scrape List**
5. The extension will automatically click each result, extract all data, get the share link, and come back
6. Watch the progress bar — do NOT interact with the page while scraping
7. Click **⬇ Export CSV** when done

### Option B — Scrape a Single Listing
1. Open any Google Maps business listing (PG/property)
2. Click the extension icon → click **📌 Scrape Current**
3. The share link + all data is extracted
4. Repeat for more listings, then Export CSV

---

## CSV Output Columns

| Column | Source |
|---|---|
| PG Name | Business name from listing |
| Gender | **Fill manually** (M/F/BOTH) |
| Address | Full address from listing |
| Area | Auto-parsed from address |
| Pincode | Auto-extracted (6-digit) |
| Rent | **Fill manually** |
| Contact Phone | Phone from listing |
| Nearby Areas CSV | **Fill manually** |
| Google Map Link | `maps.app.goo.gl/...` share link |
| Lat | Latitude from URL |
| Lon | Longitude from URL |

---

## Notes

- **Share link accuracy**: The extension clicks the "Share" button on each listing and captures the `maps.app.goo.gl/...` short URL from the share dialog. This is the exact same link a user gets by clicking Share manually.
- **Scroll results first**: On long search lists, scroll to the bottom of the sidebar before scraping so all results are loaded in the DOM.
- **Rate / delays**: Built-in 2.5s delays between listings to avoid getting blocked by Google.
- **Do not click**: While bulk scraping is running, do not click anywhere on the Maps page.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| Buttons are greyed out | Make sure you're on `maps.google.com` |
| Share link is empty | Google Maps DOM may have updated — check if Share button is visible |
| Name/address missing | Some listings have incomplete data on Maps |
| Scrape stops midway | Reload the extension and Maps, try again |
"# pg-maps-scraper-v2" 
