import { Circle, Video, VideoOff } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui";
import { cmd, subscribe, type Events, type VideoSource, type VideoTarget } from "@/lib/ipc";

/** Seconds of warning before an opted-in auto-start or auto-stop. */
const AUTO_SECS = 10;

/** The popup window: "Call detected - Record?", or "Call ended" when auto-stop is on. */
export function Popup() {
  const [ended, setEnded] = useState<Events["call_ended"] | null>(null);
  useEffect(() => {
    const a = subscribe("call_ended", setEnded);
    const b = subscribe("detection", () => setEnded(null));
    const c = subscribe("recording_state", (s) => s.state === "idle" && setEnded(null));
    return () => {
      a();
      b();
      c();
    };
  }, []);
  // The picker stays mounted: it holds the subscription for the next detection.
  return (
    <>
      {ended && <CallEnded key={ended.meeting_id} call={ended} onClose={() => setEnded(null)} />}
      <div className={ended ? "hidden" : "h-full"}>
        <RecordPrompt />
      </div>
    </>
  );
}

/** The call's window closed: stops the recording in ten seconds unless told to keep going. */
function CallEnded({ call, onClose }: { call: Events["call_ended"]; onClose: () => void }) {
  const [left, setLeft] = useState(AUTO_SECS);
  useEffect(() => {
    const t = setInterval(() => setLeft((n) => n - 1), 1000);
    return () => clearInterval(t);
  }, []);
  const stop = (run: Promise<unknown>) => {
    onClose();
    run.catch((e) => alert(String(e)));
  };
  useEffect(() => {
    if (left === 0) stop(cmd.autoStopRecording(call.meeting_id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left]);
  const keep = () => {
    onClose();
    void cmd.dismissDetection("", "now");
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && keep();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div role="dialog" aria-label="Call ended. Stop recording?" className="flex h-full flex-col rounded-[22px] border border-line bg-canvas p-4 shadow-float" data-tauri-drag-region>
      <div className="flex items-center gap-2 text-[14px] font-semibold text-ink" data-tauri-drag-region>
        <span className="rec-dot h-2 w-2 rounded-full bg-ember" /> Call ended
      </div>
      <div className="mt-0.5 truncate text-[12px] text-ink-3" title={call.title}>{call.title}</div>
      <p className="my-auto text-[15px] font-medium text-ink tabular-nums">Stopping in {left} s</p>
      <div className="flex items-center gap-2">
        <Button variant="ember" size="md" className="flex-1" onClick={keep}>Keep recording</Button>
        <Button variant="ghost" size="md" onClick={() => stop(cmd.stopRecording())}>Stop now</Button>
      </div>
    </div>
  );
}

/** "Call detected - Record?". Records on a click, or after a countdown the user opted into. */
function RecordPrompt() {
  const [det, setDet] = useState<Events["detection"] | null>(null);
  const [video, setVideo] = useState(true);
  const [left, setLeft] = useState(30);
  const [starting, setStarting] = useState(false);
  const [sources, setSources] = useState<VideoSource[]>([]);
  const [target, setTarget] = useState<VideoTarget | null>(null);
  const manual = det?.app === "manual";
  const isWindows = navigator.userAgent.includes("Windows");
  const isMac = navigator.userAgent.includes("Mac");
  // Audio: only the chosen window's app, or everything the computer plays. On a Mac the
  // per-app tap misses browser calls in Safari (its audio plays from a system process), so
  // it is opt-in there; Debrief falls back to everything when it finds no audio for the app.
  const [appAudio, setAppAudio] = useState(isWindows);

  const keyOf = (t: VideoTarget) => (t.kind === "monitor" ? `m:${t.index}` : `w:${t.title}`);
  const selected = sources.find((s) => target && keyOf(s.target) === keyOf(target)) ?? null;
  const canAppAudio = (isWindows || isMac) && selected?.pid != null;

  useEffect(() => {
    const loadVideo = () => void cmd.getSettings().then((s) => setVideo(s.video_enabled));
    loadVideo();
    return subscribe("detection", (d) => {
      setDet(d);
      setLeft(d.auto_start ? AUTO_SECS : 30);
      // Nobody may be looking: an auto-start follows the current setting, not the last choice.
      if (d.auto_start) loadVideo();
      void cmd.listVideoSources(d.app === "unknown" || d.app === "manual" ? null : d.app, d.hwnd).then((s) => {
        setSources(s);
        // Prefer the meeting window, else the first window (so per-app audio works), else a display.
        // An auto-start never guesses a window: a wrong one would record the wrong app's audio.
        const guess = d.auto_start ? undefined : s.find((x) => x.target.kind === "window");
        setTarget((s.find((x) => x.is_meeting) ?? guess ?? s[0])?.target ?? null);
      });
    });
  }, []);

  // Clearing `det` ends the countdown: a dismissed prompt must never record.
  const dismiss = (mode: "now" | "never") => {
    if (!det || starting) return;
    setDet(null);
    void cmd.dismissDetection(det.app, mode);
  };

  // Countdown to hiding, or to recording with auto-start (a manual picker waits for you).
  useEffect(() => {
    if (!det || manual || starting) return;
    const t = setInterval(() => setLeft((n) => n - 1), 1000);
    return () => clearInterval(t);
  }, [det, manual, starting]);
  useEffect(() => {
    if (!det || manual || starting || left > 0) return;
    if (det.auto_start) void record(true);
    else dismiss("now");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left, det, manual, starting]);

  // Escape = "Not now"; Enter = Record.
  useEffect(() => {
    if (!det) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss("now");
      else if (e.key === "Enter" && !(e.target instanceof HTMLSelectElement)) void record();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [det, video, target, appAudio, starting]);

  const record = async (auto = false) => {
    if (!det || starting) return;
    setStarting(true);
    const app = det.app === "unknown" || det.app === "manual" ? undefined : det.app;
    // The picked window always drives the audio; video only when screen capture is on.
    const audio_pid = canAppAudio && appAudio && selected?.pid != null ? selected.pid : undefined;
    try {
      const opts = { app, video, target: video && target ? target : undefined, audio_pid, call_hwnd: det.hwnd || undefined };
      await (auto ? cmd.autoStartRecording(opts) : cmd.startRecording(opts));
      setDet(null);
    } catch (e) {
      // Leave the prompt up for another try, by hand.
      setDet({ ...det, auto_start: false });
      setLeft(30);
      alert(String(e));
    } finally {
      setStarting(false);
    }
  };

  if (!det) return <div className="h-full" />;

  return (
    <div role="dialog" aria-label={`${det.label} detected. Record?`} className="flex h-full flex-col rounded-[22px] border border-line bg-canvas p-4 shadow-float" data-tauri-drag-region>
      <div className="flex items-start justify-between gap-3" data-tauri-drag-region>
        <div className="min-w-0" data-tauri-drag-region>
          <div className="flex items-center gap-2 text-[14px] font-semibold text-ink">
            <span className="rec-dot h-2 w-2 rounded-full bg-ember" />
            {manual ? det.label : `${det.label} detected`}
          </div>
          {det.event && <div className="mt-0.5 truncate text-[12px] font-medium text-ink-2" title="From your calendar">{det.event}</div>}
          {det.auto_start ? (
            <div className="mt-0.5 text-[12px] font-medium text-ink tabular-nums">{starting ? "Starting…" : `Recording starts in ${Math.max(0, left)} s`}</div>
          ) : (
            <div className="mt-0.5 truncate text-[12px] text-ink-3" title={det.title}>{det.title}</div>
          )}
        </div>
        <button
          aria-pressed={video}
          aria-label="Record screen video"
          onClick={() => setVideo((v) => !v)}
          className={`focus-ring inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-medium ${video ? "bg-ink text-canvas" : "bg-canvas-3 text-ink-2"}`}
          title="Toggle screen video"
        >
          {video ? <Video size={12} /> : <VideoOff size={12} />} {video ? "Screen on" : "Audio only"}
        </button>
      </div>
      {sources.length > 0 && (
        <label className="mt-2 flex items-center gap-2 text-[11px] text-ink-3">
          <span className="shrink-0">{video ? "Screen" : "Window"}</span>
          <select
            aria-label="Screen to record"
            value={target ? keyOf(target) : ""}
            onChange={(e) => setTarget(sources.find((s) => keyOf(s.target) === e.target.value)?.target ?? null)}
            className="focus-ring h-7 min-w-0 flex-1 truncate rounded-full border border-line-2 bg-canvas-2 px-2.5 text-[11px] text-ink"
          >
            {sources.map((s) => (
              <option key={keyOf(s.target)} value={keyOf(s.target)}>{s.target.kind === "monitor" ? "Display: " : "Window: "}{s.label}</option>
            ))}
          </select>
        </label>
      )}
      <div className="mt-1.5 flex items-center gap-3 text-[11px] text-ink-3" role="radiogroup" aria-label="Which audio to capture">
        <span className="shrink-0">Audio</span>
        <label className={`inline-flex items-center gap-1 ${canAppAudio ? "" : "opacity-50"}`} title={canAppAudio ? (isMac ? "Only what this app plays (macOS 14.2+). For a call in Safari use Everything playing." : "Only what this app plays - no music or notifications from other apps") : isWindows || isMac ? "Pick a window to capture just that app" : "Per-app audio needs Windows or macOS; all system audio is recorded"}>
          <input type="radio" name="audio" checked={canAppAudio && appAudio} disabled={!canAppAudio} onChange={() => setAppAudio(true)} /> This app only
        </label>
        <label className="inline-flex items-center gap-1">
          <input type="radio" name="audio" checked={!canAppAudio || !appAudio} onChange={() => setAppAudio(false)} /> Everything playing
        </label>
        <span className="ml-auto">+ your mic</span>
      </div>
      <div className="mt-auto flex items-center gap-2">
        <Button variant="ember" size="md" className="flex-1" disabled={starting} onClick={() => void record()}>
          <Circle size={12} fill="currentColor" /> {det.auto_start ? "Record now" : "Record"}
        </Button>
        <Button variant={det.auto_start ? "outline" : "ghost"} size="md" disabled={starting} onClick={() => dismiss("now")}>
          {manual || det.auto_start ? "Cancel" : <>Not now <span className="ml-1 text-[11px] tabular-nums text-ink-3">{left}</span></>}
        </Button>
        {!manual && (
          <Button variant="ghost" size="md" disabled={starting} onClick={() => dismiss("never")} title="Stop asking for this app">
            Never
          </Button>
        )}
      </div>
    </div>
  );
}
