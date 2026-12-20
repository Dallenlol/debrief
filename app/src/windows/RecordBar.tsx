import { Bookmark, Pause, Play, Square } from "lucide-react";
import { useEffect, useState } from "react";
import { Meter } from "@/components/ui";
import { cn } from "@/lib/cn";
import { fmtDuration } from "@/lib/format";
import { cmd, subscribe, type Events, type RecordingState } from "@/lib/ipc";

/** Slim always-on-top bar shown while recording. */
export function RecordBar() {
  const [rec, setRec] = useState<RecordingState>({ state: "idle", meeting_id: null, elapsed_ms: 0 });
  const [levels, setLevels] = useState<Events["levels"]>({ mic_db: -100, sys_db: -100 });
  const [captions, setCaptions] = useState<Events["caption"][]>([]);
  const [marked, setMarked] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);

  useEffect(() => {
    void cmd.recordingStatus().then(setRec);
    const a = subscribe("recording_state", (s) => {
      setRec(s);
      if (s.state === "idle") {
        setCaptions([]);
        setWarning(null);
      }
    });
    const b = subscribe("levels", setLevels);
    // A non-final caption replaces the previous non-final one (same window), so the
    // line refines in place instead of flickering; a final caption becomes history.
    const c = subscribe("caption", (cap) =>
      setCaptions((xs) => {
        const last = xs[xs.length - 1];
        const base = last && !last.is_final ? xs.slice(0, -1) : xs;
        return [...base.slice(-1), cap];
      }),
    );
    const d = subscribe("notice", (n) => n.level !== "info" && setWarning(n.message));
    const t = setInterval(() => void cmd.recordingStatus().then(setRec), 1000);
    return () => {
      a();
      b();
      c();
      d();
      clearInterval(t);
    };
  }, []);

  // A problem with the recording takes over the caption line for a while.
  useEffect(() => {
    if (!warning) return;
    const t = setTimeout(() => setWarning(null), 12_000);
    return () => clearTimeout(t);
  }, [warning]);

  const paused = rec.state === "paused";

  const mark = async () => {
    await cmd.markHighlight();
    setMarked(true);
    setTimeout(() => setMarked(false), 900);
  };

  return (
    <div className="grad-ember flex h-full items-center gap-3 rounded-full pr-2 pl-4" data-tauri-drag-region>
      <div className="flex w-[84px] shrink-0 items-center gap-2" data-tauri-drag-region>
        <span className={cn("h-2.5 w-2.5 rounded-full", paused ? "bg-white/50" : "rec-dot bg-white")} />
        <span className="numeral text-[17px]">{fmtDuration(rec.elapsed_ms)}</span>
      </div>
      <div className="flex w-[70px] shrink-0 flex-col gap-1">
        <Meter db={levels.mic_db} onGradient />
        <Meter db={levels.sys_db} onGradient />
      </div>
      <div className="min-w-0 flex-1 text-[12px] leading-4 text-white/80" data-tauri-drag-region>
        {warning ? (
          <span role="alert" title={warning} className="line-clamp-2 font-medium text-white">{warning}</span>
        ) : captions.length === 0 ? (
          <span className="text-white/65">{paused ? "Paused" : "Listening..."}</span>
        ) : (
          captions.map((c, i) => (
            <div key={`${c.start_ms}-${i}`} aria-live={i === captions.length - 1 ? "polite" : undefined} className={cn("truncate", i === captions.length - 1 ? "text-white" : "text-white/60")}>
              {c.text}
            </div>
          ))
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <IconBtn title="Mark highlight" onClick={() => void mark()} className={marked ? "bg-white/30" : ""}>
          <Bookmark size={15} fill={marked ? "currentColor" : "none"} />
        </IconBtn>
        <IconBtn title={paused ? "Resume" : "Pause"} onClick={() => void (paused ? cmd.resumeRecording() : cmd.pauseRecording())}>
          {paused ? <Play size={15} /> : <Pause size={15} />}
        </IconBtn>
        <button
          onClick={() => void cmd.stopRecording()}
          className="focus-ring ml-1 inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3.5 text-[12px] font-semibold text-black hover:bg-white/90"
        >
          <Square size={10} fill="currentColor" className="text-ember" /> Stop
        </button>
      </div>
    </div>
  );
}

function IconBtn({ children, className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button className={cn("focus-ring glass grid h-9 w-9 place-items-center rounded-full text-white hover:bg-white/25", className)} {...props}>
      {children}
    </button>
  );
}
