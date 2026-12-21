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
- **YouTube-Style Watch Page:** Side-by-side **Text-Only Episode List** (with full episode preloading and zero thumbnail fetches), responsive **More Info** & **Related** tabs, and **Theater Mode (`T`)**.
- **Background MP4 Downloader:** Downloads non-DRM episodes in the background via MV3 Offscreen Documents (survives refreshes and page navigation) with a bottom-left live progress widget and clean episode filenames.
- **Keyboard Shortcuts & Player Memory:** `Space`/`K` (play/pause), `J`/`L` or `←`/`→` (seek), `M` (mute), `F` (fullscreen), `T` (theater mode), plus remembers your volume and playback speed.
- **Faster Browsing & Trailer Blocking:** Blocks autoplay trailers/hero videos while keeping banner thumbnails visible, speeds up thumbnails, removes empty clutter/cookie prompts, and updates dynamically across SPA navigation.
- **Clean Control Menu:** Categorized sub-menus, one-click presets (**Balanced** / **Ultra-Fast**), and a master **Enable / Disable** toggle in the header.

---

## What's New in v1.2.1

- **In-Progress Episode Card Fix:** In Text-Only Episode List mode, episodes you have already started now display a clean inline progress bar and timestamp instead of a broken play icon overlapping the title.
- **Updated Ad Slot & Ad Video Blocking:** Added matching for ARY Plus's dynamic React GPT slots (`#player-display-*`), `3rd party ad content` iframes, and `Advertisement` video elements so ads stay hidden and are never auto-resumed.
- **Expanded Ad Script Stubbing:** Added `sodar2.js`, `2mdn.net` instream client, and Google Funding Choices scripts to the safe script-load stub list to prevent silent ad-script errors.
- **Smarter Homepage Thumbnail Loading:** Limited eager loading, `fetchpriority="high"`, and image pre-warming to near-viewport thumbnails so all homepage sections don't compete for bandwidth at once.
- **More Reliable Style Deduplication:** Switched inline `<style>` deduplication from a partial prefix/suffix key to a full-text FNV-1a hash to avoid false collisions.
- **Release Workflow Fix:** Handled Windows CRLF line endings when extracting release notes from `README.md` in GitHub Actions.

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
