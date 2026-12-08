import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { parseActions, setActionDone, useActionOverrides, type ActionItem } from "@/lib/actions";
import { cn } from "@/lib/cn";
import { fmtHours } from "@/lib/format";
import { cmd, type Meeting } from "@/lib/ipc";
import { talkTime } from "@/lib/talktime";
import { SectionTitle } from "./ui";

const DAY_MS = 86_400_000;

interface WeekData {
  actions: (ActionItem & { title: string })[];
  youMs: number;
  talkMs: number;
  /** Recorded ms per day, oldest first, today last. */
  perDay: number[];
  hasName: boolean;
}

/** Everything the home screen says about the last seven days, from summaries and transcripts. */
export function useWeek(meetings: Meeting[] | null): WeekData {
  const overrides = useActionOverrides();
  const [raw, setRaw] = useState<{ id: string; title: string; markdown: string; youMs: number; talkMs: number }[]>([]);
  const [hasName, setHasName] = useState(true);
  const recent = useMemo(() => (meetings ?? []).filter((m) => Date.now() - new Date(m.started_at).getTime() < 7 * DAY_MS), [meetings]);

  useEffect(() => {
    let live = true;
    const ready = recent.filter((m) => m.status === "ready");
    // fable: one summary + one detail fetch per meeting this week; fine at a few dozen calls, add a backend "week stats" command beyond that.
    void (async () => {
      const name = (await cmd.getSettings().catch(() => null))?.user_name?.trim().toLowerCase() ?? "";
      const rows = await Promise.all(
        ready.map(async (m) => {
          const [summary, detail] = await Promise.all([cmd.getSummary(m.id).catch(() => null), cmd.getMeeting(m.id).catch(() => null)]);
          const shares = detail ? talkTime(detail.segments) : [];
          return {
            id: m.id,
            title: m.title,
            markdown: summary?.markdown ?? "",
            youMs: name ? (shares.find((s) => s.name.toLowerCase() === name)?.ms ?? 0) : 0,
            talkMs: shares.reduce((n, s) => n + s.ms, 0),
          };
        }),
      );
      if (live) {
        setHasName(!!name);
        setRaw(rows);
      }
    })();
    return () => {
      live = false;
    };
  }, [recent]);

  return useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const perDay = Array.from({ length: 7 }, (_, i) => {
      const from = start.getTime() - (6 - i) * DAY_MS;
      return recent.filter((m) => {
        const t = new Date(m.started_at).getTime();
        return t >= from && t < from + DAY_MS;
      }).reduce((n, m) => n + m.duration_ms, 0);
    });
    return {
      actions: raw.flatMap((r) => parseActions(r.markdown, r.id, overrides).map((a) => ({ ...a, title: r.title }))),
      youMs: raw.reduce((n, r) => n + r.youMs, 0),
      talkMs: raw.reduce((n, r) => n + r.talkMs, 0),
      perDay,
      hasName,
    };
  }, [raw, overrides, recent, hasName]);
}

export function ActionItemsPanel({ actions }: { actions: WeekData["actions"] }) {
  const open = actions.filter((a) => !a.done);
  const done = actions.length - open.length;
  // Open first; just-ticked items stay visible (struck through) so a misclick is easy to undo.
  const shown = [...open, ...actions.filter((a) => a.done)].slice(0, 6);
  return (
    <div className="flex flex-col rounded-xl bg-canvas-2 p-5">
      <SectionTitle hint={actions.length ? `${done} of ${actions.length} done` : undefined}>Action items</SectionTitle>
      {actions.length === 0 ? (
        <p className="text-[13px] text-ink-3">Nothing to do from this week's meetings. Summaries add their to-dos here.</p>
      ) : (
        <ul className="flex flex-col gap-0.5">
          {shown.map((a) => (
            <li key={a.key} className="flex items-start gap-3 rounded-[12px] py-1.5">
              <button
                type="button"
                role="checkbox"
                aria-checked={a.done}
                aria-label={`Mark "${a.text}" ${a.done ? "not done" : "done"}`}
                onClick={() => setActionDone(a.key, !a.done)}
                className={cn("focus-ring mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border transition-colors", a.done ? "border-ember bg-ember text-on-ember" : "border-line-2 hover:border-ember")}
              >
                {a.done && <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12l5 5 9-10" /></svg>}
              </button>
              <div className="min-w-0 flex-1">
                <div className={cn("text-[14px] leading-5", a.done ? "text-ink-3 line-through decoration-line-2" : "text-ink")}>{a.text}</div>
                <Link to={`/meeting/${a.meetingId}?tab=summary`} className="focus-ring rounded text-[12px] text-ink-3 hover:text-ink">{a.title}</Link>
              </div>
            </li>
          ))}
          {actions.length > shown.length && <li className="pt-1 text-[12px] text-ink-3">+{actions.length - shown.length} more in this week's summaries</li>}
        </ul>
      )}
    </div>
  );
}

export function WeekRecap({ week }: { week: WeekData }) {
  const total = week.perDay.reduce((a, b) => a + b, 0);
  const max = Math.max(...week.perDay, 1);
  const labels = week.perDay.map((_, i) => new Date(Date.now() - (6 - i) * DAY_MS));
  const busiest = total > 0 ? labels[week.perDay.indexOf(Math.max(...week.perDay))].toLocaleDateString(undefined, { weekday: "short" }) : "—";
  const done = week.actions.filter((a) => a.done).length;
  const youPct = week.talkMs > 0 && week.youMs > 0 ? `${Math.round((week.youMs / week.talkMs) * 100)}%` : "—";
  return (
    <div className="flex flex-col rounded-xl bg-canvas-2 p-5">
      <SectionTitle>This week</SectionTitle>
      <div className="flex items-end gap-2" role="img" aria-label={`Recorded per day this week: ${week.perDay.map((ms, i) => `${labels[i].toLocaleDateString(undefined, { weekday: "short" })} ${fmtHours(ms)}`).join(", ")}`}>
        {week.perDay.map((ms, i) => (
          <div key={i} className="flex flex-1 flex-col items-center gap-1.5">
            <div className="flex h-20 w-full items-end justify-center">
              <div className={cn("w-3 rounded-full", i === 6 ? "bg-gradient-to-t from-ember-2 to-amber" : ms ? "bg-ink/80" : "bg-line")} style={{ height: `${ms ? Math.max(10, (ms / max) * 100) : 6}%` }} />
            </div>
            <span className={cn("text-[10px] font-medium", i === 6 ? "text-ember" : "text-ink-3")} aria-hidden>{labels[i].toLocaleDateString(undefined, { weekday: "narrow" })}</span>
          </div>
        ))}
      </div>
      <div className="mt-5 grid grid-cols-4 gap-3">
        <Figure label="In meetings" value={fmtHours(total)} />
        <Figure label="You talked" value={youPct} hint={!week.hasName ? "Set your name in Settings" : undefined} />
        <Figure label="Items done" value={week.actions.length ? `${done}/${week.actions.length}` : "—"} />
        <Figure label="Busiest" value={busiest} />
      </div>
    </div>
  );
}

function Figure({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0" title={hint}>
      <div className="truncate text-[12px] text-ink-3">{label}</div>
      <div className="numeral mt-1.5 text-[22px]">{value}</div>
    </div>
  );
}
