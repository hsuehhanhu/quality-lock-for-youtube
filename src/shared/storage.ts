import { isPreference } from "./quality";
import { DEFAULT_SETTINGS, type Settings } from "./settings";

// Settings live in storage.sync (Firefox Sync, survives clearing site data) with
// storage.local as a backup copy.

/** The slice of `browser.storage` we use, so tests can pass a fake. */
export interface StorageArea {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

export interface StorageApi {
  sync: StorageArea;
  local: StorageArea;
  onChanged: {
    addListener(listener: (changes: Record<string, unknown>, areaName: string) => void): void;
  };
}

const VALIDATORS: { [K in keyof Settings]: (value: unknown) => value is Settings[K] } = {
  preferredQuality: isPreference,
  rememberManual: (value): value is boolean => typeof value === "boolean",
};

const KEYS = Object.keys(VALIDATORS) as (keyof Settings)[];

export function createStorage(api: StorageApi = browser.storage) {
  async function read(area: StorageArea, key: string): Promise<unknown> {
    try {
      return (await area.get(key))[key];
    } catch {
      return undefined; // area unavailable, e.g. sync disabled by policy
    }
  }

  /** Per key: sync first, then local, then the default. */
  async function loadSettings(): Promise<Settings> {
    const settings: Settings = { ...DEFAULT_SETTINGS };
    for (const key of KEYS) {
      const isValid = VALIDATORS[key] as (value: unknown) => boolean;
      const fromSync = await read(api.sync, key);
      const value = isValid(fromSync) ? fromSync : await read(api.local, key);
      if (isValid(value)) (settings as unknown as Record<string, unknown>)[key] = value;
    }
    return settings;
  }

  /** Writes both areas; only fails if both do. */
  async function saveSettings(partial: Partial<Settings>): Promise<void> {
    const results = await Promise.allSettled([api.sync.set(partial), api.local.set(partial)]);
    if (results.every((r) => r.status === "rejected")) {
      throw (results[0] as PromiseRejectedResult).reason;
    }
  }

  /** Calls back when one of our settings changes in either area. */
  function onChange(callback: () => void): void {
    api.onChanged.addListener((changes, areaName) => {
      if ((areaName === "sync" || areaName === "local") && KEYS.some((key) => key in changes)) {
        callback();
      }
    });
  }

  return { loadSettings, saveSettings, onChange };
}

export type Storage = ReturnType<typeof createStorage>;
