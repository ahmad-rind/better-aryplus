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
      "ary-enabled", "ary-no-anim", "ary-hide-rows", "ary-hide-trending", "ary-hide-hero",
      "ary-hide-footer", "ary-hide-cookie", "ary-block-ads", "ary-hide-overlays", "ary-allow-ads",
      "ary-clean-empty", "ary-fast-fonts", "ary-fast-thumbs", "ary-stop-trailers",
      "ary-theater", "ary-side-episodes", "ary-text-episodes", "ary-on-video",
    ].forEach((cls) => html.classList.remove(cls));
    document.querySelectorAll(".ary-theater-btn, .ary-dl-wrap, .ary-dl-toast, .ary-player-hud, .ary-ep-filter, .ary-autonext-bar").forEach((el) => el.remove());
    document.querySelectorAll(".ary-ep-hidden").forEach((el) => el.classList.remove("ary-ep-hidden"));
    if (typeof clearAutoNext === "function") clearAutoNext();
    if (typeof sideResizeObs !== "undefined" && sideResizeObs) {
      sideResizeObs.disconnect();
      sideObservedEl = null;
    }
    if (typeof thumbObserver !== "undefined" && thumbObserver) {
      thumbObserver.disconnect();
      thumbObserver = null;
    }
  }

  function syncHtmlClasses() {
    if (!S.extensionEnabled) {
      clearExtensionUI();
      return;
    }
    const html = document.documentElement;
    html.classList.add("ary-enabled");
    html.classList.toggle("ary-no-anim", !!S.disableAnimations);
    html.classList.toggle("ary-hide-rows", !!S.hideCategoryRows);
    html.classList.toggle("ary-hide-trending", !!S.hideTrending);
    html.classList.toggle("ary-hide-hero", !!S.hideHeroBanner);
    html.classList.toggle("ary-hide-footer", !!S.hideFooter);
    html.classList.toggle("ary-hide-cookie", !!S.hideCookieBanner);
    html.classList.toggle("ary-block-ads", !!S.blockAds);
    html.classList.toggle("ary-hide-overlays", !!S.hideAdOverlays);
    html.classList.toggle("ary-allow-ads", !S.blockAds && !S.hideAdOverlays);
    html.classList.toggle("ary-clean-empty", !!S.cleanEmpty);
    html.classList.toggle("ary-fast-fonts", !!S.fastFonts);
    html.classList.toggle("ary-fast-thumbs", !!S.fastThumbnails);
    html.classList.toggle("ary-stop-trailers", !!S.stopHeroVideo);
    html.classList.toggle("ary-theater", !!S.theaterMode);
    html.classList.toggle("ary-side-episodes", !!S.sideEpisodes);
    html.classList.toggle("ary-text-episodes", !!S.textEpisodes);
    html.classList.toggle("ary-on-video", /^\/video\//.test(location.pathname));
  }
  syncHtmlClasses();

  function applySettings() {
    if (!S.extensionEnabled) {
      clearExtensionUI();
      return;
    }
    syncHtmlClasses();
    if (typeof markSections === "function") markSections();
    if (typeof addCardTooltips === "function") addCardTooltips();
    if (S.stopHeroVideo && typeof stopHeroVideos === "function") stopHeroVideos();
    if (!S.keepDownloader) {
      document.querySelectorAll(".ary-dl-wrap, .ary-dl-toast").forEach((el) => el.remove());
    } else if (typeof ensureDownloadButton === "function") {
      ensureDownloadButton();
    }
    if (!S.autoNextEpisode && typeof clearAutoNext === "function") clearAutoNext();
    else if (S.autoNextEpisode && dlOnVideoPage() && typeof checkVideoAutoNext === "function") checkVideoAutoNext();
    if (typeof ensureTheaterButton === "function") ensureTheaterButton();
    if (typeof syncSideEpisodes === "function") syncSideEpisodes();
    if (typeof ensureEpisodeFilter === "function") ensureEpisodeFilter();
    if (S.fastThumbnails && typeof boostThumbnails === "function") boostThumbnails();
  }

  // Section marking: inspect only rail headers (not card titles) and tag
  // Continue Watching & Live Event separately so Hide Category Rows preserves them.
  const TRENDING_RE = /trending|most popular|top\s*10|popular in your region/i;
  const CONTINUE_RE = /continue watching/i;
  const LIVE_RAIL_RE = /^live\b|live event/i;

  function markSections() {
    if (!document.body) return;
    try {
      document.querySelectorAll(".main-sections, .streamit-block, .upcomimg-block").forEach((el) => {
        if (el.querySelector(".CWatching")) {
          if (el.getAttribute("data-ary-rail") !== "continue-watching") {
            el.setAttribute("data-ary-rail", "continue-watching");
          }
          return;
        }
        const heads = el.querySelectorAll(".section-title .main-title, .section-title h5, .homepageh5, .iq-main-header");
        let val = "";
        let hasText = false;
        heads.forEach((h) => {
          const txt = (h.textContent || "").trim();
          if (!txt) return;
          hasText = true;
          if (CONTINUE_RE.test(txt)) val = "continue-watching";
          else if (!val && LIVE_RAIL_RE.test(txt)) val = "live";
          else if (!val && TRENDING_RE.test(txt)) val = "trending";
        });
        if (!hasText) return;
        if (!val) val = "row";
        if (el.getAttribute("data-ary-rail") !== val) el.setAttribute("data-ary-rail", val);
      });
    } catch (e) {}
  }

  function addCardTooltips() {
    if (!S.extensionEnabled || !document.body) return;
    try {
      document.querySelectorAll(".main-card").forEach((card) => {
        const titleEl = card.querySelector(".main-card__title");
        if (!titleEl || titleEl.getAttribute("title")) return;
        const img = card.querySelector("img[alt]");
        const full = img && img.getAttribute("alt") ? img.getAttribute("alt").trim() : "";
        if (full) titleEl.setAttribute("title", full);
      });
    } catch (e) {}
  }

  function installSectionWatcher() {
    markSections();
    let pending = false;
    let thumbRaf = 0;
    const scheduleThumbBoost = () => {
      if (thumbRaf || !S.extensionEnabled || !S.fastThumbnails || dlOnVideoPage()) return;
      thumbRaf = (W.requestAnimationFrame || ((fn) => setTimeout(fn, 16)))(() => {
        thumbRaf = 0;
        if (S.extensionEnabled && S.fastThumbnails && !dlOnVideoPage() && typeof boostThumbnails === "function") {
          boostThumbnails();
        }
      });
    };
    try {
      const observer = new MutationObserver((mutations) => {
        if (location.href !== dl.url && typeof handleSpaNav === "function") handleSpaNav();
        if (S.extensionEnabled && S.stopHeroVideo && typeof preserveBannerThumbnails === "function") {
          preserveBannerThumbnails();
        }
        if (S.extensionEnabled && S.textEpisodes && dlOnVideoPage()) {
          mutations.forEach((m) => m.addedNodes.forEach((n) => {
            if (n && n.nodeType === 1) stripEpisodeThumbs(n);
          }));
        }
        if (S.extensionEnabled && S.fastThumbnails && !dlOnVideoPage()) {
          for (let i = 0; i < mutations.length; i++) {
            if (mutations[i].addedNodes && mutations[i].addedNodes.length) {
              scheduleThumbBoost();
              break;
            }
          }
        }
        if (pending) return;
        pending = true;
        setTimeout(() => {
          pending = false;
          if (!S.extensionEnabled) return;
          document.documentElement.classList.toggle("ary-on-video", /^\/video\//.test(location.pathname));
          markSections();
          addCardTooltips();
          if (S.stopHeroVideo) stopHeroVideos();
          if (S.cleanEmpty) dedupeStyles();
          if (S.textEpisodes && dlOnVideoPage()) stripEpisodeThumbs();
          if (S.fastThumbnails && typeof boostThumbnails === "function") boostThumbnails();
          syncSideEpisodes();
          if (typeof ensureEpisodeFilter === "function") ensureEpisodeFilter();
          if (typeof ensureTheaterButton === "function") ensureTheaterButton();
          if (typeof ensureDownloadButton === "function") ensureDownloadButton();
        }, 250);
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

  function isEpisodePgUrl(url) {
    return /be\.aryplus\.tv\/api\/(?:v\d+\/)?cdn\/pg\/[^?]+\?.*\bpage=1\b/i.test(String(url || ""));
  }

  function expandEpisodePgUrl(url) {
    return String(url || "").replace(/([?&]limit=)\d+/i, "$1500");
  }

  async function fetchAllEpisodePages(firstUrl, fetchInit) {
    const f = rawFetch || W.fetch;
    const expandedFirst = expandEpisodePgUrl(firstUrl);
    const res = await f(expandedFirst, fetchInit);
    if (!res || !res.ok) return res;
    try {
      const json = await res.clone().json();
      const totalPages = Math.min(50, Number((json && (json.totalPages || (json.pagination && json.pagination.totalPages))) || 1));
      if (totalPages > 1 && Array.isArray(json.episode)) {
        const pageUrls = [];
        for (let p = 2; p <= totalPages; p++) {
          pageUrls.push(expandedFirst.replace(/([?&]page=)1\b/i, "$1" + p));
        }
        const extra = await Promise.all(pageUrls.map((u) => f(u, fetchInit).then((r) => (r && r.ok ? r.json() : null)).catch(() => null)));
        const seen = new Set(json.episode.map((ep) => ep && ep._id).filter(Boolean));
        extra.forEach((d) => {
          if (!d || !Array.isArray(d.episode)) return;
          d.episode.forEach((ep) => {
            if (ep && ep._id && !seen.has(ep._id)) {
              seen.add(ep._id);
              json.episode.push(ep);
            }
          });
        });
        if ("totalPages" in json) json.totalPages = 1;
        if (json.pagination && "totalPages" in json.pagination) json.pagination.totalPages = 1;
        return new W.Response(JSON.stringify(json), {
          status: res.status,
          statusText: res.statusText,
          headers: res.headers,
        });
      }
    } catch (e) {}
    return res;
  }

  function sendSyntheticXhr(self, url, text, parsedJson) {
    try {
      let response = text;
      if (self.responseType === "json") {
        response = parsedJson !== undefined ? parsedJson : (() => { try { return JSON.parse(text); } catch (e) { return {}; } })();
      } else if (self.responseType === "document") {
        response = new W.DOMParser().parseFromString(text || "<VAST/>", "text/xml");
      } else if (self.responseType === "arraybuffer") {
        response = new W.TextEncoder().encode(text).buffer;
      } else if (self.responseType === "blob") {
        response = new W.Blob([text], { type: "text/plain" });
      }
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
  }

  function isHomeTrailerManifest(url) {
    return S.extensionEnabled && S.stopHeroVideo && (location.pathname === "/" || location.pathname === "/home") && dlLooksM3u8(url);
  }

  function isCatalogApiUrl(url) {
    const u = String(url || "");
    if (!/be\.aryplus\.tv\/api\//i.test(u)) return false;
    if (/\/cdn\/(?:ep|pg)\//i.test(u) || /\/ad-experience|\/loyalty\//i.test(u)) return false;
    return true;
  }

  function installNetworkHooks() {
    try {
      const origFetch = W.fetch;
      if (typeof origFetch === "function" && !origFetch.__aryWrapped) {
        rawFetch = origFetch.bind(W);
        const wrapped = function (input, init) {
          let url = (typeof input === "string") ? input : (input && input.url) || "";
          dlNoteUrl(url);
          if (isHomeTrailerManifest(url)) {
            return Promise.resolve(new W.Response("#EXTM3U\n#EXT-X-ENDLIST\n", {
              status: 200,
              statusText: "OK",
              headers: { "Content-Type": "application/vnd.apple.mpegurl" },
            }));
          }
          if (S.extensionEnabled && isEpisodePgUrl(url)) {
            return fetchAllEpisodePages(url, init);
          }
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
          const reqPromise = origFetch.call(this, input, init);
          if (S.extensionEnabled && S.fastThumbnails && !dlOnVideoPage() && isCatalogApiUrl(url)) {
            reqPromise.then((res) => {
              if (!res || !res.ok) return;
              const ct = (res.headers && res.headers.get && res.headers.get("content-type")) || "";
              if (ct && !/json/i.test(ct)) return;
              res.clone().json().then((data) => {
                if (typeof prewarmApiImages === "function") prewarmApiImages(data);
              }).catch(() => {});
            }).catch(() => {});
          }
          return reqPromise;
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
        const origSetHeader = XHR.prototype.setRequestHeader;
        XHR.prototype.open = function (method, url, ...rest) {
          let nextUrl = String(url || "");
          if (S.extensionEnabled && isEpisodePgUrl(nextUrl)) {
            nextUrl = expandEpisodePgUrl(nextUrl);
          }
          try {
            this.__aryAdUrl = nextUrl;
            this.__aryHeaders = {};
          } catch (e) {}
          dlNoteUrl(nextUrl);
          return origOpen.call(this, method, nextUrl, ...rest);
        };
        XHR.prototype.setRequestHeader = function (k, v) {
          try {
            if (!this.__aryHeaders) this.__aryHeaders = {};
            this.__aryHeaders[k] = v;
          } catch (e) {}
          return origSetHeader.call(this, k, v);
        };
        XHR.prototype.__aryOpen = true;
        XHR.prototype.send = function (body) {
          const url = this.__aryAdUrl || "";
          if (isHomeTrailerManifest(url)) {
            const self = this;
            setTimeout(() => sendSyntheticXhr(self, url, "#EXTM3U\n#EXT-X-ENDLIST\n"), 0);
            return undefined;
          }
          if (isAdUrl(url)) {
            const self = this;
            const text = payloadFor(url);
            setTimeout(() => sendSyntheticXhr(self, url, text), 0);
            return undefined;
          }
          if (S.extensionEnabled && isEpisodePgUrl(url) && rawFetch) {
            const self = this;
            const hdrs = this.__aryHeaders || {};
            const creds = this.withCredentials ? "include" : "same-origin";
            fetchAllEpisodePages(url, { headers: hdrs, credentials: creds }).then(async (res) => {
              if (!res || !res.ok) {
                origSend.call(self, body);
                return;
              }
              const text = await res.text();
              let parsed;
              try { parsed = JSON.parse(text); } catch (e) {}
              sendSyntheticXhr(self, url, text, parsed);
            }).catch(() => {
              try { origSend.call(self, body); } catch (e) {}
            });
            return undefined;
          }
          if (S.extensionEnabled && S.fastThumbnails && !dlOnVideoPage() && isCatalogApiUrl(url)) {
            this.addEventListener("load", () => {
              try {
                if (this.status !== 200) return;
                const data = this.responseType === "json"
                  ? this.response
                  : (typeof this.responseText === "string" && this.responseText.trim().startsWith("{") || typeof this.responseText === "string" && this.responseText.trim().startsWith("[")
                    ? JSON.parse(this.responseText)
                    : null);
                if (data && typeof prewarmApiImages === "function") prewarmApiImages(data);
              } catch (e) {}
            }, { once: true });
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

  function installEpisodeImageBlocker() {
    try {
      const desc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src");
      if (!desc || !desc.set || desc.set.__aryImgBlocked) return;
      const nativeSet = desc.set;
      const nativeGet = desc.get;
      const isEpisodeImg = (el) => {
        if (!el || !el.classList) return false;
        if (el.classList.contains("episode-image") || el.classList.contains("episode-icon-img")) return true;
        return !!(el.closest && el.closest(".episodes-grid-container"));
      };
      const shouldIntercept = (val) => {
        if (!S.extensionEnabled || !S.textEpisodes || !/^\/video\//.test(location.pathname)) return false;
        const u = String(val || "");
        return /images\.aryplus\.tv\/|play-white\.svg/i.test(u);
      };
      Object.defineProperty(HTMLImageElement.prototype, "src", {
        configurable: true,
        enumerable: desc.enumerable,
        get() { return nativeGet ? nativeGet.call(this) : ""; },
        set(val) {
          if (!shouldIntercept(val)) return nativeSet.call(this, val);
          if (this.isConnected) {
            if (isEpisodeImg(this)) {
              this.dataset.aryStripped = "1";
              return;
            }
            return nativeSet.call(this, val);
          }
          const self = this;
          self.__aryPendingSrc = val;
          queueMicrotask(() => {
            if (self.__aryPendingSrc !== val) return;
            if (S.extensionEnabled && S.textEpisodes && /^\/video\//.test(location.pathname) && isEpisodeImg(self)) {
              self.dataset.aryStripped = "1";
              return;
            }
            nativeSet.call(self, val);
          });
        },
      });
      const newDesc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src");
      if (newDesc && newDesc.set) newDesc.set.__aryImgBlocked = true;

      const origSetAttr = Element.prototype.setAttribute;
      if (!origSetAttr.__aryImgAttrBlocked) {
        const wrappedSetAttr = function (name, value) {
          if (this.tagName === "IMG" && typeof name === "string" && name.toLowerCase() === "src" && shouldIntercept(value)) {
            this.src = value;
            return;
          }
          return origSetAttr.call(this, name, value);
        };
        wrappedSetAttr.__aryImgAttrBlocked = true;
        Element.prototype.setAttribute = wrappedSetAttr;
      }
    } catch (e) {}
  }

  installEpisodeImageBlocker();

  function isAdVideo(v) {
    if (!v) return false;
    const title = (v.getAttribute && v.getAttribute("title")) || v.title || "";
    if (/^advertisement$/i.test(title.trim())) return true;
    return !!(v.closest && v.closest(".ad-container, .rmp-ad-container, [class*='rmp-ad-']"));
  }

  function isMainPlayerVideo(v) {
    if (!v || !v.classList || isAdVideo(v)) return false;
    if (v.classList.contains("main-video") || v.dataset.aryUserPlayed === "1") return true;
    return !!(v.closest && v.closest(".shaka-player-container, .netflix-player, .rmp-container"));
  }

  function installTrailerBlocker() {
    try {
      const origPlay = HTMLMediaElement.prototype.play;
      if (typeof origPlay === "function" && !origPlay.__aryTrailerGuarded) {
        const wrappedPlay = function () {
          if (S.extensionEnabled && S.stopHeroVideo && this.tagName === "VIDEO" && !isMainPlayerVideo(this)) {
            try { this.pause(); } catch (e) {}
            return Promise.resolve();
          }
          return origPlay.apply(this, arguments);
        };
        wrappedPlay.__aryTrailerGuarded = true;
        HTMLMediaElement.prototype.play = wrappedPlay;
      }

      const desc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "src");
      if (desc && desc.set && !desc.set.__aryTrailerSrcGuarded) {
        const nativeSet = desc.set;
        const nativeGet = desc.get;
        Object.defineProperty(HTMLMediaElement.prototype, "src", {
          configurable: true,
          enumerable: desc.enumerable,
          get() { return nativeGet ? nativeGet.call(this) : ""; },
          set(val) {
            if (!S.extensionEnabled || !S.stopHeroVideo || this.tagName !== "VIDEO" || !val) {
              return nativeSet.call(this, val);
            }
            if (isMainPlayerVideo(this)) return nativeSet.call(this, val);
            if (this.isConnected) {
              this.autoplay = false;
              this.preload = "none";
              this.dataset.aryDeferredSrc = String(val);
              return;
            }
            const self = this;
            self.__aryPendingVideoSrc = val;
            queueMicrotask(() => {
              if (self.__aryPendingVideoSrc !== val) return;
              if (S.extensionEnabled && S.stopHeroVideo && !isMainPlayerVideo(self)) {
                self.autoplay = false;
                self.preload = "none";
                self.dataset.aryDeferredSrc = String(val);
                return;
              }
              nativeSet.call(self, val);
            });
          },
        });
        const newDesc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "src");
        if (newDesc && newDesc.set) newDesc.set.__aryTrailerSrcGuarded = true;
      }
    } catch (e) {}
  }

  installTrailerBlocker();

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
    // Statcounter config stubs respect live telemetry toggle.
    ["sc_project", "sc_invisible", "sc_security"].forEach((k) => {
      try {
        let rawVal = W[k];
        Object.defineProperty(W, k, {
          configurable: true,
          get: () => {
            if (S.extensionEnabled && S.blockTelemetry) {
              return k === "sc_invisible" ? 1 : (k === "sc_project" ? 0 : "");
            }
            return rawVal;
          },
          set(v) { rawVal = v; },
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
      const AD_SCRIPT_RE = /(securepubads\.g\.doubleclick\.net\/tag\/js\/gpt\.js|imasdk\.googleapis\.com\/js\/sdkloader\/ima3\.js|pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js|ep2\.adtrafficquality\.google\/sodar\/sodar2\.js|s0\.2mdn\.net\/instream\/video\/client\.js|fundingchoicesmessages\.google\.com\/)/i;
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
        if (!S.extensionEnabled) return;
        if (!node || node.tagName !== "SCRIPT") return;
        const src = node.src || (node.getAttribute && node.getAttribute("src")) || "";
        if (!src) return;
        const matchAd = S.blockAds && AD_SCRIPT_RE.test(src);
        const matchTracker = S.blockTrackers && TRACKER_RE.test(src);
        const matchTelemetry = S.blockTelemetry && TELEMETRY_RE.test(src);
        if (!matchAd && !matchTracker && !matchTelemetry) return;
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
        if (isAdVideo(v) || v.ended) return;
        if (autoNextTimer && isMainPlayerVideo(v)) return;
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
    if (!S.extensionEnabled || document.hidden) return;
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
      if (!node || node.nodeType !== 1 || !S.extensionEnabled || !S.blockAds || !S.hideAdOverlays) return;
      handlePossibleModal(node);
      if (node.querySelectorAll && node.children && node.children.length && MODAL_TEXT_RE.test(node.textContent || "")) {
        node.querySelectorAll("div").forEach((d) => {
          if (d.children.length && MODAL_TEXT_RE.test(d.textContent || "")) handlePossibleModal(d);
        });
      }
    };
    const observer = new MutationObserver((mutations) => {
      if (!S.extensionEnabled || !S.blockAds || !S.hideAdOverlays) return;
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

  function escHtml(s) {
    return String(s || "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }

  async function dlFetchText(url) {
    const f = rawFetch || W.fetch;
    const r = await f(url, { credentials: "omit" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.text();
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

  async function dlCheckLiveStream(variants) {
    if (!variants || !variants.length) return;
    try {
      const v = variants[0];
      let text = await dlFetchText(v.url);
      const nested = dlParseVariants(text, v.url);
      if (nested.length) text = await dlFetchText(nested[0].url);
      if (!/#EXT-X-ENDLIST\b/i.test(text)) {
        dl.variants = [];
        dlStatus("Live stream — cannot download.", true);
        const openPop = document.querySelector(".ary-dl-popover");
        if (openPop && typeof renderDlPopover === "function") renderDlPopover(openPop);
      }
    } catch (e) {}
  }

  async function dlLoadMaster(url) {
    dlStatus("Reading qualities…");
    try {
      const text = await dlFetchText(url);
      const hasSeparateAudio = /#EXT-X-MEDIA:[^\n]*TYPE=AUDIO[^\n]*URI=/i.test(text);
      const found = dlParseVariants(text, url);
      if (found.length) {
        const known = new Set(dl.variants.map((v) => v.url));
        found.forEach((v) => { if (!known.has(v.url)) dl.variants.push(v); });
        dl.variants = dlDedupeVariants(dl.variants);
        dlStatus(hasSeparateAudio ? "Ready (separate audio track)" : "Ready");
        dlCheckLiveStream(dl.variants).catch(() => {});
      } else {
        if (!/#EXT-X-ENDLIST\b/i.test(text)) {
          dl.variants = [];
          dlStatus("Live stream — cannot download.", true);
          return;
        }
        if (!dl.variants.length) {
          dl.variants = [{ label: "Original", detail: "single quality", height: 0, width: 0, bandwidth: 0, url }];
          dlStatus("Ready");
        }
      }
    } catch (e) {
      dlStatus("Playlist error: " + e.message, true);
    }
  }

  let bgSeq = 0;
  let bgState = null;
  let bgPollTimer = null;
  let bgToastDismissed = false;
  let bgToastHideTimer = null;

  function renderBgToast() {
    if (!S.extensionEnabled || !S.keepDownloader || !document.body) {
      document.querySelectorAll(".ary-dl-toast").forEach((el) => el.remove());
      return;
    }
    const st = bgState;
    const show = !!(st && !bgToastDismissed && (st.busy || (st.progress === 1 && st.status === "Saved") || st.statusErr));
    if (!show) {
      document.querySelectorAll(".ary-dl-toast").forEach((el) => el.remove());
      return;
    }
    let toast = document.querySelector(".ary-dl-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.className = "ary-dl-toast";
      toast.innerHTML =
        '<div class="ary-dl-toast-ring">' +
          '<svg viewBox="0 0 38 38">' +
            '<circle class="ary-dl-toast-ring-bg" cx="19" cy="19" r="15.5"></circle>' +
            '<circle class="ary-dl-toast-ring-fg" cx="19" cy="19" r="15.5"></circle>' +
          "</svg>" +
          '<span class="ary-dl-toast-pct">0%</span>' +
        "</div>" +
        '<div class="ary-dl-toast-body">' +
          '<div class="ary-dl-toast-title"></div>' +
          '<div class="ary-dl-toast-meta"></div>' +
        "</div>" +
        '<button type="button" class="ary-dl-toast-act"></button>';
      toast.querySelector(".ary-dl-toast-act").addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (bgState && bgState.busy) {
          bgRequest("dl-bg-cancel").then(() => syncBgState());
        } else {
          bgToastDismissed = true;
          toast.remove();
        }
      });
      document.body.appendChild(toast);
    }

    toast.classList.toggle("err", !!st.statusErr);
    const pct = st.progress >= 0 ? Math.max(0, Math.min(100, Math.round(st.progress * 100))) : 0;
    const circ = 2 * Math.PI * 15.5;
    const fg = toast.querySelector(".ary-dl-toast-ring-fg");
    if (fg) {
      fg.style.strokeDasharray = String(circ);
      fg.style.strokeDashoffset = String(circ * (1 - pct / 100));
    }
    const pctEl = toast.querySelector(".ary-dl-toast-pct");
    if (pctEl) pctEl.textContent = st.statusErr ? "!" : (pct + "%");

    const titleEl = toast.querySelector(".ary-dl-toast-title");
    if (titleEl) {
      const labelPart = st.label ? " · " + st.label : "";
      titleEl.textContent = (st.title || "ARY Plus Video") + labelPart;
    }

    const metaEl = toast.querySelector(".ary-dl-toast-meta");
    if (metaEl) {
      if (st.busy) {
        const parts = [fmtDlMB(st.bytes || 0)];
        const r = fmtDlRate(st.rate);
        if (r) parts.push(r);
        metaEl.textContent = parts.join(" · ");
      } else {
        metaEl.textContent = st.status || "";
      }
    }

    const actEl = toast.querySelector(".ary-dl-toast-act");
    if (actEl) {
      actEl.textContent = st.busy ? "Cancel" : "✕";
      actEl.className = "ary-dl-toast-act" + (st.busy ? " cancel" : "");
      actEl.setAttribute("aria-label", st.busy ? "Cancel download" : "Dismiss");
    }

    if (!st.busy && st.status === "Saved" && !bgToastHideTimer) {
      bgToastHideTimer = setTimeout(() => {
        bgToastHideTimer = null;
        if (!bgState || !bgState.busy) {
          bgToastDismissed = true;
          renderBgToast();
        }
      }, 6000);
    }
  }

  function bgRequest(type, extra) {
    return new Promise((resolve) => {
      const id = "bg-" + (++bgSeq);
      let done = false;
      const onReply = (e) => {
        if (e.source !== W || !e.data || e.data.source !== MSG) return;
        if (e.data.type !== "dl-bg-reply" || e.data.id !== id) return;
        done = true;
        W.removeEventListener("message", onReply);
        resolve(e.data.payload || null);
      };
      W.addEventListener("message", onReply);
      try {
        W.postMessage(Object.assign({ source: MSG, type, id }, extra || {}), "*");
      } catch (err) {
        done = true;
        W.removeEventListener("message", onReply);
        resolve({ error: "Bridge unavailable." });
        return;
      }
      setTimeout(() => {
        if (done) return;
        W.removeEventListener("message", onReply);
        resolve(null);
      }, 4000);
    });
  }

  function ensureBgPoll() {
    if (bgPollTimer) return;
    bgPollTimer = setInterval(() => {
      if (!bgState || !bgState.busy) {
        clearInterval(bgPollTimer);
        bgPollTimer = null;
        return;
      }
      syncBgState();
    }, 400);
  }

  async function syncBgState() {
    const st = await bgRequest("dl-bg-state");
    if (st && typeof st === "object" && !st.error) {
      if (st.busy && (!bgState || !bgState.busy)) {
        bgToastDismissed = false;
        if (bgToastHideTimer) { clearTimeout(bgToastHideTimer); bgToastHideTimer = null; }
      }
      bgState = st;
      if (bgState.busy) ensureBgPoll();
      renderBgToast();
    }
    return bgState;
  }

  async function dlDownloadMp4(v) {
    if ((bgState && bgState.busy) || dl.busy) return;
    bgToastDismissed = false;
    if (bgToastHideTimer) { clearTimeout(bgToastHideTimer); bgToastHideTimer = null; }
    bgState = {
      busy: true,
      title: dlTitle(),
      label: v.label,
      status: "Starting…",
      statusErr: false,
      progress: 0,
      bytes: 0,
      total: 0,
      rate: 0,
    };
    renderBgToast();
    ensureBgPoll();
    const res = await bgRequest("dl-bg-start", {
      url: v.url,
      label: v.label,
      title: bgState.title,
      bandwidth: v.bandwidth || 0,
    });
    if (res && res.error) {
      bgState.busy = false;
      bgState.status = res.error;
      bgState.statusErr = true;
      bgState.progress = -1;
      renderBgToast();
    } else {
      syncBgState();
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

  function dlPublicState() {
    const useBg = bgState && (bgState.busy || bgState.progress === 1 || bgState.statusErr);
    return {
      onVideoPage: dlOnVideoPage(),
      keepDownloader: !!S.keepDownloader,
      title: (useBg && bgState.title) ? bgState.title : dlTitle(),
      busy: useBg ? !!bgState.busy : dl.busy,
      status: useBg ? (bgState.status || "") : dl.state.msg,
      statusErr: useBg ? !!bgState.statusErr : dl.state.err,
      progress: useBg ? bgState.progress : dl.state.progress,
      bytes: useBg ? (bgState.bytes || 0) : dl.state.bytes,
      total: useBg ? (bgState.total || 0) : dl.state.total,
      rate: useBg ? (bgState.rate || 0) : dl.state.rate,
      eta: dl.state.eta || 0,
      variants: dl.variants.map((v) => ({ label: v.label, detail: v.detail, url: v.url })),
    };
  }

  // Extension popup <-> page engine, relayed by bridge.js.
  W.addEventListener("message", (e) => {
    if (e.source !== W || !e.data || e.data.source !== MSG || e.data.type !== "dl-request") return;
    const reply = (payload) => {
      try { W.postMessage({ source: MSG, type: "dl-reply", id: e.data.id, payload }, "*"); } catch (err) {}
    };
    const action = e.data.action;
    if (action === "state") {
      syncBgState().then(() => reply(dlPublicState()));
      return;
    }
    if (action === "rescan") {
      dl.variants = [];
      dl.masters.clear();
      dlStatus("Rescanning…");
      dlScan();
      syncBgState().then(() => reply(dlPublicState()));
      return;
    }
    if (action === "cancel") {
      bgRequest("dl-bg-cancel").then(() => syncBgState()).then(() => reply(dlPublicState()));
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

  function handleSpaNav() {
    if (location.href === dl.url) return;
    dl.url = location.href;
    dl.variants = [];
    dl.masters.clear();
    dl.state = { msg: "Press Play on the video.", err: false, progress: -1, bytes: 0, total: 0, rate: 0, eta: 0 };
    heroPreloaded = false;
    apiPrewarmedCount = 0;
    autoNextDismissedPath = "";
    if (typeof clearAutoNext === "function") clearAutoNext();
    if (typeof sideResizeObs !== "undefined" && sideResizeObs) {
      sideResizeObs.disconnect();
      sideObservedEl = null;
    }
    if (typeof thumbObserver !== "undefined" && thumbObserver) {
      thumbObserver.disconnect();
      thumbObserver = null;
    }
    applySettings();
    const refreshRouteUI = () => {
      if (!S.extensionEnabled) return;
      applySettings();
      markSections();
      addCardTooltips();
      if (S.stopHeroVideo) stopHeroVideos();
      if (S.textEpisodes && dlOnVideoPage()) stripEpisodeThumbs();
      if (S.fastThumbnails && typeof boostThumbnails === "function") boostThumbnails();
      syncSideEpisodes();
      if (typeof ensureEpisodeFilter === "function") ensureEpisodeFilter();
      ensureTheaterButton();
      ensureDownloadButton();
      if (S.keepDownloader && dlOnVideoPage()) dlScan();
    };
    setTimeout(refreshRouteUI, 250);
    setTimeout(refreshRouteUI, 750);
  }

  function installDownloader() {
    try {
      const obs = new PerformanceObserver((list) => list.getEntries().forEach((e) => dlNoteUrl(e.name)));
      obs.observe({ type: "resource", buffered: true });
    } catch (e) {
      try { new PerformanceObserver((list) => list.getEntries().forEach((en) => dlNoteUrl(en.name))).observe({ entryTypes: ["resource"] }); } catch (err) {}
    }
    const bootDl = () => {
      syncBgState();
      if (!S.keepDownloader || !dlOnVideoPage()) return;
      dlScan();
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bootDl);
    else bootDl();
    W.addEventListener("popstate", handleSpaNav);
    W.addEventListener("hashchange", handleSpaNav);
    try {
      if (W.navigation && typeof W.navigation.addEventListener === "function") {
        W.navigation.addEventListener("currententrychange", handleSpaNav);
      }
    } catch (e) {}
    try {
      const push = history.pushState;
      history.pushState = function () {
        const ret = push.apply(this, arguments);
        handleSpaNav();
        return ret;
      };
      const rep = history.replaceState;
      history.replaceState = function () {
        const ret = rep.apply(this, arguments);
        handleSpaNav();
        return ret;
      };
    } catch (e) {}
  }

  installDownloader();

  /* ------------------------------------------------------------------ ux & perf */
  const PLAYER_PREFS_KEY = "ary_player_prefs_v1";
  var sideResizeObs = null;
  var sideObservedEl = null;
  var sideLastScrolledPath = "";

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
            '<span class="ary-dl-pop-q">' + escHtml(v.label) + "</span>" +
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
          bgRequest("dl-bg-cancel").then(() => syncBgState()).then(() => renderDlPopover(pop));
        });
        wrap.appendChild(pop);
        syncBgState().then(() => renderDlPopover(pop));
        renderDlPopover(pop);
        dlPopTimer = setInterval(() => {
          syncBgState().then(() => renderDlPopover(pop));
        }, 400);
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

  function preserveBannerThumbnails() {
    if (!S.extensionEnabled || !S.stopHeroVideo) return;
    try {
      document.querySelectorAll(".movie-banner-image").forEach((el) => {
        const bg = el.style.backgroundImage || "";
        if (bg && bg !== "none" && bg.indexOf("url(") !== -1) {
          el.dataset.aryBannerBg = bg;
        } else if (el.dataset.aryBannerBg && (!bg || bg === "none")) {
          el.style.backgroundImage = el.dataset.aryBannerBg;
        }
        if (!el.__aryBgObserved && typeof MutationObserver === "function") {
          el.__aryBgObserved = true;
          const mo = new MutationObserver(() => {
            if (!S.extensionEnabled || !S.stopHeroVideo) return;
            const cur = el.style.backgroundImage || "";
            if (cur && cur !== "none" && cur.indexOf("url(") !== -1) {
              el.dataset.aryBannerBg = cur;
            } else if (el.dataset.aryBannerBg && (!cur || cur === "none")) {
              el.style.backgroundImage = el.dataset.aryBannerBg;
            }
          });
          mo.observe(el, { attributes: true, attributeFilter: ["style"] });
        }
      });
    } catch (e) {}
  }

  function stopHeroVideos() {
    if (!S.extensionEnabled || !S.stopHeroVideo) return;
    preserveBannerThumbnails();
    try {
      document.querySelectorAll("video").forEach((v) => {
        if (isMainPlayerVideo(v)) return;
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

  let lastStyleCount = 0;
  function hashText(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return str.length + ":" + (h >>> 0).toString(36);
  }
  function dedupeStyles() {
    if (!S.cleanEmpty) return;
    try {
      const styles = document.querySelectorAll("style");
      if (styles.length === lastStyleCount) return;
      const seen = new Set();
      styles.forEach((st) => {
        if (st.dataset.aryDeduped === "1") {
          st.disabled = true;
          return;
        }
        const txt = (st.textContent || "").trim();
        if (txt.length < 120) return;
        const sig = hashText(txt);
        if (seen.has(sig)) {
          // Disable in place (never remove) so React reconciliation stays intact on SPA navigation.
          st.disabled = true;
          st.dataset.aryDeduped = "1";
        } else {
          seen.add(sig);
        }
      });
      lastStyleCount = styles.length;
    } catch (e) {}
  }

  function stripEpisodeThumbs(root) {
    if (!S.extensionEnabled || !S.textEpisodes || !dlOnVideoPage()) return;
    try {
      const scope = root && root.querySelectorAll ? root : document;
      const imgs = scope.matches && scope.matches(".episodes-grid-container img.episode-image, .episodes-grid-container img.episode-icon-img")
        ? [scope]
        : scope.querySelectorAll(".episodes-grid-container img.episode-image, .episodes-grid-container img.episode-icon-img");
      imgs.forEach((img) => {
        if (img.dataset.aryStripped === "1") return;
        img.dataset.aryStripped = "1";
        img.loading = "lazy";
        if (img.hasAttribute("src")) img.removeAttribute("src");
        if (img.hasAttribute("srcset")) img.removeAttribute("srcset");
      });
    } catch (e) {}
  }

  function suppressPushPrompt() {
    try {
      if (W.Notification && typeof W.Notification.requestPermission === "function" && !W.Notification.requestPermission.__aryWrapped) {
        const origReq = W.Notification.requestPermission.bind(W.Notification);
        const wrapped = function (...args) {
          if (S.extensionEnabled && (S.blockTelemetry || S.cleanEmpty)) {
            return Promise.resolve("denied");
          }
          return origReq(...args);
        };
        wrapped.__aryWrapped = true;
        W.Notification.requestPermission = wrapped;
      }
    } catch (e) {}
  }
  suppressPushPrompt();

  function addPreconnects() {
    try {
      const parent = document.head || document.documentElement;
      if (!parent) return;
      // <img> thumbnails on images.aryplus.tv are fetched WITHOUT CORS,
      // so the preconnect must omit crossorigin to share the TLS socket pool.
      const entries = [
        { href: "https://images.aryplus.tv", cors: false },
        { href: "https://be.aryplus.tv", cors: true },
        { href: "https://vod.aryzap.com", cors: true },
      ];
      entries.forEach(({ href, cors }) => {
        if (!parent.querySelector('link[rel="preconnect"][href="' + href + '"]')) {
          const link = document.createElement("link");
          link.rel = "preconnect";
          link.href = href;
          if (cors) link.crossOrigin = "anonymous";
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

  const IMG_CDN_HOST = "images.aryplus.tv";
  const IMG_CDN_ORIGIN = "https://" + IMG_CDN_HOST + "/";
  const isAryImageUrl = (u) => typeof u === "string" && u.toLowerCase().startsWith(IMG_CDN_ORIGIN);
  const warmedThumbs = new Set();
  const preloadedImgLinks = new Set();
  var heroPreloaded = false;
  var apiPrewarmedCount = 0;
  var thumbObserver = null;

  function addImagePreload(href, priority) {
    if (!href || preloadedImgLinks.has(href) || !isAryImageUrl(href)) return;
    const parent = document.head || document.documentElement;
    if (!parent) return;
    preloadedImgLinks.add(href);
    try {
      if (!parent.querySelector('link[rel="preload"][as="image"][href="' + href + '"]')) {
        const link = document.createElement("link");
        link.rel = "preload";
        link.as = "image";
        link.href = href;
        if (priority) link.setAttribute("fetchpriority", priority);
        parent.appendChild(link);
      }
    } catch (e) {}
  }

  function warmThumbUrl(url, priority) {
    if (!S.extensionEnabled || !S.fastThumbnails || !url || warmedThumbs.has(url)) return;
    if (warmedThumbs.size > 400 || !isAryImageUrl(url)) return;
    warmedThumbs.add(url);
    try {
      const im = new Image();
      im.decoding = "async";
      if (priority) im.fetchPriority = priority;
      im.src = url;
      if (typeof im.decode === "function") im.decode().catch(() => {});
    } catch (e) {}
  }

  function normalizeAryImageUrl(raw, isDesktop) {
    if (typeof raw !== "string") return "";
    let s = raw.trim();
    if (!s) return "";
    if (isAryImageUrl(s)) {
      if (isDesktop && /\/mobile\//i.test(s)) return "";
      if (!isDesktop && /\/slider\//i.test(s)) return "";
      if (/\/slider\//i.test(s) && !s.includes("?")) s += "?format=webp";
      return s;
    }
    if (/^(?:poster|slider|logo|big|mobile)\/[^\s"'<>]+\.(?:webp|jpe?g|png)(?:\?[^\s"'<>]*)?$/i.test(s)) {
      if (isDesktop && /^mobile\//i.test(s)) return "";
      if (!isDesktop && /^slider\//i.test(s)) return "";
      let full = IMG_CDN_ORIGIN + s;
      if (/^slider\//i.test(s) && !full.includes("?")) full += "?format=webp";
      return full;
    }
    return "";
  }

  function prewarmApiImages(data) {
    if (!S.extensionEnabled || !S.fastThumbnails || dlOnVideoPage() || !data) return;
    if (apiPrewarmedCount >= 24) return;
    const isDesktop = (W.innerWidth || 1280) >= 768;
    const found = [];
    const seen = new Set();
    const walk = (node, depth) => {
      if (!node || depth > 6 || found.length >= 24) return;
      if (typeof node === "string") {
        const u = normalizeAryImageUrl(node, isDesktop);
        if (u && !seen.has(u) && !warmedThumbs.has(u)) {
          seen.add(u);
          found.push(u);
        }
        return;
      }
      if (Array.isArray(node)) {
        const cap = Math.min(node.length, 16);
        for (let i = 0; i < cap && found.length < 24; i++) walk(node[i], depth + 1);
        return;
      }
      if (typeof node === "object") {
        const keys = Object.keys(node);
        for (let i = 0; i < keys.length && found.length < 24; i++) {
          const k = keys[i];
          const v = node[k];
          if (typeof v === "string") {
            if (/(?:image|poster|cover|logo|thumb|banner|slider|big)/i.test(k) || isAryImageUrl(v)) {
              walk(v, depth + 1);
            }
          } else if (v && typeof v === "object") {
            walk(v, depth + 1);
          }
        }
      }
    };
    try {
      walk(data, 0);
      for (let i = 0; i < found.length && apiPrewarmedCount < 24; i++) {
        const u = found[i];
        const prio = apiPrewarmedCount < 8 ? "high" : "auto";
        if (apiPrewarmedCount < 4) addImagePreload(u, "high");
        else warmThumbUrl(u, prio);
        apiPrewarmedCount++;
      }
    } catch (e) {}
  }

  function preloadHeroImage() {
    if (heroPreloaded || !S.extensionEnabled || !S.fastThumbnails || dlOnVideoPage()) return;
    try {
      const isDesktop = (W.innerWidth || 1280) >= 768;
      const heroRoot = document.querySelector("#home-banner-slider .swiper-slide-active, #home-banner-slider .swiper-slide, .movie-banner");
      if (!heroRoot) return;
      let href = "";
      const mediaNeedle = isDesktop ? "min-width" : "max-width";
      const srcEl = heroRoot.querySelector('picture source[media*="' + mediaNeedle + '"][srcset]')
        || heroRoot.querySelector("picture source[srcset]");
      if (srcEl) {
        href = (srcEl.getAttribute("srcset") || "").trim().split(/\s+/)[0] || "";
      }
      if (!href) {
        const imgEl = heroRoot.querySelector("img[src]");
        if (imgEl) href = imgEl.getAttribute("src") || "";
      }
      if (!isAryImageUrl(href)) return;
      heroPreloaded = true;
      addImagePreload(href, "high");
      const logoImg = heroRoot.querySelector(".sliderLogoDiv img[src]");
      if (logoImg) {
        const logoHref = logoImg.getAttribute("src") || "";
        if (isAryImageUrl(logoHref)) addImagePreload(logoHref, "high");
      }
    } catch (e) {}
  }

  function promoteImg(img, priority) {
    if (!img || !S.extensionEnabled || !S.fastThumbnails) return;
    const src = img.getAttribute("src") || img.dataset.src || "";
    if (!src || src.toLowerCase().indexOf(IMG_CDN_HOST) === -1) return;
    if (img.loading === "lazy") img.loading = "eager";
    if (img.decoding !== "async" && priority !== "hero") img.decoding = "async";
    if (priority === "hero") {
      img.decoding = "sync";
      img.setAttribute("fetchpriority", "high");
    } else if (priority === "high") {
      img.setAttribute("fetchpriority", "high");
    } else if (!img.getAttribute("fetchpriority")) {
      img.setAttribute("fetchpriority", "low");
    }
    if (img.complete && img.naturalWidth > 0) {
      if (img.style && img.style.opacity === "0") img.style.opacity = "1";
      if (typeof img.decode === "function") img.decode().catch(() => {});
      return;
    }
    // Avoid double-downloading <picture> fallback src when <source> carries ?format=webp.
    if (img.closest && img.closest("picture")) {
      const cur = img.currentSrc || "";
      if (cur && cur !== src) warmThumbUrl(cur, priority === "hero" || priority === "high" ? "high" : "low");
      return;
    }
    if (priority === "high" || priority === "hero") {
      warmThumbUrl(src, "high");
    }
  }

  function ensureThumbObserver() {
    if (thumbObserver || typeof IntersectionObserver !== "function") return thumbObserver;
    thumbObserver = new IntersectionObserver((entries) => {
      if (!S.extensionEnabled || !S.fastThumbnails || dlOnVideoPage()) return;
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const img = entry.target;
        thumbObserver.unobserve(img);
        const r = entry.boundingClientRect;
        const nearFold = r && r.top < (W.innerHeight || 900) * 1.2 && r.left < (W.innerWidth || 1280) + 320;
        promoteImg(img, nearFold ? "high" : "low");
      });
    }, { rootMargin: "600px 450px 1200px 450px", threshold: 0 });
    return thumbObserver;
  }

  function boostThumbnails() {
    if (!S.extensionEnabled || !S.fastThumbnails || dlOnVideoPage()) return;
    try {
      preloadHeroImage();
      const vw = W.innerWidth || 1280;
      const foldLimit = (W.innerHeight || 900) * 1.25;
      const obs = ensureThumbObserver();
      document.querySelectorAll("img").forEach((img) => {
        if (img.closest && img.closest(".episodes-grid-container")) return;
        const src = img.getAttribute("src") || img.dataset.src || "";
        if (!src) return;
        if (img.decoding !== "async") img.decoding = "async";
        if (src.toLowerCase().indexOf(IMG_CDN_HOST) === -1) return;
        if (img.complete && img.naturalWidth > 0 && img.style && img.style.opacity === "0") {
          img.style.opacity = "1";
        }
        if (img.closest && (img.closest("#home-banner-slider .swiper-slide-active") || img.closest(".movie-banner"))) {
          promoteImg(img, "hero");
          return;
        }
        if (img.closest && img.closest("#home-banner-slider .swiper-slide:not(.swiper-slide-active)")) {
          return;
        }
        const hiddenSlide = img.closest && img.closest('.slick-slide[aria-hidden="true"]');
        const rect = img.getBoundingClientRect();
        const inView = !hiddenSlide && rect.width > 0 && rect.height > 0 &&
          rect.top < foldLimit && rect.bottom > -200 &&
          rect.left < vw + 320 && rect.right > -120;
        if (inView) {
          promoteImg(img, "high");
        } else if (obs && !img.dataset.aryThumbObs) {
          img.dataset.aryThumbObs = "1";
          obs.observe(img);
        }
      });
    } catch (e) {}
  }

  function forceInstantPlay(v) {
    if (!v || !dlOnVideoPage() || v.dataset.aryUserPaused === "1" || v.ended) return;
    if (autoNextTimer || autoNextDismissedPath === location.pathname) return;
    if (isFinite(v.duration) && v.duration > 5 && v.currentTime >= v.duration - 1.5) return;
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

  function getPlayerHost() {
    if (document.fullscreenElement) return document.fullscreenElement;
    const host = (
      document.querySelector(".netflix-player") ||
      document.querySelector(".rmp-container") ||
      document.querySelector(".shaka-player-container") ||
      document.querySelector(".video-player-container") ||
      document.querySelector(".player")
    );
    if (host) {
      try {
        if (W.getComputedStyle(host).position === "static") host.style.position = "relative";
      } catch (e) {}
    }
    return host;
  }

  let hudTimer = null;
  function showPlayerHud(text) {
    if (!S.extensionEnabled || !dlOnVideoPage() || !text) return;
    try {
      const host = getPlayerHost();
      if (!host) return;
      let hud = host.querySelector(".ary-player-hud");
      if (!hud) {
        hud = document.createElement("div");
        hud.className = "ary-player-hud";
        host.appendChild(hud);
      }
      hud.textContent = text;
      hud.classList.add("show");
      if (hudTimer) clearTimeout(hudTimer);
      hudTimer = setTimeout(() => {
        hudTimer = null;
        if (hud && hud.isConnected) hud.classList.remove("show");
      }, 950);
    } catch (e) {}
  }

  function normEpPath(p) {
    return String(p || "").replace(/\/+$/, "").toLowerCase();
  }

  function parseEpisodeNumber(card) {
    if (!card) return null;
    const tEl = card.querySelector(".episode-number-text-bottom") || card;
    const txt = (tEl.textContent || "").replace(/\b\d+:\d+(?::\d+)?\b/g, " ").trim();
    const m = /\b(?:ep(?:isode)?\.?\s*)(\d+)\b/i.exec(txt) || /\b(\d+)\s*ep(?:isode)?\b/i.exec(txt) || /\b(\d+)\b/.exec(txt);
    return m ? parseInt(m[1], 10) : null;
  }

  function findAdjacentEpisodeLink(dir) {
    let cards = Array.from(document.querySelectorAll(".episodes-grid-container .episode-card-new"));
    if (!cards.length) {
      cards = Array.from(document.querySelectorAll('.episodes-grid-container a[href*="/video/"]'));
    }
    if (!cards.length) return null;
    const curPath = normEpPath(location.pathname);
    let curIdx = -1;
    const items = cards.map((card) => {
      const a = card.tagName === "A" ? card : card.querySelector("a[href]");
      let path = "";
      let href = "";
      if (a && a.href) {
        href = a.href;
        try { path = normEpPath(new URL(a.href, location.origin).pathname); } catch (e) {}
      }
      const titleEl = card.querySelector ? card.querySelector(".episode-number-text-bottom") : null;
      const rawLabel = (titleEl ? titleEl.textContent : (card.textContent || "")).replace(/\b\d+:\d+(?::\d+)?\b/g, "").trim();
      return {
        card,
        a,
        href,
        path,
        num: parseEpisodeNumber(card),
        label: rawLabel.slice(0, 60),
      };
    });
    for (let i = 0; i < items.length; i++) {
      if (items[i].path === curPath || (items[i].card.classList && items[i].card.classList.contains("ary-current-ep"))) {
        curIdx = i;
        break;
      }
    }
    if (curIdx < 0) return null;
    const curNum = items[curIdx].num;
    if (curNum !== null) {
      const targetNum = curNum + dir;
      const byNum = items.find((it) => it.num === targetNum && it.a);
      if (byNum) return byNum;
    }
    let firstNum = null, lastNum = null;
    for (let i = 0; i < items.length; i++) { if (items[i].num !== null) { firstNum = items[i].num; break; } }
    for (let i = items.length - 1; i >= 0; i--) { if (items[i].num !== null) { lastNum = items[i].num; break; } }
    const descending = firstNum !== null && lastNum !== null && firstNum > lastNum;
    const nextIdx = curIdx + (descending ? -dir : dir);
    if (nextIdx >= 0 && nextIdx < items.length && items[nextIdx].a) {
      return items[nextIdx];
    }
    return null;
  }

  function openEpisodeItem(item) {
    if (!item) return false;
    const prevPath = normEpPath(location.pathname);
    const targetHref = item.href || (item.a && item.a.href) || "";
    if (item.a && item.a.isConnected) {
      try { item.a.click(); } catch (e) {}
    }
    if (targetHref) {
      setTimeout(() => {
        if (normEpPath(location.pathname) === prevPath) {
          try { location.assign(targetHref); } catch (e) {}
        }
      }, 400);
    }
    return true;
  }

  function navigateEpisode(dir) {
    const target = findAdjacentEpisodeLink(dir);
    if (!target || !target.a) {
      showPlayerHud(dir > 0 ? "No next episode" : "No previous episode");
      return false;
    }
    showPlayerHud(target.label || (dir > 0 ? "Next Episode" : "Previous Episode"));
    return openEpisodeItem(target);
  }

  var autoNextTimer = null;
  var autoNextDismissedPath = "";

  function clearAutoNext() {
    if (autoNextTimer) {
      clearInterval(autoNextTimer);
      autoNextTimer = null;
    }
    document.querySelectorAll(".ary-autonext-bar").forEach((el) => el.remove());
  }

  function scheduleAutoNext() {
    if (!S.extensionEnabled || !S.autoNextEpisode || !dlOnVideoPage()) return;
    if (autoNextDismissedPath === location.pathname) return;
    if (autoNextTimer && document.querySelector(".ary-autonext-bar")) return;
    clearAutoNext();
    const next = findAdjacentEpisodeLink(1);
    if (!next || !next.a) {
      log("Auto-next: no next episode found.");
      return;
    }
    const host = getPlayerHost();
    if (!host) return;
    const totalSec = 5;
    let remaining = totalSec;
    const bar = document.createElement("div");
    bar.className = "ary-autonext-bar";
    bar.innerHTML =
      '<div class="ary-autonext-info">' +
        '<span class="ary-autonext-label">Up next in ' + remaining + "s</span>" +
        '<span class="ary-autonext-title">' + escHtml(next.label || "Next Episode") + "</span>" +
      "</div>" +
      '<button type="button" class="ary-autonext-play">Play Now</button>' +
      '<button type="button" class="ary-autonext-cancel">Cancel</button>' +
      '<div class="ary-autonext-prog"><i></i></div>';
    ["click", "mousedown", "pointerdown"].forEach((evName) => {
      bar.addEventListener(evName, (ev) => ev.stopPropagation());
    });
    bar.querySelector(".ary-autonext-play").addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      clearAutoNext();
      openEpisodeItem(next);
    });
    bar.querySelector(".ary-autonext-cancel").addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      autoNextDismissedPath = location.pathname;
      clearAutoNext();
    });
    host.appendChild(bar);
    const labelEl = bar.querySelector(".ary-autonext-label");
    const fillEl = bar.querySelector(".ary-autonext-prog i");
    if (fillEl) {
      void fillEl.offsetWidth;
      fillEl.style.width = (((remaining - 1) / totalSec) * 100) + "%";
    }
    autoNextTimer = setInterval(() => {
      remaining--;
      if (remaining <= 0) {
        clearAutoNext();
        if (S.extensionEnabled && S.autoNextEpisode && dlOnVideoPage()) {
          const fresh = findAdjacentEpisodeLink(1);
          openEpisodeItem(fresh || next);
        }
        return;
      }
      if (labelEl) labelEl.textContent = "Up next in " + remaining + "s";
      if (fillEl) fillEl.style.width = (((remaining - 1) / totalSec) * 100) + "%";
    }, 1000);
  }

  function checkVideoAutoNext(video) {
    if (!S.extensionEnabled || !S.autoNextEpisode || !dlOnVideoPage()) return;
    const v = video || document.querySelector("video.main-video, .netflix-player video, .shaka-player-container video, .rmp-video");
    if (!v || !isMainPlayerVideo(v)) return;
    const dur = v.duration;
    const nearEnd = isFinite(dur) && dur > 10 && (dur - v.currentTime) <= 0.8;
    if (isFinite(dur) && dur > 10 && (dur - v.currentTime) > 5 && autoNextDismissedPath === location.pathname) {
      autoNextDismissedPath = "";
    }
    if ((v.ended || nearEnd) && !autoNextTimer && autoNextDismissedPath !== location.pathname) {
      scheduleAutoNext();
    }
  }

  function applyEpisodeFilter(grid, query) {
    const q = (query || "").trim().toLowerCase();
    const cols = grid.querySelectorAll(":scope > .row > .col");
    let shown = 0;
    cols.forEach((col) => {
      const txt = (col.textContent || "").toLowerCase();
      const match = !q || txt.includes(q);
      col.classList.toggle("ary-ep-hidden", !match);
      if (match) shown++;
    });
    const countEl = grid.querySelector(".ary-ep-filter-count");
    if (countEl) countEl.textContent = q ? (shown + "/" + cols.length) : String(cols.length);
    const clearBtn = grid.querySelector(".ary-ep-filter-clear");
    if (clearBtn) clearBtn.classList.toggle("show", !!q);
  }

  function ensureEpisodeFilter() {
    if (!S.extensionEnabled || !dlOnVideoPage()) return;
    try {
      const grid = document.querySelector(".episodes-grid-container");
      if (!grid) return;
      const row = grid.querySelector(":scope > .row");
      const cols = row ? row.querySelectorAll(":scope > .col") : [];
      const existing = grid.querySelector(".ary-ep-filter");
      if (cols.length <= 12) {
        if (existing) {
          existing.remove();
          grid.querySelectorAll(".ary-ep-hidden").forEach((el) => el.classList.remove("ary-ep-hidden"));
        }
        return;
      }
      if (existing) {
        const input = existing.querySelector(".ary-ep-filter-input");
        applyEpisodeFilter(grid, input ? input.value : "");
        return;
      }
      const box = document.createElement("div");
      box.className = "ary-ep-filter";
      box.innerHTML =
        '<input type="search" class="ary-ep-filter-input" placeholder="Filter episode #..." aria-label="Filter episodes" />' +
        '<span class="ary-ep-filter-count">' + cols.length + "</span>" +
        '<button type="button" class="ary-ep-filter-clear" aria-label="Clear filter">&times;</button>';
      const input = box.querySelector(".ary-ep-filter-input");
      const clearBtn = box.querySelector(".ary-ep-filter-clear");
      input.addEventListener("input", () => applyEpisodeFilter(grid, input.value));
      input.addEventListener("keydown", (ev) => {
        if (ev.key === "Escape") {
          input.value = "";
          applyEpisodeFilter(grid, "");
          input.blur();
        }
        ev.stopPropagation();
      });
      clearBtn.addEventListener("click", () => {
        input.value = "";
        applyEpisodeFilter(grid, "");
        input.focus();
      });
      grid.insertBefore(box, row);
    } catch (e) {}
  }

  function fmtTimeShort(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    const pad = (n) => (n < 10 ? "0" + n : String(n));
    return h > 0 ? h + ":" + pad(m) + ":" + pad(r) : m + ":" + pad(r);
  }

  function installPlayerUX() {
    const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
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
        if (!isFinite(v.duration) || (v.duration - v.currentTime) > 2) clearAutoNext();
      });
      v.addEventListener("seeking", () => {
        if (!isFinite(v.duration) || (v.duration - v.currentTime) > 2) clearAutoNext();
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
    document.addEventListener("ended", (e) => {
      if (!S.extensionEnabled || !S.autoNextEpisode || !dlOnVideoPage()) return;
      if (e.target && e.target.tagName === "VIDEO" && isMainPlayerVideo(e.target)) {
        scheduleAutoNext();
      }
    }, true);
    document.addEventListener("timeupdate", (e) => {
      if (!S.extensionEnabled || !S.autoNextEpisode || !dlOnVideoPage()) return;
      if (e.target && e.target.tagName === "VIDEO" && isMainPlayerVideo(e.target)) {
        checkVideoAutoNext(e.target);
      }
    }, true);
    document.addEventListener("fullscreenchange", () => {
      const bar = document.querySelector(".ary-autonext-bar");
      const host = getPlayerHost();
      if (bar && host && bar.parentElement !== host) host.appendChild(bar);
    });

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
        e.stopPropagation();
        if (e.code === "Space" && tag === "BUTTON" && typeof e.target.blur === "function") {
          e.target.blur();
        }
        if (v.paused) {
          const p = v.play();
          if (p && p.catch) p.catch(() => {});
          showPlayerHud("Play");
        } else {
          v.pause();
          showPlayerHud("Paused");
        }
      } else if (key === "m") {
        e.preventDefault();
        v.muted = !v.muted;
        showPlayerHud(v.muted ? "Muted" : "Volume " + Math.round(v.volume * 100) + "%");
      } else if (key === "f") {
        e.preventDefault();
        const box = v.closest(".netflix-player, .shaka-player-container, .rmp-container, .video-player-container") || v;
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else if (box.requestFullscreen) box.requestFullscreen().catch(() => {});
      } else if (e.key === "ArrowLeft" || key === "j") {
        e.preventDefault();
        const delta = key === "j" ? 10 : 5;
        v.currentTime = Math.max(0, v.currentTime - delta);
        showPlayerHud("-" + delta + "s");
      } else if (e.key === "ArrowRight" || key === "l") {
        e.preventDefault();
        const delta = key === "l" ? 10 : 5;
        v.currentTime = Math.min(v.duration || Infinity, v.currentTime + delta);
        showPlayerHud("+" + delta + "s");
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        if (v.muted) v.muted = false;
        v.volume = Math.min(1, Math.round((v.volume + 0.05) * 100) / 100);
        showPlayerHud("Volume " + Math.round(v.volume * 100) + "%");
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        v.volume = Math.max(0, Math.round((v.volume - 0.05) * 100) / 100);
        showPlayerHud(v.volume === 0 ? "Muted" : "Volume " + Math.round(v.volume * 100) + "%");
      } else if (e.key === "<" || (e.shiftKey && e.code === "Comma")) {
        e.preventDefault();
        const cur = v.playbackRate || 1;
        let idx = SPEEDS.findIndex((s) => s >= cur - 0.01);
        if (idx < 0) idx = SPEEDS.length - 1;
        const next = SPEEDS[Math.max(0, idx - 1)];
        v.playbackRate = next;
        showPlayerHud("Speed " + next + "x");
      } else if (e.key === ">" || (e.shiftKey && e.code === "Period")) {
        e.preventDefault();
        const cur = v.playbackRate || 1;
        let idx = SPEEDS.findIndex((s) => s >= cur - 0.01);
        if (idx < 0) idx = 3;
        const next = SPEEDS[Math.min(SPEEDS.length - 1, idx + 1)];
        v.playbackRate = next;
        showPlayerHud("Speed " + next + "x");
      } else if (!e.shiftKey && /^[0-9]$/.test(e.key) && isFinite(v.duration) && v.duration > 0) {
        e.preventDefault();
        const pct = parseInt(e.key, 10) * 10;
        v.currentTime = (pct / 100) * v.duration;
        showPlayerHud(pct + "% (" + fmtTimeShort(v.currentTime) + ")");
      } else if (e.shiftKey && key === "n") {
        e.preventDefault();
        navigateEpisode(1);
      } else if (e.shiftKey && key === "p") {
        e.preventDefault();
        navigateEpisode(-1);
      } else if (key === "t") {
        e.preventDefault();
        toggleTheaterMode();
        showPlayerHud(S.theaterMode ? "Theater Mode" : "Default View");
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
    if (S.textEpisodes && dlOnVideoPage()) stripEpisodeThumbs();
    if (S.fastThumbnails) boostThumbnails();
    addCardTooltips();
    syncSideEpisodes();
    ensureEpisodeFilter();
    ensureTheaterButton();
    ensureDownloadButton();
    log("Control Center v1.3.0 ready.");
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
