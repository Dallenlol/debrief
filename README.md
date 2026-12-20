<img src="assets/logo.svg" alt="Debrief logo" width="72" height="72" align="left" />

# Debrief: free, open-source AI meeting recorder, transcriber and notetaker

**Record Zoom, Microsoft Teams and Google Meet calls on your own computer. Get live captions, a speaker-labelled transcript, AI meeting notes and answers to your questions, all offline. A private, local-first AI notetaker and alternative to Otter.ai, Fathom and Fireflies.**

[![MIT License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Windows and macOS](https://img.shields.io/badge/platform-Windows%20%7C%20macOS-lightgrey)
![Built with Rust and Tauri](https://img.shields.io/badge/built%20with-Rust%20%2B%20Tauri-orange)
[![Latest release](https://img.shields.io/github/v/release/Dallenlol/debrief?label=release)](https://github.com/Dallenlol/debrief/releases/latest)
[![GitHub stars](https://img.shields.io/github/stars/Dallenlol/debrief?style=social)](https://github.com/Dallenlol/debrief/stargazers)

**[Website](https://dallenlol.github.io/debrief/) · [Download for Windows and macOS](https://github.com/Dallenlol/debrief/releases/latest) · [Compare with Fathom, Otter and Fireflies](https://dallenlol.github.io/debrief/compare/) · [FAQ](https://dallenlol.github.io/debrief/faq/)**

**Install on a Mac:** `curl -fsSL https://raw.githubusercontent.com/Dallenlol/debrief/main/install-mac.sh | bash` · **Windows:** [download the installer](https://github.com/Dallenlol/debrief/releases/latest) · [more options](#install)

Debrief is a desktop app for Windows and macOS. It notices when you're in a call and offers a **Record** button. It never records on its own unless you turn on auto-start, and no bot joins your meeting. It captures your mic plus the meeting app's audio (and the screen if you want), transcribes with [Whisper](https://github.com/ggerganov/whisper.cpp), works out who said what, and writes the summary with a local language model ([llama.cpp](https://github.com/ggerganov/llama.cpp)) or your own Claude, OpenAI or OpenRouter key. No account, no subscription, and nothing uploaded unless you add a cloud AI key.

![Debrief AI meeting recorder: meeting page with speaker-labelled transcript, talk time per speaker, summary and Ask Debrief chat](docs/img/meeting.png)

## Why Debrief

| | Debrief | Otter.ai | Fathom | Fireflies.ai |
|---|---|---|---|---|
| Price | Free, MIT licensed | Freemium, paid tiers | Freemium, paid tiers | Freemium, paid tiers |
| Where recordings live | Your computer | Their cloud | Their cloud | Their cloud |
| Works offline | Yes | No | No | No |
| Open source | Yes | No | No | No |
| Bring your own AI | Local model, or Claude/OpenAI/OpenRouter key | No | No | No |

<sub>Competitor details summarised from their public websites; check them for current plans, and corrections are welcome in an issue. Otter.ai, Fathom and Fireflies.ai are trademarks of their respective owners. Debrief is an independent project, not affiliated with or endorsed by them.</sub>

## Features

**Recording**
- **Call detection** for Zoom, Teams, Google Meet, Webex, Discord, Slack huddles, FaceTime, GoToMeeting, Whereby, Jitsi, Around, Skype, RingCentral and WhatsApp/Telegram/Signal calls, native or in a browser tab, plus an audio-activity fallback for anything else. It only ever shows a small **Record?** popup.
- **Records only the meeting.** Pick the meeting window or a display, and Debrief can capture only that app's audio plus your mic, so music and notifications stay out (Windows, and macOS 14.2+ as an option; for a call in Safari on a Mac use "Everything playing").
- **Optional screen recording**, encoded on the graphics hardware: NVIDIA NVENC, AMD AMF or Intel Quick Sync on Windows, Apple VideoToolbox on a Mac.
- **Hard to lose a recording.** Audio is written to disk as it's captured. If a headset disconnects, Debrief switches devices and keeps going; if the app crashes, the recording is finished the next time it starts.

**Transcription**
- **Live captions** while the call runs, finalised within about two seconds of each sentence, plus running notes (topics, decisions, action items) that update every minute or two.
- **Accurate transcript after the call** with Whisper (up to large-v3-turbo on a GPU), in 29 languages (or auto-detect).
- **Speaker diarization** (who spoke when) that remembers voices. Name someone once and Debrief suggests them next time. Names can also come from your calendar, from the name labels on video tiles (Windows OCR, Apple Vision on a Mac) and, on Windows, from the meeting window's participant list.
- **Imports** existing audio and video files: phone voice memos, old Zoom recordings.

**While the call runs**
- **Session view:** a full-screen recording dial with your share of the talking, time since your last highlight and live captions. A floating record bar shows the timer, audio levels and captions over any app.

![Debrief live session view: recording timer dial, talk share, highlights and live captions](docs/img/session.jpg)

**AI meeting notes and search**
- **Summaries** from editable templates: general, sales call, client discovery, 1:1, standup, interview. Meetings title themselves.
- **Ask Debrief:** ask about one meeting or your whole library and get answers with clickable timestamps (hybrid keyword + semantic search).
- **Transcript clean-up** for bad mics and filler words. The raw transcript is always kept.
- **Follow-up email drafts** with decisions and owned action items.

**Sharing and export**
- Export transcripts as **.txt, .srt subtitles or Markdown**, and audio as **MP3**.
- Share with links on your local network, `.debrief` bundles, or a standalone web page.
- An opt-in **webhook** sends finished meetings to Zapier, n8n, Make or your own script.
- Folders, tags, highlights, clips and talk-time stats.

**Your week at a glance**
- **Home screen** with today's meetings from your calendar, **open action items** from every summary (tick them off) and a weekly recap: hours in meetings, how much you talked, busiest day.
- **Month calendar** where each day fills with the time recorded; click a day to see its meetings.
- **Command bar** (Ctrl/Cmd+K) to jump to any meeting, any line of any transcript, or any action.

![Debrief library: open action items, today's meetings, weekly recap, month calendar and recordings with attendees](docs/img/library.png)

![Ask Debrief: questions across every meeting, answered with clickable timestamps](docs/img/ask.png)

## Lightweight by design

Debrief is a native Rust app built with [Tauri](https://tauri.app), not Electron.

- **Idle** it's a tray icon and a 2-second window check. AI models load only when needed and are unloaded 3 minutes after the last job.
- **While you record** the screen is encoded on the graphics hardware's media engine (Windows and Mac), and live captions reuse one warm Whisper decoder instead of setting it up every few seconds.
- **After the call** speaker detection and video jobs run at lower CPU priority (and on Windows transcription and AI too), so games, calls and your browser stay smooth while it works. On Apple Silicon the AI runs on the GPU through Metal.
- **Sized for your hardware.** It picks model sizes for your machine, and on CPU-only computers it measures each speech model's real speed and uses the best one that finishes within the recording's own length.

## Install

**macOS** (Apple Silicon or Intel), one line in Terminal:

```bash
curl -fsSL https://raw.githubusercontent.com/Dallenlol/debrief/main/install-mac.sh | bash
```

It downloads the latest release for your Mac, checks it against the release's SHA-256 list, puts Debrief in Applications and opens it. Debrief is not notarized yet, so a `.dmg` downloaded in a browser is blocked by macOS; the script clears that for you. ([Read the script](install-mac.sh).)

**Windows:** download an installer from [Releases](https://github.com/Dallenlol/debrief/releases/latest), the CUDA build if you have an NVIDIA graphics card (several times faster), the CPU build otherwise. SmartScreen warns because the installer is not code-signed yet: choose **More info > Run anyway**.

More detail in [docs/install.md](docs/install.md) and [Models and hardware](docs/models.md).

## Privacy

- **Local by default.** Recordings, transcripts, summaries and chat history stay in one folder on your computer, and all AI runs on it unless you turn on Cloud AI with your own key (then transcript text, not audio, goes to that provider). The other network connections are model downloads from Hugging Face and GitHub (checked against known checksums), the update check, calendar links you add and a webhook you set up.
- **Manual by design.** Detection only shows a popup. Recording, naming speakers and sharing need a click. Auto-start and auto-stop are off until you turn them on, and always count down with a Cancel button first.

See [docs/privacy.md](docs/privacy.md).

## FAQ

**Is Debrief really free?** Yes. MIT licensed, no tiers, no upsell.

**Does it work without internet?** Yes, completely, once the models are downloaded.

**Does it work with Zoom, Teams and Google Meet?** Yes, and with any other app, because it records the app's audio rather than joining as a bot.

**Does it work on a Mac?** Yes, on Apple Silicon and Intel Macs. On Apple Silicon the AI runs on the GPU through Metal.

**Can it record in-person meetings?** Yes. Start a recording manually; speaker identification works from the mic alone.

**Is it an Otter.ai alternative?** Yes: live transcription, AI summaries and search, without sending audio to anyone's server.

**Does it slow my computer down?** Barely while idle. Processing after a call runs at low priority, and a GPU build does most of the work on the graphics card.

More in [docs/faq.md](docs/faq.md).

## Building from source

Requirements: [Rust](https://rustup.rs) (stable), [Node 22+](https://nodejs.org) with [pnpm](https://pnpm.io), CMake, a C++ toolchain (MSVC Build Tools on Windows, Xcode CLT on macOS), and libclang (LLVM) for the whisper.cpp bindings.

```bash
pnpm install
node scripts/prepare-bundle.mjs --profile dev   # downloads ffmpeg, builds the diarization sidecar, collects runtime libs
pnpm tauri dev
```

Installers: `node scripts/prepare-bundle.mjs && pnpm tauri build` for the CPU build. For the Windows CUDA build run both steps with `--features cuda` (CUDA 13 toolkit installed, `CUDA_PATH` set; the cuBLAS runtime is bundled), ideally in its own target directory (`CARGO_TARGET_DIR=target-cuda`). On macOS use `--features metal`. The CPU build targets AVX2 (see `.cargo/config.toml`), never the build machine's own CPU.

Tests:

```bash
cargo test --workspace
pnpm test
```

With a Whisper model downloaded, `HARK_TEST_MODEL=<path to ggml-*.bin> cargo test -p hark-asr --release -- --ignored --nocapture` also checks transcription and how far live captions trail real-time speech.

## Data location

- Windows: `%APPDATA%\Debrief`
- macOS: `~/Library/Application Support/Debrief`

Inside: `hark.db` (SQLite), `models/`, and `recordings/<meeting-id>/` with `mic.wav`, `sys.wav`, `mix.wav` and `screen.mp4`. Logs: `%LOCALAPPDATA%\app.hark.desktop\logs\Debrief.log` on Windows.

## Docs

[Install](docs/install.md) · [Models and hardware](docs/models.md) · [Privacy](docs/privacy.md) · [FAQ](docs/faq.md) · [Architecture](docs/dev/architecture.md) · [Changelog](CHANGELOG.md)

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Issues and pull requests are welcome; please keep the "manual by design" and "local only" principles. If Debrief saves you a subscription, a star helps other people find it.

## License

MIT
