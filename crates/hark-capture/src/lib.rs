//! Audio (and screen) capture for Hark.
//!
//! * `devices` - enumerate mics / outputs (outputs double as loopback sources)
//! * `recorder` - mic + system audio to WAV, plus a live 16 kHz mono feed
//! * `video` - ffmpeg sidecar argument builders and process control
//! * `probe` - short level sampling for the audio-activity detector

pub mod devices;
pub mod dsp;
pub mod probe;
#[cfg(windows)]
pub mod process_loopback;
#[cfg(target_os = "macos")]
mod mac_app_tap;
pub mod recorder;
pub mod stream;
pub mod monitors;
pub mod video;
#[cfg(any(windows, test))]
mod webview_host;
pub mod wav;

pub use devices::{find_device, input_devices, output_devices, AudioDevice};
pub use recorder::{CaptureEvent, RecordConfig, RecordError, RecordOutput, Recorder, ARCHIVE_HZ, ASR_HZ};
pub use monitors::{list_monitors, MonitorInfo};
pub use video::{background_command, hidden_command, VideoRecorder, VideoTarget};
pub use wav::WavWriter;
