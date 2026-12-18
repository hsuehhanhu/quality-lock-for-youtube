import type { MessageWindow, PageEvent } from "../src/shared/messages";
import type { StorageApi } from "../src/shared/storage";

type Listener = (event: PageEvent) => void;

class Listeners {
  private byType = new Map<string, Listener[]>();

  add(type: string, listener: Listener): void {
    this.byType.set(type, [...(this.byType.get(type) ?? []), listener]);
  }

  emit(type: string, event: PageEvent): void {
    for (const listener of this.byType.get(type) ?? []) listener(event);
  }
}

/**
 * A window whose postMessage delivers (asynchronously, like the real one) to its
 * own "message" listeners with `source` set to the window itself. Every message
 * is also recorded in `posted`.
 */
export interface FakeWindow extends MessageWindow {
  posted: unknown[];
  /** Deliver a message as if it came from `source` (default: this window). */
  deliver(data: unknown, source?: unknown): void;
  /** Fire a named page event, e.g. YouTube's "yt-navigate-finish". */
  fire(type: string): void;
}

export function fakeWindow(origin = "https://www.youtube.com"): FakeWindow {
  const listeners = new Listeners();
  const posted: unknown[] = [];
  const win: FakeWindow = {
    location: { origin },
    posted,
    postMessage(message, _targetOrigin) {
      posted.push(message);
      queueMicrotask(() => listeners.emit("message", { source: win, data: message }));
    },
    addEventListener(type, listener, _useCapture) {
      listeners.add(type, listener);
    },
    deliver(data, source = win) {
      listeners.emit("message", { source, data });
    },
    fire(type) {
      listeners.emit(type, {});
    },
  };
  return win;
}

export function fakeDocument() {
  const listeners = new Listeners();
  let player: unknown = null;
  return {
    setPlayer(value: unknown): void {
      player = value;
    },
    getElementById(id: string): unknown {
      return id === "movie_player" ? player : null;
    },
    addEventListener(type: string, listener: Listener, _useCapture?: boolean): void {
      listeners.add(type, listener);
    },
    click(target: unknown): void {
      listeners.emit("click", { target });
    },
  };
}

export type PlayerCall = ["range", string, string | undefined] | ["set", string];

export function fakePlayer(available: string[], current = "hd720") {
  let stateListener: ((state: number) => void) | undefined;
  const player = {
    current,
    calls: [] as PlayerCall[],
    getAvailableQualityLevels: () => available,
    getPlaybackQuality: () => player.current,
    setPlaybackQualityRange(min: string, max?: string): void {
      player.calls.push(["range", min, max]);
    },
    setPlaybackQuality(quality: string): void {
      player.calls.push(["set", quality]);
      player.current = quality;
    },
    addEventListener(_event: "onStateChange", listener: (state: number) => void): void {
      stateListener = listener;
    },
    /** Simulate YouTube reporting a player state (1 = playing, 2 = paused). */
    emitState(state: number): void {
      stateListener?.(state);
    },
  };
  return player;
}

/** A menu row. Pass `last: true` for the final row (where YouTube puts Auto). */
export function fakeMenuItem(text: string, { last = false } = {}) {
  const item = {
    textContent: text,
    nextElementSibling: last ? null : {},
    closest: (selector: string) => (selector.includes(".ytp-quality-menu") ? item : null),
  };
  return item;
}

/** Something that is not in the quality menu, e.g. the Share button. */
export function fakeOtherElement() {
  return { closest: () => null };
}

/** In-memory storage.sync / storage.local with change events like Firefox's. */
export function fakeBrowserStorage({ syncThrows = false, localThrows = false } = {}) {
  const data = { sync: new Map<string, unknown>(), local: new Map<string, unknown>() };
  const changeListeners: Array<(changes: Record<string, unknown>, areaName: string) => void> = [];

  function area(name: "sync" | "local", throws: boolean) {
    return {
      async get(key: string): Promise<Record<string, unknown>> {
        if (throws) throw new Error(`${name} unavailable`);
        return data[name].has(key) ? { [key]: data[name].get(key) } : {};
      },
      async set(items: Record<string, unknown>): Promise<void> {
        if (throws) throw new Error(`${name} unavailable`);
        for (const [key, value] of Object.entries(items)) data[name].set(key, value);
        for (const listener of changeListeners) listener(items, name);
      },
    };
  }

  const api: StorageApi & {
    data: typeof data;
    setRaw(name: "sync" | "local", key: string, value: unknown): void;
    emitChange(changes: Record<string, unknown>, areaName: string): void;
  } = {
    sync: area("sync", syncThrows),
    local: area("local", localThrows),
    onChanged: {
      addListener: (listener) => {
        changeListeners.push(listener);
      },
    },
    data,
    /** Seed a value without firing change events. */
    setRaw: (name, key, value) => {
      data[name].set(key, value);
    },
    /** Fire a raw change event, e.g. from an area we don't use. */
    emitChange: (changes, areaName) => {
      for (const listener of changeListeners) listener(changes, areaName);
    },
  };
  return api;
}
