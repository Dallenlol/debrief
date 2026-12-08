import { CornerDownLeft, FileText, Library, Moon, Search, Settings, Sparkles, Video } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { cn } from "@/lib/cn";
import { appLabel, fmtDate, fmtDuration } from "@/lib/format";
import { cmd, type Meeting, type SearchHit } from "@/lib/ipc";
import { useTheme } from "@/lib/theme";

interface Item {
  id: string;
  icon: ReactNode;
  label: ReactNode;
  hint?: string;
  run: () => void;
}

export const isMac = typeof navigator !== "undefined" && navigator.platform.includes("Mac");

/** Ctrl/Cmd+K anywhere: jump to a meeting, a moment in a transcript, or an action. */
export function CommandBar({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const navigate = useNavigate();
  const [theme, setTheme] = useTheme();
  const [q, setQ] = useState("");
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!open) return;
    setQ("");
    setActive(0);
    void cmd.listMeetings().then(setMeetings).catch(() => setMeetings([]));
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [open]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setHits([]);
      return;
    }
    const t = setTimeout(() => void cmd.search(term, 8).then(setHits).catch(() => setHits([])), 120);
    return () => clearTimeout(t);
  }, [q]);

  const close = () => onOpenChange(false);
  const go = (path: string) => () => {
    close();
    navigate(path);
  };

  const items = useMemo<Item[]>(() => {
    const term = q.trim().toLowerCase();
    const actions: Item[] = [
      { id: "rec", icon: <span className="h-2.5 w-2.5 rounded-full bg-ember" />, label: "Record now", run: () => { close(); void cmd.openRecordPicker(); } },
      { id: "lib", icon: <Library size={15} />, label: "Library", run: go("/") },
      { id: "ask", icon: <Sparkles size={15} />, label: "Ask Debrief", run: go("/ask") },
      { id: "set", icon: <Settings size={15} />, label: "Settings", run: go("/settings") },
      { id: "theme", icon: <Moon size={15} />, label: `Switch to ${theme === "dark" ? "light" : "dark"} mode`, run: () => { setTheme(theme === "dark" ? "light" : "dark"); close(); } },
    ];
    const matchedActions = term ? actions.filter((a) => String(a.label).toLowerCase().includes(term)) : actions;
    const matchedMeetings = (term ? meetings.filter((m) => m.title.toLowerCase().includes(term) || m.participants.some((p) => p.toLowerCase().includes(term))) : meetings.slice(0, 4)).slice(0, 6);
    const meetingItems: Item[] = matchedMeetings.map((m) => ({
      id: `m-${m.id}`,
      icon: m.has_video ? <Video size={15} /> : <FileText size={15} />,
      label: m.title,
      hint: `${appLabel(m.app)} · ${fmtDate(m.started_at)}`,
      run: go(`/meeting/${m.id}`),
    }));
    const hitItems: Item[] = hits
      .filter((h) => h.segment_id)
      .map((h) => ({
        id: `h-${h.meeting_id}-${h.segment_id}`,
        icon: <span className="w-9 shrink-0 text-[11px] font-semibold tabular-nums text-ember">{fmtDuration(h.start_ms)}</span>,
        label: <span className="text-ink-2">{h.snippet.replace(/<\/?b>/g, "")}</span>,
        hint: h.meeting_title,
        run: go(`/meeting/${h.meeting_id}?t=${h.start_ms}`),
      }));
    return term ? [...meetingItems, ...hitItems, ...matchedActions] : [...matchedActions, ...meetingItems];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, meetings, hits, theme]);

  useEffect(() => setActive(0), [q]);

  if (!open) return null;

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") close();
    else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(items.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      items[active]?.run();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 p-8 backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div role="dialog" aria-modal="true" aria-label="Search and commands" className="rise flex w-full max-w-[640px] flex-col gap-2" onKeyDown={onKey}>
        {items.length > 0 && (
          <ul id="cmdbar-list" role="listbox" aria-label="Results" className="glass-dark max-h-[50vh] overflow-y-auto rounded-[24px] bg-canvas-2/90 p-2">
            {items.map((it, i) => (
              <li
                key={it.id}
                id={`cmdbar-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onClick={it.run}
                className={cn("flex cursor-pointer items-center gap-3 rounded-[16px] px-3 py-2.5 text-[14px]", i === active ? "bg-ink text-canvas [&_.hint]:text-canvas/60 [&_.text-ink-2]:text-canvas/80" : "text-ink")}
              >
                <span className="grid w-5 shrink-0 place-items-center text-current opacity-80">{it.icon}</span>
                <span className="min-w-0 flex-1 truncate">{it.label}</span>
                {it.hint && <span className="hint shrink-0 truncate text-[12px] text-ink-3">{it.hint}</span>}
                {i === active && <CornerDownLeft size={14} className="shrink-0 opacity-60" aria-hidden />}
              </li>
            ))}
          </ul>
        )}
        <div className="glass-dark flex h-14 items-center gap-3 rounded-full bg-canvas-2/90 pr-2 pl-5">
          <Search size={18} className="shrink-0 text-ink-3" aria-hidden />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search meetings, transcripts and actions"
            aria-label="Search meetings, transcripts and actions"
            role="combobox"
            aria-expanded={items.length > 0}
            aria-controls="cmdbar-list"
            aria-activedescendant={items.length ? `cmdbar-${active}` : undefined}
            className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-ink-3"
          />
          <kbd className="rounded-full bg-canvas-3 px-2.5 py-1 text-[11px] font-medium text-ink-2">esc</kbd>
        </div>
      </div>
    </div>
  );
}
