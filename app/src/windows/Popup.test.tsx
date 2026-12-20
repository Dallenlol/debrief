import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Popup } from "./Popup";

const { handlers, cmd } = vi.hoisted(() => ({
  handlers: new Map<string, Set<(p: unknown) => void>>(),
  cmd: {
    getSettings: vi.fn(async () => ({ video_enabled: false })),
    listVideoSources: vi.fn(async (): Promise<unknown[]> => []),
    dismissDetection: vi.fn(async () => {}),
    startRecording: vi.fn(async (): Promise<unknown> => ({})),
    stopRecording: vi.fn(async () => ({})),
    autoStartRecording: vi.fn(async (): Promise<unknown> => ({})),
    autoStopRecording: vi.fn(async () => ({})),
  },
}));
vi.mock("@/lib/ipc", () => ({
  cmd,
  subscribe: (name: string, h: (p: unknown) => void) => {
    if (!handlers.has(name)) handlers.set(name, new Set());
    handlers.get(name)!.add(h);
    return () => handlers.get(name)!.delete(h);
  },
}));

const emit = (name: string, payload: unknown) => act(async () => handlers.get(name)?.forEach((h) => h(payload)));
const seconds = async (n: number) => {
  for (let i = 0; i < n; i++) await act(async () => vi.advanceTimersByTimeAsync(1000));
};
const call = (auto_start: boolean) => ({ app: "teams", label: "Microsoft Teams", title: "Q4 | Microsoft Teams", confidence: 1, event: null, hwnd: 42, auto_start });

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  render(<Popup />);
});
afterEach(() => vi.useRealTimers());

describe("Popup", () => {
  it("never records by itself when auto-start is off", async () => {
    await emit("detection", call(false));
    await seconds(60);
    expect(cmd.startRecording).not.toHaveBeenCalled();
    expect(cmd.autoStartRecording).not.toHaveBeenCalled();
    expect(cmd.dismissDetection).toHaveBeenCalledExactlyOnceWith("teams", "now");
  });

  it("auto-starts once after the countdown, with the current video setting", async () => {
    await emit("detection", call(true));
    await seconds(9);
    expect(screen.getByText("Recording starts in 1 s")).toBeInTheDocument();
    expect(cmd.autoStartRecording).not.toHaveBeenCalled();
    await seconds(30);
    expect(cmd.autoStartRecording).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ app: "teams", call_hwnd: 42, video: false }));
  });

  it("does not record after Cancel or Escape", async () => {
    await emit("detection", call(true));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await seconds(30);
    await emit("detection", call(true));
    fireEvent.keyDown(window, { key: "Escape" });
    await seconds(30);
    expect(cmd.autoStartRecording).not.toHaveBeenCalled();
    expect(cmd.startRecording).not.toHaveBeenCalled();
  });

  it("offers no Cancel once recording is starting", async () => {
    cmd.autoStartRecording.mockReturnValueOnce(new Promise(() => {}));
    await emit("detection", call(true));
    await seconds(10);
    expect(screen.getByText("Starting…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(cmd.dismissDetection).not.toHaveBeenCalled();
  });

  it("auto-start never guesses which window to record", async () => {
    const display = { target: { kind: "monitor", index: 0 }, label: "Main", is_meeting: false, pid: null };
    const other = { target: { kind: "window", title: "Music", hwnd: 7 }, label: "Music", is_meeting: false, pid: 70 };
    cmd.getSettings.mockResolvedValueOnce({ video_enabled: true });
    cmd.listVideoSources.mockResolvedValueOnce([display, other]);
    await emit("detection", call(true));
    expect(cmd.listVideoSources).toHaveBeenCalledWith("teams", 42);
    await seconds(10);
    expect(cmd.autoStartRecording).toHaveBeenCalledWith(expect.objectContaining({ target: display.target, audio_pid: undefined }));
  });

  it("goes back to asking when an auto-start fails", async () => {
    vi.stubGlobal("alert", vi.fn());
    cmd.autoStartRecording.mockRejectedValueOnce("no microphone available");
    await emit("detection", call(true));
    await seconds(25);
    expect(cmd.autoStartRecording).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Record" })).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("stops ten seconds after the call ends", async () => {
    await emit("call_ended", { meeting_id: "m1", title: "Q4" });
    await seconds(9);
    expect(cmd.autoStopRecording).not.toHaveBeenCalled();
    await seconds(20);
    expect(cmd.autoStopRecording).toHaveBeenCalledExactlyOnceWith("m1");
  });

  it("keeps recording when asked to", async () => {
    await emit("call_ended", { meeting_id: "m1", title: "Q4" });
    fireEvent.click(screen.getByRole("button", { name: "Keep recording" }));
    await seconds(30);
    expect(cmd.autoStopRecording).not.toHaveBeenCalled();
    expect(cmd.stopRecording).not.toHaveBeenCalled();
  });
});
