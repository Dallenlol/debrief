//! Background loop: every 2 s, look for a meeting app; on a new sighting emit
//! `detection` and show the popup. Never records on its own: with auto-start on, the popup
//! counts down where the user can cancel it.

use crate::events::{self, DetectionPayload};
use crate::state::AppState;
use crate::windows;
use hark_detect::{AudioActivity, AutoStartOnce, Debouncer, Detected, PatternSet};
use std::sync::atomic::Ordering;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager};

const POLL: Duration = Duration::from_secs(2);
const AUDIO_PROBE_EVERY: Duration = Duration::from_secs(10);
const AUDIO_PROBE_LEN: Duration = Duration::from_millis(600);
const REEMIT_AFTER: Duration = Duration::from_secs(60);
/// The popup's ten-second countdown plus slack: nothing may replace it meanwhile.
const COUNTDOWN: Duration = Duration::from_secs(12);
/// Longer than `REEMIT_AFTER`: a browser call is out of sight while another tab is in front.
const CALL_GONE_AFTER: Duration = Duration::from_secs(600);

pub fn spawn(app: AppHandle) {
    std::thread::Builder::new()
        .name("hark-detector".into())
        .spawn(move || run(app))
        .expect("spawn detector");
}

fn run(app: AppHandle) {
    let patterns = PatternSet::builtin();
    let mut debouncer = Debouncer::new(REEMIT_AFTER);
    let mut activity = AudioActivity::new(-45.0, Duration::from_secs(10), Duration::from_secs(30));
    let mut auto_started = AutoStartOnce::new(CALL_GONE_AFTER);
    // Calls already open at launch do count; ones open when the setting is switched on do not.
    let mut was_auto = true;
    let mut countdown_until = Instant::now();
    let mut last_probe = Instant::now() - AUDIO_PROBE_EVERY;

    loop {
        std::thread::sleep(POLL);
        let state = app.state::<AppState>();
        let settings = state.settings.read().clone();
        let recording = state.recording.lock().is_some();
        let paused = recording || !settings.detection_enabled || state.detection_paused.load(Ordering::SeqCst);
        if settings.auto_start {
            let open = patterns.match_all(&hark_detect::list_visible_windows());
            auto_started.refresh(Instant::now(), &open);
            if paused || !was_auto {
                // Stopping a recording or resuming detection must not start these again.
                auto_started.skip(Instant::now(), &open);
            }
        }
        was_auto = settings.auto_start;
        if paused {
            debouncer.reset();
            activity.reset();
            continue;
        }
        if Instant::now() < countdown_until {
            continue;
        }
        if let Some(until) = *state.snooze_until.lock() {
            if Instant::now() < until {
                continue;
            }
            *state.snooze_until.lock() = None;
        }

        let now = Instant::now();
        let windows_now = hark_detect::list_visible_windows();
        let mut dets: Vec<Detected> =
            patterns.match_all(&windows_now).into_iter().filter(|d| !settings.never_apps.contains(&d.app)).collect();

        // Audio-activity fallback: only when no app matched, probed sparsely.
        if dets.is_empty() && settings.audio_activity_enabled && now.duration_since(last_probe) >= AUDIO_PROBE_EVERY {
            last_probe = now;
            let (mic, sys) = hark_capture::probe::sample_levels(
                settings.mic_device.as_deref(),
                settings.loopback_device.as_deref(),
                AUDIO_PROBE_LEN,
            );
            if activity.push(now, mic, sys) && !settings.never_apps.contains(&"unknown".to_string()) {
                dets.push(Detected {
                    app: "unknown".into(),
                    label: "Possible call".into(),
                    title: "Microphone and speakers are both active".into(),
                    confidence: 0.5,
                    hwnd: 0,
                    in_call: false,
                });
            }
        } else if !dets.is_empty() {
            activity.reset();
        }

        let fresh = debouncer.observe(now, &dets);
        let auto = if settings.auto_start { auto_started.next(now, &dets) } else { None };
        let auto_start = auto.is_some();
        if let Some(d) = auto.or(fresh) {
            if auto_start {
                countdown_until = now + COUNTDOWN;
            }
            log::info!("meeting detected: {} ({})", d.label, d.title);
            let _ = app.emit(
                events::DETECTION,
                DetectionPayload {
                    app: d.app.clone(),
                    label: d.label.clone(),
                    title: d.title.clone(),
                    confidence: d.confidence,
                    event: crate::calendar::current_event(&app.state::<AppState>()).map(|e| e.title),
                    hwnd: d.hwnd,
                    auto_start,
                },
            );
            windows::show_popup_near(&app, d.hwnd);
        }
    }
}
