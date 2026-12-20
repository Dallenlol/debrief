# Changelog

## 0.7.0 - 2026-12-20

- **Start and stop by themselves, if you want** ([#10](https://github.com/Dallenlol/debrief/issues/10)). Two new switches in Settings > Detection, both off by default. *Start recording automatically*: for Teams, Zoom, Google Meet and Slack huddles the call popup counts down 10 seconds with a Cancel button, then records. *Stop when the call ends*: when the call's window closes, a popup counts down 10 seconds with a Keep recording button, then stops. Cancelling, or stopping mid-call, holds for the rest of that call.
- **Hide the record bar** ([#11](https://github.com/Dallenlol/debrief/issues/11)). Settings > Detection > *Show record bar while recording*. The tray menu now has Pause/Resume, Mark highlight and Stop, its icon shows a dot while recording, and its tooltip shows the elapsed time. With the bar hidden, recording problems arrive as a system notification.
- **Fix: "This app only" records the other people in new Teams calls** ([#12](https://github.com/Dallenlol/debrief/issues/12)). New Teams plays its audio from a WebView2 process that Windows leaves out of Teams' own audio capture, so the recording had only your voice. Debrief now captures that process. If an app stays completely silent for 30 seconds, the record bar says so.
- **Fix: speaker detection no longer fails on "invalid type: null, expected f32"** ([#9](https://github.com/Dallenlol/debrief/issues/9)). One voice without a usable voice print threw away the result for the whole meeting; now only that voice goes without one.
- **Fix: "Cannot change thread mode after it is set" when pressing Record** ([#8](https://github.com/Dallenlol/debrief/issues/8)). When Windows refuses to open the default audio device this way, Debrief opens the same device directly instead of showing the error.
- **Fix: Teams notifications no longer bring up the Record? popup** ([#7](https://github.com/Dallenlol/debrief/issues/7)).
- **Fix: the popup preselects the detected call's window** even when another meeting app is open, and *Pause detection* stays on after a recording instead of switching itself off.

## 0.6.1 - 2026-12-08

- **Fix: Debrief opens on Macs without Homebrew's OpenSSL** ([#4](https://github.com/Dallenlol/debrief/issues/4)). The 0.6.0 Mac app quit at launch with "Library not loaded: libssl.4.dylib": the AI library had linked the build machine's Homebrew OpenSSL, which isn't in the app. Mac builds now leave OpenSSL out (Debrief never used it), and every Mac build fails if any bundled file links a library outside the app and macOS.
- **Fix: the Record? popup shows up for Teams calls when Teams is already open** ([#2](https://github.com/Dallenlol/debrief/issues/2)). Teams' Chat, Activity, Search and other tab windows counted as calls, so they set off popups of their own, and the call window that opened later was never treated as new. Those tabs no longer count, and each meeting window is tracked on its own, so a call window gets its popup even when other Teams windows stay open.

## 0.6.0 - 2026-12-08

- **New look.** A darker, bolder interface: one heavy grotesk (Geist) with big tabular timers, black panels, white round controls and an ember gradient for anything that records; Ask Debrief gets a blue one. The wide sidebar is now a slim rail with a big record button. Each speaker keeps one colour across the transcript, talk time and speakers panel (they used to disagree).
- **Session view.** A full-screen view of the recording in progress: a dial with a sweeping second hand and an hour track, your share of the talking, time since the last highlight, live captions, and pause / highlight / stop. Open it from the timer under the record button or from the meeting page.
- **Home screen.** Today's meetings, open action items from every summary (tick them off here or on the meeting page), a weekly recap (hours in meetings, how much you talked, items done, busiest day) and a month calendar whose days fill with the time recorded; click a day to filter.
- **Command bar.** Ctrl/Cmd+K, or the search button in the rail: jump to a meeting, a line in any transcript, or an action.
- **Attendees** show as initials on every recording.
- **Fix: Debrief opens on a Mac.** The 0.5.0 Mac app quit at launch ("Debrief cannot be opened because of a problem"): its speech and AI libraries are bundled in `Contents/Resources`, but the app and the speaker-detection helper were never told to look there. macOS builds now carry that search path.
- **Fix: the window no longer freezes on a Mac** while the microphone meters run (onboarding and Settings) or while the microphone prompt waits for an answer. Level sampling and device listing ran on the window's own thread; they now run in the background.
- **Fix: the record picker and record bar stay clear of the Dock and menu bar.** They were placed against the whole screen (minus a fixed allowance for the Windows taskbar), so on a Mac the Dock covered the Record button. They now use the screen's work area on every system.
- **Fix: record bar and call popup on a Mac.** They are transparent windows, which macOS only allows with Tauri's private-API switch; it is now on, so the pill no longer sits on an opaque rectangle.
- **Website** redesigned to match, with current screenshots and a new share image. The site's leftover "H" mark is now the Debrief D.

## 0.5.0 - 2026-11-16

- **Hark is now Debrief.** New name, new mark (a level-meter bar as the spine of a D, its bowl in ember), `debrief.exe`, `.debrief` bundles (old `.hark` bundles still import). The data folder moves from `%APPDATA%\Hark` to `%APPDATA%\Debrief` on first start, custom data folders included.
- **Screen recordings show the screen.** Window capture used GDI, which returns black frames for anything the GPU draws (browsers, Zoom, Teams, Electron) - videos were black with only the cursor. It now uses Windows Graphics Capture by window handle, falls back to the main screen when a window cannot be captured, and keeps frame sizes even so odd-sized windows encode.
- **No more terminal windows.** ffmpeg and the speaker-detection sidecar start without a console window.
- **Live transcript keeps up.** Captions never run more than ~45 s behind on slow machines (the full transcript after the call covers anything skipped), refinement passes are skipped while catching up, and short clips encode only the audio they contain on a CPU. When you stop, the live lines show as the transcript straight away until the speaker-labelled version replaces them.
- **Cloud AI.** Settings > AI assistant > Cloud AI: Claude (native Messages API), OpenAI or OpenRouter with your own key, with a model picker. Summaries, titles, follow-ups, clean-up and Ask all use it; the local model answers when the cloud call fails.
- **Ask about the whole meeting.** Ask sends the entire transcript (and the summary) when it fits the model; on long calls with a smaller model, whole-meeting questions ("list every change they asked for") read the meeting part by part and answer from every part. Excerpt answers no longer say "the passage does not contain...".
- **Export the call audio as MP3** (Share > Export > Audio), with the transcript as a .txt beside it.
- **Names from the screen.** While recording video, Windows' built-in OCR reads the name labels on video tiles; names seen in two frames join the meeting's participants, feed the speaker-name suggestions, and cap how many voices speaker detection may split the call into.
- **Better on a Mac.** *This app only* audio works on macOS 14.2+ through a Core Audio process tap on the meeting app and its helper processes (opt-in, falls back to everything playing); names are read off video tiles with Apple Vision; screen video is encoded with VideoToolbox; speaker detection and ffmpeg run under `nice`. Release builds sign and notarize automatically once Apple Developer secrets are added (docs/dev/macos-signing.md), and `mac/**` branches get a tested Apple Silicon .dmg from the new Mac test build workflow.
- **Much lighter on your computer.** Screen video is encoded on the GPU's media engine (NVENC, AMF or Quick Sync, probed at startup; libx264 on 4 threads otherwise) instead of software x264 on every core. On Windows, speaker detection, ffmpeg jobs and the post-call AI work run at below-normal priority, so games, calls and the browser stay smooth while Debrief processes a meeting. AI models unload 3 minutes after the last job instead of 10.
- **Speech recognition is 10x faster on Windows.** The cmake crate strips `/O2` from MSVC Release builds under the Visual Studio generator, so every Windows build (CPU and CUDA) shipped whisper.cpp compiled without optimisation: one pass of whisper-small over 6 s of audio took 16 s on a Ryzen 9 7950X3D. `cmake/msvc-release-flags.cmake` (wired in through `CMAKE_PROJECT_INCLUDE`) puts the optimisation back: 1.6 s, or 0.5 s with the shortened window live captions use. CI cache key bumped so release builds pick it up.
- **Live captions within a second or two of speech.** A line is committed at any pause inside the audio buffer, not only when a pass happens to land on the pause, so finished lines no longer wait up to 15 s; on a GPU the current line refines every second instead of every two. The CPU build no longer reports itself as GPU (which disabled the shortened window on CPUs), and the Whisper decoder state is reused between passes instead of being allocated every time. Measured on a 60 s test meeting: worst lag 1.8 s on an RTX 3080 (was 10.5 s), 2.6 s on CPU (was over 90 s). The new ignored test `live_latency` measures this.
- **Light and dark themes**, switchable from the sidebar or Settings > Appearance; secondary text and the accent button now meet 4.5:1 contrast in both.

## 0.4.0 - 2026-09-22

- **A real app icon.** Hark ships with its own mark - two level-meter bars standing as the stems of an H, crossed in ember - instead of the default purple square, on Windows, macOS, the tray, the site and the favicon. `scripts/make-icons.py` redraws every size from one source.

- **Speakers panel.** The meeting page lists everyone Hark heard, with a name field, the voice-memory suggestion and how much each said. Naming two rows the same person **merges** them - one voice split into "Speaker 2" and "Speaker 5" becomes one person everywhere (transcript, talk time, summary, search), and the voiceprints are blended so the next meeting recognises them. "Same person as" does the same from a picker. Merging into a row still called "Speaker 3" no longer invents a person called "Speaker 3" in voice memory.

## 0.3.0 - 2026-09-15

- **Pick what to record, every time.** Record now, the hotkey, the tray and the call popup all open the same picker: choose the meeting window (or a display), and on Windows Hark captures **only that app's audio** plus your mic - music, notifications and other calls stay out. "Everything playing" is one click away.
- **Live transcript and live notes.** Open the recording from the Library while it runs: captions land as people talk (the current line refines in place), and running notes - what's being discussed, decisions and action items so far - update about a minute after new lines arrive, at most every two minutes.
- **Live captions you can read.** The live pass now transcribes whole utterances (refined every 2 s, committed on a pause), carries the previous text as context so names stay consistent, never transcribes silence (which whisper turned into invented sentences), drops "thanks for watching"-style hallucinations, and locks the language after the first detection.
- **Recordings survive device changes.** When Windows invalidates the audio device mid-call (headset unplugged, output switched, the call app releasing the device), Hark reopens the current devices and keeps going; a dead stream can no longer hang Stop or freeze the window. Recordings left in "recording" by a crash or hang are finished automatically on the next launch from the audio on disk.
- **Import a recording.** Library > Import (or drop in the empty state): any audio or video file - a phone voice memo, an old Zoom .mp4 - becomes a meeting and goes through transcription, speakers, clean-up, summary and search indexing. The file's date becomes the meeting date; video is kept when the player can show it.
- **Follow-up email.** Summary tab > Follow-up email drafts a short recap with decisions and owned action items from the notes (local model), in an editable box with Copy.
- **Export.** Copy the transcript or summary; save the transcript as .txt, .srt subtitles, or notes + transcript as .md.
- **Talk time.** A bar under the title shows who spoke how much; it follows the names you assign.
- **Fix: renamed speakers now reach Ask Hark.** Naming "Speaker 2" as Sarah rebuilds the search index, so "what did Sarah agree to?" finds her lines, and an existing summary is rewritten with the names a few seconds after you stop renaming. Previously chat and the summary kept the old labels.
- **Fix: first run.** "Open Hark" at the end of onboarding bounced back to onboarding until the app was restarted.
- **Fix: playback.** The player could not load the recording (asset scope did not match the data folder), so meetings played as 0:00.
- **Fix: CPU installer on GPU machines.** The plain (non-CUDA) build picked the GPU-sized models whenever an NVIDIA card was present and then ran them on the CPU; it now sizes for the CPU.
- **Build: portable CPU code.** whisper.cpp was compiled for the build machine's CPU (AVX-512 here), which crashes on CPUs without it; every build now targets AVX2 (2013+). CI cache key bumped.
- **Processing is several times faster.** Speaker detection now uses all cores in parallel slices (an 88-minute call: 10 min → 1.5 min) and runs while whisper transcribes instead of after it. On CPU-only machines Hark measures each speech model's real speed and picks the best one that finishes within the recording's length; the CPU tiers default to whisper-small so a long call never turns into a multi-hour wait.
- **Fix: long calls no longer come back with hundreds of "speakers".** Diarization clusters with almost no speech are folded into the nearest voice and the count is capped at eight; an 88-minute Teams call went from 288 labels to 8.
- **Fix: the AI engines stayed loaded through long jobs.** The idle unloader could drop the language model in the middle of clean-up on a long meeting, silently leaving no clean text, summary or search index.
- **Fix: the CUDA installer really uses the GPU.** The bundle script could ship a CPU `ggml.dll` next to the CUDA build; it now collects only the current build's libraries (94 tokens/s vs 9 on an RTX 3080).
- Build: the workspace test run no longer breaks when the sherpa-onnx download cache is gone.

## 0.2.0 - 2026-09-14

- **Long meetings summarise fully.** Transcripts beyond ~25 minutes are condensed part by part before the template runs, instead of dropping the middle.
- **Semantic search in Ask Hark.** A small local embedding model (BGE small, 37 MB) is fused with keyword search, so "were they hesitant about price?" finds the right passage.
- **Auto-titles.** Meetings are named from their content once processed; a title you typed is never overwritten.
- **Attendee names.** On Windows, Hark reads participant names from the Zoom / Teams / Meet window (accessibility tree) and offers them when you name a speaker. Never auto-assigned.
- **Calendar context.** Add private .ics links (Google, Outlook) or files; recordings take the event's title and attendees, the Record popup shows the event, and the library has a Today strip.
- **Re-run anything.** Per-stage re-runs (transcribe with another model, speakers, clean-up, search index, summary), a visible error with Retry when a step fails.
- **More apps.** Zoom / Teams / Webex / GoTo in a browser tab, Whereby, Jitsi, Around, Skype, RingCentral, BlueJeans, Gather, Butter, WhatsApp / Telegram / Signal calls, localized Zoom titles.
- **Spoken language** setting (auto-detect or 29 languages); clean-up, summaries and chat follow the transcript's language.
- **Screen picker** on the Record popup (any display or window; the meeting window is preselected); the popup opens on the monitor the meeting is on.
- **Webhook** (opt-in): POST each finished meeting to Zapier / n8n / Make / your script.
- **Signed auto-updates** with a one-click install banner and Settings > Check for updates.
- **Lighter first run.** Start with the essentials (~0.6 GB); the big models finish in the background and Hark catches up on clean-up and summaries by itself.
- Live captions refine in place instead of flickering; keyboard and screen-reader pass on the player, popup and dialogs.

## 0.1.0 - 2026-09-14

First public build.

- Detects Zoom, Teams, Google Meet, Webex, Discord, Slack huddles, FaceTime and GoToMeeting, plus an audio-activity fallback. Shows a Record popup; never records on its own.
- Records microphone and system audio as separate tracks, optional screen video, crash-safe writes.
- Live captions while recording; full transcript after, with speaker labels and "Me" detection.
- Speaker naming with voice memory: name someone once, get a confirmable suggestion next time.
- AI cleanup of messy transcripts (bad mics, broken English, filler), raw transcript always kept.
- Summaries from editable templates: general, sales call, client discovery, 1:1, standup, interview.
- Ask Hark: chat over one meeting or your whole library, with clickable timestamp citations.
- Folders, tags, search, highlights, clips.
- Share links on your network, `.hark` bundles and standalone HTML export, import with de-duplication, movable data folder.
- Bundled llama.cpp (Qwen3 1.7B / 4B / 8B by hardware tier) or any OpenAI-compatible endpoint.
