import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createPageController } from "../src/content/page-core";
import type { Settings } from "../src/shared/settings";
import { fakeDocument, fakeMenuItem, fakeOtherElement, fakePlayer, fakeWindow } from "./fakes";

const OFFERED = ["hd1080", "hd720", "large", "medium", "small", "tiny", "auto"];

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

/** Starts the controller and, unless told not to, answers it like the bridge would. */
async function setup({
  available = OFFERED,
  current = "hd720",
  settings = { preferredQuality: "hd1080", rememberManual: false } as Settings | null,
  withPlayer = true,
} = {}) {
  const win = fakeWindow();
  const doc = fakeDocument();
  const player = fakePlayer(available, current);
  if (withPlayer) doc.setPlayer(player);
  const controller = createPageController({ win, doc });
  const sendSettings = async (next: Settings) => {
    win.deliver({ source: "yql-bridge", settings: next });
    await vi.advanceTimersByTimeAsync(0);
  };
  if (settings) await sendSettings(settings);
  return { win, doc, player, controller, sendSettings };
}

const picks = (win: { posted: unknown[] }) =>
  win.posted.filter((m) => (m as { type?: string }).type === "picked");

describe("applying the preference", () => {
  it("asks the bridge for settings when it starts", async () => {
    const { win } = await setup({ settings: null });
    expect(win.posted).toEqual([{ source: "yql-page", type: "ready" }]);
  });

  it("locks the player to the preferred quality", async () => {
    const { player } = await setup();
    expect(player.calls).toEqual([
      ["range", "hd1080", "hd1080"],
      ["set", "hd1080"],
    ]);
  });

  it("uses the best quality below when the preferred one is not offered", async () => {
    const { player } = await setup({
      available: ["hd720", "large", "auto"],
      settings: { preferredQuality: "hd1080", rememberManual: false },
    });
    expect(player.current).toBe("hd720");
  });

  it("picks the top quality for 'highest'", async () => {
    const { player } = await setup({
      available: ["hd2160", "hd1080", "auto"],
      settings: { preferredQuality: "highest", rememberManual: false },
    });
    expect(player.current).toBe("hd2160");
  });

  it("ignores messages that are not from the bridge in this window", async () => {
    const { win, player } = await setup({ settings: null });
    const settings = { preferredQuality: "hd1080", rememberManual: false };
    win.deliver({ source: "yql-bridge", settings }, {}); // another window
    win.deliver({ source: "somebody-else", settings });
    win.deliver({ source: "yql-bridge", settings: { preferredQuality: "nope" } });
    await vi.advanceTimersByTimeAsync(1000);
    expect(player.calls).toEqual([]);
  });

  it("re-applies after YouTube navigates to another video", async () => {
    const { win, player } = await setup();
    player.current = "medium"; // YouTube chose its own quality for the next video
    win.fire("yt-navigate-finish");
    expect(player.current).toBe("hd1080");
  });
});

describe("waiting for the player", () => {
  it("retries until the player appears", async () => {
    const { doc, player } = await setup({ withPlayer: false });
    await vi.advanceTimersByTimeAsync(1000);
    expect(player.calls).toEqual([]);

    doc.setPlayer(player);
    await vi.advanceTimersByTimeAsync(250);
    expect(player.current).toBe("hd1080");
  });

  it("gives up after about ten seconds", async () => {
    const { doc, player } = await setup({ withPlayer: false });
    await vi.advanceTimersByTimeAsync(11_000);

    doc.setPlayer(player);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(player.calls).toEqual([]);
  });

  it("lets a newer run replace an older retry loop", async () => {
    const { doc, player, sendSettings } = await setup({ withPlayer: false });
    await sendSettings({ preferredQuality: "hd720", rememberManual: false });
    doc.setPlayer(player);
    await vi.advanceTimersByTimeAsync(250);
    expect(player.calls).toEqual([
      ["range", "hd720", "hd720"],
      ["set", "hd720"],
    ]);
  });
});

describe("when YouTube changes the quality back", () => {
  it("re-applies when playback resumes at the wrong quality", async () => {
    const { player } = await setup();
    player.current = "medium";
    player.emitState(1);
    expect(player.current).toBe("hd1080");
  });

  it("leaves it alone when the quality is already right", async () => {
    const { player } = await setup();
    const before = player.calls.length;
    player.emitState(1);
    expect(player.calls).toHaveLength(before);
  });

  it("only reacts to the playing state", async () => {
    const { player } = await setup();
    player.current = "medium";
    player.emitState(2); // paused
    expect(player.current).toBe("medium");
  });
});

describe("Auto", () => {
  const auto: Settings = { preferredQuality: "auto", rememberManual: false };

  it("does not touch a player it never locked", async () => {
    const { player } = await setup({ settings: auto });
    expect(player.calls).toEqual([]);
  });

  it("releases a locked player once", async () => {
    const { player, sendSettings } = await setup();
    player.calls.length = 0;

    await sendSettings(auto);
    expect(player.calls).toEqual([
      ["range", "auto", "auto"],
      ["set", "auto"],
    ]);

    await sendSettings(auto);
    expect(player.calls).toHaveLength(2);
  });

  it("does not fight YouTube's own choice while on Auto", async () => {
    const { player, sendSettings } = await setup();
    await sendSettings(auto);
    player.calls.length = 0;
    player.current = "medium";
    player.emitState(1);
    expect(player.calls).toEqual([]);
  });

  it("locks again when a fixed quality is chosen after Auto", async () => {
    const { player, sendSettings } = await setup({ settings: auto });
    await sendSettings({ preferredQuality: "hd720", rememberManual: false });
    expect(player.current).toBe("hd720");
  });
});

describe("remembering a quality picked in YouTube's menu", () => {
  const remembering: Settings = { preferredQuality: "hd1080", rememberManual: true };

  it("reports the picked quality", async () => {
    const { win, doc } = await setup({ settings: remembering });
    doc.click(fakeMenuItem("720p"));
    expect(picks(win)).toEqual([{ source: "yql-page", type: "picked", quality: "hd720" }]);
  });

  it("reads labels with frame rates and badges", async () => {
    const { win, doc } = await setup({ settings: remembering });
    doc.click(fakeMenuItem("1080p60 HD"));
    doc.click(fakeMenuItem("1080p Premium"));
    expect(picks(win).map((m) => (m as { quality: string }).quality)).toEqual(["hd1080", "hd1080"]);
  });

  it("reports Auto when the last row is picked", async () => {
    const { win, doc } = await setup({ settings: remembering });
    doc.click(fakeMenuItem("Auto", { last: true }));
    expect(picks(win)).toEqual([{ source: "yql-page", type: "picked", quality: "auto" }]);
  });

  it("does nothing when the option is off", async () => {
    const { win, doc } = await setup();
    doc.click(fakeMenuItem("720p"));
    expect(picks(win)).toEqual([]);
  });

  it("does nothing before the settings have arrived", async () => {
    const { win, doc } = await setup({ settings: null });
    doc.click(fakeMenuItem("720p"));
    expect(picks(win)).toEqual([]);
  });

  it("ignores clicks outside the quality menu and rows it cannot read", async () => {
    const { win, doc } = await setup({ settings: remembering });
    doc.click(fakeOtherElement());
    doc.click(fakeMenuItem("Something else")); // no number, not last
    doc.click(null);
    expect(picks(win)).toEqual([]);
  });

  it("keeps the pick right away, so playback does not undo it", async () => {
    const { doc, player } = await setup({ settings: remembering });
    doc.click(fakeMenuItem("720p"));
    player.current = "large"; // YouTube applies the user's choice, then drifts
    player.emitState(1);
    expect(player.current).toBe("hd720");
  });
});
