import { Bookmark, Pause, Play, Square, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui";
import { cn } from "@/lib/cn";
import { fmtDuration } from "@/lib/format";
import { cmd, subscribe, type Caption, type RecordingState } from "@/lib/ipc";

/** Full-screen view of the recording in progress: dial, talk share, highlights, captions. */
export function LivePage() {
  const navigate = useNavigate();
  const [rec, setRec] = useState<RecordingState>({ state: "idle", meeting_id: null, elapsed_ms: 0 });
  const [title, setTitle] = useState<string | null>(null);
  const [captions, setCaptions] = useState<Caption[]>([]);
  const [marks, setMarks] = useState<number[]>([]);
  const [talk, setTalk] = useState({ you: 0, them: 0 });
  const lastId = useRef<string | null>(null);
  const lastLevel = useRef<number | null>(null);

  useEffect(() => {
    const onState = (s: RecordingState) => {
      setRec(s);
      if (s.meeting_id) lastId.current = s.meeting_id;
      // Stopped from here, the bar or the hotkey: go to the meeting that was just made.
      else if (s.state === "idle" && lastId.current) navigate(`/meeting/${lastId.current}`);
    };
    void cmd.recordingStatus().then(onState);
    const a = subscribe("recording_state", onState);
    const b = subscribe("caption", (c) => setCaptions((xs) => [...xs.filter((x) => x.is_final).slice(-3), c]));
    // shortcut: "who is talking" is guessed from mic vs meeting loudness, so crosstalk counts once; the real split comes from speaker detection after the call.
    const c = subscribe("levels", ({ mic_db, sys_db }) => {
      const now = performance.now();
      const dt = lastLevel.current === null ? 0 : Math.min(500, now - lastLevel.current);
      lastLevel.current = now;
      if (mic_db > -45 && mic_db >= sys_db) setTalk((t) => ({ ...t, you: t.you + dt }));
      else if (sys_db > -45) setTalk((t) => ({ ...t, them: t.them + dt }));
    });
    const t = setInterval(() => void cmd.recordingStatus().then(setRec), 1000);
    return () => {
      a();
      b();
      c();
      clearInterval(t);
    };
  }, [navigate]);

  useEffect(() => {
    if (rec.meeting_id) void cmd.getMeeting(rec.meeting_id).then((d) => setTitle(d.meeting.title)).catch(() => setTitle(null));
  }, [rec.meeting_id]);

  const recording = rec.state !== "idle";
  const paused = rec.state === "paused";
  const total = talk.you + talk.them;
  const youPct = total > 0 ? Math.round((talk.you / total) * 100) : 0;
  const sinceMark = rec.elapsed_ms - (marks[marks.length - 1] ?? 0);

  const mark = async () => {
    await cmd.markHighlight();
    setMarks((m) => [...m, rec.elapsed_ms]);
  };

  return (
    <div className="grad-ember flex min-h-full flex-col px-10 py-8">
      <header className="flex items-start justify-between gap-6">
        <div>
          <h1 className="font-display text-[40px] leading-none">Session</h1>
          <p className="mt-2 text-[14px] text-white/70">{recording ? (title ?? "Recording") : "Nothing is recording right now."}</p>
        </div>
        <Button variant="glass" size="icon" onClick={() => navigate(-1)} title="Close" aria-label="Close session view">
          <X size={18} />
        </Button>
      </header>

      {!recording ? (
        <div className="m-auto flex flex-col items-center gap-5 text-center">
          <Dial elapsedMs={0} youFrac={0} paused />
          <Button variant="white" size="lg" className="h-12 pl-4" onClick={() => void cmd.openRecordPicker()}>
            <span className="h-3 w-3 rounded-full bg-ember" aria-hidden /> Start recording
          </Button>
        </div>
      ) : (
        <div className="grid flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-10 py-6">
          <div className="flex justify-center">
            <Dial elapsedMs={rec.elapsed_ms} youFrac={total > 0 ? talk.you / total : 0} paused={paused} />
          </div>

          <div className="flex min-w-0 flex-col gap-8">
            <div className="grid grid-cols-3 gap-6">
              <Stat label={marks.length ? "Since highlight" : "Highlights"} value={marks.length ? fmtDuration(sinceMark) : "0"} sub={marks.length ? `${marks.length} marked` : "Mark the good bits"} />
              <Stat label="Total time" value={fmtDuration(rec.elapsed_ms)} sub={paused ? "Paused" : "Recording"} />
              <Stat label="You talked" value={`${youPct}%`} sub={total > 0 ? `${100 - youPct}% the others` : "Listening..."} />
            </div>

            <div className="rounded-lg bg-black/25 p-5" aria-live="polite">
              <div className="mb-3 flex items-center gap-2 text-[12px] font-semibold text-white/70">
                <span className={cn("h-2 w-2 rounded-full bg-white", !paused && "rec-dot")} /> Live captions
              </div>
              {captions.length === 0 ? (
                <p className="text-[15px] text-white/60">{paused ? "Paused." : "Captions appear here as people talk."}</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {captions.map((c, i) => (
                    <p key={`${c.start_ms}-${i}`} className={cn("text-[16px] leading-7", i === captions.length - 1 ? "text-white" : "text-white/55")}>
                      <span className="mr-2 text-[12px] font-semibold tabular-nums text-white/60">{fmtDuration(c.start_ms)}</span>
                      {c.text}
                    </p>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {recording && (
        <div className="glass mx-auto flex items-center gap-3 rounded-full p-2">
          <Button variant="glass" size="iconLg" onClick={() => void mark()} title="Mark highlight" aria-label="Mark highlight">
            <Bookmark size={18} />
          </Button>
          <Button variant="white" size="iconLg" className="h-14 w-14" onClick={() => void (paused ? cmd.resumeRecording() : cmd.pauseRecording())} title={paused ? "Resume" : "Pause"} aria-label={paused ? "Resume recording" : "Pause recording"}>
            {paused ? <Play size={20} fill="currentColor" className="translate-x-px" /> : <Pause size={20} fill="currentColor" />}
          </Button>
          <Button variant="glass" size="iconLg" onClick={() => void cmd.stopRecording()} title="Stop recording" aria-label="Stop recording" className="hover:bg-black/30">
            <Square size={16} fill="currentColor" />
          </Button>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[13px] text-white/65">{label}</div>
      <div className="numeral mt-2 text-[34px]">{value}</div>
      <div className="mt-1.5 truncate text-[12px] text-white/60">{sub}</div>
    </div>
  );
}

/** Clock-style dial: the hand sweeps once a minute, the outer track fills over the hour, the black arc is your share of the talking. */
function Dial({ elapsedMs, youFrac, paused }: { elapsedMs: number; youFrac: number; paused: boolean }) {
  const size = 400;
  const c = size / 2;
  const hourFrac = (elapsedMs % 3_600_000) / 3_600_000;
  // Unwrapped angle, so the hand never animates backwards across the top.
  const secDeg = (elapsedMs / 60_000) * 360;
  const arc = (r: number, frac: number) => {
    const len = 2 * Math.PI * r;
    return { strokeDasharray: `${Math.max(0, frac) * len} ${len}` };
  };
  return (
    <div className="relative" style={{ width: size, height: size }} role="img" aria-label={`Recording time ${fmtDuration(elapsedMs)}, you talked ${Math.round(youFrac * 100)} percent`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="absolute inset-0" aria-hidden>
        <defs>
          <radialGradient id="dial-core" cx="50%" cy="35%" r="70%">
            <stop offset="0%" stopColor="oklch(0.62 0.21 38)" />
            <stop offset="100%" stopColor="oklch(0.42 0.17 30)" />
          </radialGradient>
        </defs>
        {/* Hour track with minute numbers */}
        <circle cx={c} cy={c} r={192} fill="none" stroke="white" strokeOpacity={0.12} strokeWidth={3} />
        <circle cx={c} cy={c} r={192} fill="none" stroke="white" strokeOpacity={0.85} strokeWidth={3} strokeLinecap="round" transform={`rotate(-90 ${c} ${c})`} {...arc(192, hourFrac)} />
        {Array.from({ length: 12 }, (_, i) => {
          const a = ((i * 30 - 90) * Math.PI) / 180;
          return (
            <text key={i} x={c + 168 * Math.cos(a)} y={c + 168 * Math.sin(a)} fill="white" fillOpacity={0.6} fontSize={13} fontWeight={500} textAnchor="middle" dominantBaseline="central">
              {i === 0 ? 60 : i * 5}
            </text>
          );
        })}
        {/* Your share of the talking */}
        <circle cx={c} cy={c} r={146} fill="none" stroke="black" strokeOpacity={0.15} strokeWidth={16} />
        <circle cx={c} cy={c} r={146} fill="none" stroke="black" strokeWidth={16} strokeLinecap="round" transform={`rotate(-90 ${c} ${c})`} {...arc(146, youFrac)} className="transition-[stroke-dasharray] duration-500" />
        {/* White ring with second ticks */}
        <circle cx={c} cy={c} r={118} fill="white" />
        {Array.from({ length: 60 }, (_, i) => {
          const a = ((i * 6 - 90) * Math.PI) / 180;
          const major = i % 5 === 0;
          const r1 = major ? 98 : 103;
          return <line key={i} x1={c + r1 * Math.cos(a)} y1={c + r1 * Math.sin(a)} x2={c + 110 * Math.cos(a)} y2={c + 110 * Math.sin(a)} stroke="black" strokeOpacity={major ? 0.85 : 0.35} strokeWidth={major ? 2.5 : 1.5} strokeLinecap="round" />;
        })}
        <circle cx={c} cy={c} r={88} fill="url(#dial-core)" />
        {/* Second hand */}
        <g transform={`rotate(${secDeg} ${c} ${c})`} className={paused ? "" : "transition-transform duration-1000 ease-linear"}>
          <line x1={c} y1={c - 92} x2={c} y2={c - 114} stroke="oklch(0.66 0.21 40)" strokeWidth={4} strokeLinecap="round" />
        </g>
      </svg>
      <div className="absolute inset-0 grid place-items-center">
        <div className="text-center">
          <div className="numeral text-[44px] text-white">{fmtDuration(elapsedMs)}</div>
          <div className="mt-1 text-[12px] font-medium text-white/70">{paused ? "Paused" : "Recording"}</div>
        </div>
      </div>
    </div>
  );
}
