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

function paintBadge(S) {
  if (!S.extensionEnabled) {
    try {
      chrome.action.setBadgeText({ text: "OFF" });
      chrome.action.setBadgeBackgroundColor({ color: "#52525b" });
      if (chrome.action.setBadgeTextColor) {
        chrome.action.setBadgeTextColor({ color: "#ffffff" });
      }
    } catch (e) {}
    return;
  }
  const layers = [S.blockAds, S.blockTrackers, S.blockTelemetry].filter(Boolean).length;
  const text = layers === 3 ? "" : layers === 0 ? "OFF" : String(layers);
  try {
    chrome.action.setBadgeText({ text });
    chrome.action.setBadgeBackgroundColor({ color: layers === 3 ? "#a3e635" : "#c45555" });
    if (chrome.action.setBadgeTextColor) {
      chrome.action.setBadgeTextColor({ color: "#111111" });
    }
  } catch (e) {}
}

function applyRules(S) {
  const enable = [];
  const disable = [];
  if (!S.extensionEnabled) {
    disable.push("ads", "trackers", "telemetry", "fonts");
  } else {
    (S.blockAds ? enable : disable).push("ads");
    (S.blockTrackers ? enable : disable).push("trackers");
    (S.blockTelemetry ? enable : disable).push("telemetry");
    (S.fastFonts ? enable : disable).push("fonts");
  }
  chrome.declarativeNetRequest.updateEnabledRulesets({
    enableRulesetIds: enable,
    disableRulesetIds: disable,
  }).catch(() => {});
  paintBadge(S);
}

function boot() {
  chrome.storage.local.get("settings", (r) => {
    const S = merged(r.settings);
    if (!r.settings) chrome.storage.local.set({ settings: S });
    applyRules(S);
  });
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get("settings", (r) => {
    const S = merged(r.settings);
    chrome.storage.local.set({ settings: S }, () => applyRules(S));
  });
});
chrome.runtime.onStartup.addListener(boot);
boot();

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.settings) applyRules(merged(changes.settings.newValue));
});

const DL_MSG = "ary-control-v4";
const OFFSCREEN_URL = chrome.runtime.getURL("offscreen.html");
let creatingOffscreen = null;
let offscreenCloseTimer = null;
const activeBlobDownloads = new Map();
const pendingBlobFilenames = new Map();

const bgDlState = {
  busy: false,
  title: "",
  label: "",
  status: "",
  statusErr: false,
  progress: -1,
  bytes: 0,
  total: 0,
  rate: 0,
};

async function hasOffscreen() {
  if (typeof chrome.runtime.getContexts === "function") {
    const ctxs = await chrome.runtime.getContexts({
      contextTypes: ["OFFSCREEN_DOCUMENT"],
      documentUrls: [OFFSCREEN_URL],
    });
    return ctxs.length > 0;
  }
  const all = await self.clients.matchAll({ includeUncontrolled: true, type: "window" });
  return all.some((c) => c.url === OFFSCREEN_URL);
}

async function ensureOffscreen() {
  if (offscreenCloseTimer) {
    clearTimeout(offscreenCloseTimer);
    offscreenCloseTimer = null;
  }
  if (await hasOffscreen()) return;
  if (creatingOffscreen) {
    await creatingOffscreen;
    return;
  }
  creatingOffscreen = chrome.offscreen.createDocument({
    url: "offscreen.html",
    reasons: ["BLOBS"],
    justification: "Download and transmux HLS streams into MP4 files in the background across page reloads and navigation.",
  }).catch(() => {});
  try {
    await creatingOffscreen;
  } finally {
    creatingOffscreen = null;
  }
}

function scheduleOffscreenClose() {
  if (offscreenCloseTimer) clearTimeout(offscreenCloseTimer);
  offscreenCloseTimer = setTimeout(async () => {
    offscreenCloseTimer = null;
    if (bgDlState.busy || activeBlobDownloads.size > 0 || pendingBlobFilenames.size > 0) return;
    try {
      if (await hasOffscreen()) {
        await chrome.offscreen.closeDocument();
      }
    } catch (e) {}
  }, 15000);
}

function revokeBlobUrl(blobUrl) {
  if (!blobUrl) return;
  try {
    chrome.runtime.sendMessage({ source: DL_MSG, type: "dl-offscreen-revoke", blobUrl }).catch(() => {});
  } catch (e) {}
}

chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
  if (!item || !item.url) return;
  const fname = pendingBlobFilenames.get(item.url);
  if (fname) {
    suggest({ filename: fname, conflictAction: "uniquify" });
  }
});

chrome.downloads.onChanged.addListener((delta) => {
  if (!delta || !delta.state) return;
  const cur = delta.state.current;
  if (cur !== "complete" && cur !== "interrupted") return;
  const blobUrl = activeBlobDownloads.get(delta.id);
  if (blobUrl) {
    activeBlobDownloads.delete(delta.id);
    pendingBlobFilenames.delete(blobUrl);
    revokeBlobUrl(blobUrl);
    scheduleOffscreenClose();
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.source !== DL_MSG) return;

  if (msg.type === "dl-bg-state") {
    sendResponse(Object.assign({}, bgDlState));
    return;
  }

  if (msg.type === "dl-bg-start") {
    if (bgDlState.busy) {
      sendResponse({ error: "A download is already in progress." });
      return;
    }
    ensureOffscreen().then(() => {
      chrome.runtime.sendMessage({
        source: DL_MSG,
        type: "dl-offscreen-start",
        url: msg.url,
        label: msg.label,
        title: msg.title,
        bandwidth: msg.bandwidth || 0,
      }, (resp) => {
        if (chrome.runtime.lastError) {
          sendResponse({ error: chrome.runtime.lastError.message || "Failed to start background download." });
          return;
        }
        sendResponse(resp || { started: true, label: msg.label || "" });
      });
    }).catch((err) => {
      sendResponse({ error: (err && err.message) || "Failed to open background downloader." });
    });
    return true;
  }

  if (msg.type === "dl-bg-cancel") {
    chrome.runtime.sendMessage({ source: DL_MSG, type: "dl-offscreen-cancel" }, () => {
      if (chrome.runtime.lastError) { /* offscreen may not exist */ }
      sendResponse(Object.assign({}, bgDlState));
    });
    return true;
  }

  if (msg.type === "dl-bg-update") {
    if (msg.state && typeof msg.state === "object") {
      Object.assign(bgDlState, msg.state);
      if (bgDlState.status === "Saved" || (bgDlState.statusErr && bgDlState.status)) {
        const note = bgDlState.status + (bgDlState.title ? " (" + bgDlState.title.slice(0, 28) + ")" : "");
        chrome.storage.local.set({ lastDownload: note });
      }
      if (!bgDlState.busy) {
        scheduleOffscreenClose();
      } else if (offscreenCloseTimer) {
        clearTimeout(offscreenCloseTimer);
        offscreenCloseTimer = null;
      }
    }
    return;
  }

  if (msg.type === "dl-bg-save" && msg.blobUrl) {
    const filename = (msg.filename || "aryplus-video.mp4").replace(/[\\/:*?"<>|]/g, "");
    pendingBlobFilenames.set(msg.blobUrl, filename);
    chrome.downloads.download({ url: msg.blobUrl, filename, saveAs: false }, (downloadId) => {
      if (chrome.runtime.lastError || !downloadId) {
        pendingBlobFilenames.delete(msg.blobUrl);
        revokeBlobUrl(msg.blobUrl);
        return;
      }
      activeBlobDownloads.set(downloadId, msg.blobUrl);
    });
  }
});
