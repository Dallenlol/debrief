# Installing Debrief

## Windows

Download from the [Releases page](https://github.com/Dallenlol/debrief/releases):

- **CUDA** installer if you have an NVIDIA GPU (GTX 10-series or newer, 6 GB+ VRAM, a recent driver). Everything it needs is inside the installer; no CUDA toolkit to install. Transcription and summaries run several times faster: an 88-minute call is fully processed in about 10 minutes.
- **CPU** installer otherwise. Works on any 64-bit Windows 10/11 machine with 8 GB RAM and a CPU from 2013 or later (AVX2). Debrief picks lighter speech models so long recordings still finish in reasonable time.

Run the `.exe` (per-user install, no admin needed). Windows SmartScreen may warn because the build is not code-signed yet; choose "More info > Run anyway". If you prefer, verify the SHA-256 listed on the release.

## macOS

The easy way, in Terminal:

```bash
curl -fsSL https://raw.githubusercontent.com/Dallenlol/debrief/main/install-mac.sh | bash
```

It picks the build for your Mac (**Apple Silicon**, uses Metal, or **Intel**), checks the download against the release's SHA-256 list, installs Debrief in Applications (or `~/Applications` if you can't write there) and opens it. Run it again any time to update; Debrief also updates itself from inside the app.

By hand: download the `.dmg` from [Releases](https://github.com/Dallenlol/debrief/releases/latest) and drag Debrief to Applications. The build is not notarized yet, so macOS blocks the first launch. Open **System Settings > Privacy & Security**, scroll down and click **Open Anyway** next to the Debrief message (on macOS 14 and older, right-click the app > Open works too), or run `xattr -dr com.apple.quarantine /Applications/Debrief.app`.

Permissions Debrief asks for, and why:

- **Microphone**: your side of the call.
- **Audio recording (system audio)**: the other participants. Requires macOS 14.6 or later; on older versions Debrief records mic only.
- **Screen recording**: only if you turn on screen video (also used to read names off video tiles).

## First run

1. Check the mic and system audio meters move.
2. Debrief picks model sizes for your hardware; override if you like.
3. Download the models (one time, from Hugging Face, checksum-verified). Start with the essentials and record right away; the bigger models finish in the background and Debrief catches up on clean-up and summaries by itself.

## Recording

Every way to start - the call popup, **Record now**, the hotkey (`Ctrl/Cmd+Shift+R`), the tray - opens the same picker:

- **Screen / Window**: the meeting window is preselected when Debrief detected the call; pick any window or display. Turn "Screen on" off to record audio only.
- **Audio**: *This app only* records just the chosen window's application plus your mic; *Everything playing* records all system audio plus your mic. On macOS *This app only* needs macOS 14.2+ and is off by default: browser calls in Safari play their audio from a system process it cannot see, so use *Everything playing* there. If Debrief finds no audio for the app, it records everything instead and tells you.

While recording, open the meeting from the Library to watch captions and running notes. Stop takes a few seconds (last captions, video trailer), then the full transcript, speakers, summary and Ask Debrief arrive.

You can also **Import** an audio or video file you already have (Library > Import): it goes through the same pipeline.

## Data location

- Windows: `%APPDATA%\Debrief`
- macOS: `~/Library/Application Support/Debrief`

Move it from Settings > Data > Change folder.
