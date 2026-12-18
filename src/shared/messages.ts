import type { Preference } from "./quality";
import type { Settings } from "./settings";

// The bridge (extension world) and the page script (YouTube's world) talk through
// window.postMessage. Both use only this slice of `window`, so tests can pass a fake.

export interface PageEvent {
  target?: unknown;
  source?: unknown;
  data?: unknown;
}

export interface MessageWindow {
  location: { origin: string };
  postMessage(message: unknown, targetOrigin: string): void;
  addEventListener(type: string, listener: (event: PageEvent) => void, useCapture?: boolean): void;
}

export interface BridgeMessage {
  source: "yql-bridge";
  settings: Settings;
}

export type PageMessage =
  | { source: "yql-page"; type: "ready" }
  | { source: "yql-page"; type: "picked"; quality: Preference };
