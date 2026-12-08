// Action items are the "- [ ]" lines the summary writes. Ticking one off is remembered here.
import { useEffect, useState } from "react";

export interface ActionItem {
  key: string;
  meetingId: string;
  text: string;
  done: boolean;
}

const KEY = "debrief.actions.done";
const EVENT = "debrief-actions";

// shortcut: ticks live in this computer's localStorage, not in the summary itself; add a backend command that rewrites the summary when they need to travel with exports.
function load(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, boolean>;
  } catch {
    return {};
  }
}

export const actionKey = (meetingId: string, text: string) => `${meetingId}::${text.trim()}`;

export function parseActions(markdown: string, meetingId: string, overrides: Record<string, boolean> = load()): ActionItem[] {
  const out: ActionItem[] = [];
  for (const line of markdown.replace(/\r/g, "").split("\n")) {
    const m = /^\s*[-*+]\s+\[( |x)\]\s*(.+)$/i.exec(line);
    if (!m) continue;
    const text = m[2].trim();
    const key = actionKey(meetingId, text);
    out.push({ key, meetingId, text, done: overrides[key] ?? m[1].toLowerCase() === "x" });
  }
  return out;
}

export function setActionDone(key: string, done: boolean) {
  const o = load();
  o[key] = done;
  try {
    localStorage.setItem(KEY, JSON.stringify(o));
  } catch {
    // Storage blocked: the tick lasts until the page reloads.
  }
  window.dispatchEvent(new CustomEvent(EVENT));
}

/** Current ticks, kept in step across components and windows. */
export function useActionOverrides(): Record<string, boolean> {
  const [o, setO] = useState(load);
  useEffect(() => {
    const on = () => setO(load());
    window.addEventListener(EVENT, on);
    window.addEventListener("storage", on);
    return () => {
      window.removeEventListener(EVENT, on);
      window.removeEventListener("storage", on);
    };
  }, []);
  return o;
}
