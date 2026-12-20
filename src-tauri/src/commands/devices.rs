use hark_capture::AudioDevice;
use super::CmdResult;
use crate::state::AppState;
use serde::Serialize;
use tauri::State;

#[derive(Serialize)]
pub struct AudioDevices {
    pub inputs: Vec<AudioDevice>,
    pub outputs: Vec<AudioDevice>,
}

// Async + spawn_blocking: Tauri runs plain `fn` commands on the main thread, and every
// CoreAudio call round-trips to coreaudiod (or waits on the mic permission prompt),
// which froze the macOS window while the onboarding/Settings meters polled.
#[tauri::command]
pub async fn list_audio_devices() -> CmdResult<AudioDevices> {
    tauri::async_runtime::spawn_blocking(|| AudioDevices { inputs: hark_capture::input_devices(), outputs: hark_capture::output_devices() })
        .await
        .map_err(|e| e.to_string())
}

/// Sample current mic / system levels for ~400 ms (onboarding and Settings meters).
#[tauri::command]
pub async fn sample_levels(mic: Option<String>, loopback: Option<String>) -> CmdResult<(f32, f32)> {
    tauri::async_runtime::spawn_blocking(move || {
        hark_capture::probe::sample_levels(mic.as_deref(), loopback.as_deref(), std::time::Duration::from_millis(400))
    })
    .await
    .map_err(|e| e.to_string())
}

#[derive(Serialize)]
pub struct VideoSource {
    pub target: hark_capture::VideoTarget,
    pub label: String,
    /// True for the window of the meeting app that was just detected.
    pub is_meeting: bool,
    /// Owning process (windows only); lets the recorder capture just that app's audio.
    pub pid: Option<u32>,
}

/// Displays first, then visible windows (the detected meeting window, if any, first).
/// `meeting_hwnd` is that window; without it the first window of `meeting_app` is used.
#[tauri::command]
pub fn list_video_sources(state: State<AppState>, meeting_app: Option<String>, meeting_hwnd: Option<isize>) -> Vec<VideoSource> {
    let mut out: Vec<VideoSource> = hark_capture::list_monitors(state.ffmpeg.as_deref())
        .into_iter()
        .map(|m| VideoSource {
            label: if m.width > 0 { format!("{} ({}x{}){}", m.name, m.width, m.height, if m.primary { ", primary" } else { "" }) } else { m.name.clone() },
            target: hark_capture::VideoTarget::Monitor { index: m.index },
            is_meeting: false,
            pid: None,
        })
        .collect();
    let mut windows = hark_detect::list_visible_windows();
    let meeting = meeting_hwnd.filter(|h| *h != 0).or_else(|| {
        let app = meeting_app?;
        hark_detect::PatternSet::builtin().match_all(&windows).into_iter().find(|d| d.app == app).map(|d| d.hwnd)
    });
    // First, so the same-title filter below never drops it.
    windows.sort_by_key(|w| Some(w.hwnd) != meeting);
    let mut seen: Vec<String> = Vec::new();
    let wins = windows
        .into_iter()
        .filter(|w| !w.title.trim().is_empty() && w.process != "debrief.exe" && w.process != "debrief" && w.process != "hark.exe" && w.process != "hark")
        .filter(|w| {
            if seen.iter().any(|t| t == &w.title) {
                false
            } else {
                seen.push(w.title.clone());
                true
            }
        })
        .take(40)
        .map(|w| VideoSource {
            is_meeting: Some(w.hwnd) == meeting,
            label: w.title.chars().take(70).collect(),
            pid: (w.pid != 0).then_some(w.pid),
            target: hark_capture::VideoTarget::Window { title: w.title, hwnd: w.hwnd as u64 },
        });
    out.extend(wins);
    out
}
