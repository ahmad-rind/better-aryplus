# ARY Plus Control Center

A lightweight, open-source Chrome & Edge (Manifest V3) extension that improves the desktop viewing experience on **aryplus.tv**—blocking ads and trackers without triggering playback lockouts, adding YouTube-style player controls, speeding up thumbnails, and letting you save non-DRM episodes as MP4.

---

## Screenshots

| Watch Page & Side Episodes | Theater Mode |
| :---: | :---: |
| ![Watch Page](img/image1.png) | ![Theater Mode](img/image2.png) |

<p align="center">
  <strong>In-Player Downloader</strong><br><br>
  <img src="img/image3.png" alt="In-Player Downloader" width="85%">
</p>

<p align="center">
  <strong>Extension Control Menu</strong><br><br>
  <img src="img/image4.png" alt="Extension Control Menu" width="340">
</p>

---

## Features

- **Ad, Tracker & Telemetry Blocking:** Blocks ad networks, tracking scripts, and "Ads Are Blocked" overlays without breaking video playback.
- **YouTube-Style Watch Page:** Side-by-side **Text-Only Episode List** (with full episode preloading, quick episode search filter, and zero thumbnail fetches), responsive **More Info** & **Related** tabs, **Theater Mode (`T`)**, and optional **Auto-Next Episode** countdown.
- **Background MP4 Downloader:** Downloads non-DRM episodes in the background via MV3 Offscreen Documents (survives refreshes and page navigation) with a bottom-left live progress widget, automatic cleanup, and clean episode filenames.
- **Keyboard Shortcuts & Player Memory:** `Space`/`K` (play/pause), `J`/`L` or `←`/`→` (seek), `↑`/`↓` (volume), `<`/`>` (speed), `0`–`9` (jump 0%–90%), `Shift+N`/`Shift+P` (next/previous episode), `M` (mute), `F` (fullscreen), `T` (theater mode) with on-screen HUD feedback, plus remembers your volume and playback speed.
- **Faster Browsing & Trailer Blocking:** Pre-warms homepage/catalog thumbnails directly from API responses before React mounts cards, promotes visible covers instantly without shimmer fade delays, blocks autoplay trailers/hero videos while keeping banner thumbnails bright, lets you hide the top banner, and updates dynamically across SPA navigation.
- **Clean Control Menu:** Categorized sub-menus, one-click presets (**Balanced** / **Ultra-Fast**), and a master **Enable / Disable** toggle in the header.

---

## What's New in v1.3.0

- **Instant Thumbnail Pre-Warming & Paint:** Pre-warms hero and first-row posters straight from ARY Plus API responses before React renders cards, promotes active `#home-banner-slider` covers & logos on the next animation frame without double-downloading `<picture>` fallbacks, skips off-screen horizontal slides, and removes shimmer/opacity fade delays so thumbnails appear immediately.
- **Episode Quick-Filter & Auto-Next:** Added a compact episode search box for long series (12+ episodes) and an optional **Auto-Next Episode** 5-second countdown overlay (with Play Now / Cancel).
- **Expanded Player Shortcuts & HUD:** Added `↑`/`↓` volume, `<`/`>` playback speed, `0`–`9` percentage jump, and `Shift+N`/`Shift+P` next/previous episode navigation with a subtle on-screen HUD badge, plus fixed Spacebar double-toggling on focused buttons.
- **Homepage UI & Layout Fixes:** Made right-edge carousel fade overlays click-through so rightmost cards are clickable, restored full hero logo brightness and hid dead card unmute buttons when trailers are blocked, added full title tooltips to truncated cards, added a **Hide Top Banner** toggle, and ensured **Continue Watching** & **Live Event** rows stay visible when hiding category rows.
- **Safer Core & Smarter Downloader:** Disabled duplicate `<style>` tags in place instead of removing React-managed nodes, preserved Google Material Icons when **Fast System Fonts** is enabled, stopped updates from resetting the sidebar preference, blocked live streams from hanging the downloader, auto-closed idle offscreen documents to save RAM, and stopped background popup polling while on the Settings tab.

---

## Installation (Chrome / Edge / Brave)

1. Download the latest `.zip` file from **[Releases](https://github.com/ahmad-rind/better-aryplus/releases/latest)**.
2. **Unzip** the folder somewhere permanent on your computer *(do not delete this folder after installing)*.
3. Open `chrome://extensions/` (or `edge://extensions/`).
4. Enable **Developer mode** (top-right toggle).
5. Click **Load unpacked** and select the unzipped folder.

---

## How to Use

1. Open **[aryplus.tv](https://aryplus.tv/)** and play any episode.
2. Click the **ARY Plus** extension icon in your browser toolbar to:
   - Toggle the extension on/off anytime using the header switch.
   - Open categories (**Ads & Trackers**, **Telemetry & Privacy**, **UI & Layout**, **Performance**, **Player & System**) to customize options.
   - Use **Rescan**, **Reset**, or **Open site** from the top bar.
3. On any video page, use the **Download** button or **Theater Mode** button in the bottom-right player bar.

---

## Bug Reports & Feature Requests

Found a broken episode, a new ad script, or want a feature added?
- Open an issue on the **[Issues](https://github.com/ahmad-rind/better-aryplus/issues)** page with a brief description (and browser version / episode URL if reporting a bug).

---

## Contributing

Contributions are welcome:
1. Fork the repository.
2. Create a feature branch (`git checkout -b feat/your-feature`).
3. Commit your changes and open a Pull Request.

---

## Disclaimer

This is an unofficial community tool and is not affiliated with ARY Digital or ARY Plus.
