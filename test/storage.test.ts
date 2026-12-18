import { describe, expect, it, vi } from "vite-plus/test";
import { createStorage } from "../src/shared/storage";
import { fakeBrowserStorage } from "./fakes";

describe("loadSettings", () => {
  it("returns the defaults when nothing is stored", async () => {
    const storage = createStorage(fakeBrowserStorage());
    expect(await storage.loadSettings()).toEqual({
      preferredQuality: "highest",
      rememberManual: false,
    });
  });

  it("prefers sync over local, key by key", async () => {
    const api = fakeBrowserStorage();
    api.setRaw("sync", "preferredQuality", "hd720");
    api.setRaw("local", "preferredQuality", "hd1080");
    api.setRaw("local", "rememberManual", true); // only in local
    expect(await createStorage(api).loadSettings()).toEqual({
      preferredQuality: "hd720",
      rememberManual: true,
    });
  });

  it("falls back to local when sync is unavailable", async () => {
    const api = fakeBrowserStorage({ syncThrows: true });
    api.setRaw("local", "preferredQuality", "hd1440");
    expect((await createStorage(api).loadSettings()).preferredQuality).toBe("hd1440");
  });

  it("ignores stored values of the wrong type", async () => {
    const api = fakeBrowserStorage();
    api.setRaw("sync", "preferredQuality", "bogus");
    api.setRaw("sync", "rememberManual", "yes");
    expect(await createStorage(api).loadSettings()).toEqual({
      preferredQuality: "highest",
      rememberManual: false,
    });
  });
});

describe("saveSettings", () => {
  it("writes to both areas", async () => {
    const api = fakeBrowserStorage();
    await createStorage(api).saveSettings({ preferredQuality: "hd1080" });
    expect(api.data.sync.get("preferredQuality")).toBe("hd1080");
    expect(api.data.local.get("preferredQuality")).toBe("hd1080");
  });

  it("only touches the keys it is given", async () => {
    const api = fakeBrowserStorage();
    api.setRaw("sync", "rememberManual", true);
    await createStorage(api).saveSettings({ preferredQuality: "hd720" });
    expect(api.data.sync.get("rememberManual")).toBe(true);
  });

  it("succeeds when only one area works", async () => {
    const api = fakeBrowserStorage({ syncThrows: true });
    await createStorage(api).saveSettings({ preferredQuality: "hd720" });
    expect(api.data.local.get("preferredQuality")).toBe("hd720");
  });

  it("fails when both areas fail", async () => {
    const api = fakeBrowserStorage({ syncThrows: true, localThrows: true });
    await expect(createStorage(api).saveSettings({ preferredQuality: "hd720" })).rejects.toThrow();
  });
});

describe("onChange", () => {
  it("fires for our keys in either area", async () => {
    const api = fakeBrowserStorage();
    const storage = createStorage(api);
    const callback = vi.fn();
    storage.onChange(callback);

    await api.sync.set({ preferredQuality: "hd720" });
    await api.local.set({ rememberManual: true });
    expect(callback).toHaveBeenCalledTimes(2);
  });

  it("ignores other keys and other areas", () => {
    const api = fakeBrowserStorage();
    const callback = vi.fn();
    createStorage(api).onChange(callback);

    api.emitChange({ somethingElse: 1 }, "sync");
    api.emitChange({ preferredQuality: "hd720" }, "managed");
    expect(callback).not.toHaveBeenCalled();
  });
});
