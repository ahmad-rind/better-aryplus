const MSG = "ary-control-v4";
const KEY = "ary_control_center_v4";
const DEFAULTS = {
  extensionEnabled: true,
  blockAds: true,
  blockTrackers: true,
  blockTelemetry: true,
  hideAdOverlays: true,
  stopHeroVideo: true,
  cleanEmpty: true,
  fastFonts: false,
  fastThumbnails: true,
  hideCategoryRows: false,
  hideTrending: false,
  hideHeroBanner: false,
  hideFooter: false,
  hideCookieBanner: true,
  disableAnimations: false,
  theaterMode: false,
  sideEpisodes: true,
  textEpisodes: true,
  rememberPlayer: true,
  autoNextEpisode: false,
  keepDownloader: true,
  showDebugLogs: false,
};

function merged(raw) {
  return Object.assign({}, DEFAULTS, raw || {});
}

function push(settings) {
  const S = merged(settings);
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
  try {
    document.documentElement.dataset.aryReady = "1";
  } catch (e) {}
  window.postMessage({ source: MSG, type: "settings-push", settings: S }, "*");
}

chrome.storage.local.get("settings", (r) => push(r.settings));

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.settings) push(changes.settings.newValue);
});

// Settings only flow one way (extension -> page): the page cannot
// write protection settings. Only UI theaterMode sync is accepted.
window.addEventListener("message", (e) => {
  if (e.source !== window || !e.data || e.data.source !== MSG) return;
  if (e.data.type === "theater-sync") {
    const val = !!e.data.theaterMode;
    chrome.storage.local.get("settings", (r) => {
      const S = merged(r.settings);
      if (S.theaterMode === val) return;
      S.theaterMode = val;
      chrome.storage.local.set({ settings: S });
    });
    return;
  }
  if (e.data.type === "dl-bg-start" || e.data.type === "dl-bg-cancel" || e.data.type === "dl-bg-state") {
    const id = e.data.id;
    chrome.runtime.sendMessage(e.data, (resp) => {
      const payload = chrome.runtime.lastError
        ? { error: chrome.runtime.lastError.message || "Background unavailable." }
        : (resp || null);
      try { window.postMessage({ source: MSG, type: "dl-bg-reply", id, payload }, "*"); } catch (err) {}
    });
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.source !== MSG || msg.type !== "dl-request") return;
  const id = msg.id;
  let done = false;
  const onReply = (e) => {
    if (e.source !== window || !e.data || e.data.source !== MSG) return;
    if (e.data.type !== "dl-reply" || e.data.id !== id) return;
    done = true;
    window.removeEventListener("message", onReply);
    sendResponse(e.data.payload);
  };
  window.addEventListener("message", onReply);
  window.postMessage({ source: MSG, type: "dl-request", id, action: msg.action, index: msg.index }, "*");
  setTimeout(() => {
    if (done) return;
    window.removeEventListener("message", onReply);
    try { sendResponse({ error: "The page did not answer. Reload the aryplus.tv tab once." }); } catch (e) {}
  }, 4000);
  return true;
});
