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

## What's New in v1.1.0

- **Ad-Blocker Lockout Fix:** Hides the "Ads Are Blocked" modal and prevents GPT/IMA script-error signals from stalling video playback.
- **Persistent Background Downloader:** Moved HLS-to-MP4 downloading to an MV3 Offscreen Document so downloads continue across page refreshes and navigation.
- **Bottom-Left Progress Widget:** Added a floating bottom-left progress pill on `aryplus.tv` showing live download percentage, size, speed, and cancel control.
- **Clean Download Filenames:** Fixed `blob:` downloads to save with the actual episode title and quality (e.g., `Show - Episode 38 · 480p.mp4`) instead of a UUID.
- **Text-Only Episode List & Full Preload:** Replaced heavy episode thumbnail boxes with compact text tiles, blocked episode thumbnail network fetches, and preloaded all episode pages at once.
- **Responsive More Info & Related Tabs:** Fixed side-panel **Related** 2-column grid hover containment and **More Info** full-width description and wrapping **Top Cast** chips.
- **Trailer Blocker with Thumbnail Preservation:** Blocks autoplay trailers across all pages while preserving `.movie-banner-image` thumbnails when React tries to hide them.
- **Dynamic SPA Navigation:** Syncs extension classes, episode lists, player buttons, and section tags automatically during client-side route changes without requiring a refresh.
- **Release Workflow Fix:** Updated GitHub Actions release packaging to create distinct versioned releases (`v1.1.0`) and include `offscreen.html` and `offscreen.js`.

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
