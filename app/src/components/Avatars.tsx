import { cn } from "@/lib/cn";

const BG = ["bg-ember", "bg-sky", "bg-moss", "bg-amber", "bg-violet"];

export function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
}

/** Same person, same colour, on every screen. */
function tone(name: string): string {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return BG[h % BG.length];
}

/** Overlapping initials for meeting attendees. */
export function Avatars({ names, max = 3, className }: { names: string[]; max?: number; className?: string }) {
  if (names.length === 0) return null;
  const shown = names.slice(0, max);
  const rest = names.length - shown.length;
  return (
    <span className={cn("flex items-center -space-x-1.5", className)} title={names.join(", ")} aria-label={`Attendees: ${names.join(", ")}`} role="img">
      {shown.map((n) => (
        <span key={n} className={cn("grid h-7 w-7 place-items-center rounded-full text-[10px] font-semibold text-canvas ring-2 ring-canvas-2", tone(n))} aria-hidden>
          {initials(n)}
        </span>
      ))}
      {rest > 0 && (
        <span className="grid h-7 w-7 place-items-center rounded-full bg-canvas-3 text-[10px] font-semibold text-ink-2 ring-2 ring-canvas-2" aria-hidden>
          +{rest}
        </span>
      )}
    </span>
  );
}
