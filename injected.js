(function () {
  "use strict";
  if (window.__aryControlInstalled) return;
  window.__aryControlInstalled = true;

  const W = window;
  const MSG = "ary-control-v4";
  const SETTINGS_KEY = "ary_control_center_v4";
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

  let S = Object.assign({}, DEFAULTS, readStored());
  let rawFetch = W.fetch ? W.fetch.bind(W) : null;

  function readStored() {
    try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}"); } catch (e) { return {}; }
  }

  function log(...a) {
    if (!S.showDebugLogs) return;
    try { console.info("[ARY Control]", ...a); } catch (e) {}
  }

  function saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(S)); } catch (e) {}
  }

  function clearExtensionUI() {
    const html = document.documentElement;
    [
      "ary-no-anim", "ary-hide-rows", "ary-hide-trending", "ary-hide-footer",
      "ary-hide-cookie", "ary-block-ads", "ary-hide-overlays", "ary-allow-ads",
      "ary-clean-empty", "ary-fast-fonts", "ary-fast-thumbs",
      "ary-theater", "ary-side-episodes", "ary-on-video",
    ].forEach((cls) => html.classList.remove(cls));
    document.querySelectorAll(".ary-theater-btn, .ary-dl-wrap").forEach((el) => el.remove());
    if (typeof sideResizeObs !== "undefined" && sideResizeObs) {
      sideResizeObs.disconnect();
      sideObservedEl = null;
    }
  }

  function applySettings() {
    if (!S.extensionEnabled) {
      clearExtensionUI();
      return;
    }
    const html = document.documentElement;
    html.classList.toggle("ary-no-anim", !!S.disableAnimations);
    html.classList.toggle("ary-hide-rows", !!S.hideCategoryRows);
    html.classList.toggle("ary-hide-trending", !!S.hideTrending);
    html.classList.toggle("ary-hide-footer", !!S.hideFooter);
    html.classList.toggle("ary-hide-cookie", !!S.hideCookieBanner);
    html.classList.toggle("ary-block-ads", !!S.blockAds);
    html.classList.toggle("ary-hide-overlays", !!S.hideAdOverlays);
    html.classList.toggle("ary-allow-ads", !S.blockAds && !S.hideAdOverlays);
    html.classList.toggle("ary-clean-empty", !!S.cleanEmpty);
    html.classList.toggle("ary-fast-fonts", !!S.fastFonts);
    html.classList.toggle("ary-fast-thumbs", !!S.fastThumbnails);
    html.classList.toggle("ary-theater", !!S.theaterMode);
    html.classList.toggle("ary-side-episodes", !!S.sideEpisodes);
    html.classList.toggle("ary-on-video", /^\/video\//.test(location.pathname));
    if (!S.keepDownloader) {
      document.querySelectorAll(".ary-dl-wrap").forEach((el) => el.remove());
    } else if (typeof ensureDownloadButton === "function") {
      ensureDownloadButton();
    }
    if (typeof ensureTheaterButton === "function") ensureTheaterButton();
    if (typeof syncSideEpisodes === "function") syncSideEpisodes();
    if (S.fastThumbnails && typeof boostThumbnails === "function") boostThumbnails();
  }

  // Section marking (from the v6 reference implementation): the home
  // page renders every rail as .main-sections; trending/popular rails
  // are tagged so the CSS can hide them separately from category rows.
  const TRENDING_RE = /trending|most popular|top\s*10/i;

  function markSections() {
    if (!document.body) return;
    try {
      document.querySelectorAll(".main-sections").forEach((el) => {
        // Re-evaluate every pass: a rail first seen before its heading
        // rendered (or with a card title first) must not stay mistagged.
        const heads = el.querySelectorAll("h1, h2, h3, h4, h5, h6");
        let trending = false;
        heads.forEach((h) => { if (TRENDING_RE.test(h.textContent || "")) trending = true; });
        if (!heads.length) {
          const t = el.querySelector('[class*="title"]');
          if (!t) return;
          trending = TRENDING_RE.test(t.textContent || "");
        }
        const val = trending ? "trending" : "row";
        if (el.getAttribute("data-ary-rail") !== val) el.setAttribute("data-ary-rail", val);
      });
    } catch (e) {}
  }

  function installSectionWatcher() {
    markSections();
    let pending = false;
    try {
      const observer = new MutationObserver(() => {
        if (pending) return;
        pending = true;
        setTimeout(() => {
          pending = false;
          if (!S.extensionEnabled) return;
          markSections();
          if (S.stopHeroVideo) stopHeroVideos();
          if (S.cleanEmpty) dedupeStyles();
          if (S.fastThumbnails && typeof boostThumbnails === "function") boostThumbnails();
          syncSideEpisodes();
          if (typeof ensureTheaterButton === "function") ensureTheaterButton();
          if (typeof ensureDownloadButton === "function") ensureDownloadButton();
        }, 400);
      });
      observer.observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) {}
  }

  // Settings arrive from the extension (bridge.js) and apply live.
  W.addEventListener("message", (e) => {
    if (e.source !== W || !e.data || e.data.source !== MSG || e.data.type !== "settings-push") return;
    const next = JSON.stringify(Object.assign({}, DEFAULTS, e.data.settings || {}));
    if (next === JSON.stringify(S)) return;
    S = JSON.parse(next);
    saveSettings();
    applySettings();
  });

  /* ------------------------------------------------------------------ ads */
  const AD_HOST_RE = /(doubleclick\.net|googlesyndication\.com|googleadservices\.com|googletagservices\.com|fundingchoicesmessages\.google\.com|imasdk\.googleapis\.com|flashtalking\.com|adnxs\.com|amazon-adsystem\.com|taboola\.com|outbrain\.com|criteo\.|pubmatic\.com|rubiconproject\.com|smartadserver\.com|adsrvr\.org|moatads\.com|scorecardresearch\.com|pagead2\.|adservice\.google\.|googleads\.|securepubads\.|pubads\.g\.|2mdn\.net|adtrafficquality\.google|cdn\.ampproject\.org|id5-sync\.com|crwdcntrl\.net|pubcid\.org|aryplusvmap-vpammanager\.wxj6pg\.easypanel\.host|be\.aryplus\.tv\/api\/v2\/ad-experience|google\.com\/recaptcha\/api2\/aframe|google\.com\/ads\/measurement|google\.com\.pk\/ads\/ga-audiences)/i;
  const VAST_RE = /(gampad\/ads|pagead\/ads|output=vast|adtag|vast|vmap)/i;
  const TRACKER_RE = /(google-analytics\.com|googletagmanager\.com|analytics\.google\.com|mixpanel\.com|segment\.(io|com)|amplitude\.com|hotjar\.(com|io)|fullstory\.com|bat\.bing\.com|facebook\.com\/tr|connect\.facebook\.net|analytics\.tiktok\.com|snap\.licdn\.com|px\.ads\.linkedin\.com|ct\.pinterest\.com|firebase\.googleapis\.com|gstatic\.com\/firebasejs|be\.aryplus\.tv\/api\/v2\/loyalty\/public\/tracking-config)/i;
  const TELEMETRY_RE = /(statcounter\.com|sentry\.io|logrocket\.com|cloudflareinsights\.com|push\.aryservices\.com\.pk|analytics\.aryplus\.tv|gstatic\.com\/cv\/js\/sender)/i;

  function isAdUrl(url) {
    if (!S.extensionEnabled) return false;
    if (!S.blockAds && !S.blockTrackers && !S.blockTelemetry) return false;
    const u = String(url || "").toLowerCase();
    if (S.blockAds && (AD_HOST_RE.test(u) || VAST_RE.test(u))) return true;
    if (S.blockTrackers && TRACKER_RE.test(u)) return true;
    if (S.blockTelemetry && TELEMETRY_RE.test(u)) return true;
    return false;
  }

  function isVastUrl(url) { return VAST_RE.test(String(url || "")); }

  function payloadFor(url) {
    const u = String(url || "");
    if (/be\.aryplus\.tv\/api\/v2\/ad-experience/i.test(u)) return '{"success":true,"count":0,"data":[]}';
    if (isVastUrl(u)) return '<?xml version="1.0" encoding="UTF-8"?><VAST version="3.0"></VAST>';
    if (/\.json($|\?)/i.test(u)) return "{}";
    return "";
  }

  function isEpisodeApiUrl(url) {
    return /be\.aryplus\.tv\/api\/(?:v\d+\/)?cdn\/ep\//i.test(String(url || ""));
  }

  function stripEpisodeAds(data) {
    if (!data || typeof data !== "object") return data;
    const clean = (o) => {
      if (!o || typeof o !== "object") return;
      if ("streamAds" in o) o.streamAds = false;
      if ("tag" in o) o.tag = "";
      if ("adTag" in o) o.adTag = "";
      if ("vastTag" in o) o.vastTag = "";
      if ("vmapTag" in o) o.vmapTag = "";
      if ("ads" in o && Array.isArray(o.ads)) o.ads = [];
      if ("midrolls" in o && Array.isArray(o.midrolls)) o.midrolls = [];
      if ("preroll" in o) o.preroll = null;
    };
    clean(data);
    if (data.data) clean(data.data);
    if (data.episode) clean(data.episode);
    return data;
  }

  function installNetworkHooks() {
    try {
      const origFetch = W.fetch;
      if (typeof origFetch === "function" && !origFetch.__aryWrapped) {
        rawFetch = origFetch.bind(W);
        const wrapped = function (input, init) {
          const url = (typeof input === "string") ? input : (input && input.url) || "";
          dlNoteUrl(url);
          if (isAdUrl(url)) {
            const body = payloadFor(url);
            const ct = isVastUrl(url) ? "application/xml" : (body.startsWith("{") ? "application/json" : "text/plain");
            return Promise.resolve(new W.Response(body, { status: 200, statusText: "OK", headers: { "Content-Type": ct } }));
          }
          if (S.extensionEnabled && S.blockAds && isEpisodeApiUrl(url)) {
            return origFetch.call(this, input, init).then(async (res) => {
              if (!res || !res.ok) return res;
              try {
                const json = stripEpisodeAds(await res.clone().json());
                return new W.Response(JSON.stringify(json), {
                  status: res.status,
                  statusText: res.statusText,
                  headers: res.headers,
                });
              } catch (e) {
                return res;
              }
            });
          }
          return origFetch.call(this, input, init);
        };
        wrapped.__aryWrapped = true;
        W.fetch = wrapped;
      }
    } catch (e) {}

    try {
      const XHR = W.XMLHttpRequest;
      if (!XHR.prototype.__aryOpen) {
        const origOpen = XHR.prototype.open;
        const origSend = XHR.prototype.send;
        XHR.prototype.open = function (method, url, ...rest) {
          try { this.__aryAdUrl = String(url || ""); } catch (e) {}
          dlNoteUrl(url);
          return origOpen.call(this, method, url, ...rest);
        };
        XHR.prototype.__aryOpen = true;
        XHR.prototype.send = function (body) {
          const url = this.__aryAdUrl || "";
          if (isAdUrl(url)) {
            const self = this;
            const text = payloadFor(url);
            setTimeout(() => {
              try {
                let response = text;
                if (self.responseType === "json") {
                  try { response = JSON.parse(text); } catch (e) { response = {}; }
                }
                else if (self.responseType === "document") response = new W.DOMParser().parseFromString(text || "<VAST/>", "text/xml");
                else if (self.responseType === "arraybuffer") response = new W.TextEncoder().encode(text).buffer;
                else if (self.responseType === "blob") response = new W.Blob([text], { type: "text/plain" });
                Object.defineProperty(self, "readyState", { value: 4, configurable: true });
                Object.defineProperty(self, "status", { value: 200, configurable: true });
                Object.defineProperty(self, "statusText", { value: "OK", configurable: true });
                Object.defineProperty(self, "responseText", { value: text, configurable: true });
                Object.defineProperty(self, "response", { value: response, configurable: true });
                Object.defineProperty(self, "responseURL", { value: url, configurable: true });
              } catch (e) {}
              try { self.dispatchEvent(new W.Event("readystatechange")); } catch (e) {}
              try { self.dispatchEvent(new W.Event("load")); } catch (e) {}
              try { self.dispatchEvent(new W.Event("loadend")); } catch (e) {}
              if (typeof self.onreadystatechange === "function") { try { self.onreadystatechange(); } catch (e) {} }
              if (typeof self.onload === "function") { try { self.onload(); } catch (e) {} }
            }, 0);
            return undefined;
          }
          if (S.extensionEnabled && S.blockAds && isEpisodeApiUrl(url)) {
            const self = this;
            const rtDesc = Object.getOwnPropertyDescriptor(XHR.prototype, "responseText");
            const rDesc = Object.getOwnPropertyDescriptor(XHR.prototype, "response");
            const parseClean = (raw) => {
              try {
                const obj = typeof raw === "string" ? JSON.parse(raw) : raw;
                return stripEpisodeAds(obj);
              } catch (e) { return null; }
            };
            if (rtDesc && rtDesc.get) {
              Object.defineProperty(self, "responseText", {
                configurable: true,
                get() {
                  const raw = rtDesc.get.call(self);
                  if (self.readyState === 4 && self.status === 200) {
                    const cleaned = parseClean(raw);
                    if (cleaned) return JSON.stringify(cleaned);
                  }
                  return raw;
                },
              });
            }
            if (rDesc && rDesc.get) {
              Object.defineProperty(self, "response", {
                configurable: true,
                get() {
                  const raw = rDesc.get.call(self);
                  if (self.readyState === 4 && self.status === 200) {
                    const cleaned = parseClean(raw);
                    if (cleaned) return self.responseType === "json" ? cleaned : JSON.stringify(cleaned);
                  }
                  return raw;
                },
              });
            }
          }
          return origSend.call(this, body);
        };
      }
    } catch (e) {}

    try {
      const nav = W.navigator;
      if (nav && typeof nav.sendBeacon === "function" && !nav.sendBeacon.__aryWrapped) {
        const origBeacon = nav.sendBeacon.bind(nav);
        const wrapped = function (url, data) {
          if (isAdUrl(url)) return true;
          return origBeacon(url, data);
        };
        wrapped.__aryWrapped = true;
        nav.sendBeacon = wrapped;
      }
    } catch (e) {}
  }

  installNetworkHooks();

  /* ------------------------------------------------------------------ stubs */
  function makeListeners() {
    const map = new Map();
    return {
      add(t, f) { if (!map.has(t)) map.set(t, []); map.get(t).push(f); },
      remove(t, f) { const a = map.get(t) || []; const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); },
      fire(t, ev) { (map.get(t) || []).slice().forEach((fn) => { try { fn(ev); } catch (e) {} }); },
    };
  }

  function makeImaStub() {
    const AdEvent = { Type: {
      ALL_ADS_COMPLETED: "allAdsCompleted", CLICK: "click", COMPLETE: "complete",
      CONTENT_PAUSE_REQUESTED: "contentPauseRequested", CONTENT_RESUME_REQUESTED: "contentResumeRequested",
      DURATION_CHANGE: "durationChange", FIRST_QUARTILE: "firstQuartile", IMPRESSION: "impression",
      INTERACTION: "interaction", LINEAR_CHANGED: "linearChanged", LOADED: "loaded", LOG: "log",
      MIDPOINT: "midpoint", PAUSED: "paused", RESUMED: "resumed", SKIPPABLE_STATE_CHANGED: "skippableStateChanged",
      SKIPPED: "skipped", STARTED: "started", THIRD_QUARTILE: "thirdQuartile", USER_CLOSE: "userClose",
      AD_BUFFERING: "adBuffering", AD_PROGRESS: "adProgress", AD_BREAK_READY: "adBreakReady",
    } };
    const AdErrorEvent = { Type: { AD_ERROR: "adError" } };
    const imaSettings = {
      setVpaidMode() {}, setLocale() {}, setNumRedirects() {}, setPlayerType() {},
      setPlayerVersion() {}, setSessionId() {}, setDisableCustomPlaybackForIOS10Plus() {},
      getVpaidMode() { return "enabled"; }, getLocale() { return "en"; },
    };
    class AdsManager {
      constructor() { this._l = makeListeners(); this.remainingTime = 0; }
      addEventListener(t, f) { this._l.add(t, f); }
      removeEventListener(t, f) { this._l.remove(t, f); }
      init() {}
      start() {
        const self = this;
        setTimeout(() => {
          self._l.fire(AdEvent.Type.CONTENT_RESUME_REQUESTED, { type: AdEvent.Type.CONTENT_RESUME_REQUESTED, getAdData: () => ({}) });
          self._l.fire(AdEvent.Type.ALL_ADS_COMPLETED, { type: AdEvent.Type.ALL_ADS_COMPLETED, getAdData: () => ({}) });
        }, 0);
      }
      pause() {} resume() {} stop() {} destroy() {} resize() {} setVolume() {}
      getVolume() { return 1; } getRemainingTime() { return 0; }
      getCurrentAd() { return null; } isCustomPlaybackUsed() { return false; }
    }
    class AdsManagerLoadedEvent {
      constructor() { this.type = AdsManagerLoadedEvent.Type.ADS_MANAGER_LOADED; }
      getAdsManager() { return new AdsManager(); }
    }
    AdsManagerLoadedEvent.Type = { ADS_MANAGER_LOADED: "adsManagerLoaded" };
    class AdsLoader {
      constructor(container) { this._l = makeListeners(); this._container = container; }
      addEventListener(t, f) { this._l.add(t, f); }
      removeEventListener(t, f) { this._l.remove(t, f); }
      requestAds() {
        const self = this;
        setTimeout(() => {
          self._l.fire(AdsManagerLoadedEvent.Type.ADS_MANAGER_LOADED, new AdsManagerLoadedEvent());
        }, 0);
      }
      contentComplete() {} destroy() {} getSettings() { return imaSettings; }
    }
    class AdsRequest {
      constructor() {
        this.adTagUrl = ""; this.adsResponse = "";
        this.linearAdSlotWidth = 0; this.linearAdSlotHeight = 0;
        this.nonLinearAdSlotWidth = 0; this.nonLinearAdSlotHeight = 0;
        this.vastLoadTimeout = 0; this.adWillAutoPlay = false; this.adWillPlayMuted = false;
      }
      setAdWillAutoPlay() {} setAdWillPlayMuted() {}
    }
    class AdsRenderingSettings {
      constructor() {
        this.restoreCustomPlaybackStateOnAdBreakComplete = false;
        this.enablePreloading = false; this.uiElements = [];
        this.bitrate = -1; this.loadVideoTimeout = -1;
      }
    }
    class AdDisplayContainer {
      constructor(el, video) { this._el = el; this._video = video; }
      initialize() {} destroy() {}
    }
    class AdError {
      getErrorCode() { return 0; } getMessage() { return ""; }
      getVastErrorCode() { return 0; } getType() { return ""; }
    }
    return {
      AdsLoader, AdsManager, AdsManagerLoadedEvent, AdsRequest, AdsRenderingSettings,
      AdDisplayContainer, AdEvent, AdErrorEvent, AdError,
      ViewMode: { NORMAL: "normal", FULLSCREEN: "fullscreen" },
      UiElements: { AD_ATTRIBUTION: "adAttribution", COUNTDOWN: "countdown" },
      ImaSdkSettings: { VpaidMode: { ENABLED: "enabled", INSECURE: "insecure", DISABLED: "disabled" } },
      settings: imaSettings,
    };
  }

  function installSdkStubs() {
    // Installed regardless of the boot toggle so turning Block Ads on
    // later works without a reload. The IMA stub stays writable: when
    // ads are allowed the real SDK replaces it; while blocked, the RMP
    // sanitizer plus VAST interception keep ads out.
    try {
      W.google = W.google || {};
      const imaStub = makeImaStub();
      try {
        Object.defineProperty(W.google, "ima", { value: imaStub, writable: true, configurable: true, enumerable: true });
      } catch (e) { W.google.ima = imaStub; }
    } catch (e) {}
    try {
      const makeSlot = () => {
        const slot = {
          addService() { return slot; }, defineSizeMapping() { return slot; },
          setTargeting() { return slot; }, setCollapseEmptyDiv() { return slot; },
          setSafeFrameConfig() { return slot; }, getSlotElementId() { return ""; },
          getAdUnitPath() { return ""; },
        };
        return slot;
      };
      const pubads = {
        addEventListener(evt, cb) {
          if (evt === "slotRenderEnded") {
            setTimeout(() => {
              try { cb({ isEmpty: false, size: [640, 480], slot: { getSlotElementId: () => "" } }); } catch (err) {}
            }, 80);
          }
          return pubads;
        },
        removeEventListener() {},
        enableLazyLoad() {}, setTargeting() { return pubads; }, clearTargeting() { return pubads; },
        setPrivacySettings() {}, collapseEmptyDivs() {}, disableInitialLoad() {},
        enableSingleRequest() {}, refresh() {}, clear() {}, getSlots() { return []; },
      };
      const sizeMapping = () => {
        const sm = { addSize() { return sm; }, build() { return []; } };
        return sm;
      };
      W.googletag = W.googletag || {};
      const gt = W.googletag;
      gt.cmd = gt.cmd || { push(fn) { try { if (typeof fn === "function") fn(); } catch (e) {} return 1; } };
      gt.defineSlot = gt.defineSlot || (() => makeSlot());
      gt.defineOutOfPageSlot = gt.defineOutOfPageSlot || (() => makeSlot());
      gt.pubads = gt.pubads || (() => pubads);
      gt.enableServices = gt.enableServices || (() => {});
      gt.display = gt.display || (() => {});
      gt.destroySlots = gt.destroySlots || (() => true);
      gt.sizeMapping = gt.sizeMapping || sizeMapping;
      gt.apiReady = true;
      gt.pubadsReady = true;
    } catch (e) {}
    try {
      W.adsbygoogle = W.adsbygoogle || [];
      W.googlefc = W.googlefc || {
        callbackQueue: { push(fn) { try { if (typeof fn === "function") fn(); } catch (e) {} } },
        callback: () => {},
        disableAds: () => {},
        showRevocationMessage() {},
        controlledMessage: { isDisplayed: () => false },
      };
    } catch (e) {}
    // Statcounter config stubs only while telemetry blocking is on.
    if (S.blockTelemetry) ["sc_project", "sc_invisible", "sc_security"].forEach((k) => {
      try {
        Object.defineProperty(W, k, {
          configurable: true,
          get: () => (k === "sc_invisible" ? 1 : (k === "sc_project" ? 0 : "")),
          set() {},
        });
      } catch (e) {}
    });
    // Neutralize GPT / IMA script-load failure signals so the player
    // does not enter ad-block lockout mode and refuse to start video.
    try {
      let rawGptFailed = false;
      Object.defineProperty(W, "__aryGptScriptLoadFailed", {
        configurable: true,
        get: () => (S.extensionEnabled && S.blockAds ? false : rawGptFailed),
        set(v) { rawGptFailed = v; },
      });
    } catch (e) {}
    try {
      const AD_SCRIPT_RE = /(securepubads\.g\.doubleclick\.net\/tag\/js\/gpt\.js|imasdk\.googleapis\.com\/js\/sdkloader\/ima3\.js|pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js)/i;
      W.addEventListener("ary:gpt-script-load-failed", (e) => {
        if (S.extensionEnabled && S.blockAds) {
          e.stopImmediatePropagation();
          e.preventDefault();
        }
      }, true);
      W.addEventListener("error", (e) => {
        if (!S.extensionEnabled || !S.blockAds) return;
        const src = e && e.target && e.target.src;
        if (typeof src === "string" && AD_SCRIPT_RE.test(src)) {
          e.stopImmediatePropagation();
          e.preventDefault();
        }
      }, true);
      const stubAdScriptNode = (node) => {
        if (!S.extensionEnabled || !S.blockAds) return;
        if (!node || node.tagName !== "SCRIPT") return;
        const src = node.src || (node.getAttribute && node.getAttribute("src")) || "";
        if (!AD_SCRIPT_RE.test(src)) return;
        try {
          node.removeAttribute("src");
          node.type = "text/plain";
          setTimeout(() => {
            try { if (typeof node.onload === "function") node.onload(new W.Event("load")); } catch (e) {}
            try { node.dispatchEvent(new W.Event("load")); } catch (e) {}
          }, 10);
        } catch (e) {}
      };
      ["appendChild", "insertBefore"].forEach((method) => {
        const orig = Node.prototype[method];
        if (typeof orig === "function" && !orig.__aryScriptGuarded) {
          const wrapped = function (newNode, ...rest) {
            stubAdScriptNode(newNode);
            return orig.call(this, newNode, ...rest);
          };
          wrapped.__aryScriptGuarded = true;
          Node.prototype[method] = wrapped;
        }
      });
    } catch (e) {}
  }

  installSdkStubs();

  function sanitizeRadiantSettings(settings) {
    if (!settings || typeof settings !== "object") return;
    if (S.blockAds) {
      settings.ads = false;
      settings.adTagUrl = "";
      settings.adTagWaterfall = [];
      settings.adSchedule = [];
      settings.adsResponse = "";
      if ("advertising" in settings) delete settings.advertising;
    }
  }

  function wrapRadiantMP(RMP) {
    if (!RMP || RMP.__aryAdblockWrapped) return RMP;
    const proto = RMP.prototype || {};
    try {
      if (typeof proto.init === "function") {
        const origInit = proto.init;
        proto.init = function (settings) {
          try { sanitizeRadiantSettings(settings); } catch (e) {}
          return origInit.call(this, settings);
        };
      }
      if (typeof proto.on === "function") {
        const origOn = proto.on;
        proto.on = function (event, ...rest) {
          if (S.blockAds && event === "adblock") return this;
          return origOn.call(this, event, ...rest);
        };
      }
      const origGetAdBlock = typeof proto.getAdBlock === "function" ? proto.getAdBlock : null;
      proto.getAdBlock = function () {
        if (S.blockAds || !origGetAdBlock) return Promise.resolve(false);
        return origGetAdBlock.call(this);
      };
      if (typeof proto.loadAds === "function") {
        const origLoadAds = proto.loadAds;
        proto.loadAds = function () {
          if (S.blockAds) return Promise.resolve();
          return origLoadAds.call(this);
        };
      }
      Object.defineProperty(RMP, "__aryAdblockWrapped", { value: true, configurable: true });
      log("RadiantMP wrapped.");
    } catch (e) {}
    return RMP;
  }

  function trapRadiantMP() {
    // Always trapped; every hook checks the live toggle, so Block Ads
    // can be switched without a reload.
    try {
      if (W.RadiantMP) { wrapRadiantMP(W.RadiantMP); return; }
      let current;
      Object.defineProperty(W, "RadiantMP", {
        configurable: true, enumerable: true,
        get() { return current; },
        set(v) { current = wrapRadiantMP(v); },
      });
    } catch (e) {}
  }

  trapRadiantMP();

  /* ------------------------------------------------------------------ overlays */
  const MODAL_TEXT_RE = /ads are blocked|enable ads|ad blocker|please enable ads/i;
  // iframe[name="googlefcPresent"] is deliberately excluded: Funding
  // Choices uses it as a presence signal and removing it loops the
  // consent layer. Nodes are hidden, never removed, so React
  // reconciliation is not disturbed.
  const HIDE_SELECTORS = [
    'iframe[src*="doubleclick"]', 'iframe[src*="googlesyndication"]',
    'iframe[src*="imasdk"]', 'iframe[src*="fundingchoices"]', 'img[src*="statcounter"]',
    'img[src*="doubleclick"]', 'img[src*="google-analytics"]', 'img[src*="facebook.com/tr"]',
    ".statcounter", ".ary-notice-overlay", ".ary-notice-card",
    ".rmp-ad-container", '[class*="rmp-ad-"]', '[id*="rmp-ad-"]',
  ].join(",");

  function resumeVideos() {
    try {
      document.querySelectorAll("video").forEach((v) => {
        if (v.paused && v.currentTime > 0) {
          const p = v.play();
          if (p && p.catch) p.catch(() => {});
        }
      });
    } catch (e) {}
  }

  function forceHideNoticeEl(el) {
    if (!el || !el.style) return;
    try {
      el.style.setProperty("display", "none", "important");
      el.style.setProperty("visibility", "hidden", "important");
      el.style.setProperty("opacity", "0", "important");
      el.style.setProperty("pointer-events", "none", "important");
      el.style.setProperty("width", "0", "important");
      el.style.setProperty("height", "0", "important");
      el.style.setProperty("z-index", "-1", "important");
      el.style.setProperty("backdrop-filter", "none", "important");
    } catch (e) {}
  }

  function hideOverlay(el) {
    let node = el;
    while (node && node !== document.body) {
      try {
        if (W.getComputedStyle(node).position === "fixed") {
          forceHideNoticeEl(node);
          break;
        }
      } catch (e) {}
      node = node.parentElement;
    }
    if (!node || node === document.body) {
      forceHideNoticeEl(el);
    }
    try {
      document.body.style.overflow = "";
      document.documentElement.style.overflow = "";
      document.body.classList.remove("modal-open");
    } catch (e) {}
    resumeVideos();
  }

  function handlePossibleModal(root) {
    if (!root || root.nodeType !== 1 || !S.blockAds || !S.hideAdOverlays) return;
    if (root.matches && root.matches(".ary-notice-overlay, .ary-notice-card")) {
      forceHideNoticeEl(root);
      resumeVideos();
      return;
    }
    const notices = root.querySelectorAll ? root.querySelectorAll(".ary-notice-overlay, .ary-notice-card") : [];
    if (notices.length) {
      notices.forEach(forceHideNoticeEl);
      resumeVideos();
    }
    const text = root.textContent || "";
    if (!MODAL_TEXT_RE.test(text)) return;
    const buttons = root.querySelectorAll ? root.querySelectorAll("button") : [];
    if (!buttons.length && !/ads are blocked/i.test(text)) return;
    let tryAgain = null;
    buttons.forEach((b) => { if (/try again/i.test(b.textContent || "")) tryAgain = b; });
    if (tryAgain && !root.__aryTryClicked) {
      root.__aryTryClicked = true;
      try { tryAgain.click(); } catch (e) {}
      setTimeout(() => {
        if (document.contains(root) && MODAL_TEXT_RE.test(root.textContent || "")) hideOverlay(root);
        else resumeVideos();
      }, 900);
    } else {
      hideOverlay(root);
    }
  }

  function continuousSanitize() {
    if (!S.extensionEnabled) return;
    if (!S.blockAds && !S.hideAdOverlays) return;
    try {
      if (S.hideAdOverlays) {
        document.querySelectorAll(".ary-notice-overlay, .ary-notice-card").forEach(forceHideNoticeEl);
      }
      document.querySelectorAll(".player-suspended").forEach((n) => n.classList.remove("player-suspended"));
      document.querySelectorAll(".player-notice-active").forEach((n) => n.classList.remove("player-notice-active"));
      if (S.blockAds) {
        document.querySelectorAll(".netflix-player.ad-playing").forEach((n) => n.classList.remove("ad-playing"));
      }
      document.querySelectorAll("video.main-video").forEach((v) => {
        if (v.style.visibility === "hidden") v.style.visibility = "visible";
        if (v.style.opacity === "0") v.style.opacity = "1";
        if (S.blockAds && dlOnVideoPage()) forceInstantPlay(v);
      });
    } catch (e) {}
  }

  function installModalWatcher() {
    const scan = (node) => {
      if (!node || node.nodeType !== 1 || !S.blockAds || !S.hideAdOverlays) return;
      handlePossibleModal(node);
      if (node.querySelectorAll && node.children && node.children.length) {
        node.querySelectorAll("div").forEach((d) => {
          if (d.children.length && MODAL_TEXT_RE.test(d.textContent || "")) handlePossibleModal(d);
        });
      }
    };
    const observer = new MutationObserver((mutations) => {
      if (!S.blockAds || !S.hideAdOverlays) return;
      mutations.forEach((m) => m.addedNodes.forEach(scan));
    });
    const start = () => {
      try { observer.observe(document.documentElement, { childList: true, subtree: true }); } catch (e) {}
      scan(document.body);
    };
    if (document.body) start();
    else document.addEventListener("DOMContentLoaded", start);
    setInterval(continuousSanitize, 1500);
  }

  installModalWatcher();

  /* ------------------------------------------------------------------ downloader */
  // Headless engine: no UI is added to the page. The extension popup
  // drives downloads through the bridge (dl-request / dl-reply).
  const dl = {
    masters: new Set(), variants: [], busy: false, abort: null, url: location.href,
    state: { msg: "Press Play on the video.", err: false, progress: -1, bytes: 0, total: 0, rate: 0 },
  };

  // Downloads exist only on watch pages (/video/...), never on series
  // or home pages.
  function dlOnVideoPage() { return /^\/video\//.test(location.pathname); }
  function dlLooksM3u8(u) { return typeof u === "string" && /\.m3u8($|\?)/i.test(u); }
  function dlResolve(u, base) { try { return new URL(u, base).href; } catch (e) { return u; } }

  function dlTitle() {
    // Video pages carry the exact title in .video-title h3 (e.g. "Hey Fam - Episode 23").
    const vt = document.querySelector(".video-title h3");
    if (vt && vt.textContent.trim()) {
      return vt.textContent.trim().replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, " ").trim().slice(0, 120);
    }
    const ep = document.querySelector("main h3");
    const show = document.querySelector("main h2, main h1, h1");
    const epTxt = ep && /episode/i.test(ep.textContent || "") ? ep.textContent.trim() : "";
    const showTxt = show ? show.textContent.trim() : "";
    const combined = epTxt && showTxt && !epTxt.toLowerCase().includes(showTxt.toLowerCase())
      ? showTxt + " - " + epTxt
      : (epTxt || showTxt || document.title.replace(/\s*[-|].*$/, "").trim());
    return (combined || "aryplus-video").replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, " ").trim().slice(0, 120);
  }

  function dlNoteUrl(u) {
    if (!S.extensionEnabled || !S.keepDownloader || !dlOnVideoPage() || !dlLooksM3u8(u)) return;
    const full = dlResolve(String(u), location.href);
    if (dl.masters.has(full)) return;
    dl.masters.add(full);
    log("Stream found:", full);
    dlLoadMaster(full);
  }

  async function dlFetchText(url) {
    const f = rawFetch || W.fetch;
    const r = await f(url, { credentials: "omit" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.text();
  }

  async function dlFetchBuf(url, ctrl, retries = 2) {
    const f = rawFetch || W.fetch;
    let lastErr;
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (ctrl && ctrl.signal && ctrl.signal.aborted) throw new Error("Cancelled.");
      try {
        const r = await f(url, { credentials: "omit", signal: ctrl ? ctrl.signal : undefined });
        if (!r.ok) throw new Error("HTTP " + r.status);
        return new Uint8Array(await r.arrayBuffer());
      } catch (e) {
        lastErr = e;
        if (ctrl && ctrl.signal && ctrl.signal.aborted) throw e;
        if (attempt < retries) await new Promise((res) => setTimeout(res, 300 * (attempt + 1)));
      }
    }
    throw lastErr;
  }

  function dlParseVariants(text, baseUrl) {
    const lines = text.split(/\r?\n/);
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line.startsWith("#EXT-X-STREAM-INF")) continue;
      const res = /RESOLUTION=(\d+)x(\d+)/i.exec(line);
      const bw = /BANDWIDTH=(\d+)/i.exec(line);
      let uri = "";
      for (let j = i + 1; j < lines.length; j++) {
        if (lines[j].trim() && !lines[j].trim().startsWith("#")) { uri = lines[j].trim(); break; }
      }
      if (!uri) continue;
      const w = res ? +res[1] : 0;
      const h = res ? +res[2] : 0;
      const mbps = bw ? (+bw[1] / 1e6).toFixed(1) : "?";
      out.push({
        label: h ? h + "p" : (w ? w + "w" : "Quality " + (out.length + 1)),
        detail: (w && h ? w + "x" + h + " · " : "") + mbps + " Mbps",
        height: h, width: w, bandwidth: bw ? +bw[1] : 0,
        url: dlResolve(uri, baseUrl),
      });
    }
    return out.sort((a, b) => b.height - a.height || b.bandwidth - a.bandwidth);
  }

  function dlParseMedia(text, baseUrl) {
    if (/#EXT-X-KEY:[^\n]*METHOD=(?!NONE)/i.test(text)) {
      throw new Error("Encrypted stream — cannot download.");
    }
    let initUrl = "";
    const map = /#EXT-X-MAP:URI="([^"]+)"/i.exec(text);
    if (map) initUrl = dlResolve(map[1], baseUrl);
    const segments = [];
    text.split(/\r?\n/).forEach((raw) => {
      const line = raw.trim();
      if (line && !line.startsWith("#")) segments.push(dlResolve(line, baseUrl));
    });
    return { initUrl, segments };
  }

  // One entry per quality: the same resolution can appear several
  // times (multiple bitrates, or the same rendition found through
  // more than one master playlist). Keep the highest bitrate.
  function dlDedupeVariants(list) {
    const byKey = new Map();
    list.forEach((v) => {
      const key = v.height > 0 ? "h" + v.height : "l" + v.label;
      const prev = byKey.get(key);
      if (!prev || (v.bandwidth || 0) > (prev.bandwidth || 0)) byKey.set(key, v);
    });
    return Array.from(byKey.values()).sort((a, b) => b.height - a.height || b.bandwidth - a.bandwidth);
  }

  async function dlEstimateSizes(variants) {
    let duration = 0;
    for (const v of variants) {
      if (!v.bandwidth || v.estBytes) continue;
      if (!duration) {
        try {
          let text = await dlFetchText(v.url);
          const nested = dlParseVariants(text, v.url);
          if (nested.length) text = await dlFetchText(nested[0].url);
          text.split(/\r?\n/).forEach((l) => {
            const m = /^#EXTINF:([\d.]+)/.exec(l.trim());
            if (m) duration += +m[1];
          });
        } catch (e) { break; }
      }
      if (duration > 0) v.estBytes = Math.round(v.bandwidth / 8 * duration);
    }
  }

  async function dlLoadMaster(url) {
    dlStatus("Reading qualities…");
    try {
      const text = await dlFetchText(url);
      const found = dlParseVariants(text, url);
      if (found.length) {
        const known = new Set(dl.variants.map((v) => v.url));
        found.forEach((v) => { if (!known.has(v.url)) dl.variants.push(v); });
        dl.variants = dlDedupeVariants(dl.variants);
        dlStatus("Ready");
        dlEstimateSizes(dl.variants).catch(() => {});
      } else if (!dl.variants.length) {
        dl.variants = [{ label: "Original", detail: "single quality", height: 0, width: 0, bandwidth: 0, url }];
        dlStatus("Ready");
      }
    } catch (e) {
      dlStatus("Playlist error: " + e.message, true);
    }
  }

  function dlSaveBlob(blob, filename) {
    const a = document.createElement("a");
    a.href = W.URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => W.URL.revokeObjectURL(a.href), 60000);
  }

  async function dlDownloadMp4(v) {
    if (dl.busy) return;
    dl.busy = true;
    const ctrl = new AbortController();
    dl.abort = ctrl;
    const fname = dlTitle() + " - " + v.label + ".mp4";
    let writable = null;
    const parts = [];
    try {
      dlCancelBtn(true);
      // The save picker needs a real click inside the page; downloads
      // started from the extension popup have no page activation, so
      // they go straight to the Blob save.
      const pageActivated = !!(navigator.userActivation && navigator.userActivation.isActive && document.hasFocus());
      if (typeof W.showSaveFilePicker === "function" && pageActivated) {
        try {
          const handle = await W.showSaveFilePicker({
            suggestedName: fname,
            types: [{ description: "MP4 video", accept: { "video/mp4": [".mp4"] } }],
          });
          writable = await handle.createWritable();
        } catch (e) {
          // AbortError only means "user cancelled" when the picker was
          // shown from a real page click; otherwise fall back to Blob.
          if (e && e.name === "AbortError" && pageActivated) { dlStatus("Cancelled"); return; }
          writable = null;
        }
      }
      const write = async (buf) => { if (writable) await writable.write(buf); else parts.push(buf); };
      dlProgress(0, "Starting…");
      let text = await dlFetchText(v.url);
      const nested = dlParseVariants(text, v.url);
      let mediaUrl = v.url;
      if (nested.length) { mediaUrl = nested[0].url; text = await dlFetchText(mediaUrl); }
      const media = dlParseMedia(text, mediaUrl);
      if (!media.segments.length) throw new Error("No media segments discovered.");
      let transmuxer = null;
      const pending = [];
      if (media.initUrl) {
        await write(await dlFetchBuf(media.initUrl, ctrl));
      } else {
        const mux = (typeof muxjs !== "undefined") ? muxjs : (W.muxjs || null);
        if (!mux || !mux.mp4 || !mux.mp4.Transmuxer) throw new Error("Mux.js converter not available.");
        transmuxer = new mux.mp4.Transmuxer({ keepOriginalTimestamps: true });
        transmuxer.on("data", (seg) => {
          if (seg.initSegment) pending.push(seg.initSegment);
          if (seg.data) pending.push(seg.data);
        });
      }
      const flushPending = async () => { while (pending.length) await write(pending.shift()); };
      const total = media.segments.length;
      const startedAt = Date.now();
      let bytesDone = 0;
      let fetchedBytes = 0;
      let fetchedCount = 0;
      const speedSamples = [];
      let ewmaRate = 0;
      let lastByteAt = startedAt;
      let duration = 0;
      text.split(/\r?\n/).forEach((l) => { const m = /^#EXTINF:([\d.]+)/.exec(l.trim()); if (m) duration += +m[1]; });
      let totalBytes = v.bandwidth && duration ? Math.round(v.bandwidth / 8 * duration) : 0;
      dl.state.bytes = 0; dl.state.total = totalBytes; dl.state.rate = 0;
      const updateDynamicRate = () => {
        const now = Date.now();
        const cutoff = now - 1800;
        while (speedSamples.length && speedSamples[0].t < cutoff) speedSamples.shift();
        let sum = 0;
        for (let k = 0; k < speedSamples.length; k++) sum += speedSamples[k].b;
        const winMs = Math.max(350, Math.min(1800, now - startedAt));
        const inst = sum / (winMs / 1000);
        if (now - lastByteAt > 1500 && sum === 0) {
          ewmaRate = ewmaRate * 0.4;
          if (ewmaRate < 1024) ewmaRate = 0;
        } else {
          ewmaRate = ewmaRate > 0 ? (ewmaRate * 0.55 + inst * 0.45) : inst;
        }
        dl.state.rate = Math.round(ewmaRate);
      };
      const speedTimer = setInterval(updateDynamicRate, 250);
      const buf = new Map();
      let nextFetch = 0;
      let nextWrite = 0;
      let failed = null;
      const worker = async () => {
        while (nextFetch < total && !ctrl.signal.aborted && !failed) {
          const i = nextFetch++;
          try {
            const chunk = await dlFetchBuf(media.segments[i], ctrl);
            buf.set(i, chunk);
            const now = Date.now();
            fetchedBytes += chunk.byteLength;
            fetchedCount++;
            lastByteAt = now;
            speedSamples.push({ t: now, b: chunk.byteLength });
            dl.state.bytes = fetchedBytes;
            if (fetchedCount >= 3) totalBytes = Math.round(fetchedBytes / fetchedCount * total);
            dl.state.total = totalBytes;
            updateDynamicRate();
            dlProgress(totalBytes ? Math.min(0.99, fetchedBytes / totalBytes) : fetchedCount / total, "Downloading " + v.label);
          } catch (e) { failed = e; }
        }
      };
      const workers = [worker(), worker(), worker(), worker()];
      try {
        while (nextWrite < total) {
          if (ctrl.signal.aborted) throw new Error("Cancelled.");
          if (failed) throw failed;
          if (buf.has(nextWrite)) {
            const chunk = buf.get(nextWrite);
            buf.delete(nextWrite);
            if (transmuxer) { transmuxer.push(chunk); transmuxer.flush(); await flushPending(); }
            else await write(chunk);
            bytesDone += chunk.byteLength;
            nextWrite++;
            dl.state.bytes = Math.max(fetchedBytes, bytesDone);
            dlProgress(totalBytes ? Math.min(1, dl.state.bytes / totalBytes) : nextWrite / total, "Downloading " + v.label);
          } else {
            await new Promise((r) => setTimeout(r, 25));
          }
        }
        await Promise.all(workers);
      } finally {
        clearInterval(speedTimer);
      }
      if (writable) { await writable.close(); writable = null; }
      else dlSaveBlob(new Blob(parts, { type: "video/mp4" }), fname);
      dlStatus("Saved");
    } catch (e) {
      const cancelled = ctrl.signal.aborted || (e && (e.message === "Cancelled." || e.name === "AbortError"));
      try { ctrl.abort(); } catch (err) {}
      if (writable) { try { await writable.abort(); } catch (err) {} }
      dlStatus(cancelled ? "Cancelled" : "Failed: " + (e && e.message ? e.message : e), !cancelled);
    } finally {
      dl.busy = false;
      dl.abort = null;
      dlCancelBtn(false);
      if (dl.state.progress >= 0 && !dl.state.err) { dl.state.bytes = dl.state.total || dl.state.bytes; dl.state.progress = 1; dl.state.rate = 0; }
    }
  }

  function dlScan() {
    if (!S.extensionEnabled || !S.keepDownloader || !dlOnVideoPage()) return;
    document.querySelectorAll("video, source").forEach((el) => dlNoteUrl(el.currentSrc || el.src || ""));
    document.querySelectorAll("script").forEach((s) => {
      const t = s.textContent || "";
      const re = /https?:\\?\/\\?\/[^\s"'<>\\]+\.m3u8(?:\?[^\s"'<>\\]*)?/gi;
      (t.match(re) || []).forEach((m) => dlNoteUrl(m.replace(/\\\//g, "/")));
    });
    try { performance.getEntriesByType("resource").forEach((e) => dlNoteUrl(e.name)); } catch (e) {}
  }

  function dlStatus(msg, isErr) {
    dl.state.msg = msg;
    dl.state.err = !!isErr;
  }

  function dlProgress(frac, label) {
    dl.state.progress = frac;
    if (label) dlStatus(label);
  }

  function dlCancelBtn() {}

  function dlPublicState() {
    return {
      onVideoPage: dlOnVideoPage(),
      keepDownloader: !!S.keepDownloader,
      title: dlTitle(),
      busy: dl.busy,
      status: dl.state.msg,
      statusErr: dl.state.err,
      progress: dl.state.progress,
      bytes: dl.state.bytes,
      total: dl.state.total,
      rate: dl.state.rate,
      eta: dl.state.eta || 0,
      variants: dl.variants.map((v) => ({ label: v.label, detail: v.detail, estBytes: v.estBytes || 0, url: v.url })),
    };
  }

  // Extension popup <-> page engine, relayed by bridge.js.
  W.addEventListener("message", (e) => {
    if (e.source !== W || !e.data || e.data.source !== MSG || e.data.type !== "dl-request") return;
    const reply = (payload) => {
      try { W.postMessage({ source: MSG, type: "dl-reply", id: e.data.id, payload }, "*"); } catch (err) {}
    };
    const action = e.data.action;
    if (action === "state") { reply(dlPublicState()); return; }
    if (action === "rescan") {
      dl.variants = [];
      dl.masters.clear();
      dlStatus("Rescanning…");
      dlScan();
      reply(dlPublicState());
      return;
    }
    if (action === "cancel") {
      if (dl.abort) dl.abort.abort();
      reply(dlPublicState());
      return;
    }
    const v = dl.variants[+e.data.index];
    if (!v) { reply({ error: "Quality not found. Rescan the page." }); return; }
    if (action === "start") {
      dlDownloadMp4(v);
      reply({ started: true, label: v.label });
    } else {
      reply({ error: "Unknown download action." });
    }
  });

  function installDownloader() {
    try {
      const obs = new PerformanceObserver((list) => list.getEntries().forEach((e) => dlNoteUrl(e.name)));
      obs.observe({ type: "resource", buffered: true });
    } catch (e) {
      try { new PerformanceObserver((list) => list.getEntries().forEach((en) => dlNoteUrl(en.name))).observe({ entryTypes: ["resource"] }); } catch (err) {}
    }
    const bootDl = () => {
      if (!S.keepDownloader || !dlOnVideoPage()) return;
      dlScan();
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bootDl);
    else bootDl();
    const onNav = () => {
      if (location.href === dl.url) return;
      dl.url = location.href;
      dl.variants = [];
      dl.masters.clear();
      dl.state = { msg: "Press Play on the video.", err: false, progress: -1, bytes: 0, total: 0, rate: 0, eta: 0 };
      applySettings();
      setTimeout(bootDl, 600);
    };
    W.addEventListener("popstate", onNav);
    W.addEventListener("hashchange", onNav);
    try {
      const push = history.pushState;
      history.pushState = function () {
        const ret = push.apply(this, arguments);
        onNav();
        return ret;
      };
      const rep = history.replaceState;
      history.replaceState = function () {
        const ret = rep.apply(this, arguments);
        onNav();
        return ret;
      };
    } catch (e) {}
  }

  installDownloader();

  /* ------------------------------------------------------------------ ux & perf */
  const PLAYER_PREFS_KEY = "ary_player_prefs_v1";
  let sideResizeObs = null;
  let sideObservedEl = null;
  let sideLastScrolledPath = "";

  function toggleTheaterMode() {
    S.theaterMode = !S.theaterMode;
    saveSettings();
    applySettings();
    try { W.postMessage({ source: MSG, type: "theater-sync", theaterMode: S.theaterMode }, "*"); } catch (e) {}
  }

  function ensureTheaterButton() {
    if (!S.extensionEnabled || !dlOnVideoPage()) return;
    try {
      const right = document.querySelector(".netflix-player:not(.ad-playing) .player-bottom-controls .controls-right");
      if (!right || right.querySelector(".ary-theater-btn")) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "control-btn ary-theater-btn";
      btn.setAttribute("aria-label", "Theater Mode");
      btn.title = "Theater Mode (T)";
      btn.innerHTML =
        '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<rect x="2.5" y="5.5" width="19" height="13" rx="2"></rect>' +
        '</svg>';
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleTheaterMode();
      });
      const last = right.lastElementChild;
      if (last) right.insertBefore(btn, last);
      else right.appendChild(btn);
    } catch (e) {}
  }

  let dlPopTimer = null;
  let dlPopBound = false;

  function fmtDlMB(bytes) {
    const mb = (bytes || 0) / 1e6;
    return (mb < 100 ? mb.toFixed(1) : Math.round(mb)) + " MB";
  }

  function fmtDlRate(bps) {
    if (!bps || bps <= 0) return "";
    return bps >= 1e6 ? (bps / 1e6).toFixed(1) + " MB/s" : Math.round(bps / 1e3) + " KB/s";
  }

  function closeDlPopover() {
    document.querySelectorAll(".ary-dl-popover").forEach((el) => el.remove());
    document.querySelectorAll(".ary-download-btn.active").forEach((el) => el.classList.remove("active"));
    if (dlPopTimer) { clearInterval(dlPopTimer); dlPopTimer = null; }
  }

  function renderDlPopover(pop) {
    if (!pop || !pop.isConnected) return;
    const st = dlPublicState();
    const statusEl = pop.querySelector(".ary-dl-pop-status");
    const progEl = pop.querySelector(".ary-dl-pop-prog");
    const fillEl = pop.querySelector(".ary-dl-pop-bar i");
    const metaEl = pop.querySelector(".ary-dl-pop-meta");
    const cancelEl = pop.querySelector(".ary-dl-pop-cancel");
    const listEl = pop.querySelector(".ary-dl-pop-list");

    if (statusEl) {
      statusEl.textContent = st.status || "";
      statusEl.className = "ary-dl-pop-status" + (st.statusErr ? " err" : "");
    }
    if (progEl && fillEl && metaEl && cancelEl) {
      if (st.progress >= 0 && (st.busy || st.progress === 1)) {
        progEl.style.display = "block";
        const pct = Math.round(st.progress * 100);
        fillEl.style.width = pct + "%";
        const parts = [pct + "%", fmtDlMB(st.bytes || 0)];
        if (st.busy) {
          const r = fmtDlRate(st.rate);
          if (r) parts.push(r);
        }
        metaEl.textContent = parts.join(" · ");
        cancelEl.style.display = st.busy ? "" : "none";
      } else {
        progEl.style.display = "none";
      }
    }
    if (listEl) {
      const sig = st.busy + "|" + st.variants.map((v) => v.label).join(",");
      if (listEl.dataset.sig !== sig) {
        listEl.dataset.sig = sig;
        listEl.innerHTML = st.variants.map((v, i) =>
          '<div class="ary-dl-pop-row">' +
            '<span class="ary-dl-pop-q">' + v.label + "</span>" +
            '<button type="button" class="ary-dl-pop-btn" data-dl-idx="' + i + '"' + (st.busy ? " disabled" : "") + ">Download</button>" +
          "</div>"
        ).join("");
        listEl.querySelectorAll("[data-dl-idx]").forEach((b) => {
          b.addEventListener("click", (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            const v = dl.variants[+b.dataset.dlIdx];
            if (v) {
              dlDownloadMp4(v);
              renderDlPopover(pop);
            }
          });
        });
      }
    }
  }

  function ensureDownloadButton() {
    if (!S.extensionEnabled || !S.keepDownloader || !dlOnVideoPage()) return;
    try {
      const right = document.querySelector(".netflix-player:not(.ad-playing) .player-bottom-controls .controls-right");
      if (!right || right.querySelector(".ary-dl-wrap")) return;
      const wrap = document.createElement("div");
      wrap.className = "ary-dl-wrap";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "control-btn ary-download-btn";
      btn.setAttribute("aria-label", "Download Video");
      btn.title = "Download Video";
      btn.innerHTML =
        '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<path d="M12 3v12"></path>' +
          '<path d="M7 10l5 5 5-5"></path>' +
          '<path d="M5 20h14"></path>' +
        "</svg>";
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const existing = wrap.querySelector(".ary-dl-popover");
        if (existing) {
          closeDlPopover();
          return;
        }
        closeDlPopover();
        btn.classList.add("active");
        if (!dl.variants.length) dlScan();
        const pop = document.createElement("div");
        pop.className = "ary-dl-popover";
        pop.innerHTML =
          '<div class="ary-dl-pop-head">' +
            "<span>Download</span>" +
            '<button type="button" class="ary-dl-pop-rescan">Rescan</button>' +
          "</div>" +
          '<p class="ary-dl-pop-status"></p>' +
          '<div class="ary-dl-pop-prog" style="display:none">' +
            '<div class="ary-dl-pop-bar"><i></i></div>' +
            '<div class="ary-dl-pop-meta-row">' +
              '<span class="ary-dl-pop-meta"></span>' +
              '<button type="button" class="ary-dl-pop-cancel">Cancel</button>' +
            "</div>" +
          "</div>" +
          '<div class="ary-dl-pop-list"></div>';
        pop.addEventListener("click", (ev) => ev.stopPropagation());
        pop.querySelector(".ary-dl-pop-rescan").addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          dl.masters.clear();
          dl.variants = [];
          dlScan();
          renderDlPopover(pop);
        });
        pop.querySelector(".ary-dl-pop-cancel").addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          if (dl.abort) { try { dl.abort.abort(); } catch (err) {} }
          renderDlPopover(pop);
        });
        wrap.appendChild(pop);
        renderDlPopover(pop);
        dlPopTimer = setInterval(() => renderDlPopover(pop), 400);
      });
      wrap.appendChild(btn);
      const anchor = right.querySelector(".ary-theater-btn") || right.lastElementChild;
      if (anchor) right.insertBefore(wrap, anchor);
      else right.appendChild(wrap);

      if (!dlPopBound) {
        dlPopBound = true;
        document.addEventListener("click", (e) => {
          if (!e.target || !e.target.closest || !e.target.closest(".ary-dl-wrap")) closeDlPopover();
        });
        document.addEventListener("keydown", (e) => {
          if (e.key === "Escape") closeDlPopover();
        });
      }
    } catch (e) {}
  }

  function syncSideEpisodes() {
    if (!S.sideEpisodes || !dlOnVideoPage() || S.theaterMode) {
      if (sideResizeObs) { sideResizeObs.disconnect(); sideObservedEl = null; }
      return;
    }
    try {
      const player = document.querySelector(".section-padding .shaka-player-container, .section-padding .player");
      const setH = (el) => {
        const h = Math.round(el.getBoundingClientRect().height);
        if (h >= 200) document.documentElement.style.setProperty("--ary-player-h", h + "px");
      };
      if (player && player !== sideObservedEl) {
        if (sideResizeObs) sideResizeObs.disconnect();
        sideObservedEl = player;
        setH(player);
        if (typeof ResizeObserver === "function") {
          sideResizeObs = new ResizeObserver(() => setH(player));
          sideResizeObs.observe(player);
        }
      } else if (player) {
        setH(player);
      }

      const curPath = location.pathname;
      let activeCard = null;
      document.querySelectorAll(".episodes-grid-container .episode-card-new").forEach((card) => {
        const a = card.querySelector("a[href]");
        let match = false;
        if (a) {
          try { match = new URL(a.href, location.origin).pathname === curPath; } catch (e) {}
        }
        card.classList.toggle("ary-current-ep", match);
        if (match) activeCard = card;
      });
      if (activeCard && sideLastScrolledPath !== curPath) {
        const box = activeCard.closest(".tab-content");
        if (box && box.scrollHeight > box.clientHeight) {
          sideLastScrolledPath = curPath;
          const relTop = activeCard.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
          const target = relTop - Math.round((box.clientHeight - activeCard.offsetHeight) / 2);
          box.scrollTo({ top: Math.max(0, target), behavior: "smooth" });
        }
      }
    } catch (e) {}
  }

  function stopHeroVideos() {
    if (!S.extensionEnabled || dlOnVideoPage() || !S.stopHeroVideo) return;
    try {
      document.querySelectorAll("video").forEach((v) => {
        if (v.classList.contains("main-video") || v.dataset.aryUserPlayed === "1") return;
        if (v.preload !== "none") v.preload = "none";
        if (v.autoplay) { v.autoplay = false; v.removeAttribute("autoplay"); }
        if (!v.paused) { try { v.pause(); } catch (e) {} }
        if (v.src && !v.dataset.aryDeferredSrc) {
          v.dataset.aryDeferredSrc = v.src;
          v.removeAttribute("src");
          try { v.load(); } catch (e) {}
        }
      });
    } catch (e) {}
  }

  function dedupeStyles() {
    if (!S.cleanEmpty) return;
    try {
      const seen = new Set();
      document.querySelectorAll("style").forEach((st) => {
        const txt = (st.textContent || "").trim();
        if (txt.length < 120) return;
        const sig = txt.length + ":" + txt.slice(0, 80) + ":" + txt.slice(-40);
        if (seen.has(sig)) {
          st.disabled = true;
          st.remove();
        } else {
          seen.add(sig);
        }
      });
    } catch (e) {}
  }

  function suppressPushPrompt() {
    try {
      if ((S.blockTelemetry || S.cleanEmpty) && W.Notification && typeof W.Notification.requestPermission === "function") {
        W.Notification.requestPermission = () => Promise.resolve("denied");
      }
    } catch (e) {}
  }
  suppressPushPrompt();

  function addPreconnects() {
    try {
      const parent = document.head || document.documentElement;
      if (!parent) return;
      ["https://images.aryplus.tv", "https://be.aryplus.tv", "https://vod.aryzap.com"].forEach((href) => {
        if (!parent.querySelector('link[rel="preconnect"][href="' + href + '"]')) {
          const link = document.createElement("link");
          link.rel = "preconnect";
          link.href = href;
          link.crossOrigin = "anonymous";
          parent.appendChild(link);
        }
        if (!parent.querySelector('link[rel="dns-prefetch"][href="' + href + '"]')) {
          const dns = document.createElement("link");
          dns.rel = "dns-prefetch";
          dns.href = href;
          parent.appendChild(dns);
        }
      });
    } catch (e) {}
  }
  addPreconnects();

  const warmedThumbs = new Set();
  function warmThumbUrl(url) {
    if (!S.extensionEnabled || !S.fastThumbnails || !url || warmedThumbs.has(url)) return;
    if (warmedThumbs.size > 300) return;
    if (!/^https:\/\/images\.aryplus\.tv\//i.test(url)) return;
    warmedThumbs.add(url);
    try {
      const im = new Image();
      im.decoding = "async";
      im.src = url;
    } catch (e) {}
  }

  function boostThumbnails() {
    if (!S.extensionEnabled || !S.fastThumbnails) return;
    try {
      document.querySelectorAll("img").forEach((img) => {
        const src = img.getAttribute("src") || img.dataset.src || "";
        if (!src) return;
        if (img.loading === "lazy") img.loading = "eager";
        if (img.decoding !== "async") img.decoding = "async";
        if (/images\.aryplus\.tv/i.test(src) || img.classList.contains("episode-image")) {
          if (!img.getAttribute("fetchpriority")) img.setAttribute("fetchpriority", "high");
          warmThumbUrl(src);
        }
      });
    } catch (e) {}
  }

  function forceInstantPlay(v) {
    if (!v || !dlOnVideoPage() || v.dataset.aryUserPaused === "1") return;
    try {
      if (v.preload !== "auto") v.preload = "auto";
      if (!v.autoplay) v.autoplay = true;
      if (v.paused && v.readyState >= 2) {
        const p = v.play();
        if (p && p.catch) {
          p.catch((err) => {
            if (err && err.name === "NotAllowedError" && !v.muted) {
              v.muted = true;
              const p2 = v.play();
              if (p2 && p2.catch) p2.catch(() => {});
            }
          });
        }
      }
    } catch (e) {}
  }

  function installPlayerUX() {
    const readPrefs = () => {
      try { return JSON.parse(localStorage.getItem(PLAYER_PREFS_KEY) || "{}"); } catch (e) { return {}; }
    };
    const savePrefs = (patch) => {
      try { localStorage.setItem(PLAYER_PREFS_KEY, JSON.stringify(Object.assign(readPrefs(), patch))); } catch (e) {}
    };
    const applyPrefsToVideo = (v) => {
      if (!dlOnVideoPage() || !v || v.__aryPrefsBound) return;
      v.__aryPrefsBound = true;
      if (S.rememberPlayer) {
        const p = readPrefs();
        try {
          if (typeof p.volume === "number" && p.volume >= 0 && p.volume <= 1) v.volume = p.volume;
          if (typeof p.muted === "boolean") v.muted = p.muted;
          if (typeof p.playbackRate === "number" && p.playbackRate >= 0.25 && p.playbackRate <= 4) v.playbackRate = p.playbackRate;
        } catch (e) {}
        v.addEventListener("volumechange", () => {
          if (S.rememberPlayer) savePrefs({ volume: v.volume, muted: v.muted });
        });
        v.addEventListener("ratechange", () => {
          if (S.rememberPlayer) savePrefs({ playbackRate: v.playbackRate });
        });
      }
      v.addEventListener("pause", () => {
        if (v.currentTime > 0.3 && !v.ended) v.dataset.aryUserPaused = "1";
      });
      v.addEventListener("play", () => {
        delete v.dataset.aryUserPaused;
      });
    };

    ["loadedmetadata", "loadeddata", "canplay"].forEach((evt) => {
      document.addEventListener(evt, (e) => {
        if (!S.extensionEnabled) return;
        if (e.target && e.target.tagName === "VIDEO" && e.target.classList.contains("main-video")) {
          applyPrefsToVideo(e.target);
          forceInstantPlay(e.target);
          ensureTheaterButton();
          ensureDownloadButton();
        }
      }, true);
    });
    document.addEventListener("play", (e) => {
      if (!S.extensionEnabled) return;
      if (e.target && e.target.tagName === "VIDEO" && e.target.classList.contains("main-video")) {
        applyPrefsToVideo(e.target);
      }
    }, true);

    document.addEventListener("keydown", (e) => {
      if (!S.extensionEnabled || !S.rememberPlayer || !dlOnVideoPage()) return;
      const tag = (e.target && e.target.tagName || "").toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target && e.target.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const v = document.querySelector("video.main-video, main video");
      if (!v) return;
      const key = e.key.toLowerCase();
      if (e.code === "Space" || key === "k") {
        e.preventDefault();
        if (v.paused) { const p = v.play(); if (p && p.catch) p.catch(() => {}); }
        else v.pause();
      } else if (key === "m") {
        e.preventDefault();
        v.muted = !v.muted;
      } else if (key === "f") {
        e.preventDefault();
        const box = v.closest(".netflix-player, .shaka-player-container, .rmp-container, .video-player-container") || v;
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else if (box.requestFullscreen) box.requestFullscreen().catch(() => {});
      } else if (e.key === "ArrowLeft" || key === "j") {
        e.preventDefault();
        v.currentTime = Math.max(0, v.currentTime - (key === "j" ? 10 : 5));
      } else if (e.key === "ArrowRight" || key === "l") {
        e.preventDefault();
        v.currentTime = Math.min(v.duration || Infinity, v.currentTime + (key === "l" ? 10 : 5));
      } else if (key === "t") {
        e.preventDefault();
        toggleTheaterMode();
      }
    });
  }
  installPlayerUX();

  // All settings live in the extension popup; nothing is added to the
  // page.
  function boot() {
    applySettings();
    installSectionWatcher();
    if (!S.extensionEnabled) return;
    if (S.stopHeroVideo) stopHeroVideos();
    if (S.cleanEmpty) dedupeStyles();
    if (S.fastThumbnails) boostThumbnails();
    syncSideEpisodes();
    ensureTheaterButton();
    ensureDownloadButton();
    log("Control Center v1.0.0 ready.");
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
