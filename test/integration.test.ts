import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createBridge } from "../src/content/bridge-core";
import { createPageController } from "../src/content/page-core";
import { createStorage } from "../src/shared/storage";
import { fakeBrowserStorage, fakeDocument, fakeMenuItem, fakePlayer, fakeWindow } from "./fakes";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

const settle = () => vi.advanceTimersByTimeAsync(10);

/** Bridge and page script sharing one window, as they do on a real YouTube tab. */
async function startTab(seed: Record<string, unknown> = {}) {
  const win = fakeWindow();
  const doc = fakeDocument();
  const player = fakePlayer(["hd1080", "hd720", "large", "auto"], "large");
  doc.setPlayer(player);
  const api = fakeBrowserStorage();
  for (const [key, value] of Object.entries(seed)) api.setRaw("sync", key, value);

  createBridge({ win, storage: createStorage(api) });
  createPageController({ win, doc });
  await settle();
  return { win, doc, player, api };
}

describe("bridge and page script together", () => {
  it("applies the stored preference on load", async () => {
    const { player } = await startTab({ preferredQuality: "hd720" });
    expect(player.current).toBe("hd720");
  });

  it("follows a change made in the popup while the video plays", async () => {
    const { player, api } = await startTab({ preferredQuality: "hd720" });
    await api.sync.set({ preferredQuality: "hd1080" });
    await settle();
    expect(player.current).toBe("hd1080");
  });

  it("saves a manual pick when the option is on, and keeps it", async () => {
    const { doc, player, api } = await startTab({
      preferredQuality: "hd1080",
      rememberManual: true,
    });
    doc.click(fakeMenuItem("720p"));
    await settle();
    expect(api.data.sync.get("preferredQuality")).toBe("hd720");
    expect(player.current).toBe("hd720");
  });

  it("does not save a manual pick when the option is off", async () => {
    const { doc, api } = await startTab({ preferredQuality: "hd1080" });
    doc.click(fakeMenuItem("720p"));
    await settle();
    expect(api.data.sync.get("preferredQuality")).toBe("hd1080");
  });

  it("saves Auto when it is picked in YouTube's menu", async () => {
    const { doc, player, api } = await startTab({
      preferredQuality: "hd1080",
      rememberManual: true,
    });
    doc.click(fakeMenuItem("Auto", { last: true }));
    await settle();
    expect(api.data.sync.get("preferredQuality")).toBe("auto");
    expect(player.calls.at(-1)).toEqual(["set", "auto"]); // the lock was released
  });
});
