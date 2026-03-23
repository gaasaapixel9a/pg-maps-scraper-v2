// background.js — Service Worker
// Relays progress messages from content script to popup

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'progress' || message.type === 'done' || message.type === 'error') {
    // Forward to popup (all extension pages)
    chrome.runtime.sendMessage(message).catch(() => {});
  }
});
