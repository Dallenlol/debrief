import { Sparkles } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { ChatPanel } from "@/components/ChatPanel";

/** "Ask Debrief" across every meeting. Citations open the meeting at that time. */
export function AskPage() {
  const navigate = useNavigate();
  return (
    <div className="mx-auto flex h-full max-w-3xl flex-col px-8 py-8">
      <header className="grad-ocean rise mb-6 overflow-hidden rounded-xl p-7">
        <div className="inline-flex items-center gap-1.5 text-[13px] font-medium text-white/70"><Sparkles size={14} /> Ask Debrief</div>
        <h1 className="font-display mt-3 max-w-[22ch] text-[34px] leading-[1.1]">
          <span className="text-white/60">Ask anything about </span>every meeting you've recorded<span className="text-white/60">.</span>
        </h1>
        <p className="mt-3 text-[13px] text-white/70">Answered by the model running on this computer, with links to the exact moment.</p>
      </header>
      <ChatPanel
        scopeKind="all"
        onSeek={(ms, meetingId) => {
          if (meetingId) navigate(`/meeting/${meetingId}?t=${ms}`);
        }}
        placeholder="Try: What did we decide about pricing? Who owns the Stripe integration?"
        className="min-h-0 flex-1"
      />
    </div>
  );
}
