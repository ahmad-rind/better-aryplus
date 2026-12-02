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
  hideFooter: false,
  hideCookieBanner: true,
  disableAnimations: false,
  theaterMode: false,
  sideEpisodes: true,
  rememberPlayer: true,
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

chrome.runtime.onInstalled.addListener((details) => {
  if (details && details.reason === "update") {
    chrome.storage.local.get("settings", (r) => {
      const S = merged(r.settings);
      S.sideEpisodes = true;
      chrome.storage.local.set({ settings: S }, () => applyRules(S));
    });
  } else {
    boot();
  }
});
chrome.runtime.onStartup.addListener(boot);
boot();

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.settings) applyRules(merged(changes.settings.newValue));
});
