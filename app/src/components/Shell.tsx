import { Library, Moon, Search, Settings as SettingsIcon, Sparkles, Square, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { useTheme } from "@/lib/theme";
import { NavLink, Outlet } from "react-router-dom";
import { cn } from "@/lib/cn";
import { fmtDuration } from "@/lib/format";
import { cmd, subscribe, type RecordingState } from "@/lib/ipc";
import { CommandBar, isMac } from "./CommandBar";
import { Toasts } from "./Toasts";
import { UpdateBanner } from "./UpdateBanner";

export function Shell() {
  const [rec, setRec] = useState<RecordingState>({ state: "idle", meeting_id: null, elapsed_ms: 0 });
  const [hotkey, setHotkey] = useState("Ctrl+Shift+R");
  const [downloads, setDownloads] = useState<Record<string, { done: number; total: number }>>({});
  const [palette, setPalette] = useState(false);

  useEffect(() => subscribe("model_progress", (p) => {
    setDownloads((d) => {
      const next = { ...d };
      if (p.status === "downloading") next[p.id] = { done: p.done, total: p.total };
      else delete next[p.id];
      return next;
    });
  }), []);

  useEffect(() => {
    void cmd.recordingStatus().then(setRec);
    void cmd.getSettings().then((s) => setHotkey(s.hotkey.replace("CmdOrCtrl", navigator.platform.includes("Mac") ? "Cmd" : "Ctrl")));
    const un = subscribe("recording_state", setRec);
    const t = setInterval(() => {
      if (rec.state !== "idle") void cmd.recordingStatus().then(setRec);
    }, 1000);
    return () => {
      un();
      clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rec.state]);

  const recording = rec.state !== "idle";

  return (
    <div className="flex h-full">
      <aside className="relative z-10 flex w-[76px] shrink-0 flex-col items-center gap-5 border-r border-line bg-canvas py-5">
        <span className="grid h-10 w-10 place-items-center rounded-[14px] grad-ember shadow-[0_10px_24px_-10px_var(--ember)]" title="Debrief">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" strokeWidth="2.6" strokeLinecap="round" aria-hidden>
            <path d="M10 7.6a5.4 4.4 0 0 1 0 8.8" stroke="white" strokeOpacity="0.75" strokeLinecap="butt" />
            <path d="M8.6 6v12" stroke="white" />
          </svg>
        </span>

        <nav aria-label="Main" className="glass-dark flex flex-col items-center gap-1.5 rounded-full p-1.5">
          <NavItem to="/" icon={<Library size={18} />} label="Library" />
          <NavItem to="/ask" icon={<Sparkles size={18} />} label="Ask Debrief" />
          <NavItem to="/settings" icon={<SettingsIcon size={18} />} label="Settings" />
        </nav>

        <div className="flex flex-col items-center gap-1">
          <button
            onClick={() => setPalette(true)}
            className="focus-ring grid h-9 w-9 place-items-center rounded-full text-ink-3 transition-colors hover:bg-canvas-3 hover:text-ink"
            title={`Search (${isMac ? "⌘K" : "Ctrl+K"})`}
            aria-label="Search meetings and commands"
          >
            <Search size={16} />
          </button>
          <ThemeToggle />
        </div>

        <div className="mt-auto flex flex-col items-center gap-2">
          {recording ? (
            <>
              <button
                onClick={() => void cmd.stopRecording()}
                className="focus-ring rec-dot grid h-14 w-14 place-items-center rounded-full grad-ember transition-transform hover:scale-105"
                title="Stop recording"
                aria-label="Stop recording"
              >
                <Square size={16} fill="white" stroke="none" />
              </button>
              <NavLink to="/live" className="focus-ring rounded-full px-1.5 text-[11px] font-semibold tabular-nums text-ember hover:underline" title="Open the session view">{rec.state === "paused" ? "Paused" : fmtDuration(rec.elapsed_ms)}</NavLink>
            </>
          ) : (
            <button
              onClick={() => void cmd.openRecordPicker()}
              className="focus-ring group grid h-14 w-14 place-items-center rounded-full grad-ember shadow-[0_14px_30px_-12px_var(--ember)] transition-transform hover:scale-105"
              title={`Record now (${hotkey})`}
              aria-label={`Record now, shortcut ${hotkey}`}
            >
              <span className="h-4 w-4 rounded-full bg-white transition-transform group-hover:scale-110" />
            </button>
          )}
        </div>
      </aside>

      <main className="relative z-10 min-w-0 flex-1 overflow-y-auto">
        <Outlet />
      </main>
      <CommandBar open={palette} onOpenChange={setPalette} />
      <Toasts />
      <UpdateBanner />
      {Object.keys(downloads).length > 0 && <DownloadPill downloads={downloads} />}
    </div>
  );
}

function NavItem({ to, icon, label }: { to: string; icon: React.ReactNode; label: string }) {
  return (
    <NavLink
      to={to}
      end={to === "/"}
      title={label}
      aria-label={label}
      className={({ isActive }) =>
        cn(
          "focus-ring grid h-11 w-11 place-items-center rounded-full transition-all duration-200",
          isActive ? "bg-ink text-canvas shadow-[0_8px_20px_-8px_rgb(var(--shade)/0.6)]" : "text-ink-3 hover:bg-canvas-3 hover:text-ink",
        )
      }
    >
      {icon}
    </NavLink>
  );
}

function DownloadPill({ downloads }: { downloads: Record<string, { done: number; total: number }> }) {
  const ids = Object.keys(downloads);
  const done = ids.reduce((n, id) => n + downloads[id].done, 0);
  const total = ids.reduce((n, id) => n + downloads[id].total, 0);
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <NavLink to="/settings" className="glass-dark fixed bottom-4 left-[92px] z-40 flex w-[220px] flex-col gap-1.5 rounded-[16px] px-3.5 py-2.5 text-[12px] hover:bg-canvas-3" title={ids.join(", ")}>
      <span className="flex items-center justify-between text-ink-2">
        <span>Downloading {ids.length === 1 ? "model" : `${ids.length} models`}</span>
        <span className="font-semibold tabular-nums text-ink">{pct}%</span>
      </span>
      <span className="h-1 w-full overflow-hidden rounded-full bg-line"><span className="block h-full bg-ember transition-[width]" style={{ width: `${pct}%` }} /></span>
    </NavLink>
  );
}

function ThemeToggle() {
  const [theme, setTheme] = useTheme();
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      onClick={() => setTheme(next)}
      className="focus-ring grid h-9 w-9 place-items-center rounded-full text-ink-3 transition-colors hover:bg-canvas-3 hover:text-ink"
      title={`Switch to ${next} mode`}
      aria-label={`Switch to ${next} mode`}
    >
      {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
    </button>
  );
}
