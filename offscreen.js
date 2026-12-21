(function () {
  "use strict";
  const MSG = "ary-control-v4";

  let activeCtrl = null;
  let busy = false;
  let lastPushAt = 0;

  const state = {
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

  function pushState(force) {
    const now = Date.now();
    if (!force && now - lastPushAt < 200) return;
    lastPushAt = now;
    try {
      chrome.runtime.sendMessage({ source: MSG, type: "dl-bg-update", state: Object.assign({}, state) });
    } catch (e) {}
  }

  function setStatus(msg, isErr, force = true) {
    state.status = msg;
    state.statusErr = !!isErr;
    pushState(force);
  }

  function setProgress(frac, label, force = false) {
    state.progress = frac;
    if (label) {
      state.status = label;
      state.statusErr = false;
    }
    pushState(force);
  }

  function resolveUrl(u, base) {
    try { return new URL(u, base).href; } catch (e) { return u; }
  }

  function sanitizeFilename(name) {
    return (name || "aryplus-video")
      .replace(/[\\/:*?"<>|]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 140) || "aryplus-video";
  }

  async function fetchText(url, ctrl) {
    const r = await fetch(url, { credentials: "omit", signal: ctrl ? ctrl.signal : undefined });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.text();
  }

  async function fetchBuf(url, ctrl, retries = 2) {
    let lastErr;
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (ctrl && ctrl.signal && ctrl.signal.aborted) throw new Error("Cancelled.");
      try {
        const r = await fetch(url, { credentials: "omit", signal: ctrl ? ctrl.signal : undefined });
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

  function parseVariants(text, baseUrl) {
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
      out.push({
        height: h,
        bandwidth: bw ? +bw[1] : 0,
        url: resolveUrl(uri, baseUrl),
      });
    }
    return out.sort((a, b) => b.height - a.height || b.bandwidth - a.bandwidth);
  }

  function parseMedia(text, baseUrl) {
    if (/#EXT-X-KEY:[^\n]*METHOD=(?!NONE)/i.test(text)) {
      throw new Error("Encrypted stream — cannot download.");
    }
    if (!/#EXT-X-ENDLIST\b/i.test(text)) {
      throw new Error("Live stream — cannot download.");
    }
    let initUrl = "";
    const map = /#EXT-X-MAP:URI="([^"]+)"/i.exec(text);
    if (map) initUrl = resolveUrl(map[1], baseUrl);
    const segments = [];
    text.split(/\r?\n/).forEach((raw) => {
      const line = raw.trim();
      if (line && !line.startsWith("#")) segments.push(resolveUrl(line, baseUrl));
    });
    return { initUrl, segments };
  }

  async function runDownload({ url, label, title, bandwidth }) {
    if (busy) return;
    busy = true;
    const ctrl = new AbortController();
    activeCtrl = ctrl;

    state.busy = true;
    state.title = title || "aryplus-video";
    state.label = label || "";
    state.bytes = 0;
    state.total = 0;
    state.rate = 0;
    state.progress = 0;
    setStatus("Starting…", false, true);

    const fname = sanitizeFilename(state.title + (state.label ? " - " + state.label : "")) + ".mp4";
    const parts = [];

    try {
      let text = await fetchText(url, ctrl);
      const nested = parseVariants(text, url);
      let mediaUrl = url;
      if (nested.length) {
        mediaUrl = nested[0].url;
        text = await fetchText(mediaUrl, ctrl);
      }
      const media = parseMedia(text, mediaUrl);
      if (!media.segments.length) throw new Error("No media segments discovered.");

      let transmuxer = null;
      const pending = [];
      if (media.initUrl) {
        parts.push(await fetchBuf(media.initUrl, ctrl));
      } else {
        if (typeof muxjs === "undefined" || !muxjs.mp4 || !muxjs.mp4.Transmuxer) {
          throw new Error("Mux.js converter not available.");
        }
        transmuxer = new muxjs.mp4.Transmuxer({ keepOriginalTimestamps: true });
        transmuxer.on("data", (seg) => {
          if (seg.initSegment) pending.push(seg.initSegment);
          if (seg.data) pending.push(seg.data);
        });
      }

      const flushPending = () => {
        while (pending.length) parts.push(pending.shift());
      };

      const total = media.segments.length;
      const startedAt = Date.now();
      let bytesDone = 0;
      let fetchedBytes = 0;
      let fetchedCount = 0;
      const speedSamples = [];
      let ewmaRate = 0;
      let lastByteAt = startedAt;
      let duration = 0;
      text.split(/\r?\n/).forEach((l) => {
        const m = /^#EXTINF:([\d.]+)/.exec(l.trim());
        if (m) duration += +m[1];
      });
      let totalBytes = bandwidth && duration ? Math.round((bandwidth / 8) * duration) : 0;
      state.total = totalBytes;

      const updateDynamicRate = () => {
        const now = Date.now();
        const cutoff = now - 1800;
        while (speedSamples.length && speedSamples[0].t < cutoff) speedSamples.shift();
        let sum = 0;
        for (let k = 0; k < speedSamples.length; k++) sum += speedSamples[k].b;
        const winMs = Math.max(350, Math.min(1800, now - startedAt));
        const inst = sum / (winMs / 1000);
        if (now - lastByteAt > 1500 && sum === 0) {
          ewmaRate *= 0.4;
          if (ewmaRate < 1024) ewmaRate = 0;
        } else {
          ewmaRate = ewmaRate > 0 ? ewmaRate * 0.55 + inst * 0.45 : inst;
        }
        state.rate = Math.round(ewmaRate);
      };

      const speedTimer = setInterval(() => {
        updateDynamicRate();
        pushState(false);
      }, 250);

      const buf = new Map();
      let nextFetch = 0;
      let nextWrite = 0;
      let failed = null;

      const worker = async () => {
        while (nextFetch < total && !ctrl.signal.aborted && !failed) {
          const i = nextFetch++;
          try {
            const chunk = await fetchBuf(media.segments[i], ctrl);
            buf.set(i, chunk);
            const now = Date.now();
            fetchedBytes += chunk.byteLength;
            fetchedCount++;
            lastByteAt = now;
            speedSamples.push({ t: now, b: chunk.byteLength });
            state.bytes = fetchedBytes;
            if (fetchedCount >= 3) totalBytes = Math.round((fetchedBytes / fetchedCount) * total);
            state.total = totalBytes;
            updateDynamicRate();
            setProgress(
              totalBytes ? Math.min(0.99, fetchedBytes / totalBytes) : fetchedCount / total,
              "Downloading " + (state.label || "")
            );
          } catch (e) {
            failed = e;
          }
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
            if (transmuxer) {
              transmuxer.push(chunk);
              transmuxer.flush();
              flushPending();
            } else {
              parts.push(chunk);
            }
            bytesDone += chunk.byteLength;
            nextWrite++;
            state.bytes = Math.max(fetchedBytes, bytesDone);
            setProgress(
              totalBytes ? Math.min(1, state.bytes / totalBytes) : nextWrite / total,
              "Downloading " + (state.label || "")
            );
          } else {
            await new Promise((r) => setTimeout(r, 25));
          }
        }
        await Promise.all(workers);
      } finally {
        clearInterval(speedTimer);
      }

      const blob = new Blob(parts, { type: "video/mp4" });
      const blobUrl = URL.createObjectURL(blob);
      chrome.runtime.sendMessage({ source: MSG, type: "dl-bg-save", blobUrl, filename: fname });
      state.progress = 1;
      state.bytes = state.total || state.bytes;
      state.rate = 0;
      setStatus("Saved", false, true);
    } catch (e) {
      const cancelled = ctrl.signal.aborted || (e && (e.message === "Cancelled." || e.name === "AbortError"));
      try { ctrl.abort(); } catch (err) {}
      state.rate = 0;
      if (cancelled) state.progress = -1;
      setStatus(cancelled ? "Cancelled" : "Failed: " + (e && e.message ? e.message : e), !cancelled, true);
    } finally {
      busy = false;
      activeCtrl = null;
      state.busy = false;
      state.rate = 0;
      pushState(true);
    }
  }

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || msg.source !== MSG) return;
    if (msg.type === "dl-offscreen-start") {
      if (busy) {
        sendResponse({ error: "A download is already in progress." });
        return;
      }
      runDownload(msg);
      sendResponse({ started: true, label: msg.label || "" });
      return;
    }
    if (msg.type === "dl-offscreen-cancel") {
      if (activeCtrl) {
        try { activeCtrl.abort(); } catch (e) {}
      }
      sendResponse({ ok: true });
      return;
    }
    if (msg.type === "dl-offscreen-revoke" && msg.blobUrl) {
      try { URL.revokeObjectURL(msg.blobUrl); } catch (e) {}
      sendResponse({ ok: true });
    }
  });
})();
