import { open } from "@tauri-apps/plugin-dialog";
import { CalendarDays, CircleCheck, Circle, FileAudio, Play, Search, Video, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Avatars } from "@/components/Avatars";
import { EmptyState } from "@/components/EmptyState";
import { dayKey, MonthCalendar } from "@/components/MonthCalendar";
import { ActionItemsPanel, useWeek, WeekRecap } from "@/components/WeekPanels";
import { FolderTree, type Selection } from "@/components/FolderTree";
import { Badge, Button, Input, SectionTitle } from "@/components/ui";
import { appLabel, fmtDate, fmtDuration, fmtHours, fmtTime } from "@/lib/format";
import { cmd, subscribe, type CalEvent, type Folder, type Meeting, type SearchHit, type Tag } from "@/lib/ipc";

const STATUS_TONE = { recording: "ember", processing: "amber", ready: "moss", failed: "ember" } as const;
const IMPORT_EXTENSIONS = ["mp3", "m4a", "aac", "wav", "flac", "ogg", "opus", "wma", "aiff", "amr", "mp4", "mov", "mkv", "webm", "avi", "m4v"];

export function Library() {
  const [meetings, setMeetings] = useState<Meeting[] | null>(null);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [selection, setSelection] = useState<Selection>({ kind: "all" });
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [upcoming, setUpcoming] = useState<CalEvent[]>([]);
  const [importing, setImporting] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const navigate = useNavigate();

  // Pick audio/video files and turn each into a meeting; the pipeline runs in the background.
  const importFiles = async () => {
    const picked = await open({ multiple: true, title: "Import a recording", filters: [{ name: "Audio and video", extensions: IMPORT_EXTENSIONS }] });
    const paths = (Array.isArray(picked) ? picked : picked ? [picked] : []) as string[];
    if (paths.length === 0) return;
    setImporting(true);
    const failed: string[] = [];
    let last: string | null = null;
    for (const p of paths) {
      try {
        last = (await cmd.importRecording(p)).id;
      } catch (e) {
        failed.push(`${p.split(/[\\/]/).pop()}: ${String(e)}`);
      }
    }
    setImporting(false);
    reload();
    if (failed.length > 0) alert(`Could not import:\n${failed.join("\n")}`);
    if (paths.length === 1 && last) navigate(`/meeting/${last}`);
  };

  useEffect(() => {
    const load = () => void cmd.listUpcoming(12).then(setUpcoming).catch(() => setUpcoming([]));
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, []);

  const reload = useCallback(() => {
    const filter =
      selection.kind === "all" ? { folder: null, tag_id: null }
      : selection.kind === "unfiled" ? { folder: [null], tag_id: null }
      : selection.kind === "folder" ? { folder: [selection.id], tag_id: null }
      : { folder: null, tag_id: selection.id };
    void cmd.listMeetingsFiltered(filter as { folder: null | (string | null)[]; tag_id: string | null }).then(setMeetings);
    void cmd.listFolders().then(setFolders);
    void cmd.listTags().then(setTags);
  }, [selection]);

  useEffect(() => {
    reload();
    const a = subscribe("recording_state", reload);
    const b = subscribe("processing", reload);
    return () => {
      a();
      b();
    };
  }, [reload]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setHits(null);
      return;
    }
    const t = setTimeout(() => void cmd.search(q).then(setHits), 120);
    return () => clearTimeout(t);
  }, [query]);

  const heading =
    day ? new Date(`${day}T12:00`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })
    : selection.kind === "all" ? "Library"
    : selection.kind === "unfiled" ? "Unfiled"
    : selection.kind === "folder" ? (folders.find((f) => f.id === selection.id)?.name ?? "Folder")
    : `#${tags.find((t) => t.id === selection.id)?.name ?? "tag"}`;

  const showHero = !hits && !day && selection.kind === "all";
  const week = useWeek(selection.kind === "all" ? meetings : null);
  const openActions = week.actions.filter((a) => !a.done).length;
  const shown = day ? meetings?.filter((m) => dayKey(m.started_at) === day) : meetings;
  const next = upcoming[0];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning." : hour < 18 ? "Good afternoon." : "Good evening.";

  return (
    <div className="grid h-full grid-cols-[228px_minmax(0,1fr)]">
      <aside className="flex flex-col gap-6 overflow-y-auto border-r border-line px-3 py-6">
        <MonthCalendar meetings={meetings ?? []} day={day} onDay={setDay} />
        <FolderTree
          folders={folders}
          tags={tags}
          selection={selection}
          onSelect={setSelection}
          onChange={reload}
          onDropMeeting={(id, folderId) => void cmd.moveMeeting(id, folderId).then(reload)}
        />
      </aside>

      <div className="mx-auto w-full max-w-5xl px-8 py-7">
        <header className="mb-6 flex items-center justify-between gap-6">
          <div className="min-w-0">
            <h1 className="font-display truncate text-[30px] leading-none">{heading}</h1>
            <p className="mt-2 text-[13px] text-ink-3">
              {shown ? `${shown.length} recording${shown.length === 1 ? "" : "s"}, all on this computer` : "Loading..."}
            </p>
            {day && (
              <button onClick={() => setDay(null)} className="focus-ring mt-2 inline-flex items-center gap-1 rounded-full bg-canvas-2 px-2.5 py-1 text-[12px] text-ink-2 hover:text-ink">
                <X size={12} /> Show all days
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <div className="relative w-72">
              <Search size={15} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-3" />
              <Input placeholder="Search transcripts and titles" value={query} onChange={(e) => setQuery(e.target.value)} className="h-10 pl-9" aria-label="Search transcripts and titles" />
            </div>
            <Button variant="outline" onClick={() => void importFiles()} disabled={importing} title="Transcribe an audio or video file you already have" className="h-10">
              <FileAudio size={15} /> {importing ? "Importing..." : "Import"}
            </Button>
          </div>
        </header>

        {showHero && (
          <section className="rise mb-8 grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-4">
            <div className="grad-ember relative flex min-h-[248px] flex-col overflow-hidden rounded-xl p-7">
              <div className="text-[13px] font-medium text-white/70">{new Date().toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}</div>
              <h2 className="font-display mt-3 max-w-[30ch] text-[30px] leading-[1.12]">
                <span className="text-white/60">{greeting} </span>
                {openActions > 0 || upcoming.length > 0 ? (
                  <>
                    <span className="text-white/60">You have </span>
                    {openActions > 0 && <span className="inline-flex items-baseline gap-1.5"><CircleCheck size={22} className="translate-y-0.5 opacity-80" aria-hidden />{openActions} open action item{openActions === 1 ? "" : "s"}</span>}
                    {openActions > 0 && upcoming.length > 0 && <span className="text-white/60"> and </span>}
                    {upcoming.length > 0 && <span className="inline-flex items-baseline gap-1.5"><CalendarDays size={22} className="translate-y-0.5 opacity-80" aria-hidden />{upcoming.length} meeting{upcoming.length === 1 ? "" : "s"}</span>}
                    {upcoming.length > 0 && <span className="text-white/60"> today</span>}
                    {next && <><span className="text-white/60">, next is </span>{next.title}<span className="text-white/60"> at </span>{fmtTime(next.start)}</>}
                    <span className="text-white/60">.</span>
                  </>
                ) : (
                  <>Nothing on the calendar<span className="text-white/60">. Ready when you are.</span></>
                )}
              </h2>
              <div className="mt-auto flex items-end justify-between gap-4 pt-6">
                <div className="flex gap-6 text-[13px]">
                  <span><span className="text-white/65">Today </span><span className="font-semibold">{fmtHours(week.perDay[6])}</span></span>
                  <span><span className="text-white/65">Recordings </span><span className="font-semibold">{meetings?.length ?? 0}</span></span>
                </div>
                <Button variant="white" size="lg" onClick={() => void cmd.openRecordPicker()} className="h-12 pl-4">
                  <span className="h-3 w-3 rounded-full bg-ember" aria-hidden /> Record now
                </Button>
              </div>
            </div>

            <div className="flex flex-col rounded-xl bg-canvas-2 p-5">
              <SectionTitle>Up next</SectionTitle>
              {upcoming.length === 0 ? (
                <p className="text-[13px] text-ink-3">No more events today. Connect a calendar in Settings to see what's coming and get names on the transcript.</p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {upcoming.slice(0, 3).map((e) => {
                    const start = new Date(e.start).getTime();
                    const live = start - 10 * 60_000 <= Date.now() && Date.now() <= new Date(e.end).getTime();
                    return (
                      <li key={`${e.uid}-${e.start}`} className="flex items-center gap-3 rounded-[14px] py-2">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[13px] text-ink-2" title={e.attendees.join(", ")}>{e.title}</div>
                          <div className="numeral mt-1 text-[26px] whitespace-nowrap">{fmtTime(e.start)}</div>
                        </div>
                        {live ? (
                          <Button variant="ember" size="sm" onClick={() => void cmd.openRecordPicker()}><Circle size={10} fill="currentColor" /> Record</Button>
                        ) : (
                          <span className="rounded-full bg-canvas-3 px-2.5 py-1 text-[12px] whitespace-nowrap text-ink-2">in {fmtHours(start - Date.now())}</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>
        )}

        {showHero && (
          <section className="rise mb-8 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-4" style={{ animationDelay: "60ms" }}>
            <ActionItemsPanel actions={week.actions} />
            <WeekRecap week={week} />
          </section>
        )}

        {hits ? (
          <ul className="flex flex-col gap-0.5 rounded-xl bg-canvas-2 p-2">
            {hits.length === 0 && <li className="py-10 text-center text-sm text-ink-3">No matches.</li>}
            {hits.map((h) => (
              <li key={`${h.meeting_id}-${h.segment_id}`}>
                <button
                  className="focus-ring flex w-full items-baseline gap-4 rounded-[14px] px-3 py-2.5 text-left hover:bg-canvas-3"
                  onClick={() => navigate(`/meeting/${h.meeting_id}${h.segment_id ? `?t=${h.start_ms}` : ""}`)}
                >
                  <span className="w-44 shrink-0 truncate text-[13px] font-medium">{h.meeting_title}</span>
                  <span className="w-12 shrink-0 text-[12px] tabular-nums text-ember">{h.segment_id ? fmtDuration(h.start_ms) : ""}</span>
                  <span className="truncate text-[13px] text-ink-2">{renderSnippet(h.snippet)}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : shown && shown.length === 0 ? (
          selection.kind === "all" ? (
            <EmptyState
              title="Nothing recorded yet."
              body="Debrief will offer to record when it notices a call. Or start one yourself, or import a recording you already have."
              action={<div className="flex items-center gap-2"><Button variant="ember" onClick={() => void cmd.openRecordPicker()}>Record now</Button><Button variant="outline" onClick={() => void importFiles()}><FileAudio size={14} /> Import a file</Button></div>}
            />
          ) : (
            <EmptyState title="Nothing here." body="Drag meetings from the list onto a folder, or tag them from the meeting page." />
          )
        ) : (
          <section>
            {showHero && <SectionTitle>Recordings</SectionTitle>}
            <ul className="flex flex-col gap-0.5 rounded-xl bg-canvas-2 p-2">
              {shown?.map((m, i) => (
                <li
                  key={m.id}
                  className="rise"
                  style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("text/hark-meeting", m.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                >
                  <Link to={`/meeting/${m.id}`} className="focus-ring group flex items-center gap-5 rounded-[16px] px-4 py-3.5 transition-colors hover:bg-canvas-3">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[15px] font-medium text-ink">{m.title}</div>
                      <div className="mt-1 flex items-center gap-1.5 text-[12px] text-ink-3">
                        <span>{appLabel(m.app)}</span>
                        <span aria-hidden>·</span>
                        <span className="whitespace-nowrap">{fmtDate(m.started_at)}, {fmtTime(m.started_at)}</span>
                        {m.folder_id && selection.kind !== "folder" && <><span aria-hidden>·</span><span className="truncate">{folders.find((f) => f.id === m.folder_id)?.name}</span></>}
                        {m.has_video && <Video size={13} className="ml-0.5 shrink-0" aria-label="has video" />}
                      </div>
                    </div>
                    <Avatars names={m.participants} className="hidden lg:flex" />
                    {m.status !== "ready" && <Badge tone={STATUS_TONE[m.status]}>{m.status}</Badge>}
                    <span className="numeral w-24 text-right text-[24px]">{fmtDuration(m.duration_ms)}</span>
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-canvas transition-transform group-hover:scale-110" aria-hidden>
                      <Play size={15} className="translate-x-px" fill="currentColor" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

/** FTS5 marks matches with <b>..</b>; render them as React nodes so nothing is injected as HTML. */
function renderSnippet(snippet: string) {
  return snippet.split(/(<b>.*?<\/b>)/g).map((part, i) =>
    part.startsWith("<b>") ? (
      <b key={i} className="font-semibold text-ink">
        {part.slice(3, -4)}
      </b>
    ) : (
      <span key={i}>{part}</span>
    ),
  );
}
