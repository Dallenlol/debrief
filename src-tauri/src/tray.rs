use crate::events::RecordingStatePayload;
use crate::recorder;
use crate::state::AppState;
use crate::windows;
use std::sync::atomic::Ordering;
use tauri::image::Image;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager};

pub const TRAY_ID: &str = "hark-tray";

pub fn build(app: &AppHandle) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "Open Debrief", true, None::<&str>)?;
    let toggle = MenuItem::with_id(app, "toggle", "Start recording", true, None::<&str>)?;
    let pause = MenuItem::with_id(app, "pause", "Pause", false, None::<&str>)?;
    let highlight = MenuItem::with_id(app, "highlight", "Mark highlight", false, None::<&str>)?;
    let detect = MenuItem::with_id(app, "detect", "Pause detection", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &toggle, &pause, &highlight, &detect, &PredefinedMenuItem::separator(app)?, &quit])?;

    TrayIconBuilder::with_id(TRAY_ID)
        .icon(app.default_window_icon().cloned().expect("app icon"))
        .tooltip("Debrief")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(move |app, ev| match ev.id().as_ref() {
            "open" => windows::focus_main(app),
            "toggle" => toggle_recording(app),
            "pause" => off_main(app, |app| {
                if recorder::status_payload(&app.state::<AppState>()).state == "paused" {
                    recorder::resume(app);
                } else {
                    recorder::pause(app);
                }
            }),
            "highlight" => off_main(app, |app| {
                recorder::mark_highlight(app);
            }),
            "detect" => {
                let state = app.state::<AppState>();
                let paused = !state.detection_paused.load(Ordering::SeqCst);
                state.detection_paused.store(paused, Ordering::SeqCst);
                let _ = detect.set_text(if paused { "Resume detection" } else { "Pause detection" });
            }
            "quit" => {
                if app.state::<AppState>().recording.lock().is_some() {
                    let _ = recorder::stop(app);
                }
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, ev| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = ev {
                windows::focus_main(tray.app_handle());
            }
        })
        .build(app)?;
    app.manage(TrayItems { toggle, pause, highlight });
    Ok(())
}

/// Off the main thread: device setup/teardown must never block the event loop.
fn off_main(app: &AppHandle, f: impl FnOnce(&AppHandle) + Send + 'static) {
    let app = app.clone();
    std::thread::spawn(move || f(&app));
}

pub fn toggle_recording(app: &AppHandle) {
    off_main(app, |app| {
        let is_recording = app.state::<AppState>().recording.lock().is_some();
        if is_recording {
            if let Err(e) = recorder::stop(app) {
                recorder::notice(app, "error", e);
            }
        } else {
            // Never start blind: the picker chooses the window and its audio first.
            recorder::open_picker(app);
        }
        refresh(app);
    });
}

/// Bring the tray menu, icon and tooltip in line with the recording state.
pub fn refresh(app: &AppHandle) {
    let status = recorder::status_payload(&app.state::<AppState>());
    let (active, paused) = (status.state != "idle", status.state == "paused");
    if let Some(items) = app.try_state::<TrayItems>() {
        let _ = items.toggle.set_text(if active { "Stop recording" } else { "Start recording" });
        let _ = items.pause.set_text(if paused { "Resume" } else { "Pause" });
        let _ = items.pause.set_enabled(active);
        let _ = items.highlight.set_enabled(active);
    }
    let Some(tray) = app.tray_by_id(TRAY_ID) else { return };
    let _ = tray.set_tooltip(Some(tooltip(&status)));
    if let Some(icon) = app.default_window_icon() {
        let mut rgba = icon.rgba().to_vec();
        if active {
            add_dot(&mut rgba, icon.width() as usize, if paused { [150, 150, 150, 255] } else { [235, 50, 35, 255] });
        }
        let _ = tray.set_icon(Some(Image::new_owned(rgba, icon.width(), icon.height())));
    }
}

/// Keep the elapsed time in the tooltip current while `meeting_id` records.
pub fn show_elapsed(app: AppHandle, meeting_id: String) {
    std::thread::spawn(move || {
        let state = app.state::<AppState>();
        loop {
            std::thread::sleep(std::time::Duration::from_secs(1));
            // Checked first and written after, so the last write always shows the final state.
            let on = recorder::is_recording(&state, &meeting_id);
            if let Some(tray) = app.tray_by_id(TRAY_ID) {
                let _ = tray.set_tooltip(Some(tooltip(&recorder::status_payload(&state))));
            }
            if !on {
                break;
            }
        }
    });
}

fn tooltip(s: &RecordingStatePayload) -> String {
    let secs = s.elapsed_ms / 1000;
    let time = if secs >= 3600 { format!("{}:{:02}:{:02}", secs / 3600, secs / 60 % 60, secs % 60) } else { format!("{}:{:02}", secs / 60, secs % 60) };
    match s.state {
        "idle" => "Debrief".into(),
        "paused" => format!("Debrief - paused at {time}"),
        _ => format!("Debrief - recording {time}"),
    }
}

/// Paint a status dot over the bottom-right corner of a square RGBA icon.
fn add_dot(rgba: &mut [u8], width: usize, color: [u8; 4]) {
    let r = width as f32 * 0.24;
    let c = width as f32 - r;
    for (i, px) in rgba.chunks_exact_mut(4).enumerate() {
        let (dx, dy) = ((i % width) as f32 + 0.5 - c, (i / width) as f32 + 0.5 - c);
        if dx * dx + dy * dy <= r * r {
            px.copy_from_slice(&color);
        }
    }
}

/// Menu items we need to update later.
pub struct TrayItems {
    toggle: MenuItem<tauri::Wry>,
    pause: MenuItem<tauri::Wry>,
    highlight: MenuItem<tauri::Wry>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tooltip_shows_state_and_time() {
        let s = |state, elapsed_ms| RecordingStatePayload { state, meeting_id: None, elapsed_ms };
        assert_eq!(tooltip(&s("idle", 0)), "Debrief");
        assert_eq!(tooltip(&s("recording", 65_900)), "Debrief - recording 1:05");
        assert_eq!(tooltip(&s("paused", 3_723_000)), "Debrief - paused at 1:02:03");
    }

    #[test]
    fn dot_lands_in_the_bottom_right_corner_only() {
        let mut px = vec![0u8; 32 * 32 * 4];
        add_dot(&mut px, 32, [1, 2, 3, 255]);
        let at = |x: usize, y: usize| px[(y * 32 + x) * 4 + 3];
        assert_eq!(at(24, 24), 255);
        assert_eq!((at(0, 0), at(31, 0), at(0, 31)), (0, 0, 0));
    }
}
