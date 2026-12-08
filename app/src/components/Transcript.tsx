import { useEffect, useMemo, useRef } from "react";
import { cn } from "@/lib/cn";
import { fmtStamp } from "@/lib/format";
import { speakerColor, speakerOrder } from "@/lib/talktime";
import type { MeetingSpeaker, Segment } from "@/lib/ipc";
import { SpeakerChip } from "./SpeakerChip";

export interface TranscriptProps {
  segments: Pick<Segment, "id" | "start_ms" | "end_ms" | "speaker" | "text" | "clean_text">[];
  currentMs: number;
  onSeek: (ms: number) => void;
  useClean?: boolean;
  autoScroll?: boolean;
  className?: string;
  speakers?: MeetingSpeaker[];
  /** Names offered in the rename box (attendees + known speakers). */
  nameOptions?: string[];
  onRenameSpeaker?: (label: string, name: string) => void | Promise<void>;
  onAcceptSuggestion?: (label: string) => void | Promise<void>;
  onDismissSuggestion?: (label: string) => void;
}

export { SPEAKER_COLORS } from "@/lib/talktime";

export function Transcript({
  segments,
  currentMs,
  onSeek,
  useClean = false,
  autoScroll = true,
  className,
  speakers = [],
  nameOptions = [],
  onRenameSpeaker,
  onAcceptSuggestion,
  onDismissSuggestion,
}: TranscriptProps) {
  const activeIdx = useMemo(() => {
    let idx = -1;
    for (let i = 0; i < segments.length; i++) {
      if (segments[i].start_ms <= currentMs) idx = i;
      else break;
    }
    if (idx >= 0 && currentMs > segments[idx].end_ms + 1500) return -1;
    return idx;
  }, [segments, currentMs]);

  const speakerIndex = useMemo(() => speakerOrder(segments), [segments]);

  const suggestions = useMemo(() => {
    const m = new Map<string, { name: string; score: number }>();
    for (const sp of speakers) {
      if (sp.suggested_name && sp.suggested_score != null && !sp.speaker_id) m.set(sp.label, { name: sp.suggested_name, score: sp.suggested_score });
    }
    return m;
  }, [speakers]);

  const activeRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (autoScroll && activeRef.current) {
      activeRef.current.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }, [activeIdx, autoScroll]);

  if (segments.length === 0) {
    return <p className={cn("text-sm text-ink-3", className)}>No transcript yet.</p>;
  }

  let lastSpeaker: string | null | undefined = undefined;
  return (
    <div className={cn("flex flex-col gap-1", className)} data-testid="transcript">
      {segments.map((s, i) => {
        const showSpeaker = s.speaker !== lastSpeaker;
        lastSpeaker = s.speaker;
        const active = i === activeIdx;
        const color = s.speaker ? speakerColor(speakerIndex, s.speaker) : "text-ink-3";
        const cleaned = useClean && !!s.clean_text && s.clean_text !== s.text;
        const text = useClean && s.clean_text ? s.clean_text : s.text;
        return (
          <div key={s.id} className={cn(showSpeaker && i > 0 && "mt-3")}>
            {showSpeaker && s.speaker && (
              onRenameSpeaker ? (
                <SpeakerChip
                  label={s.speaker}
                  colorClass={color}
                  suggestion={suggestions.get(s.speaker) ?? null}
                  onRename={(name) => onRenameSpeaker(s.speaker!, name)}
                  onAcceptSuggestion={() => onAcceptSuggestion?.(s.speaker!)}
                  onDismissSuggestion={() => onDismissSuggestion?.(s.speaker!)}
                  nameOptions={nameOptions}
                />
              ) : (
                <div className={cn("mb-0.5 text-[12px] font-semibold", color)}>{s.speaker}</div>
              )
            )}
            <button
              type="button"
              ref={active ? activeRef : null}
              onClick={() => onSeek(s.start_ms)}
              data-active={active || undefined}
              className={cn(
                "focus-ring group relative flex w-full cursor-pointer gap-3 rounded-[12px] px-3 py-1.5 text-left transition-colors",
                active ? "bg-canvas-2 before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full before:bg-ember" : "hover:bg-canvas-2",
              )}
            >
              <span className={cn("mt-[3px] w-12 shrink-0 text-[12px] font-medium tabular-nums", active ? "text-ember" : "text-ink-3")}>
                {fmtStamp(s.start_ms)}
              </span>
              <span
                className={cn("text-[14.5px] leading-6", active ? "text-ink" : "text-ink/90", cleaned && "decoration-line-2 decoration-dotted underline-offset-4 hover:underline")}
                title={cleaned ? `Original: ${s.text}` : undefined}
              >
                {text}
              </span>
            </button>
          </div>
        );
      })}
    </div>
  );
}
