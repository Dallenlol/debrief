import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { fmtHours } from "@/lib/format";
import type { Meeting } from "@/lib/ipc";

/** Local calendar day, e.g. "2026-12-07". */
export const dayKey = (d: Date | string) => {
  const x = typeof d === "string" ? new Date(d) : d;
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};

/** A day's ring is full at this much recording. */
const FULL_MS = 3 * 3_600_000;

/** Month grid where each day's ring fills with the time recorded that day. Click a day to filter. */
export function MonthCalendar({ meetings, day, onDay }: { meetings: Meeting[]; day: string | null; onDay: (d: string | null) => void }) {
  const [month, setMonth] = useState(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1);
  });
  const perDay = useMemo(() => {
    const m = new Map<string, number>();
    for (const x of meetings) m.set(dayKey(x.started_at), (m.get(dayKey(x.started_at)) ?? 0) + x.duration_ms);
    return m;
  }, [meetings]);

  const first = month.getDay();
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const today = dayKey(new Date());
  const weekdays = Array.from({ length: 7 }, (_, i) => new Date(2026, 1, i + 1).toLocaleDateString(undefined, { weekday: "narrow" })); // Feb 1 2026 is a Sunday
  const shift = (n: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));

  return (
    <div className="px-1">
      <div className="mb-2 flex items-center justify-between px-2">
        <button onClick={() => shift(-1)} className="focus-ring grid h-7 w-7 place-items-center rounded-full text-ink-3 hover:bg-canvas-2 hover:text-ink" aria-label="Previous month"><ChevronLeft size={15} /></button>
        <span className="text-[13px] font-semibold">{month.toLocaleDateString(undefined, { month: "long", year: month.getFullYear() === new Date().getFullYear() ? undefined : "numeric" })}</span>
        <button onClick={() => shift(1)} className="focus-ring grid h-7 w-7 place-items-center rounded-full text-ink-3 hover:bg-canvas-2 hover:text-ink" aria-label="Next month"><ChevronRight size={15} /></button>
      </div>
      <div className="grid grid-cols-7 justify-items-center gap-y-1 text-[10px] font-medium text-ink-3" aria-hidden>
        {weekdays.map((w, i) => <span key={i}>{w}</span>)}
      </div>
      <div className="mt-1 grid grid-cols-7 justify-items-center gap-y-1">
        {Array.from({ length: first }, (_, i) => <span key={`pad${i}`} />)}
        {Array.from({ length: days }, (_, i) => {
          const date = new Date(month.getFullYear(), month.getMonth(), i + 1);
          const key = dayKey(date);
          const ms = perDay.get(key) ?? 0;
          const frac = Math.min(1, ms / FULL_MS);
          const selected = key === day;
          const isToday = key === today;
          const r = 12;
          const len = 2 * Math.PI * r;
          return (
            <button
              key={key}
              onClick={() => onDay(selected ? null : key)}
              disabled={ms === 0 && !selected}
              aria-pressed={selected}
              aria-label={`${date.toLocaleDateString(undefined, { month: "long", day: "numeric" })}${ms ? `, ${fmtHours(ms)} recorded` : ", nothing recorded"}`}
              title={ms ? `${fmtHours(ms)} recorded` : undefined}
              className={cn(
                "focus-ring relative grid h-7 w-7 place-items-center rounded-full text-[11px] tabular-nums transition-colors",
                selected ? "bg-ember font-semibold text-on-ember" : isToday ? "bg-ink font-semibold text-canvas" : ms ? "font-medium text-ink hover:bg-canvas-2" : "text-ink-3/70",
              )}
            >
              <svg className="absolute inset-0 -rotate-90" viewBox="0 0 28 28" aria-hidden>
                <circle cx="14" cy="14" r={r} fill="none" className="stroke-line" strokeWidth="1.5" />
                {frac > 0 && <circle cx="14" cy="14" r={r} fill="none" strokeWidth="2" strokeLinecap="round" className={selected || isToday ? "stroke-ember-2" : "stroke-ember"} strokeDasharray={`${Math.max(frac * len, 3)} ${len}`} />}
              </svg>
              <span className="relative">{i + 1}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
