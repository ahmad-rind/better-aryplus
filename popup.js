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

const RELOAD_KEYS = new Set(["blockAds", "blockTrackers", "blockTelemetry", "fastFonts"]);

const CATEGORIES = [
  {
    id: "ads",
    title: "Ads & Trackers",
    sub: "Ad blocking, trackers & overlays",
    items: [
      { key: "blockAds", name: "Block Ads" },
      { key: "blockTrackers", name: "Block Trackers" },
      { key: "hideAdOverlays", name: "Hide Ad Overlays" },
    ],
  },
  {
    id: "telemetry",
    title: "Telemetry & Privacy",
    sub: "Analytics, beacons & cookie prompts",
    items: [
      { key: "blockTelemetry", name: "Block Telemetry" },
      { key: "hideCookieBanner", name: "Hide Cookie Banner" },
    ],
  },
  {
    id: "ui",
    title: "UI & Layout",
    sub: "Side episodes, theater & page sections",
    items: [
      { key: "sideEpisodes", name: "Side Episode Tiles" },
      { key: "textEpisodes", name: "Text-Only Episode List" },
      { key: "theaterMode", name: "Theater Mode" },
      { key: "cleanEmpty", name: "Clean Empty Clutter" },
      { key: "hideHeroBanner", name: "Hide Top Banner" },
      { key: "hideCategoryRows", name: "Hide Category Rows" },
      { key: "hideTrending", name: "Hide Trending Row" },
      { key: "hideFooter", name: "Hide Footer" },
      { key: "disableAnimations", name: "Disable Animations" },
    ],
  },
  {
    id: "perf",
    title: "Performance",
    sub: "Thumbnails, hero video & fonts",
    items: [
      { key: "fastThumbnails", name: "Instant Thumbnails" },
      { key: "stopHeroVideo", name: "Block Trailers & Hero Video" },
      { key: "fastFonts", name: "Fast System Fonts" },
    ],
  },
  {
    id: "player",
    title: "Player & System",
    sub: "Shortcuts & downloader",
    items: [
      { key: "rememberPlayer", name: "Shortcuts & Remember Vol" },
      { key: "autoNextEpisode", name: "Auto-Next Episode" },
      { key: "keepDownloader", name: "Downloader" },
      { key: "showDebugLogs", name: "Debug Logs" },
    ],
  },
];

let S = Object.assign({}, DEFAULTS);
let activeCategory = null;

function load() {
  chrome.storage.local.get("settings", (r) => {
    S = Object.assign({}, DEFAULTS, r.settings || {});
    if (!r.settings) chrome.storage.local.set({ settings: S });
    render();
  });
}

function save(needsReload) {
  chrome.storage.local.set({ settings: S });
  if (needsReload) document.getElementById("reload-bar").style.display = "flex";
  render();
}

function renderItem(it) {
  if (it.type === "select") {
    const cur = String(S[it.key] || "auto");
    const opts = it.options.map((o) =>
      '<option value="' + o.value + '"' + (cur === o.value ? " selected" : "") + ">" + o.label + "</option>"
    ).join("");
    return (
      '<div class="item item-select">' +
        '<span class="name">' + it.name + "</span>" +
        '<select class="sel" data-key="' + it.key + '">' + opts + "</select></div>"
    );
  }
  const on = !!S[it.key];
  return (
    '<div class="item' + (on ? " on" : "") + '" data-key="' + it.key + '">' +
      '<span class="name">' + it.name + "</span>" +
      '<span class="sw"></span></div>'
  );
}

function renderHeader() {
  const dot = document.getElementById("dot");
  const status = document.getElementById("status");
  const toggle = document.getElementById("ext-toggle");

  toggle.classList.toggle("on", !!S.extensionEnabled);
  dot.classList.toggle("off", !S.extensionEnabled);

  if (!S.extensionEnabled) {
    status.className = "off";
    status.textContent = "Disabled";
    return;
  }
  const layers = [S.blockAds, S.blockTrackers, S.blockTelemetry].filter(Boolean).length;
  status.className = layers === 3 ? "" : "warn";
  status.textContent = layers === 3 ? "Protected" : layers + " of 3 on";
}

function render() {
  renderHeader();
  const bd = document.getElementById("bd");

  if (!S.extensionEnabled) {
    bd.innerHTML =
      '<div class="disabled-card">' +
        "<p>Extension is paused. All blocking, UI tweaks, and downloader features are off.</p>" +
        '<button type="button" id="quick-enable">Enable Extension</button>' +
      "</div>";
    document.getElementById("quick-enable").addEventListener("click", () => {
      S.extensionEnabled = true;
      save(true);
    });
    return;
  }

  const cat = activeCategory ? CATEGORIES.find((c) => c.id === activeCategory) : null;
  if (cat) {
    bd.innerHTML =
      '<div class="sub-head">' +
        '<button type="button" class="sub-back" id="sub-back">&#8249; Back</button>' +
        '<span class="sub-title">' + cat.title + "</span>" +
      "</div>" +
      '<div class="sub-items">' + cat.items.map(renderItem).join("") + "</div>";

    document.getElementById("sub-back").addEventListener("click", () => {
      activeCategory = null;
      render();
    });

    bd.querySelectorAll(".item[data-key]").forEach((row) => {
      row.addEventListener("click", () => {
        const key = row.dataset.key;
        S[key] = !S[key];
        save(RELOAD_KEYS.has(key));
      });
    });

    bd.querySelectorAll("select.sel[data-key]").forEach((sel) => {
      sel.addEventListener("change", () => {
        const key = sel.dataset.key;
        S[key] = sel.value;
        save(RELOAD_KEYS.has(key));
      });
    });
    return;
  }

  const presetsHtml =
    '<div class="presets">' +
      '<button type="button" class="preset" data-preset="balanced">Balanced</button>' +
      '<button type="button" class="preset" data-preset="ultrafast">Ultra-Fast</button>' +
    "</div>";

  const catsHtml = CATEGORIES.map((c) => {
    const toggleItems = c.items.filter((it) => it.type !== "select");
    const onCount = toggleItems.filter((it) => !!S[it.key]).length;
    const badge = onCount + "/" + toggleItems.length;
    return (
      '<button type="button" class="cat-card" data-cat="' + c.id + '">' +
        '<div class="cat-info">' +
          '<span class="cat-title">' + c.title + "</span>" +
          '<span class="cat-sub">' + c.sub + "</span>" +
        "</div>" +
        '<div class="cat-right">' +
          '<span class="cat-badge">' + badge + "</span>" +
          '<span class="cat-chev">&#8250;</span>' +
        "</div>" +
      "</button>"
    );
  }).join("");

  bd.innerHTML = presetsHtml + '<div class="cat-list">' + catsHtml + "</div>";

  bd.querySelectorAll(".preset").forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = btn.dataset.preset;
      if (p === "balanced") {
        S = Object.assign({}, DEFAULTS);
      } else if (p === "ultrafast") {
        S = Object.assign({}, DEFAULTS, {
          fastFonts: true,
          fastThumbnails: true,
          disableAnimations: true,
          stopHeroVideo: true,
          cleanEmpty: true,
        });
      }
      save(true);
    });
  });

  bd.querySelectorAll(".cat-card[data-cat]").forEach((card) => {
    card.addEventListener("click", () => {
      activeCategory = card.dataset.cat;
      render();
    });
  });
}

document.getElementById("ext-toggle").addEventListener("click", () => {
  S.extensionEnabled = !S.extensionEnabled;
  save(true);
});

document.getElementById("reload-tab").addEventListener("click", () => {
  dlFindTab((tabId) => {
    if (tabId) chrome.tabs.reload(tabId);
    document.getElementById("reload-bar").style.display = "none";
  });
});

document.getElementById("reset").addEventListener("click", () => {
  S = Object.assign({}, DEFAULTS);
  activeCategory = null;
  save(true);
});

document.getElementById("open").addEventListener("click", () => {
  chrome.tabs.create({ url: "https://aryplus.tv/" });
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.settings) {
    S = Object.assign({}, DEFAULTS, changes.settings.newValue || {});
    render();
  }
});

// ---------------------------------------------------------------- downloads
const DL_MSG = "ary-control-v4";
let dlTabId = null;
let dlSeq = 0;
let lastSavedMsg = "";
let activeTab = "settings";
let dlPollTimer = null;

function escHtml(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

function updateDlTabDot(busy) {
  const dot = document.getElementById("dl-tab-dot");
  if (dot) dot.classList.toggle("show", !!busy);
}

function startDlPolling() {
  if (dlPollTimer) return;
  dlPoll();
  dlPollTimer = setInterval(dlPoll, 500);
}

function stopDlPolling() {
  if (!dlPollTimer) return;
  clearInterval(dlPollTimer);
  dlPollTimer = null;
}

chrome.storage.local.get("lastDownload", (r) => {
  if (r && r.lastDownload) lastSavedMsg = r.lastDownload;
});

function dlFindTab(cb) {
  chrome.tabs.query({ url: ["https://aryplus.tv/*", "https://*.aryplus.tv/*"] }, (tabs) => {
    const tab = (tabs || []).find((t) => t.active) || (tabs || [])[0];
    dlTabId = tab && tab.id ? tab.id : null;
    cb(dlTabId);
  });
}

function dlRequest(action, index, cb) {
  const send = () => {
    if (!dlTabId) { cb(null); return; }
    const id = "dl-" + (++dlSeq);
    chrome.tabs.sendMessage(dlTabId, { source: DL_MSG, type: "dl-request", id, action, index }, (resp) => {
      if (chrome.runtime.lastError) { cb(null); return; }
      cb(resp || null);
    });
  };
  if (dlTabId) send();
  else dlFindTab(send);
}

function fmtMB(bytes) {
  const mb = (bytes || 0) / 1e6;
  return (mb < 100 ? mb.toFixed(1) : Math.round(mb)) + " MB";
}

function fmtRate(bytesPerSec) {
  if (!bytesPerSec || bytesPerSec <= 0) return "";
  return bytesPerSec >= 1e6 ? (bytesPerSec / 1e6).toFixed(1) + " MB/s" : Math.round(bytesPerSec / 1e3) + " KB/s";
}

function dlRender(state, bgState) {
  const st = document.getElementById("dl-status");
  const list = document.getElementById("dl-list");
  const prog = document.getElementById("dl-prog");
  const cancel = document.getElementById("dl-cancel");
  const hasBg = !!(bgState && (bgState.busy || (bgState.progress === 1 && bgState.status === "Saved") || bgState.statusErr));
  updateDlTabDot(bgState && bgState.busy);
  const idle = (msg) => {
    st.textContent = lastSavedMsg ? msg + "  ·  Last: " + lastSavedMsg : msg;
    st.className = "dl-status";
    list.innerHTML = "";
    prog.style.display = "none";
    cancel.style.display = "none";
  };
  if (!S.extensionEnabled) { idle("Extension is disabled."); return; }
  if (!hasBg) {
    if (!state) { idle("Open aryplus.tv."); return; }
    if (state.error) { st.textContent = state.error; st.className = "dl-status err"; return; }
    if (!state.keepDownloader) { idle("Downloader is off."); return; }
    if (!state.onVideoPage) { idle("Open a video page."); return; }
  }

  const active = hasBg ? bgState : state;
  if (active.status === "Saved" || (active.statusErr && active.status)) {
    const title = active.title || (state && state.title) || "";
    const note = active.status + (title ? " (" + title.slice(0, 28) + ")" : "");
    if (note !== lastSavedMsg) {
      lastSavedMsg = note;
      chrome.storage.local.set({ lastDownload: note });
    }
  }

  const titlePrefix = hasBg && bgState.title && (!state || !state.onVideoPage) ? bgState.title + " · " : "";
  st.textContent = titlePrefix + (active.status || "");
  st.className = "dl-status" + (active.statusErr ? " err" : "");
  if (active.progress >= 0 && (active.busy || active.progress === 1)) {
    prog.style.display = "block";
    const pct = Math.round(active.progress * 100);
    document.getElementById("dl-fill").style.width = pct + "%";
    const parts = [pct + "%", fmtMB(active.bytes || 0)];
    if (active.busy) {
      const r = fmtRate(active.rate);
      if (r) parts.push(r);
    }
    document.getElementById("dl-meta").textContent = parts.join("  ·  ");
  } else {
    prog.style.display = "none";
  }
  cancel.style.display = active.busy ? "" : "none";
  const variants = (state && state.onVideoPage && state.keepDownloader && state.variants) ? state.variants : [];
  list.innerHTML = variants.map((v, i) =>
    '<div class="dl-row"><span class="q">' + escHtml(v.label) + "</span>" +
    '<button data-dl="' + i + '"' + (active.busy ? " disabled" : "") + ">Download</button></div>"
  ).join("");
  list.querySelectorAll("[data-dl]").forEach((btn) => {
    btn.addEventListener("click", () => {
      dlRequest("start", +btn.dataset.dl, () => dlPoll());
    });
  });
}

function dlPoll() {
  chrome.runtime.sendMessage({ source: DL_MSG, type: "dl-bg-state" }, (bgState) => {
    if (chrome.runtime.lastError) bgState = null;
    dlRequest("state", undefined, (pageState) => dlRender(pageState, bgState));
  });
}

document.getElementById("dl-rescan").addEventListener("click", () => {
  chrome.runtime.sendMessage({ source: DL_MSG, type: "dl-bg-state" }, (bgState) => {
    if (chrome.runtime.lastError) bgState = null;
    dlRequest("rescan", undefined, (pageState) => dlRender(pageState, bgState));
  });
});

document.getElementById("dl-cancel").addEventListener("click", () => {
  chrome.runtime.sendMessage({ source: DL_MSG, type: "dl-bg-cancel" }, () => dlPoll());
});

// Single background-status check on open so the Downloads tab dot reflects active jobs without polling on Settings.
chrome.runtime.sendMessage({ source: DL_MSG, type: "dl-bg-state" }, (bgState) => {
  if (!chrome.runtime.lastError && bgState) updateDlTabDot(bgState.busy);
});

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    activeTab = tab.dataset.tab;
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t === tab));
    document.getElementById("panel-downloads").style.display = activeTab === "downloads" ? "" : "none";
    document.getElementById("panel-settings").style.display = activeTab === "settings" ? "" : "none";
    if (activeTab === "downloads") startDlPolling();
    else stopDlPolling();
  });
});

load();
