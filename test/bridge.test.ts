import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createBridge } from "../src/content/bridge-core";
import { createStorage } from "../src/shared/storage";
import { fakeBrowserStorage, fakeWindow } from "./fakes";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

const settle = () => vi.advanceTimersByTimeAsync(0);

const sent = (win: { posted: unknown[] }) =>
  win.posted.filter((m) => (m as { source?: string }).source === "yql-bridge") as Array<{
    settings: { preferredQuality: string; rememberManual: boolean };
  }>;

async function setup() {
  const win = fakeWindow();
  const api = fakeBrowserStorage();
  createBridge({ win, storage: createStorage(api) });
  await settle();
  return { win, api };
}

describe("bridge", () => {
  it("sends the settings as soon as it starts", async () => {
    const { win } = await setup();
    expect(sent(win)).toEqual([
      {
        source: "yql-bridge",
        settings: { preferredQuality: "highest", rememberManual: false },
      },
    ]);
  });

  it("sends them again when the page says it is ready", async () => {
    const { win } = await setup();
    win.deliver({ source: "yql-page", type: "ready" });
    await settle();
    expect(sent(win)).toHaveLength(2);
  });

  it("sends the new settings when storage changes, e.g. from the popup or another device", async () => {
    const { win, api } = await setup();
    await api.sync.set({ preferredQuality: "hd720" });
    await settle();
    expect(sent(win).at(-1)?.settings.preferredQuality).toBe("hd720");
  });

  it("saves a picked quality and sends the result back", async () => {
    const { win, api } = await setup();
    win.deliver({ source: "yql-page", type: "picked", quality: "hd1440" });
    await settle();
    expect(api.data.sync.get("preferredQuality")).toBe("hd1440");
    expect(api.data.local.get("preferredQuality")).toBe("hd1440");
    expect(sent(win).at(-1)?.settings.preferredQuality).toBe("hd1440");
  });

  it("saves Auto as a picked quality", async () => {
    const { win, api } = await setup();
    win.deliver({ source: "yql-page", type: "picked", quality: "auto" });
    await settle();
    expect(api.data.sync.get("preferredQuality")).toBe("auto");
  });

  it("ignores picks that are not a valid preference", async () => {
    const { win, api } = await setup();
    win.deliver({ source: "yql-page", type: "picked", quality: "ultra" });
    win.deliver({ source: "yql-page", type: "picked" });
    win.deliver({ source: "yql-page", type: "unknown" });
    await settle();
    expect(api.data.sync.size).toBe(0);
  });

  it("ignores messages from other windows or other senders", async () => {
    const { win, api } = await setup();
    win.deliver({ source: "yql-page", type: "picked", quality: "hd720" }, {}); // another window
    win.deliver({ source: "somebody-else", type: "picked", quality: "hd720" });
    win.deliver(null);
    win.deliver("yql-page");
    await settle();
    expect(api.data.sync.size).toBe(0);
    expect(sent(win)).toHaveLength(1);
  });

  it("survives storage failing on a pick", async () => {
    const win = fakeWindow();
    const api = fakeBrowserStorage({ syncThrows: true, localThrows: true });
    createBridge({ win, storage: createStorage(api) });
    await settle();
    win.deliver({ source: "yql-page", type: "picked", quality: "hd720" });
    await settle();
    expect(sent(win)).toHaveLength(1); // still alive, nothing new was sent
  });
});
